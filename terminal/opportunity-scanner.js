/**
 * MARKETSCAN-01 — causal, read-only observational market-move detector.
 * No broker, network, forecasting, backtesting, profitability claims or orders.
 *
 * Inputs are pre-authorized, source-labeled COMPLETED provider candles only.
 * Extrema in the latest closed bar are intentionally excluded as anchors:
 * a high/low and close in the same OHLC bar have unknown intrabar ordering.
 */
export function scanClosedMoves({
  provider,
  instrument,
  assetClass,
  priceBasis,
  timeframeSeconds,
  asOfMs,
  candles,
  thresholdPct = 2,
  lookbackBars = 72,
  maxAgeBars = 2,
}) {
  const fail = code => { throw new Error(code); };
  if (![provider, instrument, assetClass, priceBasis].every(x => typeof x === 'string' && x.trim())) fail('REJECTED_MISSING_LINEAGE');
  if (!['CRYPTO', 'EQUITY', 'INDEX', 'ETF'].includes(assetClass)) fail('REJECTED_ASSET_CLASS');
  if (!Number.isInteger(timeframeSeconds) || timeframeSeconds < 60 || !Number.isSafeInteger(asOfMs)) fail('REJECTED_TIMEFRAME_OR_ASOF');
  if (!Number.isFinite(thresholdPct) || thresholdPct <= 0 || !Number.isInteger(lookbackBars) || lookbackBars < 2 || lookbackBars > 10000) fail('REJECTED_SCANNER_PARAMETERS');
  if (!Number.isFinite(maxAgeBars) || maxAgeBars <= 0) fail('REJECTED_SCANNER_PARAMETERS');
  if (!Array.isArray(candles) || candles.length < 2) fail('BLOCKED_INSUFFICIENT_CLOSED_BARS');

  const duration = timeframeSeconds * 1000;
  let prior = null;
  let sessionGaps = 0;
  for (const c of candles) {
    if (!Number.isSafeInteger(c.t) || !Number.isSafeInteger(c.received_ms) ||
        !Number.isSafeInteger(c.first_observed_ms) || c.t % duration !== 0 ||
        c.finalized !== true || c.received_ms < c.t + duration ||
        c.first_observed_ms > c.received_ms || c.received_ms > asOfMs ||
        c.provider !== provider || c.instrument !== instrument || c.priceBasis !== priceBasis) {
      fail('REJECTED_UNVERIFIED_OR_UNCLOSED_SOURCE');
    }
    if (![c.o,c.h,c.l,c.c].every(x => Number.isFinite(x) && x > 0) ||
        c.l > Math.min(c.o,c.c) || c.h < Math.max(c.o,c.c) || c.h < c.l) fail('REJECTED_OHLC');
    if (c.v != null && (!Number.isFinite(c.v) || c.v < 0)) fail('REJECTED_VOLUME');
    if (prior) {
      const delta = c.t - prior.t;
      if (delta <= 0) fail('REJECTED_DUPLICATE_OR_REORDERED_CANDLE');
      if (delta !== duration) {
        if (assetClass === 'CRYPTO' || c.sessionBoundary !== true ||
            !c.sessionId || !prior.sessionId || c.sessionId === prior.sessionId ||
            delta % duration !== 0) fail('REJECTED_GAP_OR_MIXED_SESSION');
        sessionGaps += 1;
      }
    }
    prior = c;
  }
  const current = candles.at(-1);
  const common = {
    schema: 'GenesisMarketScan/1',
    provider, instrument, assetClass, priceBasis, timeframeSeconds,
    sourceEndMs: current.t + duration,
    firstObservedMs: current.first_observed_ms,
    receivedMs: current.received_ms,
    asOfMs,
    sourceStatus: current.received_ms < asOfMs - maxAgeBars * duration ? 'STALE' : 'CURRENT',
    sessionGaps,
    quoteCosts: 'NOT_VERIFIED',
    tradingIntent: 'NONE',
    executionAvailable: false,
    prospectiveReturn: 'NOT_ESTIMATED',
    watchlistResearchOnly: true,
  };
  if (common.sourceStatus === 'STALE') return { ...common, candidates: [] };

  // Anchor low/high can only have happened in a prior completed candle.
  const prefix = candles.slice(Math.max(0, candles.length - lookbackBars - 1), -1);
  if (prefix.length < 1) return { ...common, candidates: [] };
  let trough = prefix[0], peak = prefix[0];
  for (const c of prefix) {
    if (c.l < trough.l) trough = c;
    if (c.h > peak.h) peak = c;
  }
  const pct = (start, end) => 100 * (end / start - 1);
  const momentumAnchor = candles[Math.max(0, candles.length - 4)];
  const momentum3BarsPct = pct(momentumAnchor.c, current.c);
  const candidates = [];
  const upPct = pct(trough.l, current.c);
  if (upPct >= thresholdPct) candidates.push({
    eventId: [provider, instrument, timeframeSeconds, 'UP_OBSERVED', trough.t].join('/'),
    classification: 'UPWARD_DISPLACEMENT_OBSERVED',
    direction: 'UP',
    anchorTimeMs: trough.t,
    anchorPrice: trough.l,
    latestClose: current.c,
    observedPriceMovePct: upPct,
    barsAfterAnchor: Math.round((current.t - trough.t) / duration),
    momentum3BarsPct,
    screenMoveIsTradableReturn: false,
    firstEligibleObservationMs: current.received_ms,
    mode: 'OBSERVATION_ONLY_NO_SIGNAL',
  });
  const downPct = 100 * (1 - current.c / peak.h);
  if (downPct >= thresholdPct) candidates.push({
    eventId: [provider, instrument, timeframeSeconds, 'DOWN_OBSERVED', peak.t].join('/'),
    classification: 'DOWNWARD_DISPLACEMENT_OBSERVED',
    direction: 'DOWN',
    anchorTimeMs: peak.t,
    anchorPrice: peak.h,
    latestClose: current.c,
    observedPriceMovePct: downPct,
    barsAfterAnchor: Math.round((current.t - peak.t) / duration),
    momentum3BarsPct,
    screenMoveIsTradableReturn: false,
    firstEligibleObservationMs: current.received_ms,
    mode: 'OBSERVATION_ONLY_NO_SIGNAL',
  });
  return { ...common, candidates };
}

/**
 * Persistent caller-supplied dedupe state. A scanner event is sent only once.
 * Reprocessing a same move does not produce repeated alerts.
 * It is NOT a trading strategy and never evaluates future outcomes.
 */
export function collectFirstObservations(previousRegistry, scans) {
  if (previousRegistry == null || typeof previousRegistry !== 'object' || Array.isArray(previousRegistry)) throw new Error('REJECTED_ALERT_REGISTRY');
  if (!Array.isArray(scans)) throw new Error('REJECTED_SCANS');
  const registry = { ...previousRegistry }, newObservations = [];
  for (const scan of scans) {
    if (scan?.sourceStatus !== 'CURRENT' || !Array.isArray(scan.candidates)) continue;
    for (const c of scan.candidates) {
      if (!Object.hasOwn(registry, c.eventId)) {
        registry[c.eventId] = { firstSeenMs: c.firstEligibleObservationMs, initialObservedMovePct: c.observedPriceMovePct };
        newObservations.push(c);
      }
    }
  }
  return { schema: 'GenesisMarketScanAlerts/1', registry, newObservations };
}
