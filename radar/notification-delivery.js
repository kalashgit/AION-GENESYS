import { randomUUID } from 'node:crypto';
import { watchlistAt, watchlistTags } from './watchlist.js';
import { hash, transaction } from './store.js';

import { ATTENTION_HISTORY } from './attention-history.js';
import { claimVerification } from './claim-verification.js';

// Delivery identity: destination + policy + kind + revision row (S08.06). One local browser destination exists.
export const DELIVERY = Object.freeze({ destination: 'local-browser/1', policy: 'delivery/2', maxPerClaim: 5, maxAttentionPerClaim: 3 });
const retentionMs = 30 * 60_000;
const leaseMs = 45_000;
const iso = time => new Date(time).toISOString();

// I06.09: at most one alert per claim development. A new report joining an already alerted development is held
// (the inbox still lists it); corrections, disputes and withdrawals always alert (I06.08).
function clusterReleases(db, releases, now) {
  if (!releases.length) return [];
  const byEvent = new Map();
  for (const development of claimVerification(db, iso(now)).developments) for (const member of development.members) byEvent.set(member.eventId, development);
  const alerted = db.prepare(`SELECT 1 FROM notification_deliveries WHERE destination=? AND kind='event' AND dispatched_at IS NOT NULL
    AND substr(row_id, 1, instr(row_id, ':') - 1) IN (SELECT value FROM json_each(?)) LIMIT 1`);
  const groups = new Map();
  for (const row of releases) {
    const development = byEvent.get(row.id) ?? null;
    const key = development?.id ?? row.id;
    if (!groups.has(key)) groups.set(key, { development, rows: [] });
    groups.get(key).rows.push(row);
  }
  const out = [];
  for (const { development, rows } of groups.values()) {
    const [lead, ...rest] = rows;
    const material = rows.some(row => row.revision > 1) || ['DISPUTED', 'WITHDRAWN'].includes(development?.status);
    const events = development ? [...new Set(development.members.map(m => m.eventId))] : [lead.id];
    if (development?.review?.withdrawn) continue; // the founder withdrew it from attention
    if (!material && events.length > 1 && alerted.get(DELIVERY.destination, JSON.stringify(events))) continue;
    const lifecycle = development ? development.lifecycle.toLowerCase().replaceAll('_', ' ') : null;
    const title = lead.revision > 1 ? 'OIB · release metadata correction'
      : development?.status === 'DISPUTED' ? 'OIB · disputed development' : development?.status === 'WITHDRAWN' ? 'OIB · development withdrawn'
        : events.length > 1 ? `OIB · ${events.length} related reports (${lifecycle})` : 'OIB · official release';
    out.push({ rowId: lead.row_id, kind: 'event', title, body: lead.summary.slice(0, 160), siblings: rest.map(row => row.row_id) });
  }
  return out;
}

export function claimNotifications(db, { marketSource, episodeSources = [marketSource], intelligenceSources }, now = Date.now()) {
  return transaction(db, () => {
    const since = iso(now - retentionMs);
    const watchlist = watchlistAt(db, iso(now));
    const watched = JSON.stringify(watchlistTags(watchlist));
    const restrict = Number(watchlist.length > 0);
    const market = db.prepare(`SELECT row_id,instrument,price_change_pct,revision FROM current_episodes
      WHERE source_id IN (${episodeSources.map(() => '?').join(',')}) AND pending_outbox=1 AND recorded_at >= ? AND recorded_at <= ?
        AND (?=0 OR EXISTS (SELECT 1 FROM json_each(?) watched WHERE watched.value=current_episodes.instrument))
        AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.destination=? AND d.kind='episode' AND d.row_id=current_episodes.row_id
          AND (d.dispatched_at IS NOT NULL OR d.lease_until > ?))
      ORDER BY recorded_at DESC LIMIT 5`).all(...episodeSources, since, iso(now), restrict, watched, DELIVERY.destination, now);
    const releases = db.prepare(`SELECT row_id,id,summary,revision FROM current_events
      WHERE source_id IN (${intelligenceSources.map(() => '?').join(',')}) AND pending_outbox=1 AND recorded_at >= ? AND recorded_at <= ?
        AND (published_at >= ? OR revision > 1)
        AND (?=0 OR EXISTS (SELECT 1 FROM json_each(current_events.instrument_tags) tag
          JOIN json_each(?) wanted ON upper(tag.value)=wanted.value))
        AND COALESCE((SELECT action FROM intelligence_controls c WHERE c.event_id=current_events.id ORDER BY recorded_at DESC,id DESC LIMIT 1), '') != 'MUTE'
        AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.destination=? AND d.kind='event' AND d.row_id=current_events.row_id
          AND (d.dispatched_at IS NOT NULL OR d.lease_until > ?))
      ORDER BY recorded_at DESC LIMIT 5`).all(...intelligenceSources, since, iso(now), since, restrict, watched, DELIVERY.destination, now);
    // Urgent attention: only an uncapped interruption (attention-history cap) that is still the instrument's latest state.
    const attention = db.prepare(`SELECT e.id,e.instrument,e.body FROM evidence e
      WHERE e.kind=? AND e.source_id=? AND json_extract(e.body,'$.interrupt')=1 AND e.first_known_at >= ? AND e.first_known_at <= ?
        AND NOT EXISTS (SELECT 1 FROM evidence later WHERE later.kind=e.kind AND later.source_id=e.source_id AND later.instrument=e.instrument
          AND later.first_known_at <= ? AND (later.first_known_at > e.first_known_at OR (later.first_known_at = e.first_known_at AND later.rowid > e.rowid)))
        AND (?=0 OR EXISTS (SELECT 1 FROM json_each(?) watched WHERE watched.value=e.instrument))
        AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.destination=? AND d.kind='attention' AND d.row_id=e.id
          AND (d.dispatched_at IS NOT NULL OR d.lease_until > ?))
      ORDER BY e.first_known_at DESC LIMIT ?`).all(ATTENTION_HISTORY.kind, ATTENTION_HISTORY.source, since, iso(now), iso(now), restrict, watched,
      DELIVERY.destination, now, DELIVERY.maxAttentionPerClaim);
    const candidates = [
      ...attention.map(row => {
        const state = JSON.parse(row.body);
        const words = [state.phase, state.direction].filter(Boolean).map(value => String(value).toLowerCase().replaceAll('_', ' '));
        return { rowId: row.id, kind: 'attention', title: `${row.instrument} · urgent attention`,
          body: `${words.join(' · ') || 'attention'}. Ranked by disclosed evidence factors; not a probability or trade advice.` };
      }),
      ...market.map(row => ({ rowId: row.row_id, kind: 'episode', title: `${row.instrument} · Sentinel`,
        body: row.revision > 1 ? 'Updated evidence for a provisional market episode'
          : `Provisional ${row.price_change_pct >= 0 ? 'upward' : 'downward'} market episode` })),
      ...clusterReleases(db, releases, now),
    ];
    const lease = db.prepare(`INSERT INTO notification_deliveries (id,destination,policy,kind,row_id,token,lease_until,dispatched_at)
      VALUES (?,?,?,?,?,?,?,NULL)
      ON CONFLICT(id) DO UPDATE SET token=excluded.token, lease_until=excluded.lease_until
      WHERE notification_deliveries.dispatched_at IS NULL AND notification_deliveries.lease_until <= ?`);
    const deliveries = [];
    for (const candidate of candidates) {
      const { rowId, kind, title, body } = candidate;
      // Episode and event ids keep the 008 formula so receipts written before 011 still deduplicate.
      const id = hash(JSON.stringify(kind === 'attention' ? [DELIVERY.destination, DELIVERY.policy, kind, rowId] : [DELIVERY.destination, kind, rowId]));
      const token = randomUUID();
      if (!lease.run(id, DELIVERY.destination, DELIVERY.policy, kind, rowId, token, now + leaseMs, now).changes) continue;
      // Other reports in the same development share the token, so one receipt acknowledges the whole cluster.
      for (const sibling of candidate.siblings ?? []) {
        lease.run(hash(JSON.stringify([DELIVERY.destination, kind, sibling])), DELIVERY.destination, DELIVERY.policy, kind, sibling, token, now + leaseMs, now);
      }
      deliveries.push({ id, token, kind, title, body });
      if (deliveries.length === DELIVERY.maxPerClaim) break;
    }
    return deliveries;
  });
}

export function recordNotificationDispatch(db, input, now = Date.now()) {
  if (typeof input?.id !== 'string' || !/^[a-f0-9]{64}$/.test(input.id) ||
      typeof input?.token !== 'string' || !/^[a-f0-9-]{36}$/.test(input.token)) throw new TypeError('Invalid dispatch receipt');
  return transaction(db, () => {
    const current = db.prepare('SELECT token,dispatched_at,lease_until FROM notification_deliveries WHERE id=?').get(input.id);
    if (!current || current.token !== input.token) return false;
    if (current.dispatched_at) return true;
    if (current.lease_until <= now) return false;
    db.prepare('UPDATE notification_deliveries SET dispatched_at=? WHERE id=?').run(iso(now), input.id);
    db.prepare('UPDATE notification_deliveries SET dispatched_at=? WHERE token=? AND dispatched_at IS NULL AND lease_until > ?').run(iso(now), input.token, now);
    return true;
  });
}
