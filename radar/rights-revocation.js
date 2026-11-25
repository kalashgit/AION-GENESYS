// S02.05 rights revocation. A founder revocation is appended to a register and replayed into providerRights, so
// every worker and route that checks rights stops at once (observe, retain, derive, display). Each action records
// an audit outcome with counts only. Retained evidence is append-only and hash-chained, so physical deletion is
// not performed here: the outcome says so explicitly and the deletion policy awaits a founder decision.
import { appendEvidence } from './evidence.js';
import { RIGHTS_PURPOSES, applyRevocations, providerIds } from './provider-rights.js';

export const REVOCATION = Object.freeze({ kind: 'RIGHTS_REVOCATION', source: 'founder-rights', version: 'rights-revocation/1',
  rightsProfile: 'founder-local-control/1', actions: ['REVOKE', 'RESTORE'] });
export const providerOf = sourceId => String(sourceId).split(':')[0];

function replay(db, cutoff) {
  const active = new Map();
  for (const row of db.prepare('SELECT body FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? ORDER BY first_known_at, rowid')
    .all(REVOCATION.kind, REVOCATION.source, cutoff)) {
    const r = JSON.parse(row.body);
    const set = active.get(r.provider) ?? new Set();
    for (const purpose of r.purposes) (r.action === 'REVOKE' ? set.add(purpose) : set.delete(purpose));
    active.set(r.provider, set);
  }
  return active;
}

export function loadRevocations(db, cutoff = new Date().toISOString()) {
  const active = replay(db, cutoff);
  applyRevocations(active);
  return active;
}

export function recordRevocation(db, input, recordedAt) {
  const { provider, purposes, action, reason = '' } = input ?? {};
  if (!providerIds().includes(provider) || !REVOCATION.actions.includes(action) || !Array.isArray(purposes) || !purposes.length ||
      !purposes.every(p => RIGHTS_PURPOSES.includes(p)) || new Set(purposes).size !== purposes.length ||
      typeof reason !== 'string' || reason.length > 280 || [...reason].some(ch => ch.codePointAt(0) < 32)) throw new TypeError('Invalid revocation');
  const affected = db.prepare(`SELECT count(*) AS n FROM evidence WHERE source_id=? OR source_id LIKE ?`).get(provider, `${provider}:%`).n;
  const blocks = purposes.filter(p => ['observe', 'retain', 'derive', 'private_display'].includes(p));
  const outcome = action === 'REVOKE' ? {
    processing: blocks.length ? 'BLOCKED_FROM_NEXT_RIGHTS_CHECK' : 'NO_ACTIVE_PURPOSE_AFFECTED',
    display: purposes.includes('private_display') ? 'HIDDEN_FROM_TERMINAL_VIEWS' : 'UNCHANGED',
    retainedRecords: affected,
    deletion: 'NOT_PERFORMED: append-only hash-chained evidence; retention/deletion policy awaits founder decision',
  } : { processing: 'RIGHTS_TABLE_ALLOW_RESTORED_FOR_PURPOSES', retainedRecords: affected, deletion: 'NOT_APPLICABLE' };
  const sequence = db.prepare('SELECT count(*) AS n FROM evidence WHERE kind=? AND source_id=?').get(REVOCATION.kind, REVOCATION.source).n + 1;
  const id = appendEvidence(db, { kind: REVOCATION.kind, source: REVOCATION.source, key: [provider, sequence], receivedAt: recordedAt, processedAt: recordedAt,
    producerVersion: REVOCATION.version, rightsProfile: REVOCATION.rightsProfile,
    body: { provider, purposes: [...purposes].sort(), action, reason, actor: 'FOUNDER_LOCAL', recordedAt, sequence, outcome } });
  loadRevocations(db, recordedAt);
  return { id, outcome };
}

export function revocationRegister(db, cutoff = new Date().toISOString()) {
  const entries = db.prepare('SELECT body FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? ORDER BY first_known_at DESC, rowid DESC LIMIT 50')
    .all(REVOCATION.kind, REVOCATION.source, cutoff).map(row => JSON.parse(row.body));
  const active = Object.fromEntries([...replay(db, cutoff)].filter(([, set]) => set.size).map(([provider, set]) => [provider, [...set].sort()]));
  return { model: REVOCATION.version, active, entries };
}
