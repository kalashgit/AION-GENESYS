import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateVerityV2, scanVerityV2 } from '../oracle-verity-v2.js';

const nowMs = 1795435200000;
const sha = char => char.repeat(64);
const make = (instrumentId = 'BTC-USD') => ({
  nowMs,
  observation: {
    instrumentId, assetClass: 'CRYPTO', instrumentType: 'SPOT_UNDERLYING',
    priceBasis: 'TRADE_LAST', provider: 'COINBASE_EXCHANGE', venue: 'COINBASE',
    sourceRights: 'REVIEWED_SCANNING_ALLOWED', sourceQuality: 'RECONCILED',
    sourceAtMs: nowMs - 2200, firstObservedAtMs: nowMs - 1800,
    receivedAtMs: nowMs - 1700, backfilled: false,
    receiptId: 'synthetic_observation_1', payloadSha256: sha('a'),
  },
  brokerQuote: {
    instrumentId, instrumentType: 'SPOT_UNDERLYING',
    broker: 'BROKER_TEST', brokerEntity: 'BROKER_EU',
    accountFingerprint: 'fingerprint_123456', accountEnvironment: 'REAL_READ_ONLY',
    jurisdiction: 'EU', quoteCurrency: 'USD', quoteBasis: 'BROKER_BID_ASK',
    quoteType: 'INDICATIVE_TOP_OF_BOOK', accountQuoteStatus: 'ACCOUNT_VERIFIED',
    rightsStatus: 'REVIEWED_INTERNAL_RESEARCH_ALLOWED', tradable: true,
    sourceAtMs: nowMs - 1100, receivedAtMs: nowMs - 1000,
    bid: '100.00000000', ask: '100.00000000',
    receiptId: 'synthetic_quote_1', payloadSha256: sha('b'),
  },
  feeProfile: {
    instrumentId, instrumentType: 'SPOT_UNDERLYING',
    broker: 'BROKER_TEST', brokerEntity: 'BROKER_EU',
    accountFingerprint: 'fingerprint_123456', accountEnvironment: 'REAL_READ_ONLY',
    jurisdiction: 'EU', quoteCurrency: 'USD',
    status: 'ACCOUNT_VERIFIED', source: 'ACCOUNT_API_VERIFIED',
    feeBasis: 'BUY_ADDED_TO_CASH_SELL_DEDUCTED_FROM_PROCEEDS',
    verifiedAtMs: nowMs - 10000, effectiveFromMs: nowMs - 50000,
    buyFeeBps: 100, sellFeeBps: 100,
    minNotionalUsd: '10.00', maxNotionalUsd: '1000.00',
    feeRule: 'PERCENT_ONLY_NO_MINIMUM', quantityStepBase: '0.00000001',
    receiptId: 'synthetic_fee_1', payloadSha256: sha('c'),
  },
});
const evaluate = change => {
  const input = make();
  change(input);
  return evaluateVerityV2(input);
};
const has = (r, reason) => {
  assert.equal(r.status, 'ABSTAIN');
  assert.ok(r.reasons.includes(reason), JSON.stringify(r.reasons));
};

test('1% each side yields 203 whole bps, minimum future bid and no signal', () => {
  const r = evaluateVerityV2(make());
  assert.equal(r.requiredBidRiseBpsCeil, 203);
  assert.equal(r.minimumFutureBidUsd, '102.02020203');
  assert.equal(r.status, 'COST_HURDLE_MEASURED_SIZE_UNVERIFIED');
  assert.equal(r.spreadAlreadyIncludedInBidAsk, true);
  assert.equal(r.brokerOrdersAllowed, false);
  assert.equal(r.predictedReturn, null);
});
test('observed bid/ask spread is not charged a second time', () => {
  const r = evaluate(x => {
    x.brokerQuote.bid = '99.00'; x.brokerQuote.ask = '101.00';
    x.feeProfile.buyFeeBps = 0; x.feeProfile.sellFeeBps = 0;
  });
  assert.equal(r.minimumFutureBidUsd, '101.00000000');
  assert.equal(r.requiredBidRiseBpsCeil, 203);
  assert.equal(r.observedSpreadBpsCeil, 200);
});
test('asymmetric fees are handled with correct sale proceeds basis', () => {
  const r = evaluate(x => { x.feeProfile.buyFeeBps = 0; });
  assert.equal(r.minimumFutureBidUsd, '101.01010102');
  assert.equal(r.requiredBidRiseBpsCeil, 102);
});
test('raising fees cannot reduce the cost hurdle', () => {
  const baseline = evaluateVerityV2(make()).requiredBidRiseBpsCeil;
  for (const side of ['buyFeeBps', 'sellFeeBps']) {
    for (const rate of [101, 200, 400, 1000]) {
      const r = evaluate(x => { x.feeProfile[side] = rate; });
      assert.ok(r.requiredBidRiseBpsCeil >= baseline, side + ':' + rate);
    }
  }
});
test('raising modeled slippage cannot improve the hurdle', () => {
  const baseline = evaluateVerityV2(make()).requiredBidRiseBpsCeil;
  for (const side of ['buySlippageBps', 'sellSlippageBps']) {
    for (const rate of [1, 20, 100, 500]) {
      const r = evaluateVerityV2({ ...make(), policy: { [side]: rate } });
      assert.ok(r.requiredBidRiseBpsCeil >= baseline);
    }
  }
});
test('source time beats a fresh local receipt for quote freshness', () => {
  has(evaluate(x => {
    x.brokerQuote.sourceAtMs = nowMs - 30000;
    x.brokerQuote.receivedAtMs = nowMs - 1;
  }), 'STALE_BROKER_SOURCE_QUOTE');
});
test('fresh but noncontemporaneous observation and quote abstain', () => {
  has(evaluate(x => {
    x.observation.firstObservedAtMs = nowMs - 10000;
    x.observation.receivedAtMs = nowMs - 9900;
  }), 'OBSERVATION_QUOTE_NOT_CONTEMPORANEOUS');
});
test('account fingerprint cannot be silently substituted', () => {
  has(evaluate(x => { x.feeProfile.accountFingerprint = 'different_123456'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('broker entity and jurisdiction must match the fee evidence', () => {
  has(evaluate(x => { x.feeProfile.brokerEntity = 'OTHER_ENTITY'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
  has(evaluate(x => { x.feeProfile.jurisdiction = 'US'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('crypto CFD cannot pass as underlying spot', () => {
  has(evaluate(x => { x.brokerQuote.instrumentType = 'CFD'; }),
    'BROKER_QUOTE_IDENTITY_OR_BASIS_UNVERIFIED');
});
test('Coinbase trade-last is never broker executable bid/ask', () => {
  has(evaluate(x => { x.brokerQuote.quoteBasis = 'TRADE_LAST'; }),
    'BROKER_QUOTE_IDENTITY_OR_BASIS_UNVERIFIED');
});
test('published generic fee cannot be relabeled account-specific', () => {
  has(evaluate(x => { x.feeProfile.source = 'OFFICIAL_PUBLISHED_FALLBACK'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('unsupported fee basis abstains instead of guessing', () => {
  has(evaluate(x => { x.feeProfile.feeBasis = 'FEE_DEDUCTED_FROM_BASE_QUANTITY'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('quote rights and observation rights are separately enforced', () => {
  has(evaluate(x => { x.brokerQuote.rightsStatus = 'UNKNOWN'; }),
    'BROKER_QUOTE_RIGHTS_BLOCKED');
  has(evaluate(x => { x.observation.sourceRights = 'FOUNDER_ASSERTED'; }),
    'OBSERVATION_RIGHTS_BLOCKED');
});
test('unreconciled and backfilled observations cannot pass', () => {
  has(evaluate(x => { x.observation.sourceQuality = 'GAP_OPEN'; }),
    'OBSERVATION_NOT_RECONCILED');
  has(evaluate(x => { x.observation.backfilled = true; }),
    'BACKFILLED_NOT_LIVE');
});
test('visible quote size insufficient for the requested budget abstains', () => {
  has(evaluate(x => {
    x.brokerQuote.askSizeBase = '0.01';
    x.brokerQuote.bidSizeBase = '0.01';
  }), 'INSUFFICIENT_VISIBLE_QUOTE_SIZE');
});
test('observed top-of-book size is not a guaranteed future fill', () => {
  const r = evaluate(x => {
    x.brokerQuote.askSizeBase = '2.00';
    x.brokerQuote.bidSizeBase = '2.00';
  });
  assert.equal(r.status, 'COST_HURDLE_MEASURED_TOP_OF_BOOK_SIZE_OBSERVED');
  assert.equal(r.sizeEvidence, 'CURRENT_TOP_OF_BOOK_SIZE_OBSERVED');
  assert.equal(r.futureFillGuaranteed, false);
});
test('missing one or both size fields stays visibly unverified', () => {
  const a = evaluateVerityV2(make());
  const b = evaluate(x => { x.brokerQuote.askSizeBase = '2.00'; });
  assert.equal(a.status, 'COST_HURDLE_MEASURED_SIZE_UNVERIFIED');
  assert.equal(b.status, 'COST_HURDLE_MEASURED_SIZE_UNVERIFIED');
});
test('invalid quote decimals, NaN, overprecision and crossed market abstain', () => {
  for (const value of ['NaN', '1e2', '100.000000001', '0', '-1']) {
    has(evaluate(x => { x.brokerQuote.bid = value; }),
      'INVALID_QUOTE_OR_ORDER_LIMIT_DECIMAL');
  }
  has(evaluate(x => { x.brokerQuote.bid = '101.00'; }),
    'CROSSED_BROKER_MARKET');
});
test('invalid visible size never becomes evidence', () => {
  has(evaluate(x => {
    x.brokerQuote.askSizeBase = 'NaN'; x.brokerQuote.bidSizeBase = '2';
  }), 'INVALID_VISIBLE_QUOTE_SIZE');
});
test('founder $100 cap cannot be bypassed with a large requested budget', () => {
  has(evaluateVerityV2({ ...make(), policy: { notionalUsd: '100.01' } }),
    'EXCEEDS_100_USD_POSITION_CAP');
});
test('broker min/max notional constraints are enforced', () => {
  has(evaluate(x => { x.feeProfile.minNotionalUsd = '101'; }),
    'NOTIONAL_OUTSIDE_VERIFIED_BROKER_LIMITS');
});
test('stale, future-effective and expired fees abstain', () => {
  has(evaluate(x => { x.feeProfile.verifiedAtMs = nowMs - 90000000; }),
    'STALE_ACCOUNT_FEE_PROFILE');
  has(evaluate(x => { x.feeProfile.effectiveFromMs = nowMs + 1000; }),
    'INVALID_OR_EXPIRED_FEE_CLOCKS');
  has(evaluate(x => { x.feeProfile.effectiveToMs = nowMs - 1; }),
    'INVALID_OR_EXPIRED_FEE_CLOCKS');
});
test('receipt provenance is required for all three inputs', () => {
  has(evaluate(x => { x.brokerQuote.payloadSha256 = 'not_a_hash'; }),
    'BROKER_QUOTE_IDENTITY_OR_BASIS_UNVERIFIED');
  has(evaluate(x => { x.observation.receiptId = null; }),
    'INVALID_OBSERVATION_IDENTITY_OR_PROVENANCE');
  has(evaluate(x => { x.feeProfile.receiptId = null; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('secret-bearing fields fail closed and never appear in output', () => {
  const r = evaluate(x => { x.brokerQuote.apiKey = 'SUPER_SECRET_VALUE'; });
  has(r, 'SENSITIVE_CREDENTIAL_FIELD_IN_INPUT');
  assert.ok(!JSON.stringify(r).includes('SUPER_SECRET_VALUE'));
});
test('quote timestamp in future and inverted clocks abstain', () => {
  has(evaluate(x => { x.brokerQuote.receivedAtMs = nowMs + 1; }),
    'INVALID_BROKER_QUOTE_CLOCKS');
  has(evaluate(x => { x.observation.sourceAtMs = nowMs - 1; }),
    'INVALID_OBSERVATION_CLOCKS');
});
test('cost above the declared budget is still measured, never called profit', () => {
  const r = evaluate(x => { x.feeProfile.buyFeeBps = 300; });
  assert.equal(r.status, 'COST_EXCEEDS_POLICY_BUDGET');
  assert.ok(r.requiredBidRiseBpsCeil > 350);
  assert.equal(r.predictedReturn, null);
});
test('digest is deterministic and does not claim authentication', () => {
  const a = evaluateVerityV2(make());
  const b = evaluateVerityV2(make());
  assert.equal(a.calculationDigestSha256, b.calculationDigestSha256);
  assert.equal(a.digestProvesAuthenticity, false);
  assert.equal(a.calculationDigestSha256.length, 64);
});
test('batch ignores record-provided clock/policy and sorts by cost', () => {
  const a = make('BTC-USD');
  const b = make('ETH-USD'); b.feeProfile.buyFeeBps = 50; b.feeProfile.sellFeeBps = 50;
  const c = make('SOL-USD'); c.brokerQuote = null;
  const records = [a, b, c].map(({ observation, brokerQuote, feeProfile }) =>
    ({ nowMs: nowMs + 90000000, policy: { notionalUsd: '500' },
      observation, brokerQuote, feeProfile }));
  const r = scanVerityV2({ nowMs, records });
  assert.deepEqual(r.records.map(x => x.instrumentId), ['ETH-USD', 'BTC-USD', 'SOL-USD']);
  assert.equal(r.tradingAuthority, 'NONE');
  assert.equal(r.liveBrokerConnected, false);
});
test('unknown policy keys and unreasonable time settings throw', () => {
  assert.throws(() => evaluateVerityV2({ ...make(), policy: { tradeNow: true } }),
    /INVALID_POLICY_KEYS/);
  assert.throws(() => evaluateVerityV2({ ...make(), policy: { maxQuoteAgeMs: 999999999 } }),
    /INVALID_POLICY_VALUES/);
});
test('missing quote or fees abstain', () => {
  has(evaluate(x => { x.brokerQuote = null; }), 'MISSING_BROKER_QUOTE');
  has(evaluate(x => { x.feeProfile = null; }), 'MISSING_ACCOUNT_FEE_PROFILE');
});

test('unverified fee minimums cannot be silently omitted', () => {
  has(evaluate(x => { x.feeProfile.feeRule = 'MINIMUM_FEE_APPLIES'; }),
    'FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
});
test('quantity step is enforced and cannot invent precision', () => {
  has(evaluate(x => { x.feeProfile.quantityStepBase = '1.00'; }),
    'NOTIONAL_BELOW_BROKER_QUANTITY_STEP');
  has(evaluate(x => { x.feeProfile.quantityStepBase = 'not-a-decimal'; }),
    'INVALID_BROKER_QUANTITY_STEP');
});
test('unverified quantity step cannot turn displayed depth into fillability proof', () => {
  const r = evaluate(x => {
    delete x.feeProfile.quantityStepBase;
    x.brokerQuote.askSizeBase = '2'; x.brokerQuote.bidSizeBase = '2';
  });
  assert.equal(r.status, 'COST_HURDLE_MEASURED_SIZE_UNVERIFIED');
});
test('policy can tighten but not loosen quote freshness or cost budgets', () => {
  assert.throws(() => evaluateVerityV2({ ...make(), policy: { maxQuoteAgeMs: 5001 } }),
    /INVALID_POLICY_VALUES/);
  assert.throws(() => evaluateVerityV2({ ...make(), policy: { maxRoundTripCostBps: 351 } }),
    /INVALID_POLICY_VALUES/);
  const r = evaluateVerityV2({ ...make(), policy: { maxQuoteAgeMs: 1500 } });
  assert.notEqual(r.status, 'ABSTAIN');
});
test('fee minimum notional is checked again after fee-aware quantity rounding', () => {
  has(evaluate(x => { x.feeProfile.minNotionalUsd = '100.00'; }),
    'ROUNDED_QUANTITY_BELOW_MINIMUM_NOTIONAL');
});

test('oversized decimal input is bounded before BigInt parsing', () => {
  has(evaluate(x => { x.brokerQuote.ask = '9'.repeat(100000); }),
    'INVALID_QUOTE_OR_ORDER_LIMIT_DECIMAL');
});
