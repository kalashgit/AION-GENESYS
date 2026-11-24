import { createHash, randomUUID } from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');
export const rights = Object.freeze({ display: true, ai: false });
export const nowISO = () => new Date().toISOString();

const columns = {
  episodes: ['row_id', 'id', 'revision', 'recorded_at', 'observed_at', 'start_at', 'end_at', 'status', 'source_id', 'source_item_id', 'rights_tag', 'instrument', 'price_change_pct', 'start_price', 'end_price', 'threshold_pct', 'resolve_pct', 'outbox'],
  events: ['row_id', 'id', 'revision', 'recorded_at', 'published_at', 'status', 'source_id', 'source_item_id', 'rights_tag', 'summary', 'url', 'instrument_tags', 'content_hash', 'outbox'],
};

export function appendRecord(db, table, record) {
  const fields = columns[table];
  if (!fields) throw new Error('Unknown record type');
  const row = { outbox: 1, rights_tag: JSON.stringify(rights), recorded_at: nowISO(), ...record };
  return Number(db.prepare(`INSERT INTO ${table} (${fields.join(',')}) VALUES (${fields.map(() => '?').join(',')}) ON CONFLICT DO NOTHING`)
    .run(...fields.map(field => row[field])).changes);
}

export function transaction(db, work, { deferred = false } = {}) {
  db.exec(deferred ? 'BEGIN' : 'BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function clearAlert(db, kind, rowId, action, recordedAt = nowISO()) {
  if (!['episode', 'event'].includes(kind) || !['acknowledge', 'dismiss'].includes(action)) {
    throw new TypeError('Invalid alert action');
  }
  const table = kind === 'episode' ? 'episodes' : 'events';
  if (!db.prepare(`SELECT 1 FROM ${table} WHERE row_id = ?`).get(rowId)) return false;
  db.prepare('INSERT INTO alert_receipts VALUES (?, ?, ?, ?, ?) ON CONFLICT(kind, row_id) DO NOTHING')
    .run(randomUUID(), kind, rowId, action, recordedAt);
  return true;
}

export function decodeRecord(row) {
  return { ...row, rights_tag: JSON.parse(row.rights_tag),
    ...(row.instrument_tags ? { instrument_tags: JSON.parse(row.instrument_tags) } : {}),
    outbox: Boolean(row.pending_outbox) };
}
