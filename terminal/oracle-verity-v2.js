/**
 * ORACLE VERITY /2 — deterministic, read-only spot execution-cost evidence gate.
 * No network, credentials, orders, forecasting, signal generation or other projects.
 * An adapter's "verified" flags are assertions, NOT independent authentication.
 * Synthetic tests do not prove live execution or profitability.
 */
import { createHash } from 'node:crypto';

const SCALE = 100000000n;
const BPS = 10000n;
const DECIMAL = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,8})?$/;
const HEX64 = /^[0-9a-f]{64}$/i;
const VERSION = 'OracleVeritySpot/2';
const DEFAULT_POLICY = Object.freeze({
  notionalUsd: '100.00',
  maxObservationAgeMs: 120000,
  maxQuoteAgeMs: 5000,
  maxFeeAgeMs: 86400000,
  maxObservationQuoteSkewMs: 3000,
  maxRoundTripCostBps: 350,
  buySlippageBps: 0,
  sellSlippageBps: 0,
});
const TIME_KEYS = ['maxObservationAgeMs', 'maxQuoteAgeMs', 'maxFeeAgeMs', 'maxObservationQuoteSkewMs'];
const POLICY_KEYS = new Set(Object.keys(DEFAULT_POLICY));
const IDENTITIES = ['broker', 'brokerEntity', 'accountFingerprint', 'accountEnvironment',
  'jurisdiction', 'instrumentId', 'instrumentType', 'quoteCurrency'];
const SENSITIVE_KEY = /^(?:api.?key|user.?key|authorization|access.?token|refresh.?token|password|secret|private.?key)$/i;

function parseAtoms(value, allowZero = false) {
  if (typeof value !== 'string' || value.length > 32 || !DECIMAL.test(value)) throw Error('INVALID_DECIMAL');
  const [whole, frac = ''] = value.split('.');
  const n = BigInt(whole) * SCALE + BigInt(frac.padEnd(8, '0') || '0');
  if (!allowZero && n === 0n) throw Error('ZERO_AMOUNT');
  return n;
}
function formatAtoms(value) {
  return (value / SCALE).toString() + '.' + (value % SCALE).toString().padStart(8, '0');
}
function ceilDiv(a, b) {
  if (a < 0n || b <= 0n) throw Error('INVALID_DIVISION');
  return (a + b - 1n) / b;
}
function validTime(value, nowMs) {
  return Number.isSafeInteger(value) && value > 0 && value <= nowMs;
}
function textId(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 128 &&
    /^[A-Za-z0-9_.:/-]+$/.test(value);
}
function hasSensitiveKeys(value, seen = new WeakSet(), depth = 0) {
  if (!value || typeof value !== 'object' || depth > 4) return false;
  if (seen.has(value)) return false;
  seen.add(value);
  return Object.entries(value).some(([key, val]) =>
    SENSITIVE_KEY.test(key) || hasSensitiveKeys(val, seen, depth + 1));
}
function safeBps(value, max = 5000) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}
function abstain(instrumentId, reasons) {
  return {
    schema: VERSION,
    instrumentId: typeof instrumentId === 'string' ? instrumentId : 'UNKNOWN',
    status: 'ABSTAIN',
    reasons: [...new Set(reasons)],
    executionAuthority: 'NONE',
    brokerOrdersAllowed: false,
    futureFillGuaranteed: false,
    predictedReturn: null,
    evidenceClass: 'UNVERIFIED_ADAPTER_ASSERTIONS',
  };
}
function validReceipt(record) {
  return textId(record?.receiptId) && HEX64.test(record?.payloadSha256 ?? '');
}
function sameIdentity(a, b) {
  return IDENTITIES.every(key => textId(a?.[key]) && a[key] === b?.[key]);
}
function policyFrom(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !POLICY_KEYS.has(key))) throw Error('INVALID_POLICY_KEYS');
  const p = { ...DEFAULT_POLICY, ...input };
  if (!TIME_KEYS.every(key => Number.isSafeInteger(p[key]) && p[key] > 0 && p[key] <= DEFAULT_POLICY[key]) ||
      !safeBps(p.maxRoundTripCostBps, DEFAULT_POLICY.maxRoundTripCostBps) ||
      !safeBps(p.buySlippageBps, 1000) || !safeBps(p.sellSlippageBps, 1000)) {
    throw Error('INVALID_POLICY_VALUES');
  }
  parseAtoms(p.notionalUsd);
  return p;
}

/**
 * The only approved calculation mode is actual broker BID/ASK (spread included),
 * cash-added buy fee, proceeds-deducted sell fee, and explicit MODELED slippage.
 * This never asserts that a future exit quote or fill is known.
 */
export function evaluateVerityV2({ nowMs, observation, brokerQuote, feeProfile, policy = {} }) {
  if (!Number.isSafeInteger(nowMs) || nowMs <= 0) throw Error('INVALID_AS_OF');
  const p = policyFrom(policy);
  const instrumentId = observation?.instrumentId;
  const reasons = [];

  if (hasSensitiveKeys({ observation, brokerQuote, feeProfile, policy })) {
    reasons.push('SENSITIVE_CREDENTIAL_FIELD_IN_INPUT');
  }
  let budget;
  try {
    budget = parseAtoms(p.notionalUsd);
    if (budget > parseAtoms('100.00')) reasons.push('EXCEEDS_100_USD_POSITION_CAP');
  } catch {
    reasons.push('INVALID_NOTIONAL');
  }

  if (!observation || !/^(BTC|ETH|SOL)-USD$/.test(instrumentId ?? '') ||
      observation.assetClass !== 'CRYPTO' || observation.instrumentType !== 'SPOT_UNDERLYING' ||
      observation.priceBasis !== 'TRADE_LAST' ||
      !textId(observation.provider) || !textId(observation.venue) || !validReceipt(observation)) {
    reasons.push('INVALID_OBSERVATION_IDENTITY_OR_PROVENANCE');
  }
  if (observation?.sourceRights !== 'REVIEWED_SCANNING_ALLOWED') reasons.push('OBSERVATION_RIGHTS_BLOCKED');
  if (observation?.sourceQuality !== 'RECONCILED') reasons.push('OBSERVATION_NOT_RECONCILED');
  if (observation?.backfilled === true) reasons.push('BACKFILLED_NOT_LIVE');
  if (!validTime(observation?.sourceAtMs, nowMs) ||
      !validTime(observation?.firstObservedAtMs, nowMs) ||
      !validTime(observation?.receivedAtMs, nowMs) ||
      observation.sourceAtMs > observation.firstObservedAtMs ||
      observation.firstObservedAtMs > observation.receivedAtMs) {
    reasons.push('INVALID_OBSERVATION_CLOCKS');
  } else if (nowMs - observation.sourceAtMs > p.maxObservationAgeMs ||
             nowMs - observation.firstObservedAtMs > p.maxObservationAgeMs) {
    reasons.push('STALE_OBSERVATION');
  }

  if (!brokerQuote) {
    reasons.push('MISSING_BROKER_QUOTE');
  } else {
    if (!validReceipt(brokerQuote) || !textId(brokerQuote.broker) ||
        !textId(brokerQuote.brokerEntity) || !textId(brokerQuote.jurisdiction) ||
        !/^[A-Za-z0-9_-]{8,128}$/.test(brokerQuote.accountFingerprint ?? '') ||
        !['REAL_READ_ONLY', 'DEMO_READ_ONLY'].includes(brokerQuote.accountEnvironment) ||
        brokerQuote.instrumentId !== instrumentId ||
        brokerQuote.instrumentType !== 'SPOT_UNDERLYING' ||
        brokerQuote.quoteCurrency !== 'USD' ||
        brokerQuote.quoteBasis !== 'BROKER_BID_ASK' ||
        brokerQuote.quoteType !== 'INDICATIVE_TOP_OF_BOOK' ||
        brokerQuote.accountQuoteStatus !== 'ACCOUNT_VERIFIED' ||
        brokerQuote.tradable !== true) reasons.push('BROKER_QUOTE_IDENTITY_OR_BASIS_UNVERIFIED');
    if (brokerQuote.rightsStatus !== 'REVIEWED_INTERNAL_RESEARCH_ALLOWED') reasons.push('BROKER_QUOTE_RIGHTS_BLOCKED');
    if (!validTime(brokerQuote.sourceAtMs, nowMs) ||
        !validTime(brokerQuote.receivedAtMs, nowMs) ||
        brokerQuote.sourceAtMs > brokerQuote.receivedAtMs) {
      reasons.push('INVALID_BROKER_QUOTE_CLOCKS');
    } else if (nowMs - brokerQuote.sourceAtMs > p.maxQuoteAgeMs) {
      reasons.push('STALE_BROKER_SOURCE_QUOTE');
    }
    // Compare two scanner-local timestamps, not uncalibrated provider clocks.
    if (validTime(brokerQuote.receivedAtMs, nowMs) &&
        validTime(observation?.firstObservedAtMs, nowMs) &&
        Math.abs(brokerQuote.receivedAtMs - observation.firstObservedAtMs) >
          p.maxObservationQuoteSkewMs) reasons.push('OBSERVATION_QUOTE_NOT_CONTEMPORANEOUS');
  }

  if (!feeProfile) {
    reasons.push('MISSING_ACCOUNT_FEE_PROFILE');
  } else {
    if (!sameIdentity(brokerQuote, feeProfile) || !validReceipt(feeProfile) ||
        feeProfile.status !== 'ACCOUNT_VERIFIED' ||
        !['ACCOUNT_API_VERIFIED', 'ACCOUNT_UI_ATTESTED'].includes(feeProfile.source) ||
        feeProfile.feeBasis !== 'BUY_ADDED_TO_CASH_SELL_DEDUCTED_FROM_PROCEEDS' ||
        feeProfile.feeRule !== 'PERCENT_ONLY_NO_MINIMUM') {
      reasons.push('FEE_IDENTITY_SOURCE_OR_BASIS_UNVERIFIED');
    }
    if (!validTime(feeProfile.verifiedAtMs, nowMs) ||
        !validTime(feeProfile.effectiveFromMs, nowMs) ||
        (feeProfile.effectiveToMs != null &&
          (!Number.isSafeInteger(feeProfile.effectiveToMs) ||
           feeProfile.effectiveToMs < nowMs)) ||
        feeProfile.effectiveFromMs > nowMs) reasons.push('INVALID_OR_EXPIRED_FEE_CLOCKS');
    else if (nowMs - feeProfile.verifiedAtMs > p.maxFeeAgeMs) reasons.push('STALE_ACCOUNT_FEE_PROFILE');
    if (!safeBps(feeProfile.buyFeeBps) || !safeBps(feeProfile.sellFeeBps)) {
      reasons.push('INVALID_ACCOUNT_FEE_RATES');
    }
  }
  if (reasons.length) return abstain(instrumentId, reasons);

  let bid, ask, minNotional, maxNotional;
  try {
    bid = parseAtoms(brokerQuote.bid);
    ask = parseAtoms(brokerQuote.ask);
    minNotional = parseAtoms(feeProfile.minNotionalUsd);
    maxNotional = parseAtoms(feeProfile.maxNotionalUsd);
  } catch {
    return abstain(instrumentId, ['INVALID_QUOTE_OR_ORDER_LIMIT_DECIMAL']);
  }
  if (bid > ask) return abstain(instrumentId, ['CROSSED_BROKER_MARKET']);
  if (minNotional > maxNotional || budget < minNotional || budget > maxNotional) {
    return abstain(instrumentId, ['NOTIONAL_OUTSIDE_VERIFIED_BROKER_LIMITS']);
  }

  const fb = BigInt(feeProfile.buyFeeBps);
  const fs = BigInt(feeProfile.sellFeeBps);
  const sb = BigInt(p.buySlippageBps);
  const ss = BigInt(p.sellSlippageBps);
  // Bid/ask already include the spread. Do NOT add another half-spread charge.
  const buyFactor = (BPS + fb) * (BPS + sb);
  const sellFactor = (BPS - fs) * (BPS - ss);
  const minimumFutureBid = ceilDiv(ask * buyFactor, sellFactor);
  const hurdleBps = minimumFutureBid <= bid ? 0n :
    ceilDiv((minimumFutureBid - bid) * BPS, bid);
  const spreadBps = ceilDiv((ask - bid) * 20000n, ask + bid);
  if (hurdleBps > BigInt(Number.MAX_SAFE_INTEGER)) {
    return abstain(instrumentId, ['COST_CALCULATION_OVERFLOW']);
  }
  const rawQuantityAtoms = budget * SCALE * BPS * BPS / (ask * buyFactor);
  if (rawQuantityAtoms === 0n) return abstain(instrumentId, ['NOTIONAL_BELOW_QUANTITY_PRECISION']);
  let quantityAtoms = rawQuantityAtoms;
  let stepVerified = false;
  if (feeProfile.quantityStepBase != null) {
    let step;
    try { step = parseAtoms(feeProfile.quantityStepBase); }
    catch { return abstain(instrumentId, ['INVALID_BROKER_QUANTITY_STEP']); }
    quantityAtoms = rawQuantityAtoms / step * step;
    if (quantityAtoms === 0n) return abstain(instrumentId, ['NOTIONAL_BELOW_BROKER_QUANTITY_STEP']);
    stepVerified = true;
  }
  const grossNotionalAtoms = ceilDiv(quantityAtoms * ask, SCALE);
  if (grossNotionalAtoms < minNotional) {
    return abstain(instrumentId, ['ROUNDED_QUANTITY_BELOW_MINIMUM_NOTIONAL']);
  }

  let sizeEvidence = 'UNKNOWN_SIZE_FEASIBILITY';
  if (brokerQuote.askSizeBase != null || brokerQuote.bidSizeBase != null) {
    if (brokerQuote.askSizeBase == null || brokerQuote.bidSizeBase == null || !stepVerified) {
      sizeEvidence = 'UNKNOWN_SIZE_FEASIBILITY';
    } else {
      let askSize, bidSize;
      try {
        askSize = parseAtoms(brokerQuote.askSizeBase);
        bidSize = parseAtoms(brokerQuote.bidSizeBase);
      } catch {
        return abstain(instrumentId, ['INVALID_VISIBLE_QUOTE_SIZE']);
      }
      if (askSize < quantityAtoms || bidSize < quantityAtoms) {
        return abstain(instrumentId, ['INSUFFICIENT_VISIBLE_QUOTE_SIZE']);
      }
      sizeEvidence = 'CURRENT_TOP_OF_BOOK_SIZE_OBSERVED';
    }
  }

  const canonical = {
    version: VERSION, instrumentId, nowMs,
    observationReceiptId: observation.receiptId,
    quoteReceiptId: brokerQuote.receiptId,
    feeReceiptId: feeProfile.receiptId,
    observationPayloadSha256: observation.payloadSha256,
    quotePayloadSha256: brokerQuote.payloadSha256,
    feePayloadSha256: feeProfile.payloadSha256,
    observationFirstObservedAtMs: observation.firstObservedAtMs,
    quoteSourceAtMs: brokerQuote.sourceAtMs,
    quoteReceivedAtMs: brokerQuote.receivedAtMs,
    feeVerifiedAtMs: feeProfile.verifiedAtMs,
    broker: brokerQuote.broker, brokerEntity: brokerQuote.brokerEntity,
    accountFingerprint: brokerQuote.accountFingerprint,
    accountEnvironment: brokerQuote.accountEnvironment,
    jurisdiction: brokerQuote.jurisdiction,
    bid: brokerQuote.bid, ask: brokerQuote.ask,
    buyFeeBps: feeProfile.buyFeeBps, sellFeeBps: feeProfile.sellFeeBps,
    feeBasis: feeProfile.feeBasis, feeRule: feeProfile.feeRule,
    feeSource: feeProfile.source, quantityStepBase: feeProfile.quantityStepBase ?? null,
    policy: p,
    requestedNotionalUsd: p.notionalUsd,
    sizeEvidence,
    estimatedBaseQuantity: formatAtoms(quantityAtoms),
    minimumFutureBidUsd: formatAtoms(minimumFutureBid),
    requiredBidRiseBpsCeil: Number(hurdleBps),
    observedSpreadBpsCeil: Number(spreadBps),
  };
  const digest = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  const aboveBudget = hurdleBps > BigInt(p.maxRoundTripCostBps);
  return {
    schema: VERSION,
    instrumentId,
    status: aboveBudget ? 'COST_EXCEEDS_POLICY_BUDGET' :
      sizeEvidence === 'UNKNOWN_SIZE_FEASIBILITY' ?
        'COST_HURDLE_MEASURED_SIZE_UNVERIFIED' :
        'COST_HURDLE_MEASURED_TOP_OF_BOOK_SIZE_OBSERVED',
    reasons: [
      ...(aboveBudget ? ['BREAK_EVEN_ABOVE_PREDECLARED_BUDGET'] : []),
      ...(sizeEvidence === 'UNKNOWN_SIZE_FEASIBILITY' ? ['NO_VERIFIED_QUOTE_SIZE'] : []),
      'COST_HURDLE_NOT_A_TRADE_SIGNAL',
    ],
    ...canonical,
    calculationDigestSha256: digest,
    digestProvesAuthenticity: false,
    evidenceClass: 'ADAPTER_ASSERTED_NOT_INDEPENDENTLY_AUTHENTICATED',
    spreadAlreadyIncludedInBidAsk: true,
    slippageIsModeledNotObserved: true,
    futureExitBidKnown: false,
    futureFillGuaranteed: false,
    predictedReturn: null,
    brokerOrdersAllowed: false,
    executionAuthority: 'NONE',
  };
}

/** Caller-controlled timestamps cannot override the evaluation clock. */
export function scanVerityV2({ nowMs, records, policy = {} }) {
  if (!Array.isArray(records) || records.length > 100) throw Error('INVALID_RECORD_BATCH');
  const results = records.map(record => evaluateVerityV2({
    observation: record?.observation, brokerQuote: record?.brokerQuote,
    feeProfile: record?.feeProfile, nowMs, policy,
  }));
  results.sort((a, b) => {
    const aMeasured = a.status !== 'ABSTAIN';
    const bMeasured = b.status !== 'ABSTAIN';
    return Number(bMeasured) - Number(aMeasured) ||
      (a.requiredBidRiseBpsCeil ?? Infinity) - (b.requiredBidRiseBpsCeil ?? Infinity) ||
      a.instrumentId.localeCompare(b.instrumentId);
  });
  return {
    schema: 'OracleVerityRadar/2', asOfMs: nowMs, records: results,
    liveBrokerConnected: false, tradingAuthority: 'NONE',
    forwardProfitEvidence: 'NONE',
  };
}
