// Genesis investigation memory (directive IV): an append-only history of each instrument's synthesis, recorded only
// when the stance or its leading conditions change. Records carry the market source's rights profile and cite the
// bar and development evidence they were built from, so a rights revocation purges them with their source.
import { appendEvidence } from './evidence.js';
import { hash, transaction } from './store.js';
import { genesisInvestigation } from './genesis-investigation.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';

export const GENESIS_MEMORY = Object.freeze({ version: 'genesis-memory/1', source: 'genesis-synthesis', kind: 'GENESIS_SYNTHESIS', intervalMs: 300_000 });
const PROFILES = { COINBASE_TRADE_LAST: 'coinbase-founder-private-deterministic/1', ALPACA_IEX_TRADE_LAST: 'alpaca-iex-personal/1',
  GENESIS_DEVELOPMENT_SYNTHETIC: 'owned-synthetic/1' };
const M = GENESIS_MEMORY;

const signature = inv => JSON.stringify([inv.stance, inv.counts.up, inv.counts.down,
  inv.conditions.confirmation[0]?.text ?? null, inv.conditions.invalidation[0]?.text ?? null]);

export function latestMemory(db, instrument, cutoff) {
  const row = db.prepare(`SELECT id, body, first_known_at FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(M.kind, M.source, instrument, cutoff);
  return row ? { id: row.id, at: row.first_known_at, ...JSON.parse(row.body) } : null;
}

export function recordInvestigation(db, inv, recordedAt) {
  const profile = PROFILES[inv.basis];
  if (!profile || !inv.stance) return null;
  return transaction(db, () => {
    const previous = latestMemory(db, inv.instrument, recordedAt);
    const sig = signature(inv);
    if (previous?.signature === sig) return null;
    const cited = [...new Set([...inv.evidence, ...inv.counterevidence].flatMap(item => item.lineage?.evidenceIds ?? [])
      .concat(inv.news.flatMap(item => item.evidenceIds ?? [])))];
    const lineage = cited.filter(id => db.prepare('SELECT 1 FROM evidence WHERE id=? AND first_known_at<=? AND processed_at<=?').get(id, recordedAt, recordedAt)).slice(0, 32);
    const revision = (previous?.revision ?? 0) + 1;
    return appendEvidence(db, { kind: M.kind, source: M.source, key: [inv.instrument, revision, hash(sig)], instrument: inv.instrument,
      receivedAt: recordedAt, processedAt: recordedAt, producerVersion: M.version, rightsProfile: profile, lineage,
      body: { signature: sig, revision, change: !previous ? 'INITIAL' : previous.stance !== inv.stance ? 'STANCE_CHANGE' : 'CONDITIONS_CHANGE',
        previousStance: previous?.stance ?? null, stance: inv.stance, stanceReason: inv.stanceReason, counts: inv.counts,
        conclusion: inv.conclusion, confirmation: inv.conditions.confirmation.slice(0, 3), invalidation: inv.conditions.invalidation.slice(0, 3),
        basis: inv.basis, model: inv.model } });
  });
}

export function memoryHistory(db, instrument, cutoff, limit = 12) {
  if (typeof instrument !== 'string' || !/^[A-Z0-9.-]{1,20}$/.test(instrument)) throw new TypeError('Invalid instrument');
  const rows = db.prepare(`SELECT id, body, first_known_at, lineage FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC, rowid DESC LIMIT ?`).all(M.kind, M.source, instrument, cutoff, Math.min(50, Math.max(1, limit)));
  return { model: M.version, instrument, entries: rows.map(row => { const b = JSON.parse(row.body);
    return { id: row.id, at: row.first_known_at, revision: b.revision, change: b.change, stance: b.stance, previousStance: b.previousStance,
      counts: b.counts, conclusion: b.conclusion, citations: JSON.parse(row.lineage).length }; }),
    note: 'Recorded when the stance or its leading conditions change; each entry cites the evidence it was built from.' };
}

export async function runGenesisMemory(db, config, signal, { intervalMs = M.intervalMs, clock = Date.now } = {}) {
  const universe = () => config.development ? config.development.instruments
    : [...(config.coinbaseLive ? SENTINEL_PRODUCTS : []), ...(config.equity?.instruments ?? [])];
  while (!signal.aborted) {
    const now = clock(), at = new Date(now).toISOString();
    for (const instrument of universe()) {
      if (signal.aborted) return;
      try {
        const inv = genesisInvestigation(db, config, instrument, now);
        const evidenceId = recordInvestigation(db, inv, at);
        if (evidenceId) config.langfuse?.enqueue({ evidenceId, inv }); // structural trace only, and only while 'export' is attested
      }
      catch (error) { if (!(error instanceof TypeError)) console.error('Genesis memory update failed:', error.message); }
    }
    await new Promise(resolve => {
      const timer = setTimeout(resolve, intervalMs);
      signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }
}
