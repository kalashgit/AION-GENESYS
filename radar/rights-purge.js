// S02.05 deletion policy (founder decision, 25 November 2026: a revoked source is deleted).
// When retention is revoked, every record from that provider and everything derived from it is deleted in one
// transaction: its evidence, records under its rights profiles, evidence whose lineage reaches deleted records
// (transitively), and the provider's releases, episodes, candles, polls, bar/trade indexes, alert receipts,
// deliveries and controls. Append-only triggers are lifted only inside that transaction and restored from
// their exact SQL before commit. secure_delete overwrites freed pages and the WAL is truncated afterwards.
// The audit record keeps counts and a digest of the deleted ids, never content.
import { createHash } from 'node:crypto';
import { appendEvidence } from './evidence.js';

export const PURGE = Object.freeze({ kind: 'RIGHTS_PURGE', source: 'founder-rights', version: 'rights-purge/1', rightsProfile: 'founder-local-control/1',
  decision: 'Founder decision 2026-11-25: data from a source whose retention right is revoked is deleted.' });
const CONTROL_KINDS = new Set(['RIGHTS_REVOCATION', 'RIGHTS_PURGE']);
const PROTECTED_SOURCES = new Set(['founder-rights', 'founder-review']);
const TABLES = ['evidence', 'events', 'episodes', 'candles', 'source_polls', 'alert_receipts', 'intelligence_controls'];

const sourceMatch = (column, provider) => [`(${column}=? OR ${column} LIKE ?)`, [provider, `${provider}:%`]];

export function purgeProvider(db, provider, { revocationId = null, recordedAt, instruments = [] } = {}) {
  if (typeof provider !== 'string' || !provider || PROTECTED_SOURCES.has(provider)) throw new TypeError('Invalid purge target');
  db.exec('PRAGMA secure_delete = ON');
  db.exec('BEGIN IMMEDIATE');
  try {
    const [match, args] = sourceMatch('source_id', provider);
    // 1. Direct evidence and the rights profiles it was recorded under.
    const direct = db.prepare(`SELECT id, rights_profile FROM evidence WHERE ${match}`).all(...args);
    const profiles = [...new Set(direct.map(r => r.rights_profile))].filter(p => !p.startsWith('founder-'));
    const doomed = new Set(direct.map(r => r.id));
    for (const profile of profiles) {
      for (const row of db.prepare('SELECT id, kind, source_id FROM evidence WHERE rights_profile=?').all(profile)) {
        if (!CONTROL_KINDS.has(row.kind) && !PROTECTED_SOURCES.has(row.source_id)) doomed.add(row.id);
      }
    }
    // 2. Transitive lineage closure: anything derived from a deleted record goes too.
    const candidates = db.prepare(`SELECT id, kind, source_id, lineage FROM evidence WHERE lineage != '[]'`).all()
      .filter(row => !CONTROL_KINDS.has(row.kind) && !PROTECTED_SOURCES.has(row.source_id))
      .map(row => ({ id: row.id, lineage: JSON.parse(row.lineage) }));
    for (let changed = true; changed;) {
      changed = false;
      for (const row of candidates) if (!doomed.has(row.id) && row.lineage.some(id => doomed.has(id))) { doomed.add(row.id); changed = true; }
    }
    // 3. Lift the append-only triggers on the affected tables, keeping their exact SQL.
    const triggers = db.prepare(`SELECT name, sql FROM sqlite_master WHERE type='trigger' AND name LIKE '%no_delete' AND tbl_name IN (${TABLES.map(() => '?').join(',')})`).all(...TABLES);
    for (const t of triggers) db.exec(`DROP TRIGGER ${t.name}`);
    const counts = {};
    const del = (table, sql, params) => { counts[table] = (counts[table] ?? 0) + Number(db.prepare(sql).run(...params).changes); };
    const ids = JSON.stringify([...doomed]);
    const eventRows = db.prepare(`SELECT row_id, id FROM events WHERE ${match}`).all(...args);
    const episodeRows = db.prepare(`SELECT row_id FROM episodes WHERE ${match}`).all(...args);
    const rowIds = JSON.stringify([...eventRows.map(r => r.row_id), ...episodeRows.map(r => r.row_id)]);
    del('notification_deliveries', 'DELETE FROM notification_deliveries WHERE row_id IN (SELECT value FROM json_each(?)) OR row_id IN (SELECT value FROM json_each(?))', [rowIds, ids]);
    del('alert_receipts', 'DELETE FROM alert_receipts WHERE row_id IN (SELECT value FROM json_each(?))', [rowIds]);
    del('intelligence_controls', 'DELETE FROM intelligence_controls WHERE event_id IN (SELECT value FROM json_each(?))', [JSON.stringify([...new Set(eventRows.map(r => r.id))])]);
    del('events', `DELETE FROM events WHERE ${match}`, args);
    del('episodes', `DELETE FROM episodes WHERE ${match}`, args);
    del('candles', `DELETE FROM candles WHERE ${match}`, args);
    del('source_polls', `DELETE FROM source_polls WHERE ${match}`, args);
    del('sentinel_bar_heads', 'DELETE FROM sentinel_bar_heads WHERE evidence_id IN (SELECT value FROM json_each(?))', [ids]);
    for (const table of ['sentinel_developing_bars', 'sentinel_trade_gaps', 'sentinel_trade_heads']) {
      del(table, `DELETE FROM ${table} WHERE instrument IN (SELECT value FROM json_each(?))`, [JSON.stringify(instruments)]);
    }
    del('evidence', 'DELETE FROM evidence WHERE id IN (SELECT value FROM json_each(?))', [ids]);
    // 4. Restore the triggers exactly and prove they hold before committing.
    for (const t of triggers) db.exec(t.sql);
    const restored = db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN (SELECT value FROM json_each(?))`).get(JSON.stringify(triggers.map(t => t.name))).n;
    if (restored !== triggers.length) throw new Error('PURGE_TRIGGER_RESTORE_FAILED');
    const digest = createHash('sha256').update([...doomed].sort().join('\n')).digest('hex');
    const auditId = appendEvidence(db, { kind: PURGE.kind, source: PURGE.source, key: [provider, recordedAt], receivedAt: recordedAt, processedAt: recordedAt,
      producerVersion: PURGE.version, rightsProfile: PURGE.rightsProfile, lineage: revocationId ? [revocationId] : [],
      body: { provider, decision: PURGE.decision, recordedAt, actor: 'FOUNDER_LOCAL', counts, deletedEvidenceDigest: digest, profiles,
        triggersRestored: triggers.length, content: 'none retained' } });
    db.exec('COMMIT');
    try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* in-memory or busy: freed pages are already overwritten */ }
    return { auditId, counts, deletedEvidenceDigest: digest, triggersRestored: triggers.length };
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
