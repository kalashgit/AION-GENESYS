import { watchlistAt, watchlistTags } from './watchlist.js';
import { decodeRecord, nowISO, transaction } from './store.js';

const criteria = input => {
  const query = input.get('query')?.trim() ?? '';
  const asset = input.get('asset')?.trim().toUpperCase() ?? '';
  const mode = input.get('view') ?? 'all';
  const cutoff = input.get('as_of') ?? nowISO();
  if (query.length > 100 || (asset && !/^[A-Z0-9_-]{1,16}$/.test(asset)) ||
      !['all', 'digest', 'muted', 'watchlist'].includes(mode) ||
      !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString() !== cutoff) throw new TypeError('Invalid intelligence filter');
  return { query, asset, mode, cutoff };
};

export function findOfficialEvents(db, sourceIds, input) {
  const { query, asset, mode, cutoff } = criteria(input);
  const tracked = mode === 'watchlist' ? JSON.stringify(watchlistTags(watchlistAt(db, cutoff))) : '';
  const sql = `WITH known AS (
      SELECT *, row_number() OVER (PARTITION BY id ORDER BY revision DESC) AS version_rank
      FROM events WHERE source_id IN (${sourceIds.map(() => '?').join(',')}) AND recorded_at <= ? AND published_at <= ?
    ), projected AS (
      SELECT k.*, CASE WHEN k.outbox = 1 AND r.id IS NULL THEN 1 ELSE 0 END AS pending_outbox,
        COALESCE((SELECT cm.action = 'MUTE' FROM intelligence_controls cm WHERE cm.event_id = k.id AND cm.recorded_at <= ?
          ORDER BY cm.recorded_at DESC, cm.id DESC LIMIT 1), 0) AS muted
      FROM known k LEFT JOIN alert_receipts r ON r.kind='event' AND r.row_id=k.row_id AND r.recorded_at <= ?
      WHERE version_rank=1 AND (?='' OR instr(lower(k.summary),lower(?))>0)
        AND (?='' OR EXISTS (SELECT 1 FROM json_each(k.instrument_tags) tag WHERE upper(tag.value)=?))
        AND (?='' OR EXISTS (SELECT 1 FROM json_each(k.instrument_tags) tag JOIN json_each(?) wanted ON upper(tag.value)=wanted.value))
    )
    SELECT row_id,id,revision,recorded_at,published_at,status,source_id,summary,url,instrument_tags,rights_tag,pending_outbox,muted
    FROM projected WHERE muted=? ORDER BY ${mode === 'digest' ? 'pending_outbox DESC,' : ''} published_at DESC, id LIMIT ?`;
  return db.prepare(sql).all(...sourceIds, cutoff, cutoff, cutoff, cutoff, query, query, asset, asset, tracked, tracked || '[]',
    Number(mode === 'muted'), mode === 'digest' ? 5 : 50).map(decodeRecord);
}

export function setEventMute(db, sourceIds, body, recordedAt = nowISO()) {
  const { id, action } = body ?? {};
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !['MUTE', 'UNMUTE'].includes(action)) {
    throw new TypeError('Invalid event review action');
  }
  return transaction(db, () => {
    if (!db.prepare(`SELECT 1 FROM events WHERE id=? AND source_id IN (${sourceIds.map(() => '?').join(',')})`)
      .get(id, ...sourceIds)) return false;
    const latest = db.prepare(`SELECT action FROM intelligence_controls WHERE event_id=?
      ORDER BY recorded_at DESC,id DESC LIMIT 1`).get(id);
    if (latest?.action !== action) db.prepare('INSERT INTO intelligence_controls(event_id,recorded_at,action) VALUES (?,?,?)')
      .run(id, recordedAt, action);
    return true;
  });
}
