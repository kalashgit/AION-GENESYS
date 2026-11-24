import { randomUUID } from 'node:crypto';
import { watchlistAt, watchlistTags } from './watchlist.js';
import { hash, transaction } from './store.js';

const retentionMs = 30 * 60_000;
const leaseMs = 45_000;
const iso = time => new Date(time).toISOString();

export function claimNotifications(db, { marketSource, episodeSources = [marketSource], intelligenceSources }, now = Date.now()) {
  return transaction(db, () => {
    const since = iso(now - retentionMs);
    const watchlist = watchlistAt(db, iso(now));
    const watched = JSON.stringify(watchlistTags(watchlist));
    const restrict = Number(watchlist.length > 0);
    const market = db.prepare(`SELECT row_id,instrument,price_change_pct,revision FROM current_episodes
      WHERE source_id IN (${episodeSources.map(() => '?').join(',')}) AND pending_outbox=1 AND recorded_at >= ? AND recorded_at <= ?
        AND (?=0 OR EXISTS (SELECT 1 FROM json_each(?) watched WHERE watched.value=current_episodes.instrument))
        AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.kind='episode' AND d.row_id=current_episodes.row_id
          AND (d.dispatched_at IS NOT NULL OR d.lease_until > ?))
      ORDER BY recorded_at DESC LIMIT 5`).all(...episodeSources, since, iso(now), restrict, watched, now);
    const releases = db.prepare(`SELECT row_id,summary,revision FROM current_events
      WHERE source_id IN (${intelligenceSources.map(() => '?').join(',')}) AND pending_outbox=1 AND recorded_at >= ? AND recorded_at <= ?
        AND (published_at >= ? OR revision > 1)
        AND (?=0 OR EXISTS (SELECT 1 FROM json_each(current_events.instrument_tags) tag
          JOIN json_each(?) wanted ON upper(tag.value)=wanted.value))
        AND COALESCE((SELECT action FROM intelligence_controls c WHERE c.event_id=current_events.id ORDER BY recorded_at DESC,id DESC LIMIT 1), '') != 'MUTE'
        AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.kind='event' AND d.row_id=current_events.row_id
          AND (d.dispatched_at IS NOT NULL OR d.lease_until > ?))
      ORDER BY recorded_at DESC LIMIT 5`).all(...intelligenceSources, since, iso(now), since, restrict, watched, now);
    const candidates = [
      ...market.map(row => ({ rowId: row.row_id, kind: 'episode', title: `${row.instrument} · Sentinel`,
        body: row.revision > 1 ? 'Updated evidence for a provisional market episode'
          : `Provisional ${row.price_change_pct >= 0 ? 'upward' : 'downward'} market episode` })),
      ...releases.map(row => ({ rowId: row.row_id, kind: 'event', title: row.revision > 1 ? 'OIB · release metadata correction' : 'OIB · official release',
        body: row.summary.slice(0, 160) })),
    ];
    const lease = db.prepare(`INSERT INTO notification_deliveries VALUES (?,?,?,?,?,NULL)
      ON CONFLICT(id) DO UPDATE SET token=excluded.token, lease_until=excluded.lease_until
      WHERE notification_deliveries.dispatched_at IS NULL AND notification_deliveries.lease_until <= ?`);
    const deliveries = [];
    for (const { rowId, kind, title, body } of candidates) {
      const id = hash(JSON.stringify(['local-browser/1', kind, rowId]));
      const token = randomUUID();
      if (lease.run(id, kind, rowId, token, now + leaseMs, now).changes) deliveries.push({ id, token, title, body });
      if (deliveries.length === 5) break;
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
    return true;
  });
}
