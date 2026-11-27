// Guide Part VIII: asset-class and session tagging (VIII.1), the composite opportunity scoring matrix (VIII.2) and
// regime-adaptive signal routing (VIII.3), on the same closed bars as the detectors.
//
// - Routing annotates every detection (PRIORITIZED, NEUTRAL or SUPPRESSED, with the reason); it never deletes one, so
//   suppressed reasons stay inspectable (S07).
// - The 0-100 guide score is descriptive and uncalibrated: not a probability, a win rate or an expected return. It is
//   computed only for detections on the last closed bar, because levels and regimes are measured through that bar and
//   scoring an older detection with them would use hindsight. A component that cannot be measured is null and the score
//   reports the maximum that was available, rather than inventing the missing points.
import { atrSeries } from './market-structure.js';
import { bollingerSeries } from './pattern-structures.js';
import { trendState } from './market-intelligence.js';

export const REGIME_ROUTING = Object.freeze({
  version: 'genesis-regime-routing/1', atrPeriod: 14, volatilityLookback: 100, highVolatilityRatio: 2.0, crashBars: 5, crashAtr: 4,
  trendAdx: 25, rangeAdx: 20, squeezeLookback: 60, rangeBars: 20, boundaryAtr: 0.5, locationAtr: 1.0, rvolPeriod: 20,
  weights: { quality: 30, location: 25, volume: 20, regime: 15, timeframe: 10 },
});
const R = REGIME_ROUTING;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(6)) : null);
const clamp01 = value => Math.max(0, Math.min(1, value));

// VIII.1: gap-dependent rules only for instruments with a verified session basis; anything unverified fails closed.
const ETFS = new Set(['SPY', 'QQQ', 'IWM', 'DIA', 'VTI', 'VOO', 'GLD', 'SLV', 'TLT', 'XLK', 'XLF', 'XLE', 'SMH', 'ARKK']);
export function instrumentProfile(instrument, { provider } = {}) {
  const text = String(instrument ?? '');
  const simulated = text.endsWith('.SIM');
  const base = simulated ? text.slice(0, -4) : text;
  if (/^(BTC|ETH|SOL)-USD$/.test(base)) return { assetClass: 'CRYPTO', session: 'CONTINUOUS_24_7', gapRules: false, sessionBasis: 'VENUE_CONTINUOUS', verified: true, synthetic: simulated };
  if (base.endsWith('.IEX') || (simulated && provider !== 'COINBASE_EXCHANGE')) {
    const symbol = base.replace(/\.IEX$/, '');
    return { assetClass: ETFS.has(symbol) ? 'US_ETF' : 'US_EQUITY', session: 'NYSE_REGULAR_AND_EXTENDED', gapRules: true, sessionBasis: 'NYSE_CALENDAR_VERIFIED', verified: true, synthetic: simulated };
  }
  return { assetClass: 'UNKNOWN', session: 'UNVERIFIED', gapRules: false, sessionBasis: 'UNVERIFIED', verified: false, synthetic: simulated,
    note: 'No verified session basis: gap and opening-range rules stay off.' };
}

// VIII.3 regimes: BULL_TREND, BEAR_TREND, CONSOLIDATION, HIGH_VOLATILITY, CRASH, TRANSITION, UNMEASURED.
export function classifyRegime(bars, trend) {
  const n = bars?.length ?? 0;
  const atr = atrSeries(bars ?? [], R.atrPeriod);
  const last = atr[n - 1];
  if (!finite(last) || !trend || trend.status !== 'OK') return { regime: 'UNMEASURED', reason: 'needs ATR14 and the trend state warm-up' };
  const history = atr.slice(Math.max(0, n - R.volatilityLookback), n - 1).filter(finite).sort((a, b) => a - b);
  const median = history.length ? history[Math.floor(history.length / 2)] : null;
  const ratio = median ? last / median : null;
  const drop = n > R.crashBars ? (bars[n - 1 - R.crashBars].close - bars[n - 1].close) / last : 0;
  const widths = bollingerSeries(bars.map(bar => bar.close)).map(band => band?.width).filter(finite);
  const recent = widths.slice(-R.squeezeLookback);
  const squeeze = recent.length >= 20 && widths.at(-1) <= Math.min(...recent);
  const measures = { atr: round(last), atrToMedian: round(ratio), adx: trend.adx, plusDI: trend.plusDI, minusDI: trend.minusDI, squeeze, dropAtr: round(drop) };
  if (drop >= R.crashAtr) return { regime: 'CRASH', reason: `fell ${round(drop)} ATR over ${R.crashBars} bars`, measures };
  if (finite(ratio) && ratio >= R.highVolatilityRatio) return { regime: 'HIGH_VOLATILITY', reason: `ATR14 is ${round(ratio)}x its ${R.volatilityLookback}-bar median`, measures };
  if (finite(trend.adx) && trend.adx >= R.trendAdx && trend.direction !== 'MIXED') {
    return { regime: trend.direction === 'UP' ? 'BULL_TREND' : 'BEAR_TREND', reason: `ADX ${trend.adx} with EMA20/50 ${trend.direction}`, measures };
  }
  if (squeeze || (finite(trend.adx) && trend.adx < R.rangeAdx)) return { regime: 'CONSOLIDATION', reason: squeeze ? 'Bollinger width at its 60-bar low' : `ADX ${trend.adx} below ${R.rangeAdx}`, measures };
  return { regime: 'TRANSITION', reason: 'no regime rule applies', measures };
}

// Pattern kinds for routing (guide examples; anything not listed is read as a reversal pattern).
const CONTINUATION = new Set(['CDLRISEFALL3METHODS', 'CDLMATHOLD', 'CDLSEPARATINGLINES', 'CDLTASUKIGAP', 'CDLXSIDEGAP3METHODS', 'CDLGAPSIDESIDEWHITE',
  'CDLINNECK', 'CDLONNECK', 'CDLTHRUSTING', 'BULLISH_IN_NECK', 'BULLISH_ON_NECK', 'BULLISH_THRUSTING', 'FLAG_PENNANT', 'CUP_AND_HANDLE', 'RUNAWAY_GAP',
  'BREAKAWAY_GAP', 'OPENING_RANGE_BREAKOUT', 'GAPPING_PLAY', 'THREE_GAP_DOWNSIDE', 'SLOW_UPTREND', 'SLOW_DOWNTREND', 'ASCENDING_TRIANGLE', 'DESCENDING_TRIANGLE',
  'PNF_BREAKOUT', 'CDL3WHITESOLDIERS', 'CDL3BLACKCROWS']);
const VOLATILITY = new Set(['SQUEEZE_ALERT', 'DARVAS_BOX', 'BB_SQUEEZE_EXPANSION', 'CDLHARAMI', 'CDLHARAMICROSS', 'INSIDE_BAR', 'NR4', 'NR7', 'SYMMETRICAL_TRIANGLE',
  'RANGE_BAR_ACCELERATION']);
const NEUTRAL = new Set(['CDLDOJI', 'CDLSPINNINGTOP', 'CDLLONGLEGGEDDOJI', 'CDLHIGHWAVE', 'GUIDE_DOJI', 'GUIDE_VOLUME_CONFIRMATION']);
const PINS = new Set(['GUIDE_HAMMER_PIN', 'CDLHAMMER', 'CDLINVERTEDHAMMER', 'CDLSHOOTINGSTAR', 'CDLHANGINGMAN', 'CDLTAKURI', 'VWAP_PIN_REJECTION', 'MORNING_PIN_BAR']);
export const patternKind = key => (CONTINUATION.has(key) ? 'CONTINUATION' : VOLATILITY.has(key) ? 'VOLATILITY' : NEUTRAL.has(key) ? 'NEUTRAL' : 'REVERSAL');

export function routeDetection(detection, regime, bars) {
  const kind = patternKind(detection.key);
  const side = detection.direction === 'BULLISH' ? 1 : detection.direction === 'BEARISH' ? -1 : 0;
  const bar = bars.find(b => b.start_ts === detection.time);
  const body = bar ? Math.abs(bar.close - bar.open) : null;
  const wick = bar ? Math.max(bar.high - Math.max(bar.open, bar.close), Math.min(bar.open, bar.close) - bar.low) : null;
  const r = regime.regime;
  if (r === 'UNMEASURED' || r === 'TRANSITION') return { route: 'NEUTRAL', kind, reason: `regime ${r.toLowerCase()}` };
  const trend = r === 'BULL_TREND' ? 1 : r === 'BEAR_TREND' || r === 'CRASH' ? -1 : 0;
  // High volatility and crashes: pins need a 3x wick, and every pattern waits for next-candle confirmation.
  if ((r === 'HIGH_VOLATILITY' || r === 'CRASH') && PINS.has(detection.key) && finite(body) && wick < 3 * Math.max(body, 1e-12)) {
    return { route: 'SUPPRESSED', kind, reason: 'high volatility: pin wick under 3x the body', confirmation: 'NEXT_CANDLE_REQUIRED' };
  }
  const confirmation = r === 'HIGH_VOLATILITY' || r === 'CRASH' ? 'NEXT_CANDLE_REQUIRED' : undefined;
  if (trend && side) {
    if (side === trend) return { route: 'PRIORITIZED', kind, reason: kind === 'REVERSAL' ? 'pullback pattern in the trend direction' : 'continuation with the trend', ...(confirmation ? { confirmation } : {}) };
    return { route: 'SUPPRESSED', kind, reason: 'counter-trend in a trending regime', ...(confirmation ? { confirmation } : {}) };
  }
  if (r === 'CONSOLIDATION') {
    if (kind === 'VOLATILITY') return { route: 'PRIORITIZED', kind, reason: 'volatility-expansion setup in compression' };
    if (PINS.has(detection.key) && bar) {
      const index = bars.indexOf(bar), window = bars.slice(Math.max(0, index - R.rangeBars), index);
      const atr = regime.measures?.atr;
      if (window.length && finite(atr)) {
        const high = Math.max(...window.map(b => b.high)), low = Math.min(...window.map(b => b.low));
        if ((side === 1 && bar.low - low <= R.boundaryAtr * atr) || (side === -1 && high - bar.high <= R.boundaryAtr * atr)) {
          return { route: 'PRIORITIZED', kind, reason: 'mean-reversion pin at the range boundary' };
        }
      }
    }
  }
  return { route: 'NEUTRAL', kind, reason: `no routing rule for a ${kind.toLowerCase()} pattern in ${r.toLowerCase().replace('_', ' ')}`, ...(confirmation ? { confirmation } : {}) };
}

// VIII.2 quality: how far the defining ratio clears its threshold, for the rules whose ratio is defined by the guide.
function quality(detection, bar) {
  if (!bar) return null;
  const body = Math.abs(bar.close - bar.open), range = bar.high - bar.low;
  const lowerWick = Math.min(bar.open, bar.close) - bar.low, upperWick = bar.high - Math.max(bar.open, bar.close);
  const half = R.weights.quality / 2;
  switch (detection.key) {
    case 'GUIDE_HAMMER_PIN': case 'MORNING_PIN_BAR': case 'VWAP_PIN_REJECTION': {
      const wick = detection.direction === 'BEARISH' ? upperWick : lowerWick;
      return body > 0 ? half + half * clamp01((wick / body - 2) / 2) : R.weights.quality;
    }
    case 'GUIDE_MARUBOZU': return range > 0 ? half + half * clamp01((body / range - 0.9) / 0.1) : null;
    case 'GUIDE_DOJI': return range > 0 ? half + half * clamp01((0.05 - body / range) / 0.05) : null;
    case 'GUIDE_BULLISH_ENGULFING': return null; // needs the prior body; measured below with the bar sequence
    default: return null;
  }
}

export function guideScore(detection, { bars, regimeRoute, references = [], timeframeAgreement = null }) {
  const index = bars.findIndex(b => b.start_ts === detection.time);
  const bar = bars[index];
  const atr = atrSeries(bars, R.atrPeriod)[index];
  let q = quality(detection, bar);
  if (detection.key === 'GUIDE_BULLISH_ENGULFING' && index > 0) {
    const prior = Math.abs(bars[index - 1].close - bars[index - 1].open), body = Math.abs(bar.close - bar.open);
    q = prior > 0 ? R.weights.quality / 2 + (R.weights.quality / 2) * clamp01(body / prior - 1) : null;
  }
  const nearest = finite(atr) && atr > 0 ? references.filter(finite).map(level => Math.abs(bar.close - level) / atr).sort((a, b) => a - b)[0] : undefined;
  const location = nearest === undefined ? null : R.weights.location * clamp01(1 - nearest / R.locationAtr);
  const volumes = bars.slice(Math.max(0, index - R.rvolPeriod), index).map(b => b.volume).filter(finite);
  const rvol = finite(bar?.volume) && volumes.length === R.rvolPeriod ? bar.volume / (volumes.reduce((a, b) => a + b, 0) / R.rvolPeriod) : null;
  const volume = finite(rvol) ? R.weights.volume * clamp01((rvol - 1) / 0.5) : null;
  const regime = regimeRoute ? { PRIORITIZED: 1, NEUTRAL: 0.5, SUPPRESSED: 0 }[regimeRoute.route] * R.weights.regime : null;
  const timeframe = finite(timeframeAgreement) ? R.weights.timeframe * clamp01(timeframeAgreement) : null;
  const components = { quality: round(q), location: round(location), volume: round(volume), regime: round(regime), timeframe: round(timeframe) };
  const available = Object.entries(components).filter(([, v]) => v !== null);
  return { score: round(available.reduce((a, [, v]) => a + v, 0)), max: available.reduce((a, [k]) => a + R.weights[k], 0), components,
    measures: { relativeVolume: round(rvol), nearestReferenceAtr: round(nearest) },
    note: 'Guide composite, uncalibrated and descriptive: not a probability, win rate or expected return.' };
}

// Annotates every detection with its route under the regime as it stood at the detection's own bar (bars up to that bar
// only: an old pattern is never judged by a regime that formed later), and scores the ones on the last closed bar.
export function routeAndScore(detections, { bars, trend, references = [], timeframeAgreement = null }) {
  const regime = classifyRegime(bars, trend);
  const lastTime = bars.at(-1)?.start_ts;
  const index = new Map(bars.map((bar, i) => [bar.start_ts, i]));
  const regimes = new Map([[lastTime, regime]]);
  const regimeAt = time => {
    if (!regimes.has(time)) {
      const prefix = bars.slice(0, (index.get(time) ?? -1) + 1);
      regimes.set(time, prefix.length ? classifyRegime(prefix, trendState(prefix)) : { regime: 'UNMEASURED', reason: 'bar outside the window' });
    }
    return regimes.get(time);
  };
  const annotated = detections.map(detection => {
    const at = regimeAt(detection.time);
    const prefix = detection.time === lastTime ? bars : bars.slice(0, (index.get(detection.time) ?? -1) + 1);
    const routing = { ...routeDetection(detection, at, prefix), regime: at.regime };
    return detection.time === lastTime
      ? { ...detection, routing, guideScore: guideScore(detection, { bars, regimeRoute: routing, references, timeframeAgreement }) }
      : { ...detection, routing };
  });
  return { regime, detections: annotated };
}
