/**
 * ORACLE VERITY /1 — deterministic spot-crypto execution-cost truth gate.
 * Single responsibility: decide whether the all-in spot round-trip friction
 * is measurable and within a predeclared research budget.
 *
 * NOT a price-move detector, strategy, forecast, paper broker or order router.
 * No imports from unrelated experimental crypto scanning projects.
 * Synthetic fixtures are software checks, never market-performance evidence.
 */
const DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/;
const BPS = 10000n;
const BLOCKED = 'BLOCKED';
const MEASURED = 'RESEARCH_ONLY_COST_MEASURED';

function scaled(value) {
  if (typeof value !== 'string' || !DECIMAL.test(value)) throw new Error('INVALID_DECIMAL');
  const [whole, fraction = ''] = value.split('.');
  const n = BigInt(whole) * 100000000n + BigInt(fraction.padEnd(8, '0') || '0');
  if (n <= 0n) throw new Error('NON_POSITIVE_AMOUNT');
  return n;
}
function ceilDiv(a, b) {
  if (a < 0n || b <= 0n) throw new Error('INVALID_RATIO');
  return (a + b - 1n) / b;
}
function integerBps(n) {
  return Number.isInteger(n) && n >= 0 && n <= 5000;
}
function validTime(ms, now) {
  return Number.isSafeInteger(ms) && ms > 0 && ms <= now;
}
function uniqueReasons(values) {
  return [...new Set(values)];
}
function blocked(instrument, reasons, evidence = {}) {
  return {
    schema: 'OracleVeritySpot/1',
    instrument: typeof instrument === 'string' ? instrument : 'UNKNOWN',
    status: BLOCKED,
    reasons: uniqueReasons(reasons),
    executionAuthority: 'NONE',
    brokerOrdersAllowed: false,
    forwardReturnEstimate: 'NOT_ESTIMATED',
    observedMoveIsTradableReturn: false,
    ...evidence,
  };
}

/**
 * The adapter must establish source identity, quote authenticity and
 * account-specific fee provenance independently. This pure function cannot
 * verify that a caller's assertions came from a real broker.
 */
export function evaluateSpotCostWindow({
  nowMs, observation, brokerQuote, feeProfile, policy = {},
}) {
  if (!Number.isSafeInteger(nowMs) || nowMs <= 0) throw new Error('INVALID_AS_OF');
  const limits = {
    maxObservationAgeMs: 120000,
    maxQuoteAgeMs: 5000,
    maxFeeAgeMs: 86400000,
    maxRoundTripCostBps: 350,
    notionalUsd: '100.00',
    ...policy,
  };
  if (![limits.maxObservationAgeMs, limits.maxQuoteAgeMs, limits.maxFeeAgeMs,
    limits.maxRoundTripCostBps].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw new Error('INVALID_POLICY');
  }
  const instrument = observation?.instrument;
  const reasons = [];
  let notional;
  try {
    notional = scaled(limits.notionalUsd);
    if (notional > scaled('100.00')) reasons.push('EXCEEDS_FOUNDERS_100_USD_CAP');
  } catch {
    reasons.push('INVALID_NOTIONAL_POLICY');
  }
  if (!observation || observation.assetClass !== 'CRYPTO' ||
      typeof instrument !== 'string' || !/^[A-Z0-9]+-USD$/.test(instrument) ||
      !observation.provider || !observation.venue ||
      observation.priceBasis !== 'TRADE_LAST') reasons.push('INVALID_SPOT_OBSERVATION');
  if (observation?.sourceRights !== 'REVIEWED_SCANNING_ALLOWED') reasons.push('SOURCE_RIGHTS_NOT_REVIEWED');
  if (observation?.sourceQuality !== 'RECONCILED') reasons.push('OBSERVATION_NOT_RECONCILED');
  if (observation?.backfilled === true) reasons.push('BACKFILLED_NOT_LIVE');
  if (!validTime(observation?.sourceAtMs, nowMs) ||
      !validTime(observation?.firstObservedAtMs, nowMs) ||
      !validTime(observation?.receivedAtMs, nowMs) ||
      observation.sourceAtMs > observation.firstObservedAtMs ||
      observation.firstObservedAtMs > observation.receivedAtMs) {
    reasons.push('INVALID_OBSERVATION_CLOCKS');
  } else if (nowMs - observation.sourceAtMs > limits.maxObservationAgeMs) {
    reasons.push('STALE_OBSERVATION_SOURCE_TIME');
  }
  if (observation?.observedMoveBps != null &&
      (!Number.isSafeInteger(observation.observedMoveBps) ||
       Math.abs(observation.observedMoveBps) > 1000000)) reasons.push('INVALID_OBSERVED_MOVE');

  if (!brokerQuote) reasons.push('MISSING_EXECUTABLE_BROKER_QUOTE');
  else {
    if (brokerQuote.instrument !== instrument ||
        brokerQuote.quoteCurrency !== 'USD' ||
        brokerQuote.quoteBasis !== 'EXECUTABLE_BID_ASK' ||
        !brokerQuote.broker) reasons.push('BROKER_QUOTE_IDENTITY_OR_BASIS_MISMATCH');
    if (brokerQuote.tradable !== true) reasons.push('BROKER_NOT_TRADABLE');
    if (brokerQuote.accountQuoteStatus !== 'ACCOUNT_VERIFIED') reasons.push('BROKER_QUOTE_NOT_ACCOUNT_VERIFIED');
    if (!validTime(brokerQuote.sourceAtMs, nowMs) ||
        !validTime(brokerQuote.receivedAtMs, nowMs) ||
        brokerQuote.sourceAtMs > brokerQuote.receivedAtMs) {
      reasons.push('INVALID_BROKER_QUOTE_CLOCKS');
    } else if (nowMs - brokerQuote.sourceAtMs > limits.maxQuoteAgeMs) {
      reasons.push('STALE_BROKER_SOURCE_QUOTE');
    }
  }
  if (!feeProfile) reasons.push('MISSING_ACCOUNT_FEE_PROFILE');
  else {
    if (feeProfile.instrument !== instrument ||
        feeProfile.broker !== brokerQuote?.broker ||
        feeProfile.currency !== 'USD') reasons.push('FEE_PROFILE_IDENTITY_MISMATCH');
    if (feeProfile.status !== 'ACCOUNT_VERIFIED') reasons.push('FEE_PROFILE_NOT_ACCOUNT_VERIFIED');
    if (!validTime(feeProfile.verifiedAtMs, nowMs)) reasons.push('INVALID_FEE_CLOCK');
    else if (nowMs - feeProfile.verifiedAtMs > limits.maxFeeAgeMs) reasons.push('STALE_FEE_PROFILE');
    if (!['buyFeeBps','sellFeeBps','buySlippageBps','sellSlippageBps']
      .every(k => integerBps(feeProfile[k]))) reasons.push('INVALID_COST_PARAMETERS');
  }
  if (reasons.length) return blocked(instrument, reasons);

  let bid, ask, minNotional, maxNotional;
  try {
    bid = scaled(brokerQuote.bid);
    ask = scaled(brokerQuote.ask);
    minNotional = scaled(feeProfile.minNotionalUsd);
    maxNotional = scaled(feeProfile.maxNotionalUsd);
  } catch {
    return blocked(instrument, ['INVALID_FIXED_POINT_QUOTE_OR_LIMIT']);
  }
  if (bid > ask) return blocked(instrument, ['CROSSED_BROKER_QUOTE']);
  if (minNotional > maxNotional || notional < minNotional || notional > maxNotional) {
    return blocked(instrument, ['NOTIONAL_OUTSIDE_VERIFIED_BROKER_LIMITS']);
  }

  // Exact rational cost screen using eight-decimal quote inputs and integer bps.
  // At unchanged bid, sale proceeds are less than all-in ask purchase cost.
  // This computes the required future bid increase, not a forecast or fill.
  const buyCost = ask *
    (BPS + BigInt(feeProfile.buyFeeBps)) *
    (BPS + BigInt(feeProfile.buySlippageBps));
  const sellProceeds = bid *
    (BPS - BigInt(feeProfile.sellFeeBps)) *
    (BPS - BigInt(feeProfile.sellSlippageBps));
  if (sellProceeds <= 0n || buyCost < sellProceeds) {
    return blocked(instrument, ['INVALID_COST_GEOMETRY']);
  }
  const breakEven = ceilDiv((buyCost - sellProceeds) * BPS, sellProceeds);
  const spread = ceilDiv((ask - bid) * 20000n, ask + bid);
  if (breakEven > BigInt(Number.MAX_SAFE_INTEGER)) {
    return blocked(instrument, ['COST_OVERFLOW']);
  }
  const evidence = {
    broker: brokerQuote.broker,
    quoteBasis: brokerQuote.quoteBasis,
    quoteSourceAtMs: brokerQuote.sourceAtMs,
    observationProvider: observation.provider,
    observationVenue: observation.venue,
    observationSourceAtMs: observation.sourceAtMs,
    observedMoveBps: observation.observedMoveBps ?? null,
    observedMoveIsTradableReturn: false,
    quoteSpreadBpsCeil: Number(spread),
    roundTripBreakEvenBpsCeil: Number(breakEven),
    notionalUsd: limits.notionalUsd,
    feeProfileVerifiedAtMs: feeProfile.verifiedAtMs,
    sourceReceiptId: observation.receiptId ?? null,
    brokerQuoteReceiptId: brokerQuote.receiptId ?? null,
    quoteAndFeeAuthenticity: 'ADAPTER_ASSERTED_NOT_CRYPTOGRAPHICALLY_VERIFIED',
    executionAuthority: 'NONE',
    brokerOrdersAllowed: false,
    forwardReturnEstimate: 'NOT_ESTIMATED',
  };
  if (breakEven > BigInt(limits.maxRoundTripCostBps)) {
    return blocked(instrument, ['COST_ABOVE_PREDECLARED_BUDGET'], evidence);
  }
  return {
    schema: 'OracleVeritySpot/1',
    instrument,
    status: MEASURED,
    reasons: ['COST_MEASURED_NOT_A_PROFITABLE_SIGNAL'],
    ...evidence,
  };
}

/** Deterministic, bounded display ranking by measurability then friction.
 * It never ranks by observed historical price gain or projected profitability.
 */
export function scanSpotCostWindows({ nowMs, records, policy = {} }) {
  if (!Array.isArray(records) || records.length > 100) throw new Error('INVALID_RECORD_BATCH');
  const results = records.map(record => evaluateSpotCostWindow({...record, nowMs, policy}));
  results.sort((a,b) =>
    Number(a.status !== MEASURED) - Number(b.status !== MEASURED) ||
    (a.roundTripBreakEvenBpsCeil ?? Infinity) - (b.roundTripBreakEvenBpsCeil ?? Infinity) ||
    a.instrument.localeCompare(b.instrument));
  return {
    schema: 'OracleVerityRadar/1',
    asOfMs: nowMs,
    records: results,
    liveFeedConnected: false,
    forwardProfitEvidence: 'NONE',
    tradingAuthority: 'NONE',
  };
}
