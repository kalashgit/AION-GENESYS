import { createReviewRequest, validateReviewResponse } from '../terminal/genesys-contract.js';
import { invokeGenesys } from '../terminal/genesys-server.js';
import { appendEvidence, evidenceByKind, evidenceId, ownedRightsProfile } from './evidence.js';
import { nowISO, transaction } from './store.js';

const source = 'owned-synthetic-genesis';
const producerVersion = 'GenesisTerminalEvidence/1';

export async function persistGenesisFixtureReview(db, config, invoke = invokeGenesys) {
  if (config.fixtureMode !== true || config.marketSource !== 'owned-synthetic-btc-usd') {
    throw new Error('GENESIS_FIXTURE_SCOPE_REQUIRED');
  }
  const cutoff = new Date(config.fixtureCutoffMs).toISOString();
  const bars = db.prepare(`SELECT * FROM candles WHERE source_id = ? AND recorded_at <= ?
    AND json_extract(rights_tag, '$.profile') = ? AND json_extract(rights_tag, '$.derive') = 1
    ORDER BY start_ts LIMIT 128`).all(config.marketSource, cutoff, ownedRightsProfile);
  const investigation = evidenceByKind(db, 'INVESTIGATION_REVIEW', cutoff)[0];
  if (!bars.length || !investigation) return 'UNAVAILABLE';

  const request = await createReviewRequest({
    provider: 'OWNED_SYNTHETIC', basis: 'SYNTHETIC_OHLC', data_class: 'SYNTHETIC',
    symbol: 'BTC-USD', timeframe_seconds: 60, as_of_ms: config.fixtureCutoffMs,
    candles: bars.map(bar => ({ open_time_ms: bar.start_ts * 1000, open: bar.open,
      high: bar.high, low: bar.low, close: bar.close, closed: true })),
  }, 1);
  const key = [producerVersion, request.snapshot_hash, investigation.id];
  if (db.prepare('SELECT 1 FROM evidence WHERE id = ?').get(evidenceId('RESEARCH_EVALUATION', source, key))) return 'READY';

  let result;
  try {
    result = validateReviewResponse(await invoke({ operation: 'review', request }), request);
  } catch {
    return 'UNAVAILABLE';
  }

  transaction(db, () => {
    const processedAt = nowISO();
    const barIds = bars.map((bar, index) => appendEvidence(db, {
      kind: 'CANDLE_RECEIPT', source: config.marketSource, key: bar.start_ts, instrument: bar.instrument,
      eventAt: new Date((bar.start_ts + 60) * 1000).toISOString(), receivedAt: bar.recorded_at,
      processedAt, producerVersion: 'owned-fixture/1', body: request.snapshot.candles[index],
    }));
    appendEvidence(db, { kind: 'RESEARCH_EVALUATION', source, key, instrument: 'BTC-USD', receivedAt: cutoff,
      processedAt, producerVersion, lineage: [investigation.id, ...barIds], body: {
        schema: result.schema, workerSourceCommit: result.source_commit, mode: result.data_class,
        action: result.action, evidenceState: result.evidence_state, snapshotHash: result.snapshot_hash,
        evidenceHash: result.evidence_hash, sourceRefs: result.source_refs, candlesReviewed: result.candles_reviewed,
        missingBuckets: result.missing_buckets, modelInference: result.model_inference,
        promotion: result.promotion, brokerWrites: result.broker_writes, training: result.training_started,
      } });
  });
  return 'READY';
}
