// S07 cross-asset attention leaderboard over closed Sentinel bars.
// Deterministic and causal: only bars closed at or before asOf are used. The score is an attention
// priority built from disclosed, versioned factors. It is never a win probability or a trade signal.

export const ATTENTION_MODEL = Object.freeze({
  version: 'sentinel-attention/1',
  frozenAt: '2026-11-24',
  timeframeSeconds: 60,
  lookbackBars: 30,          // long move window
  shortBars: 5,              // recent move window
  volatilityBars: 60,        // per-bar log-return volatility window
  atrBars: 14,               // Wilder ATR, matches the guide's ATR14 normalization
  swingWing: 2,              // fractal half-width; a swing is confirmed only after this many later closed bars
  minCoverage: 0.9,          // fraction of expected closed bars present and contiguous in the volatility window
  maxStaleBars: 3,           // last closed bar may end at most this many intervals before asOf
  urgentBudget: 2,           // urgent candidates per leaderboard; everything else stays on the observation list
  urgentMinScore: 0.5,
  attentionMinScore: 0.35,
  correlationLimit: 0.8,     // same-direction urgent candidates above this return correlation are deduplicated
  catalystWindowMs: 3_600_000,
  weights: Object.freeze({ move: 0.3, impulse: 0.15, structure: 0.15, volatility: 0.1, episode: 0.2, catalyst: 0.1 }),
  normalizers: Object.freeze({ move: 'tanh(|z_long| / 3)', impulse: 'tanh(|z_short| / 3)', structure: 'Kaufman efficiency ratio',
    volatility: 'tanh(max(0, ATR14 / mean true range(60) - 1))', episode: 'active=1, resolved within lookback=0.5, else 0',
    catalyst: 'linked official-source investigation within catalyst window=1, else 0' }),
  missingness: 'A missing or unknown factor contributes zero and is listed; ineligible instruments are never ranked above eligible ones.',
  tieBreak: ['score desc', '|z_long| desc', 'instrument asc'],
  feasibility: 'Broker spread is displayed as spread/ATR friction when an executable quote exists; it is not scored as profit.',
  semantics: 'ATTENTION_PRIORITY_NOT_PROBABILITY',
});

const isNum = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 6) => isNum(value) ? Number(value.toFixed(digits)) : null;

function closedBars(bars, asOfMs, seconds) {
  return bars.filter(bar => bar.interval_seconds === seconds && (bar.start_ts + seconds) * 1000 <= asOfMs &&
    [bar.open, bar.high, bar.low, bar.close].every(value => isNum(value) && value > 0) && bar.high >= bar.low)
    .sort((a, b) => a.start_ts - b.start_ts);
}

function wilderAtr(bars, period) {
  if (bars.length < period + 1) return null;
  const ranges = bars.slice(1).map((bar, index) => {
    const previous = bars[index].close;
    return Math.max(bar.high - bar.low, Math.abs(bar.high - previous), Math.abs(bar.low - previous));
  });
  let atr = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (const range of ranges.slice(period)) atr = (atr * (period - 1) + range) / period;
  return { atr, meanRange: ranges.reduce((sum, value) => sum + value, 0) / ranges.length };
}

function logReturns(bars) {
  return bars.slice(1).map((bar, index) => Math.log(bar.close / bars[index].close));
}

function stdev(values) {
  if (values.length < 2) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
}

export function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 10) return null;
  const x = a.slice(-n), y = b.slice(-n);
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i += 1) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

// Fractal swings: bar i is a swing low when its low is strictly below the `wing` lows on each side.
// The latest `wing` bars can only produce a TENTATIVE low, because the confirming bars have not closed.
export function swingPoints(bars, wing) {
  const confirmed = { low: null, high: null };
  for (let i = wing; i < bars.length - wing; i += 1) {
    const side = [...bars.slice(i - wing, i), ...bars.slice(i + 1, i + 1 + wing)];
    if (side.every(bar => bars[i].low < bar.low)) confirmed.low = { at: bars[i].start_ts, price: bars[i].low, state: 'CONFIRMED' };
    if (side.every(bar => bars[i].high > bar.high)) confirmed.high = { at: bars[i].start_ts, price: bars[i].high, state: 'CONFIRMED' };
  }
  const tentative = { low: null, high: null };
  for (let i = Math.max(wing, bars.length - wing); i < bars.length; i += 1) {
    const left = bars.slice(i - wing, i), right = bars.slice(i + 1);
    if (left.every(bar => bars[i].low < bar.low) && right.every(bar => bars[i].low < bar.low)) {
      tentative.low = { at: bars[i].start_ts, price: bars[i].low, state: 'TENTATIVE', confirmsAfterBars: wing - right.length };
    }
    if (left.every(bar => bars[i].high > bar.high) && right.every(bar => bars[i].high > bar.high)) {
      tentative.high = { at: bars[i].start_ts, price: bars[i].high, state: 'TENTATIVE', confirmsAfterBars: wing - right.length };
    }
  }
  return { confirmed, tentative };
}

function classifyPhase(zPrior, zShort, zLong, close, swings) {
  // An established move is judged on the window before the recent impulse, so a fresh impulse
  // cannot masquerade as a continuation of itself.
  if (Math.abs(zPrior) >= 2) {
    const direction = zPrior > 0 ? 'UP' : 'DOWN';
    const guard = direction === 'UP' ? swings.confirmed.low : swings.confirmed.high;
    const broken = guard && (direction === 'UP' ? close < guard.price : close > guard.price);
    if (broken) return { phase: 'POTENTIAL_REVERSAL', direction: direction === 'UP' ? 'DOWN' : 'UP',
      evidence: `close ${direction === 'UP' ? 'below' : 'above'} the last confirmed swing ${direction === 'UP' ? 'low' : 'high'} of the prior ${direction.toLowerCase()} move` };
    if (Math.sign(zShort) === -Math.sign(zPrior) && Math.abs(zShort) >= 1) return { phase: 'PULLBACK', direction,
      evidence: `counter-move z=${round(zShort, 2)} inside a ${direction.toLowerCase()} move, confirmed swing intact` };
    return { phase: 'CONTINUATION', direction, evidence: `established ${direction.toLowerCase()} move z=${round(zPrior, 2)}, recent z=${round(zShort, 2)}` };
  }
  if (Math.abs(zShort) >= 2) return { phase: 'INITIAL_MOMENTUM', direction: zShort > 0 ? 'UP' : 'DOWN',
    evidence: `fresh impulse z=${round(zShort, 2)} without an established prior move (z=${round(zPrior, 2)})` };
  if (Math.abs(zLong) >= 2) return { phase: 'CONTINUATION', direction: zLong > 0 ? 'UP' : 'DOWN', evidence: `gradual move z=${round(zLong, 2)}` };
  return { phase: 'QUIET', direction: 'NONE', evidence: 'no volatility-normalized move beyond 2 standard deviations' };
}

export function assessInstrument(input, asOfMs, model = ATTENTION_MODEL) {
  const seconds = model.timeframeSeconds;
  const bars = closedBars(input.bars ?? [], asOfMs, seconds).slice(-(model.volatilityBars + 1));
  const reasons = [], missing = [];
  const base = { instrument: input.instrument, basis: input.basis ?? null, timeframeSeconds: seconds };
  if (input.sourceStale) reasons.push('SOURCE_STALE');
  if (input.rightsAllowed === false) reasons.push('RIGHTS_NOT_ALLOWED');
  // Equities rank only inside the verified regular session (S07: session behaviour only with a verified basis).
  if (input.sessionState !== undefined && input.sessionState !== 'REGULAR') reasons.push('OUTSIDE_REGULAR_SESSION');
  const last = bars.at(-1);
  if (!last) return { ...base, eligible: false, reasons: [...reasons, 'NO_CLOSED_BARS'], missing: ['bars'] };
  const lastCloseMs = (last.start_ts + seconds) * 1000;
  if (asOfMs - lastCloseMs > model.maxStaleBars * seconds * 1000) reasons.push('STALE_BARS');
  const expected = model.volatilityBars + 1;
  const spanStart = last.start_ts - model.volatilityBars * seconds;
  const present = bars.filter(bar => bar.start_ts >= spanStart);
  const contiguous = present.filter(bar => bar.quality !== 'PROVISIONAL_ID_GAP' && !String(bar.quality ?? '').includes('COVERAGE_GAP')).length;
  const coverage = contiguous / expected;
  if (coverage < model.minCoverage) reasons.push('INSUFFICIENT_COVERAGE');
  const window = present;
  const returns = logReturns(window);
  const sigma = stdev(returns);
  const atr = wilderAtr(window, model.atrBars);
  if (!sigma || sigma <= 0) { reasons.push('ZERO_OR_UNKNOWN_VOLATILITY'); missing.push('volatility'); }
  if (!atr) missing.push('atr14');
  const at = offset => window.at(-1 - offset);
  const zMove = bars => {
    const start = at(bars);
    return start && sigma > 0 ? Math.log(last.close / start.close) / (sigma * Math.sqrt(bars)) : null;
  };
  const zLong = zMove(model.lookbackBars), zShort = zMove(model.shortBars);
  const priorStart = at(model.lookbackBars), priorEnd = at(model.shortBars);
  const zPrior = priorStart && priorEnd && sigma > 0
    ? Math.log(priorEnd.close / priorStart.close) / (sigma * Math.sqrt(model.lookbackBars - model.shortBars)) : null;
  if (zLong === null) missing.push('z_long');
  if (zShort === null) missing.push('z_short');
  const longWindow = window.slice(-(model.lookbackBars + 1));
  const path = longWindow.slice(1).reduce((sum, bar, index) => sum + Math.abs(bar.close - longWindow[index].close), 0);
  const efficiency = path > 0 ? Math.abs(last.close - longWindow[0].close) / path : 0;
  const swings = swingPoints(window.slice(-(model.lookbackBars + 1)), model.swingWing);
  const phase = zLong === null || zShort === null || zPrior === null ? { phase: 'UNASSESSED', direction: 'NONE', evidence: 'insufficient warmup' }
    : classifyPhase(zPrior, zShort, zLong, last.close, swings);
  const lookbackStartMs = (last.start_ts - model.lookbackBars * seconds) * 1000;
  const episodes = (input.episodes ?? []).filter(item => Date.parse(item.recorded_at ?? item.observed_at) <= asOfMs);
  const active = episodes.find(item => item.status === 'active');
  const recent = episodes.find(item => Date.parse(item.observed_at) >= lookbackStartMs);
  const catalysts = (input.catalysts ?? []).filter(item => Date.parse(item.at) <= asOfMs && asOfMs - Date.parse(item.at) <= model.catalystWindowMs);
  const factors = {
    move: zLong === null ? 0 : Math.tanh(Math.abs(zLong) / 3),
    impulse: zShort === null ? 0 : Math.tanh(Math.abs(zShort) / 3),
    structure: efficiency,
    volatility: atr && atr.meanRange > 0 ? Math.tanh(Math.max(0, atr.atr / atr.meanRange - 1)) : 0,
    episode: active ? 1 : recent ? 0.5 : 0,
    catalyst: catalysts.length ? 1 : 0,
  };
  if (!catalysts.length) missing.push('catalyst (none linked; attribution abstains)');
  const contributions = Object.fromEntries(Object.entries(model.weights).map(([key, weight]) => [key, round(weight * factors[key])]));
  const score = Object.values(contributions).reduce((sum, value) => sum + value, 0);
  const quote = input.brokerQuote;
  const feasibility = quote && isNum(quote.bid) && isNum(quote.ask) && quote.ask >= quote.bid && quote.bid > 0 && !quote.stale
    ? { status: 'QUOTED', bid: quote.bid, ask: quote.ask, spreadPct: round((quote.ask - quote.bid) / quote.ask, 8),
        spreadInAtr: atr ? round((quote.ask - quote.bid) / atr.atr, 4) : null, basis: 'BROKER_BID_ASK' }
    : { status: quote?.stale ? 'STALE_QUOTE' : 'NO_EXECUTABLE_BROKER_QUOTE' };
  if (feasibility.status !== 'QUOTED') missing.push('broker feasibility');
  const eligible = reasons.length === 0;
  return {
    ...base, eligible, reasons, missing,
    asOf: new Date(asOfMs).toISOString(), lastClosedBarAt: new Date(lastCloseMs).toISOString(), close: last.close,
    coverage: round(coverage, 4), barsUsed: window.length,
    features: { zLong: round(zLong, 4), zShort: round(zShort, 4), zPrior: round(zPrior, 4), efficiency: round(efficiency, 4),
      sigmaPerBar: round(sigma, 8), atr14: round(atr?.atr, 8), atrPct: atr ? round(atr.atr / last.close, 8) : null,
      atrExpansion: atr && atr.meanRange > 0 ? round(atr.atr / atr.meanRange, 4) : null,
      movePct: zLong === null ? null : round(last.close / at(model.lookbackBars).close - 1, 6) },
    phase: phase.phase, direction: phase.direction, phaseEvidence: phase.evidence,
    swings, invalidation: phase.direction === 'UP' ? swings.confirmed.low : phase.direction === 'DOWN' ? swings.confirmed.high : null,
    episode: active ? { id: active.id, status: active.status, revision: active.revision } : recent ? { id: recent.id, status: recent.status, revision: recent.revision } : null,
    catalysts: catalysts.slice(0, 3),
    factors: Object.fromEntries(Object.entries(factors).map(([key, value]) => [key, round(value, 4)])),
    contributions, score: eligible ? round(score, 4) : null, feasibility,
    returns: eligible ? returns.slice(-model.lookbackBars) : [],
  };
}

export function rankAttention(inputs, asOfMs, model = ATTENTION_MODEL) {
  const assessed = inputs.map(input => assessInstrument(input, asOfMs, model));
  const eligible = assessed.filter(item => item.eligible).sort((a, b) => b.score - a.score ||
    Math.abs(b.features.zLong ?? 0) - Math.abs(a.features.zLong ?? 0) || a.instrument.localeCompare(b.instrument));
  const urgent = [], observation = [];
  for (const item of eligible) {
    const tier = item.phase !== 'QUIET' && item.phase !== 'UNASSESSED' && item.score >= model.attentionMinScore ? 'ATTENTION' : 'OBSERVE';
    item.tier = tier;
    item.suppressed = [];
    if (tier === 'ATTENTION' && item.score >= model.urgentMinScore) {
      const correlated = urgent.find(other => other.direction === item.direction &&
        (correlation(other.returns, item.returns) ?? 0) >= model.correlationLimit);
      if (correlated) item.suppressed.push(`CORRELATED_WITH ${correlated.instrument} (rho=${round(correlation(correlated.returns, item.returns), 3)})`);
      else if (urgent.length >= model.urgentBudget) item.suppressed.push('URGENT_BUDGET_EXHAUSTED');
      else { item.urgentCandidate = true; urgent.push(item); continue; }
    }
    item.urgentCandidate = false;
    observation.push(item);
  }
  const ranked = eligible.map(({ returns: _returns, ...item }, index) => ({ rank: index + 1, ...item }));
  const ineligible = assessed.filter(item => !item.eligible).map(({ returns: _returns, ...item }) => ({ ...item, tier: 'INELIGIBLE' }))
    .sort((a, b) => a.instrument.localeCompare(b.instrument));
  const qualified = ranked.filter(item => item.tier === 'ATTENTION');
  return {
    model: model.version, semantics: model.semantics, asOf: new Date(asOfMs).toISOString(),
    coverage: { requested: inputs.length, eligible: ranked.length, ineligible: ineligible.length,
      stale: ineligible.filter(item => item.reasons.some(reason => reason.startsWith('STALE') || reason === 'SOURCE_STALE')).length },
    qualified: qualified.length,
    message: qualified.length ? null : 'No qualified opportunities under the frozen attention model.',
    urgentCandidates: ranked.filter(item => item.urgentCandidate).map(item => item.instrument),
    ranked, ineligible,
  };
}
