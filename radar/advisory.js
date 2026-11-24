import { evaluateVerityV2 } from '../terminal/oracle-verity-v2.js';
import { etoroFixtureInstrument, normalizeEToroFixture } from './etoro-rates.js';
import { appendEvidence, evidenceByKind } from './evidence.js';
import { nowISO, transaction } from './store.js';

const source = 'owned-synthetic-advisory';
export function persistFixtureAdvisory(db, cutoffMs, processedAt = nowISO()) {
  const first = evidenceByKind(db, 'EPISODE_REVISION', new Date(cutoffMs).toISOString())[0];
  if (!first) return;
  const nowMs = Date.parse(first.first_known_at) + 500;
  if (nowMs > cutoffMs) return;
  const receivedAt = new Date(nowMs).toISOString();
  const quote = normalizeEToroFixture({ rates: [{
    instrumentID: etoroFixtureInstrument.providerInstrumentId, bid: 102.9, ask: 103.1,
    date: first.first_known_at,
  }] }, etoroFixtureInstrument, nowMs);

  // The hypothetical broker quote stays separate from the exchange observation.
  // Only reviewed account fees and verified account quotes could qualify in Verity.
  const assessment = evaluateVerityV2({ nowMs, observation: {
    instrumentId: first.instrument, assetClass: 'CRYPTO', instrumentType: 'SPOT_UNDERLYING',
    provider: 'OWNED_SYNTHETIC', venue: 'OWNED_SYNTHETIC', priceBasis: 'SYNTHETIC_TRADE_LAST',
    sourceRights: 'OWNED_SYNTHETIC_ONLY', sourceQuality: 'PROVISIONAL',
    sourceAtMs: Date.parse(first.event_at), firstObservedAtMs: Date.parse(first.first_known_at),
    receivedAtMs: Date.parse(first.received_at), receiptId: first.id, payloadSha256: first.id,
  }, brokerQuote: null, feeProfile: null });

  return transaction(db, () => {
    const quoteId = appendEvidence(db, { kind: 'BROKER_QUOTE', source, key: first.id, instrument: first.instrument,
      eventAt: new Date(quote.eventAtMs).toISOString(), receivedAt, processedAt, producerVersion: quote.schema,
      body: quote });
    return appendEvidence(db, { kind: 'ADVISORY_REVIEW', source, key: first.id, instrument: first.instrument,
      receivedAt, processedAt, producerVersion: assessment.schema, lineage: [first.id, quoteId],
      body: { ...assessment, mode: 'SYNTHETIC', brokerReference: 'SYNTHETIC_ONLY',
        accountCosts: 'UNKNOWN', recommendation: 'ABSTAIN' } });
  });
}

