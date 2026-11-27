// S05.01 / guide Parts I, II and VI: the remaining candle and multi-bar entries the guide names without a rule.
//
// - Mirror forms of TA-Lib patterns that TA-Lib detects in one direction only (In-Neck, On-Neck, Thrusting, Concealing Baby
//   Swallow) reproduce TA-Lib's own rule with colours and directions reversed, using TA-Lib's default candle settings
//   (averages over the preceding bars, excluding the bar itself): BodyLong = real body above its 10-bar average,
//   ShadowVeryShort = shadow under 10% of the 10-bar average range, BodyDoji = body under 10% of it, Equal = 5% of the 5-bar
//   average range.
// - The other entries follow a cited published convention or, where no published rule was found, a declared Genesis rule;
//   every definition is pending independent review and carries no calibrated reliability.
//
// Causal: one forward pass; a detection at bar t uses bars up to t only and is never revised. Concealing Baby Swallow
// (start) is reported as an emerging stage only, never as a signal: its two candles carry no implication until the
// four-candle form completes.
import { atrSeries } from './market-structure.js';

export const GUIDE_CONVENTIONS = Object.freeze({
  version: 'genesis-guide-conventions/1',
  bodyLongPeriod: 10, shadowPeriod: 10, dojiPeriod: 10, equalPeriod: 5, equalFactor: 0.05, shadowFactor: 0.1, dojiFactor: 0.1,
  atrPeriod: 14, trendBars: 5,
  tower: { longAtr: 1.0, smallAtr: 0.5, minMiddle: 1, maxMiddle: 8 },
  rounding: { minBars: 5, maxBars: 12, smallAtr: 0.5, depthAtr: 0.5 },
  slow: { minBars: 4, maxBodyAtr: 0.6, minMoveAtr: 1.0, maxMoveAtr: 3.0 },
});
const C = GUIDE_CONVENTIONS;

export const CONVENTION_DEFINITIONS = Object.freeze({
  BULLISH_IN_NECK: { name: 'In-neck (bullish variation)', guide: 'In-Neck (Bullish Variation)', source: 'TA-Lib CDLINNECK mirrored', rule: 'long white, then a black opening above its high and closing at or just below its close (within Equal)' },
  BULLISH_ON_NECK: { name: 'On-neck (bullish variation)', guide: 'Bullish On-Neck (Variation)', source: 'TA-Lib CDLONNECK mirrored', rule: 'long white, then a black opening above its high and closing at its high (within Equal)' },
  BULLISH_THRUSTING: { name: 'Thrusting line (bullish)', guide: 'Thrusting Line (Bullish)', source: 'TA-Lib CDLTHRUSTING mirrored', rule: 'long white, then a black opening above its high and closing into its body, not below the midpoint' },
  BEARISH_CONCEALING_BABY_SWALLOW: { name: 'Bearish concealing baby swallow', guide: 'Bearish Concealing Baby Swallow', source: 'TA-Lib CDLCONCEALBABYSWALL mirrored', rule: 'two white marubozu, a white gapping up with its lower shadow into the prior body, then a white engulfing it including shadows' },
  CONCEALING_BABY_SWALLOW_START: { name: 'Concealing baby swallow (start stage)', guide: 'Concealing Baby Swallow (Start)', source: 'first two candles of TA-Lib CDLCONCEALBABYSWALL', rule: 'two consecutive black marubozu; an emerging stage only, no implication until the four-candle form completes' },
  BREAKAWAY_THREE_CORE: { name: 'Bullish breakaway (3-core)', guide: 'Bullish Breakaway (3-Core)', source: 'Genesis: TA-Lib CDLBREAKAWAY without its third and fourth candles', rule: 'long black, a black with a real-body gap down, then a white closing inside that gap' },
  MORNING_PIN_BAR: { name: 'Morning pin bar', guide: 'Morning Pin Bar', source: 'Nison morning-star structure with the guide pin-bar scan rule', rule: 'long black, a pin bar (guide scan rule) making a new low, then a white closing above the first body midpoint' },
  COLLAPSING_DOJI_STAR: { name: 'Collapsing doji star', guide: 'Collapsing Doji Star', source: 'Morris / Bulkowski convention as commonly published', rule: 'after a 5-bar rise, a white candle, a doji gapping below its low, then a black gapping below the doji' },
  TOWER_BOTTOM: { name: 'Tower bottom', guide: 'Bullish Tower Bottom', source: 'Nison', rule: 'after a decline, a long black (>= 1 ATR), 1-8 small bodies (<= 0.5 ATR) holding below its midpoint, then a long white closing above that midpoint' },
  TOWER_TOP: { name: 'Tower top', guide: 'Bearish Tower Top', source: 'Nison', rule: 'after a rise, a long white (>= 1 ATR), 1-8 small bodies holding above its midpoint, then a long black closing below that midpoint' },
  DUMPLING_TOP: { name: 'Dumpling top', guide: 'Dumpling Top', source: 'Nison', rule: 'after a rise, 5-12 small bodies forming a rounded top (highest high inside the run, ends >= 0.5 ATR lower), then a falling window' },
  FRY_PAN_BOTTOM: { name: 'Fry pan bottom', guide: 'Fry Pan Bottom', source: 'Nison', rule: 'after a decline, 5-12 small bodies forming a rounded bottom (lowest low inside the run, ends >= 0.5 ATR higher), then a rising window' },
  SLOW_UPTREND: { name: 'Slow uptrend', guide: 'Bullish Slow Uptrend', source: 'Genesis (no published rule located)', rule: '4+ consecutive small white bodies (<= 0.6 ATR) with rising closes and non-falling lows, total advance 1-3 ATR' },
  SLOW_DOWNTREND: { name: 'Slow downtrend', guide: 'Bearish Slow Downtrend', source: 'Genesis (no published rule located)', rule: '4+ consecutive small black bodies with falling closes and non-rising highs, total decline 1-3 ATR' },
  VWAP_PIN_REJECTION: { name: 'VWAP rejection pin bar', guide: 'VWAP Rejection + Pin Bar (Intraday)', source: 'guide Part VI combo with the guide pin-bar scan rule', rule: 'prior close on one side of VWAP, the bar spikes through it and closes back with pin-bar geometry' },
});
const D = CONVENTION_DEFINITIONS;

const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(12)) : null);
const color = bar => (bar.close > bar.open ? 1 : bar.close < bar.open ? -1 : 0);
const realBody = bar => Math.abs(bar.close - bar.open);
const range = bar => bar.high - bar.low;
const upper = bar => bar.high - Math.max(bar.open, bar.close);
const lower = bar => Math.min(bar.open, bar.close) - bar.low;
const bodyTop = bar => Math.max(bar.open, bar.close);
const bodyBottom = bar => Math.min(bar.open, bar.close);

// Guide Part VI.3 pin-bar scan rule and its bearish mirror.
export const bullishPin = bar => { const b = realBody(bar), r = range(bar); return r > 0 && lower(bar) >= 2 * b && upper(bar) <= 0.25 * b && bar.close >= bar.low + 0.7 * r; };
export const bearishPin = bar => { const b = realBody(bar), r = range(bar); return r > 0 && upper(bar) >= 2 * b && lower(bar) <= 0.25 * b && bar.close <= bar.high - 0.7 * r; };

export function detectGuideConventions(bars, { vwapByTime = null } = {}) {
  const base = { model: C.version };
  const n = bars?.length ?? 0;
  if (n < C.atrPeriod + 2) return { ...base, status: 'INSUFFICIENT_BARS', bars: n, detections: [], emerging: [] };
  const atr = atrSeries(bars, C.atrPeriod);
  // TA-Lib CANDLEAVERAGE at k: mean of the setting's measure over the `period` bars before k (k excluded).
  const average = (measure, period, k) => {
    if (k < period) return null;
    let total = 0;
    for (let j = k - period; j < k; j += 1) total += measure(bars[j]);
    return total / period;
  };
  const bodyLong = k => { const a = average(realBody, C.bodyLongPeriod, k); return a !== null && realBody(bars[k]) > a; };
  const shadowVeryShort = (k, shadow) => { const a = average(range, C.shadowPeriod, k); return a !== null && shadow(bars[k]) < a * C.shadowFactor; };
  const marubozu = k => shadowVeryShort(k, lower) && shadowVeryShort(k, upper);
  const doji = k => { const a = average(range, C.dojiPeriod, k); return a !== null && realBody(bars[k]) <= a * C.dojiFactor; };
  const equal = k => { const a = average(range, C.equalPeriod, k); return a === null ? null : a * C.equalFactor; };
  const atrBefore = t => (finite(atr[t - 1]) && atr[t - 1] > 0 ? atr[t - 1] : null); // the scale known before the bar closes

  const detections = [], emerging = [];
  const emit = (t, key, direction, measures = {}, extreme = null) => detections.push({ key, name: D[key].name, guideEntry: D[key].guide,
    engine: 'GENESIS_CONVENTION', family: 'CANDLE_CONVENTION', direction, value: direction === 'BULLISH' ? 100 : direction === 'BEARISH' ? -100 : 0,
    time: bars[t].start_ts, interpretation: 'GEOMETRIC_MATCH', definitionSource: D[key].source, extreme: round(extreme),
    measures: Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) });
  let slowUp = 0, slowDown = 0, slowUpFrom = null, slowDownFrom = null;

  for (let t = 1; t < n; t += 1) {
    const cur = bars[t], prev = bars[t - 1];
    // --- TA-Lib mirrors (two candles): long white, then a black opening above its high.
    if (color(prev) === 1 && bodyLong(t - 1) && color(cur) === -1 && cur.open > prev.high) {
      const eq = equal(t - 1);
      if (eq !== null) {
        if (cur.close >= prev.close - eq && cur.close <= prev.close) emit(t, 'BULLISH_IN_NECK', 'BULLISH', { equal: eq });
        if (cur.close >= prev.high - eq && cur.close <= prev.high + eq) emit(t, 'BULLISH_ON_NECK', 'BULLISH', { equal: eq });
        if (cur.close < prev.close - eq && cur.close >= prev.close - realBody(prev) * 0.5) emit(t, 'BULLISH_THRUSTING', 'BULLISH', { equal: eq });
      }
    }
    // --- Concealing baby swallow, bearish mirror (four candles) and the start stage (last two bars only, emerging).
    if (t >= 3) {
      const [a, b, c] = [bars[t - 3], bars[t - 2], bars[t - 1]];
      if (color(a) === 1 && marubozu(t - 3) && color(b) === 1 && marubozu(t - 2) && color(c) === 1 && bodyBottom(c) > bodyTop(b) &&
          c.low < b.close && color(cur) === 1 && cur.high > c.high && cur.low < c.low) emit(t, 'BEARISH_CONCEALING_BABY_SWALLOW', 'BEARISH', {}, cur.high);
    }
    if (t === n - 1 && color(prev) === -1 && marubozu(t - 1) && color(cur) === -1 && marubozu(t)) {
      emerging.push({ key: 'CONCEALING_BABY_SWALLOW_START', name: D.CONCEALING_BABY_SWALLOW_START.name, stage: '2 of 4 candles', direction: 'UNDETERMINED',
        time: cur.start_ts, definitionSource: D.CONCEALING_BABY_SWALLOW_START.source, note: 'Not a signal: the pattern needs a gap-down third candle and an engulfing fourth.' });
    }
    // --- Three-candle conventions.
    if (t >= 2) {
      const first = bars[t - 2], mid = bars[t - 1];
      if (color(first) === -1 && bodyLong(t - 2) && color(mid) === -1 && bodyTop(mid) < bodyBottom(first) &&
          color(cur) === 1 && cur.close > mid.open && cur.close < first.close) emit(t, 'BREAKAWAY_THREE_CORE', 'BULLISH', { gapLow: mid.open, gapHigh: first.close }, Math.min(mid.low, cur.low));
      if (color(first) === -1 && bodyLong(t - 2) && bullishPin(mid) && mid.low < first.low && color(cur) === 1 &&
          cur.close > (first.open + first.close) / 2) emit(t, 'MORNING_PIN_BAR', 'BULLISH', {}, mid.low);
      if (t >= 2 + C.trendBars && color(first) === 1 && first.close > bars[t - 2 - C.trendBars].close && doji(t - 1) &&
          mid.high < first.low && color(cur) === -1 && cur.high < mid.low) emit(t, 'COLLAPSING_DOJI_STAR', 'BEARISH', {}, mid.high);
    }
    const scale = atrBefore(t);
    if (scale !== null) {
      // --- Towers (Nison): long candle, 1-8 small bodies holding on its side of the midpoint, opposite long candle.
      for (let m = C.tower.minMiddle; m <= C.tower.maxMiddle && t - m - 1 >= C.trendBars; m += 1) {
        const start = t - m - 1, s = bars[start], middle = bars.slice(start + 1, t);
        const small = middle.every(bar => realBody(bar) <= C.tower.smallAtr * scale);
        const mid = (s.open + s.close) / 2;
        if (!small || realBody(s) < C.tower.longAtr * scale || realBody(cur) < C.tower.longAtr * scale) continue;
        const priorClose = bars[start - C.trendBars].close;
        if (color(s) === -1 && color(cur) === 1 && priorClose > s.open && middle.every(bar => bar.close < mid) && cur.close > mid) {
          emit(t, 'TOWER_BOTTOM', 'BULLISH', { middleBars: m }, Math.min(...middle.map(bar => bar.low), s.low)); break;
        }
        if (color(s) === 1 && color(cur) === -1 && priorClose < s.open && middle.every(bar => bar.close > mid) && cur.close < mid) {
          emit(t, 'TOWER_TOP', 'BEARISH', { middleBars: m }, Math.max(...middle.map(bar => bar.high), s.high)); break;
        }
      }
      // --- Dumpling top / fry pan bottom (Nison): a rounded run of small bodies, then a window.
      for (let len = C.rounding.minBars; len <= C.rounding.maxBars && t - len - C.trendBars >= 0; len += 1) {
        const run = bars.slice(t - len, t);
        if (!run.every(bar => realBody(bar) <= C.rounding.smallAtr * scale)) break;
        const highs = run.map(bar => bar.high), lows = run.map(bar => bar.low);
        const top = highs.indexOf(Math.max(...highs)), bottom = lows.indexOf(Math.min(...lows));
        const before = bars[t - len - C.trendBars].close, last = run.at(-1);
        const inside = index => index >= 1 && index <= len - 2;
        if (inside(top) && before < run[0].close && highs[top] - run[0].close >= C.rounding.depthAtr * scale && highs[top] - last.close >= C.rounding.depthAtr * scale &&
            cur.high < last.low) { emit(t, 'DUMPLING_TOP', 'BEARISH', { runBars: len }, highs[top]); break; }
        if (inside(bottom) && before > run[0].close && run[0].close - lows[bottom] >= C.rounding.depthAtr * scale && last.close - lows[bottom] >= C.rounding.depthAtr * scale &&
            cur.low > last.high) { emit(t, 'FRY_PAN_BOTTOM', 'BULLISH', { runBars: len }, lows[bottom]); break; }
      }
      // --- Slow up/downtrend (Genesis): reported once per run, at its 4th bar.
      const smallBody = realBody(cur) <= C.slow.maxBodyAtr * scale && realBody(cur) > 0;
      if (color(cur) === 1 && smallBody && cur.close > prev.close && cur.low >= prev.low) { if (!slowUp) slowUpFrom = t - 1; slowUp += 1; } else slowUp = 0;
      if (color(cur) === -1 && smallBody && cur.close < prev.close && cur.high <= prev.high) { if (!slowDown) slowDownFrom = t - 1; slowDown += 1; } else slowDown = 0;
      const moveOk = from => { const move = Math.abs(cur.close - bars[from].close) / scale; return move >= C.slow.minMoveAtr && move <= C.slow.maxMoveAtr; };
      if (slowUp === C.slow.minBars && moveOk(slowUpFrom)) emit(t, 'SLOW_UPTREND', 'BULLISH', { bars: slowUp }, bars[slowUpFrom].low);
      if (slowDown === C.slow.minBars && moveOk(slowDownFrom)) emit(t, 'SLOW_DOWNTREND', 'BEARISH', { bars: slowDown }, bars[slowDownFrom].high);
    }
    // --- VWAP rejection pin bar (guide combo): prior side, spike through, close back.
    if (vwapByTime) {
      const vwap = vwapByTime.get(cur.start_ts), prior = vwapByTime.get(prev.start_ts);
      if (finite(vwap) && finite(prior)) {
        if (prev.close > prior && cur.low < vwap && cur.close > vwap && bullishPin(cur)) emit(t, 'VWAP_PIN_REJECTION', 'BULLISH', { vwap }, cur.low);
        if (prev.close < prior && cur.high > vwap && cur.close < vwap && bearishPin(cur)) emit(t, 'VWAP_PIN_REJECTION', 'BEARISH', { vwap }, cur.high);
      }
    }
  }
  return { ...base, status: 'OK', detections, emerging };
}
