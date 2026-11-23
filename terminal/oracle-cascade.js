/**
 * ORACLE CASCADE-01 — deterministic OFFLINE research slice for perpetual-futures
 * leverage crowding. No network, broker, forecasts, model calls, or live feed.
 *
 * Contract: trusted server adapter supplies aligned, point-in-time snapshots.
 * This file does NOT verify the adapter, provider entitlements, or feed completeness.
 * Open interest is BOTH sides, not a count of longs or a liquidation map.
 */
export const CASCADE_VERSION = 'oracle-cascade-01.0';
const SCALE = 100000000n;
const MAX_SAMPLES = 512;
const MIN_SAMPLES = 26;
const MAX_GAP_MS = 15 * 60 * 1000;
const MAX_LATEST_AGE_MS = 120000;
const MAX_FIELD_AGE = Object.freeze({
  mark: 10000, index: 10000, openInterest: 120000, funding: 600000
});
const BPS_PRECISION = 1000000n;

function atoms(value, allowSigned = false) {
  const pattern = allowSigned
    ? /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/
    : /^(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/;
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error('REJECTED_DECIMAL_FORMAT');
  }
  const negative = value.startsWith('-');
  const raw = negative ? value.slice(1) : value;
  const [whole, fractional = ''] = raw.split('.');
  const result = BigInt(whole) * SCALE + BigInt(fractional.padEnd(8, '0'));
  return negative ? -result : result;
}

function toBps(rateAtoms) {
  const value = Number(rateAtoms) / 10000;
  if (!Number.isFinite(value)) throw new Error('REJECTED_FEATURE_OVERFLOW');
  return value;
}

function changeBps(now, before) {
  if (before <= 0n) throw new Error('REJECTED_ZERO_DENOMINATOR');
  const scaled = (now - before) * BPS_PRECISION / before;
  if (scaled > 100000000000n || scaled < -100000000000n) {
    throw new Error('REJECTED_FEATURE_OVERFLOW');
  }
  return Number(scaled) / 100;
}

// Strict empirical rank with midranks for ties: an unchanged flat series is
// ordinary (rank 0.5), not spuriously a 100th-percentile extreme.
function empiricalRank(previous, current) {
  const below = previous.filter(v => v < current).length;
  const tied = previous.filter(v => v === current).length;
  return (below + tied / 2) / previous.length;
}

function baseResult(input) {
  return {
    schema: 'oracle.cascade-observation.v1',
    version: CASCADE_VERSION,
    mode: 'SYNTHETIC_OR_OFFLINE_REPLAY_ONLY',
    instrument: input?.contract?.instrument ?? null,
    venue: input?.contract?.venue ?? null,
    classification: 'ABSTAIN',
    status: 'ABSTAIN',
    reason: null,
    pressureSide: 'NONE',
    expectedReturnPct: null,
    liquidationProbability: null,
    inferredLiquidationLevels: null,
    tradeSignal: null,
    tradingAuthorized: false,
    genesisEligible: false,
    evidenceQuality: 'TRUSTED_ADAPTER_ASSERTION_NOT_INDEPENDENTLY_VERIFIED'
  };
}

function abstain(base, reason, status = 'ABSTAIN') {
  return { ...base, status, reason, classification: 'ABSTAIN' };
}

function validContract(contract) {
  return contract && typeof contract.provider === 'string' &&
    contract.provider.length > 0 && typeof contract.venue === 'string' &&
    contract.venue.length > 0 && /^[A-Z0-9-]{3,32}$/.test(contract.instrument || '') &&
    contract.marketType === 'LINEAR_PERPETUAL' &&
    contract.marginAsset === 'USDT' && contract.quoteAsset === 'USDT' &&
    contract.oiUnit === 'BASE_ASSET' &&
    typeof contract.version === 'string' && contract.version.length > 0;
}

/**
 * All ranks use only observations available BEFORE the current receipt.
 * The fixed, provisional screening thresholds are hypotheses, not calibrated
 * probabilities. This returns attention observations, never BUY/SELL orders.
 */
export function analyzeCascade(input) {
  const base = baseResult(input);
  if (!input || !Number.isSafeInteger(input.asOfMs) || input.asOfMs < 0) {
    return abstain(base, 'INVALID_AS_OF');
  }
  if (!validContract(input.contract)) return abstain(base, 'UNSUPPORTED_CONTRACT_OR_UNITS');
  const rights = input.rights;
  if (!rights || rights.observation !== 'ALLOW' || rights.retention !== 'ALLOW' ||
      typeof rights.profileId !== 'string' || !rights.profileId.trim()) {
    return abstain(base, 'PURPOSE_SPECIFIC_RIGHTS_NOT_ESTABLISHED', 'BLOCKED_RIGHTS');
  }
  if (!Array.isArray(input.history) || input.history.length < MIN_SAMPLES) {
    return abstain(base, 'INSUFFICIENT_CAUSAL_BASELINE');
  }
  if (input.history.length > MAX_SAMPLES) return abstain(base, 'SAMPLE_BUDGET_EXCEEDED');

  const seen = new Set();
  const parsed = [];
  let previous = null;
  let fundingInterval = null;
  for (const sample of input.history) {
    if (!sample || typeof sample.receiptId !== 'string' || !sample.receiptId.trim() ||
        seen.has(sample.receiptId) || sample.contractVersion !== input.contract.version ||
        sample.sourceQuality !== 'RECONCILED_BY_ADAPTER' ||
        sample.rightsProfileId !== rights.profileId ||
        !Number.isSafeInteger(sample.receivedAtMs) || sample.receivedAtMs < 0 ||
        sample.receivedAtMs > input.asOfMs) {
      return abstain(base, 'INVALID_OR_UNTRUSTED_RECEIPT');
    }
    if (previous && (sample.receivedAtMs <= previous.receivedAtMs ||
        sample.receivedAtMs - previous.receivedAtMs > MAX_GAP_MS)) {
      return abstain(base, 'NONCAUSAL_OR_GAPPED_SAMPLING');
    }
    seen.add(sample.receiptId);
    const fields = ['openInterest', 'mark', 'index', 'funding'];
    const values = {};
    for (const key of fields) {
      const f = sample[key];
      if (!f || !Number.isSafeInteger(f.atMs) || f.atMs < 0 ||
          f.atMs > sample.receivedAtMs ||
          sample.receivedAtMs - f.atMs > MAX_FIELD_AGE[key]) {
        return abstain(base, 'MISSING_STALE_OR_FUTURE_' + key.toUpperCase());
      }
      try { values[key] = atoms(f.value, key === 'funding'); }
      catch { return abstain(base, 'INVALID_' + key.toUpperCase() + '_DECIMAL'); }
      if (key !== 'funding' && values[key] <= 0n) {
        return abstain(base, 'NONPOSITIVE_' + key.toUpperCase());
      }
      if (previous && key === 'openInterest' &&
          f.atMs <= previous.openInterest.atMs) {
        return abstain(base, 'REUSED_OR_REORDERED_OI_TIMESTAMP');
      }
    }
    if (Math.abs(sample.mark.atMs - sample.index.atMs) > 5000) {
      return abstain(base, 'MARK_INDEX_ASOF_MISMATCH');
    }
    if (sample.funding.kind !== 'INDICATIVE' ||
        !Number.isInteger(sample.funding.intervalHours) ||
        sample.funding.intervalHours < 1 || sample.funding.intervalHours > 24) {
      return abstain(base, 'UNCOMPARABLE_FUNDING_CONTRACT');
    }
    if (fundingInterval !== null && sample.funding.intervalHours !== fundingInterval) {
      return abstain(base, 'FUNDING_INTERVAL_CHANGED');
    }
    fundingInterval = sample.funding.intervalHours;
    if (values.funding > SCALE || values.funding < -SCALE) {
      return abstain(base, 'INVALID_FUNDING_RATE_RANGE');
    }
    parsed.push({
      receiptId: sample.receiptId,
      receivedAtMs: sample.receivedAtMs,
      oi: values.openInterest,
      fundingBps: toBps(values.funding),
      premiumBps: changeBps(values.mark, values.index)
    });
    previous = sample;
  }

  const latest = parsed.at(-1);
  if (input.asOfMs - latest.receivedAtMs > MAX_LATEST_AGE_MS) {
    return abstain(base, 'LATEST_RECEIPT_STALE');
  }
  const oiChanges = parsed.slice(1).map((s, i) => changeBps(s.oi, parsed[i].oi));
  const oiGrowthBps = oiChanges.at(-1);
  const fundingBps = latest.fundingBps;
  const premiumBps = latest.premiumBps;
  const pressureSide = fundingBps > 0 && premiumBps > 0
    ? 'LONG_SIDE_PRESSURE'
    : fundingBps < 0 && premiumBps < 0 ? 'SHORT_SIDE_PRESSURE' : 'MIXED';
  const sign = pressureSide === 'SHORT_SIDE_PRESSURE' ? -1 : 1;
  const oiGrowthRank = empiricalRank(oiChanges.slice(0, -1), oiGrowthBps);
  const fundingRank = empiricalRank(parsed.slice(0, -1).map(s => sign * s.fundingBps),
                                    sign * fundingBps);
  const premiumRank = empiricalRank(parsed.slice(0, -1).map(s => sign * s.premiumBps),
                                    sign * premiumBps);
  const isWatch = pressureSide !== 'MIXED' &&
    oiGrowthBps >= 50 && Math.abs(fundingBps) >= 0.5 &&
    Math.abs(premiumBps) >= 1 &&
    oiGrowthRank >= 0.95 && fundingRank >= 0.90 && premiumRank >= 0.80;

  return {
    ...base,
    status: 'OBSERVATION_ONLY',
    classification: isWatch ? 'LEVERAGE_CROWDING_WATCH' : 'NO_UNUSUAL_LEVERAGE_PRESSURE',
    reason: null,
    pressureSide,
    firstDetectedAtMs: latest.receivedAtMs,
    asOfMs: input.asOfMs,
    metrics: {
      oiChangeBps: oiGrowthBps,
      indicativeFundingBpsPerInterval: fundingBps,
      fundingIntervalHours: fundingInterval,
      markIndexPremiumBps: premiumBps,
      oiGrowthEmpiricalRank: oiGrowthRank,
      fundingEmpiricalRank: fundingRank,
      premiumEmpiricalRank: premiumRank,
      baselineSamples: parsed.length - 1
    },
    evidence: {
      firstReceiptId: parsed[0].receiptId,
      previousReceiptId: parsed.at(-2).receiptId,
      latestReceiptId: latest.receiptId,
      allReceiptIds: parsed.map(s => s.receiptId),
      rightsProfileId: rights.profileId,
      contractVersion: input.contract.version
    },
    interpretation: isWatch
      ? 'Unusual co-occurrence of rising both-sided open interest, indicative funding and mark-index premium; NOT proven leverage concentration or future liquidation.'
      : 'No jointly extreme leverage-pressure pattern under this frozen synthetic rule.',
    genesisStatus: 'DISABLED_PENDING_PURPOSE_SPECIFIC_DATA_RIGHTS_AND_INTEGRATION'
  };
}
