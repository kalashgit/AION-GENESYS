import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCascade, CASCADE_VERSION } from '../oracle-cascade.js';

// Entirely invented, deterministic fixtures. No exchange request or market replay.
const T = 1700000000000;
function fixture(latest = {}) {
  const history = Array.from({ length: 26 }, (_, i) => {
    const t = T + i * 300000;
    return {
      receiptId: 'synthetic-' + i,
      contractVersion: 'linear-usdt-v1',
      sourceQuality: 'RECONCILED_BY_ADAPTER',
      rightsProfileId: 'fixture-research-only',
      receivedAtMs: t,
      openInterest: { value: (100 + i * 0.1).toFixed(8), atMs: t },
      mark: { value: '100.00000000', atMs: t },
      index: { value: '100.00000000', atMs: t },
      funding: { value: '0.00010000', atMs: t, kind: 'INDICATIVE', intervalHours: 8 }
    };
  });
  const last = history.at(-1);
  if (latest.oi !== undefined) last.openInterest.value = latest.oi;
  if (latest.mark !== undefined) last.mark.value = latest.mark;
  if (latest.index !== undefined) last.index.value = latest.index;
  if (latest.funding !== undefined) last.funding.value = latest.funding;
  return {
    asOfMs: last.receivedAtMs + 1000,
    contract: {
      provider: 'SYNTHETIC_DERIVATIVES', venue: 'SIMULATED_EXCHANGE',
      instrument: 'BTCUSDT', marketType: 'LINEAR_PERPETUAL',
      marginAsset: 'USDT', quoteAsset: 'USDT',
      oiUnit: 'BASE_ASSET', version: 'linear-usdt-v1'
    },
    rights: {
      profileId: 'fixture-research-only', observation: 'ALLOW',
      retention: 'ALLOW', aiInference: 'DENY'
    },
    history
  };
}
const crowding = () => fixture({ oi: '110.00000000', mark: '100.20000000', funding: '0.00100000' });

test('no unusual crowding in a flat, synthetic baseline', () => {
  const r = analyzeCascade(fixture());
  assert.equal(r.status, 'OBSERVATION_ONLY');
  assert.equal(r.classification, 'NO_UNUSUAL_LEVERAGE_PRESSURE');
  assert.equal(r.version, CASCADE_VERSION);
  assert.equal(r.tradeSignal, null);
  assert.equal(r.tradingAuthorized, false);
  assert.equal(r.genesisEligible, false);
});
test('jointly extreme rising OI, positive funding and premium flags long-side pressure', () => {
  const r = analyzeCascade(crowding());
  assert.equal(r.classification, 'LEVERAGE_CROWDING_WATCH');
  assert.equal(r.pressureSide, 'LONG_SIDE_PRESSURE');
  assert.equal(r.metrics.oiGrowthEmpiricalRank, 1);
  assert.equal(r.metrics.fundingEmpiricalRank, 1);
  assert.equal(r.metrics.premiumEmpiricalRank, 1);
  assert.equal(r.liquidationProbability, null);
  assert.equal(r.inferredLiquidationLevels, null);
});
test('negative funding and negative premium distinguish short-side pressure', () => {
  const r = analyzeCascade(fixture({ oi: '110.00000000', mark: '99.80000000', funding: '-0.00100000' }));
  assert.equal(r.classification, 'LEVERAGE_CROWDING_WATCH');
  assert.equal(r.pressureSide, 'SHORT_SIDE_PRESSURE');
});
test('OI rise alone is not a liquidation forecast', () => {
  assert.equal(analyzeCascade(fixture({ oi: '110.00000000' })).classification, 'NO_UNUSUAL_LEVERAGE_PRESSURE');
});
test('mark-price rise does not fake open-interest growth', () => {
  const r = analyzeCascade(fixture({ mark: '120.00000000', index: '120.00000000' }));
  assert.equal(r.classification, 'NO_UNUSUAL_LEVERAGE_PRESSURE');
  assert.equal(r.metrics.oiChangeBps < 20, true);
});
test('funding/premium disagreement refuses a directional pressure claim', () => {
  const r = analyzeCascade(fixture({ oi: '110.00000000', mark: '99.80000000', funding: '0.00100000' }));
  assert.equal(r.pressureSide, 'MIXED');
  assert.equal(r.classification, 'NO_UNUSUAL_LEVERAGE_PRESSURE');
});
test('unchanged positive funding is not an empirical tail event', () => {
  const r = analyzeCascade(fixture({ oi: '110.00000000', mark: '100.20000000' }));
  assert.equal(r.classification, 'NO_UNUSUAL_LEVERAGE_PRESSURE');
  assert.equal(r.metrics.fundingEmpiricalRank, 0.5);
});
test('purpose-specific rights deny processing', () => {
  const f = crowding(); f.rights.observation = 'UNKNOWN';
  const r = analyzeCascade(f);
  assert.equal(r.status, 'BLOCKED_RIGHTS');
  assert.equal(r.reason, 'PURPOSE_SPECIFIC_RIGHTS_NOT_ESTABLISHED');
});
test('retention rights deny processing', () => {
  const f = crowding(); f.rights.retention = 'DENY';
  assert.equal(analyzeCascade(f).status, 'BLOCKED_RIGHTS');
});
test('future-dated provider field is not accepted', () => {
  const f = crowding(); f.history.at(-1).mark.atMs += 2000;
  assert.equal(analyzeCascade(f).reason, 'MISSING_STALE_OR_FUTURE_MARK');
});
test('stale open interest cannot combine with fresh funding', () => {
  const f = crowding(); f.history.at(-1).openInterest.atMs -= 180000;
  assert.equal(analyzeCascade(f).reason, 'MISSING_STALE_OR_FUTURE_OPENINTEREST');
});
test('asynchronous mark/index samples abstain', () => {
  const f = crowding(); f.history.at(-1).mark.atMs -= 8000;
  assert.equal(analyzeCascade(f).reason, 'MARK_INDEX_ASOF_MISMATCH');
});
test('funding intervals cannot be compared without normalization', () => {
  const f = crowding(); f.history.at(-1).funding.intervalHours = 4;
  assert.equal(analyzeCascade(f).reason, 'FUNDING_INTERVAL_CHANGED');
});
test('settled funding is not substituted for indicative funding', () => {
  const f = crowding(); f.history.at(-1).funding.kind = 'SETTLED';
  assert.equal(analyzeCascade(f).reason, 'UNCOMPARABLE_FUNDING_CONTRACT');
});
test('base-asset OI cannot be substituted with quote notional', () => {
  const f = crowding(); f.contract.oiUnit = 'QUOTE_NOTIONAL';
  assert.equal(analyzeCascade(f).reason, 'UNSUPPORTED_CONTRACT_OR_UNITS');
});
test('contract version mismatch blocks mixed history', () => {
  const f = crowding(); f.history.at(-1).contractVersion = 'inverse-v2';
  assert.equal(analyzeCascade(f).reason, 'INVALID_OR_UNTRUSTED_RECEIPT');
});
test('source quality and rights profile cannot silently change', () => {
  const f = crowding(); f.history.at(-1).sourceQuality = 'GAP_OPEN';
  assert.equal(analyzeCascade(f).reason, 'INVALID_OR_UNTRUSTED_RECEIPT');
  const g = crowding(); g.history.at(-1).rightsProfileId = 'other';
  assert.equal(analyzeCascade(g).reason, 'INVALID_OR_UNTRUSTED_RECEIPT');
});
test('duplicate receipt identity is rejected', () => {
  const f = crowding(); f.history.at(-1).receiptId = f.history.at(-2).receiptId;
  assert.equal(analyzeCascade(f).reason, 'INVALID_OR_UNTRUSTED_RECEIPT');
});
test('noncausal receipt ordering and sampling gaps abstain', () => {
  const f = crowding(); f.history.at(-1).receivedAtMs = f.history.at(-2).receivedAtMs;
  assert.equal(analyzeCascade(f).reason, 'NONCAUSAL_OR_GAPPED_SAMPLING');
  const g = crowding(); g.history.at(-1).receivedAtMs += 1200000; g.asOfMs += 1200000;
  assert.equal(analyzeCascade(g).reason, 'NONCAUSAL_OR_GAPPED_SAMPLING');
});
test('stale latest receipt and missing baseline abstain', () => {
  const f = crowding(); f.asOfMs += 130000;
  assert.equal(analyzeCascade(f).reason, 'LATEST_RECEIPT_STALE');
  const g = crowding(); g.history = g.history.slice(-10);
  assert.equal(analyzeCascade(g).reason, 'INSUFFICIENT_CAUSAL_BASELINE');
});
test('invalid decimals fail closed', () => {
  const f = crowding(); f.history.at(-1).mark.value = 'NaN';
  assert.equal(analyzeCascade(f).reason, 'INVALID_MARK_DECIMAL');
  const g = crowding(); g.history.at(-1).funding.value = '0.123456789';
  assert.equal(analyzeCascade(g).reason, 'INVALID_FUNDING_DECIMAL');
});
test('no lookahead: same prefix produces identical decision when future samples exist elsewhere', () => {
  const f = crowding();
  const prefix = structuredClone(f);
  const before = analyzeCascade(prefix);
  const future = structuredClone(f.history.at(-1));
  future.receiptId = 'future'; future.receivedAtMs += 300000;
  for (const key of ['openInterest','mark','index','funding']) future[key].atMs += 300000;
  future.openInterest.value = '5000.00000000';
  const laterDataset = [...f.history, future];
  assert.deepEqual(analyzeCascade({ ...f, history: laterDataset.slice(0, 26) }), before);
});
test('repeated evaluation is deterministic and does not mutate source', () => {
  const f = crowding(); const snapshot = structuredClone(f);
  assert.deepEqual(analyzeCascade(f), analyzeCascade(structuredClone(f)));
  assert.deepEqual(f, snapshot);
});
