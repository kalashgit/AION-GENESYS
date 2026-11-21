import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalIdentity, identityHash, evidenceOf, createReviewRequest, validateReviewResponse } from '../genesys-contract.js';
import { invokeGenesys } from '../genesys-server.js';

function snapshot() {
  return { provider: 'COINBASE_EXCHANGE', basis: 'TRADE_LAST', symbol: 'BTC-USD', timeframe_seconds: 15,
    as_of_ms: 15000, data_class: 'REPLAY', candles: [{ open_time_ms: 0, open: 0.1, high: 0.30000000000000004, low: 1e-8, close: 0.2, closed: true }] };
}
test('JS and extracted Python agree on fractional numeric hashes, cutoff, ID and revision', async () => {
  const request = await createReviewRequest(snapshot(), 12);
  const result = await invokeGenesys({ operation: 'review', request });
  validateReviewResponse(result, request);
  assert.equal(result.evidence_hash, request.evidence_hash);
  assert.equal(result.snapshot_hash, request.snapshot_hash);
  assert.equal(result.snapshot_revision, 12);
});
test('request freezes independent evidence; canonical hash ignores key order and normalizes negative zero', async () => {
  const data = snapshot(), request = await createReviewRequest(data, 1);
  data.candles[0].close = 0.25;
  assert.equal(request.snapshot.candles[0].close, 0.2);
  assert.throws(() => request.snapshot.candles.push({}), TypeError);
  assert.equal(canonicalIdentity({ a: 0, b: 0.1 }), canonicalIdentity({ b: 0.1, a: -0 }));
  assert.equal(await identityHash(evidenceOf(request.snapshot)), request.evidence_hash);
  const next = await createReviewRequest({ ...request.snapshot, as_of_ms: 30000 }, 1);
  assert.equal(next.evidence_hash, request.evidence_hash);
  assert.notEqual(next.snapshot_hash, request.snapshot_hash);
});
test('rejects every identity mismatch, invalid response types, extra fields and evaluation claims', async () => {
  const request = await createReviewRequest(snapshot(), 1);
  const result = await invokeGenesys({ operation: 'review', request });
  for (const [key, value] of Object.entries({ request_id: crypto.randomUUID(), snapshot_revision: 2,
    research_cutoff_ms: 16000, as_of_ms: 16000, evidence_hash: '0'.repeat(64), snapshot_hash: '0'.repeat(64),
    schema: 'OracleGenesysReview/1', candles_reviewed: '1', symbol: 'ETH-USD', strategy_evaluated: true,
    training_eligible: true, promotion: true, broker_writes: true, model_inference: true,
    extra: true, missing_buckets: 1, source_refs: ['snapshot/' + '0'.repeat(64)] })) {
    assert.throws(() => validateReviewResponse({ ...result, [key]: value }, request), undefined, key);
  }
  const missing = { ...result }; delete missing.training_started;
  assert.throws(() => validateReviewResponse(missing, request));
});
test('altering submitted evidence or hash is rejected by the actual Python boundary', async () => {
  const request = await createReviewRequest(snapshot(), 1);
  const altered = structuredClone(request); altered.snapshot.candles[0].close = 0.25;
  await assert.rejects(invokeGenesys({ operation: 'review', request: altered }), /Invalid research snapshot/);
  await assert.rejects(invokeGenesys({ operation: 'review', request: { ...request, evidence_hash: '0'.repeat(64) } }), /Invalid research snapshot/);
});
