// Founder rights attestations (issue #105). Some purposes are marked FOUNDER_ATTESTATION in the rights table because
// the provider's published terms do not settle them (e.g. local retention). Only the founder can open them: each
// attestation is append-only evidence, replayed into providerRights at start. A later revocation always wins, and
// revoking retention deletes the data (founder policy, rights-purge.js). Restricted purposes can never be attested.
import { appendEvidence } from './evidence.js';
import { applyAttestations, attestablePurposes } from './provider-rights.js';

export const ATTESTATION = Object.freeze({ kind: 'RIGHTS_ATTESTATION', source: 'founder-rights', version: 'rights-attestation/1', rightsProfile: 'founder-local-control/1' });

function replay(db, cutoff) {
  const active = new Map();
  const rows = db.prepare(`SELECT kind, body FROM evidence WHERE kind IN ('RIGHTS_ATTESTATION','RIGHTS_REVOCATION') AND source_id=? AND first_known_at<=?
    ORDER BY first_known_at, rowid`).all(ATTESTATION.source, cutoff);
  for (const row of rows) {
    const r = JSON.parse(row.body);
    const set = active.get(r.provider) ?? new Set();
    // A revocation of an attested purpose withdraws the attestation; a later attestation can open it again.
    for (const purpose of r.purposes) (row.kind === 'RIGHTS_ATTESTATION' ? set.add(purpose) : r.action === 'REVOKE' && set.delete(purpose));
    active.set(r.provider, set);
  }
  return active;
}

export function loadAttestations(db, cutoff = new Date().toISOString()) {
  const active = replay(db, cutoff);
  applyAttestations(active);
  return active;
}

export function recordAttestation(db, input, recordedAt) {
  const { provider, purposes, statement } = input ?? {};
  const open = attestablePurposes(provider);
  if (!open.length || !Array.isArray(purposes) || !purposes.length || new Set(purposes).size !== purposes.length || !purposes.every(p => open.includes(p)) ||
      typeof statement !== 'string' || statement.trim().length < 20 || statement.length > 600 || [...statement].some(ch => ch.codePointAt(0) < 32)) {
    throw new TypeError('Invalid attestation');
  }
  const sequence = db.prepare('SELECT count(*) AS n FROM evidence WHERE kind=? AND source_id=?').get(ATTESTATION.kind, ATTESTATION.source).n + 1;
  const id = appendEvidence(db, { kind: ATTESTATION.kind, source: ATTESTATION.source, key: [provider, sequence], receivedAt: recordedAt, processedAt: recordedAt,
    producerVersion: ATTESTATION.version, rightsProfile: ATTESTATION.rightsProfile,
    body: { provider, purposes: [...purposes].sort(), statement: statement.trim(), actor: 'FOUNDER_LOCAL', recordedAt, sequence } });
  loadAttestations(db, recordedAt);
  return { id };
}
