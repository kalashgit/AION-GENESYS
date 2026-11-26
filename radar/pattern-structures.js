// S05.01 / T21.04: chart-structure, harmonic, tape-reading, indicator-combo and Sakata detectors for pattern-guide
// entries that the TA-Lib registry does not cover. Pure functions over closed, contiguous bars.
//
// Causality (S05 causal prefix invariance, S06 immutable first detection): one forward pass; a detection at bar t
// uses only bars 0..t and swing pivots already confirmed by t (a pivot is confirmed `swingWing` bars after it),
// and is never revised by later bars. Running on any prefix yields exactly the detections whose bar is in it.
//
// Definitions: the guide (sha256 ad6ec6e4…) names most of these patterns without a quantitative rule. Each entry in
// DEFINITIONS cites its source: GUIDE where the guide states the rule, otherwise the published convention it follows.
// Every threshold is declared in PATTERN_STRUCTURE_MODEL; values marked Genesis are engineering conventions pending
// independent review. A detection is a geometric match with a directional implication, never a probability.
import { atrSeries, confirmedSwings, contiguousTail } from './market-structure.js';

export const PATTERN_STRUCTURE_MODEL = Object.freeze({
  version: 'genesis-pattern-structures/1',
  atrPeriod: 14, swingWing: 2,
  pivotMinLegAtr: 1.0,            // Genesis: the pivot sequence ignores opposite swings smaller than 1 ATR
  minPatternBars: 5,              // GUIDE Part IV: macro chart patterns span 5+ candles
  ratioTolerance: 0.03,           // Genesis: absolute tolerance on every harmonic ratio band
  doubleMinDepthAtr: 2.0, doublePeakTolerance: 0.15,      // Genesis: valley >= 2 ATR; peaks within 15% of the valley depth
  hsHeadMarginAtr: 0.5, hsShoulderTolerance: 0.25, hsNecklineTilt: 0.5, // Genesis
  cupMinDepthAtr: 3.0, cupRimTolerance: 0.10, cupMinBars: 10, cupRoundBars: 3, // Genesis reading of O'Neil
  keyReversalLookback: 20,        // Genesis: "new high/low" = beyond the prior 20 bars
  twoBWindowBars: 3,              // Genesis reading of Sperandeo: failure within 3 bars of the break
  newPriceLines: [8, 10],         // Nison/Sakata: eight to ten new price lines
  rsiPeriod: 14,                  // GUIDE Part VI.1
  bbPeriod: 20, bbDeviations: 2, squeezeLookback: 60, squeezeRecentBars: 5, // Genesis: "multi-week" undefined intraday
  marubozuBodyShare: 0.90,        // GUIDE Part VI.3 scan rule
  darvasHighLookback: 20, darvasHoldBars: 3, // Darvas: 3-bar hold; Genesis 20-bar new high (Darvas used 52-week highs)
  flagPoleBars: [2, 8], flagPoleMinAtr: 3.0, flagBars: [3, 12], flagMaxRetrace: 0.5, // Genesis
  triangleFlatAtr: 0.25, triangleMinHeightAtr: 1.5, // Genesis: a side is flat within 0.25 ATR; opening height >= 1.5 ATR
});
const P = PATTERN_STRUCTURE_MODEL;

const CARNEY = 'Carney, Harmonic Trading Vol. 1-2 (published ratio bands)';
export const DEFINITIONS = Object.freeze({
  DOUBLE_TOP: { name: 'Double top', guide: 'Double Tops / Double Bottoms', source: 'Edwards & Magee / Bulkowski convention', rule: 'two confirmed swing highs within tolerance around a >= 2 ATR valley; completes on a close below the valley' },
  DOUBLE_BOTTOM: { name: 'Double bottom', guide: 'Double Tops / Double Bottoms', source: 'Edwards & Magee / Bulkowski convention', rule: 'mirror of DOUBLE_TOP; completes on a close above the peak between the lows' },
  HEAD_AND_SHOULDERS: { name: 'Head and shoulders', guide: 'Head & Shoulders', source: 'Edwards & Magee convention', rule: 'five alternating confirmed pivots, head above both comparable shoulders; completes on a close below the neckline through the two troughs' },
  INVERSE_HEAD_AND_SHOULDERS: { name: 'Inverse head and shoulders', guide: 'Head & Shoulders', source: 'Edwards & Magee convention', rule: 'mirror; completes on a close above the neckline' },
  RISING_WEDGE: { name: 'Rising wedge', guide: 'Wedges (Rising & Falling)', source: 'Bulkowski convention', rule: 'two rising highs and two rising lows with the lower line steeper (converging); completes on a close below the lower line before the apex' },
  FALLING_WEDGE: { name: 'Falling wedge', guide: 'Wedges (Rising & Falling)', source: 'Bulkowski convention', rule: 'mirror; completes on a close above the upper line before the apex' },
  CUP_AND_HANDLE: { name: 'Cup and handle', guide: 'Cup and Handle', source: "O'Neil convention, ATR-normalised", rule: 'rims within 10% of a >= 3 ATR cup, bottom in the middle 60%, handle low in the upper half; completes on a close above the right rim' },
  DARVAS_BOX: { name: 'Darvas box breakout', guide: 'Darvas Box (Rectangle)', source: 'Darvas box rules (3-bar hold); rectangle convention for the downside', rule: 'a new 20-bar high unbroken for 3 bars sets the top, the next low unbroken for 3 bars sets the bottom; completes on a close outside the box' },
  FLAG_PENNANT: { name: 'Flag or pennant', guide: 'Flags & Pennants', source: 'Edwards & Magee convention, ATR-normalised', rule: 'a 2-8 bar pole of >= 3 ATR, then 3-12 bars retracing <= 50% of it; completes on the first close beyond the consolidation in the pole direction' },
  ABCD: { name: 'ABCD', guide: 'ABCD Pattern', source: CARNEY, rule: 'BC 0.382-0.886 of AB, CD 1.13-2.618 of BC and 0.9-1.1 of AB; completes when D is a confirmed pivot' },
  GARTLEY: { name: 'Gartley', guide: 'Gartley Pattern', source: CARNEY, rule: 'B 0.618 XA, C 0.382-0.886 AB, D 0.786 XA, CD 1.13-1.618 of BC' },
  BAT: { name: 'Bat', guide: 'Bat Pattern', source: CARNEY, rule: 'B 0.382-0.50 XA, C 0.382-0.886 AB, D 0.886 XA, CD 1.618-2.618 of BC' },
  BUTTERFLY: { name: 'Butterfly', guide: 'Butterfly Pattern', source: CARNEY, rule: 'B 0.786 XA, C 0.382-0.886 AB, D 1.27-1.618 XA, CD 1.618-2.24 of BC' },
  CRAB: { name: 'Crab', guide: 'Crab Pattern', source: CARNEY, rule: 'B 0.382-0.618 XA, C 0.382-0.886 AB, D 1.618 XA, CD 2.24-3.618 of BC' },
  CYPHER: { name: 'Cypher', guide: 'Cypher Pattern', source: 'Oglesbee convention as commonly published', rule: 'B 0.382-0.618 XA, C 1.13-1.414 of XA beyond A, D 0.786 of XC' },
  THREE_DRIVES: { name: 'Three drives', guide: 'Three Drives', source: CARNEY, rule: 'three drives with 0.618-0.786 corrections and 1.27-1.618 extensions; completes when the third drive is a confirmed pivot' },
  ASCENDING_TRIANGLE: { name: 'Ascending triangle', guide: null, classical: true, source: 'Edwards & Magee / Bulkowski convention (classical; not a guide entry)', rule: 'flat highs (within 0.25 ATR) over rising lows; completes on a close above the upper line before the apex' },
  DESCENDING_TRIANGLE: { name: 'Descending triangle', guide: null, classical: true, source: 'Edwards & Magee / Bulkowski convention (classical; not a guide entry)', rule: 'flat lows under falling highs; completes on a close below the lower line before the apex' },
  SYMMETRICAL_TRIANGLE: { name: 'Symmetrical triangle', guide: null, classical: true, source: 'Edwards & Magee / Bulkowski convention (classical; not a guide entry)', rule: 'falling highs and rising lows; completes on a close beyond either line before the apex, in the direction of the break' },
  KEY_REVERSAL_BAR: { name: 'Key reversal bar', guide: 'Key Reversal Bar', source: 'Murphy, Technical Analysis of the Financial Markets', rule: 'a new 20-bar high (low) that closes below (above) the prior close' },
  TWO_B_REVERSAL: { name: '2B reversal', guide: '2B Reversal', source: 'Sperandeo, Trader Vic', rule: 'in an up (down) sequence of confirmed highs (lows), price exceeds the last one and closes back beyond it within 3 bars' },
  RSI_DIVERGENCE_REVERSAL: { name: 'RSI divergence + reversal candle', guide: 'RSI Divergence + Reversal Candle', source: 'GUIDE Part VI.1', rule: 'lower low (higher high) between consecutive confirmed pivots with a higher (lower) RSI14, capped at the pivot or the next bar by a guide Hammer or Engulfing (Shooting Star or Engulfing)' },
  BB_SQUEEZE_EXPANSION: { name: 'Bollinger squeeze + expansion bar', guide: 'Bollinger Band Squeeze + Expansion Bar', source: 'GUIDE Part VI.1; squeeze lookback Genesis', rule: 'BB(20,2) width at its 60-bar low within the last 5 bars, then a Marubozu (body >= 90% of range) or outside bar closing outside the band' },
  SQUEEZE_ALERT: { name: 'Squeeze alert', guide: 'Squeeze Alert', source: 'Nison / Bulkowski convention', rule: 'two successive inside bars: each high lower and each low higher than the bar before (volatility setup, no direction)' },
  NEW_PRICE_LINES: { name: 'New price lines', guide: 'Eight / Ten New Price Lines', source: 'Nison, Sakata new price lines', rule: 'the 8th and 10th consecutive new high (low) relative to the prior bar; exhaustion implication against the run' },
});

const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(12)) : null);
const within = (value, [low, high], tolerance = P.ratioTolerance) => finite(value) && value >= low - tolerance && value <= high + tolerance;

// Wilder RSI with the TA-Lib seed (mean of the first `period` changes); 100*gain/(gain+loss), 0 when both are zero.
export function rsiSeries(closes, period = P.rsiPeriod) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i += 1) { const d = closes[i] - closes[i - 1]; if (d > 0) gain += d; else loss -= d; }
  gain /= period; loss /= period;
  out[period] = gain + loss ? 100 * gain / (gain + loss) : 0;
  for (let i = period + 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = gain + loss ? 100 * gain / (gain + loss) : 0;
  }
  return out;
}

// Bollinger bands on closes with the population standard deviation (TA-Lib BBANDS default).
export function bollingerSeries(closes, period = P.bbPeriod, deviations = P.bbDeviations) {
  return closes.map((_, i) => {
    if (i < period - 1) return null;
    const window = closes.slice(i - period + 1, i + 1);
    const mean = window.reduce((a, b) => a + b, 0) / period;
    const sd = Math.sqrt(window.reduce((a, b) => a + (b - mean) ** 2, 0) / period);
    return { upper: mean + deviations * sd, middle: mean, lower: mean - deviations * sd, width: mean ? (2 * deviations * sd) / mean : null };
  });
}

// Guide Part VI.3 scan rules and their bearish mirrors.
const body = bar => Math.abs(bar.close - bar.open);
const hammer = bar => {
  const b = body(bar), range = bar.high - bar.low;
  return range > 0 && Math.min(bar.open, bar.close) - bar.low >= 2 * b && bar.high - Math.max(bar.open, bar.close) <= 0.25 * b && bar.close >= bar.low + 0.7 * range;
};
const shootingStar = bar => {
  const b = body(bar), range = bar.high - bar.low;
  return range > 0 && bar.high - Math.max(bar.open, bar.close) >= 2 * b && Math.min(bar.open, bar.close) - bar.low <= 0.25 * b && bar.close <= bar.low + 0.3 * range;
};
const bullishEngulfing = (prev, bar) => prev.close < prev.open && bar.close > bar.open && bar.open <= prev.close && bar.close >= prev.open;
const bearishEngulfing = (prev, bar) => prev.close > prev.open && bar.close < bar.open && bar.open >= prev.close && bar.close <= prev.open;
const marubozu = bar => bar.high > bar.low && body(bar) >= P.marubozuBodyShare * (bar.high - bar.low);

const HARMONICS = [
  { key: 'GARTLEY', b: [0.618, 0.618], c: [0.382, 0.886], d: [0.786, 0.786], proj: [1.13, 1.618] },
  { key: 'BAT', b: [0.382, 0.5], c: [0.382, 0.886], d: [0.886, 0.886], proj: [1.618, 2.618] },
  { key: 'BUTTERFLY', b: [0.786, 0.786], c: [0.382, 0.886], d: [1.27, 1.618], proj: [1.618, 2.24] },
  { key: 'CRAB', b: [0.382, 0.618], c: [0.382, 0.886], d: [1.618, 1.618], proj: [2.24, 3.618] },
];

const lineAt = (a, b, index) => a.price + (b.price - a.price) * (index - a.index) / (b.index - a.index);

export function detectStructurePatterns(input) {
  const { bars, excluded } = contiguousTail(input);
  const base = { model: P.version, excludedBeforeGap: excluded };
  if (bars.length < P.atrPeriod + 2) return { ...base, status: 'INSUFFICIENT_CONTIGUOUS_BARS', bars: bars.length, detections: [] };
  const n = bars.length;
  const atrs = atrSeries(bars, P.atrPeriod);
  const closes = bars.map(bar => bar.close);
  const rsi = rsiSeries(closes);
  const bands = bollingerSeries(closes);
  const scaleAt = (...indices) => { for (const i of indices) if (finite(atrs[i]) && atrs[i] > 0) return atrs[i]; return null; };

  // Swings become usable at their confirmation bar.
  const confirmedAt = new Map();
  for (const swing of confirmedSwings(bars, P.swingWing)) {
    const at = swing.index + P.swingWing;
    if (!confirmedAt.has(at)) confirmedAt.set(at, []);
    confirmedAt.get(at).push(swing);
  }

  const detections = [];
  const seen = new Set();
  const emit = (t, key, direction, anchor, extra) => {
    const id = `${key}|${anchor}`;
    if (seen.has(id)) return;
    seen.add(id);
    const definition = DEFINITIONS[key];
    detections.push({ key, name: definition.name, guideEntry: definition.guide,
      engine: 'GENESIS_STRUCTURE', family: extra.family, direction, value: direction === 'BULLISH' ? 100 : direction === 'BEARISH' ? -100 : 0,
      time: bars[t].start_ts, points: (extra.points ?? []).map(p => ({ label: p.label, time: bars[p.index].start_ts, price: round(p.price) })),
      measures: Object.fromEntries(Object.entries(extra.measures ?? {}).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])),
      ...(extra.lines ? { lines: extra.lines.map(line => drawLine(line, t)) } : {}),
      extreme: round(extra.extreme), interpretation: 'GEOMETRIC_MATCH', definitionSource: definition.source });
  };
  // A trendline from its first anchor extended to bar `to` (or projected past the last bar for emerging structures).
  const interval = bars.length > 1 ? bars[1].start_ts - bars[0].start_ts : 60;
  const timeAt = index => (index < n ? bars[index].start_ts : bars[n - 1].start_ts + (index - (n - 1)) * interval);
  const drawLine = (line, to) => ({ label: line.label, from: { time: bars[line.a.index].start_ts, price: round(line.a.price) },
    to: { time: timeAt(to), price: round(lineAt(line.a, line.b, to)) } });

  // Alternating pivot sequence (zigzag) built only from confirmed swings.
  const zz = [];
  const pushSwing = (swing, t) => {
    const last = zz.at(-1);
    if (!last) { zz.push(swing); return true; }
    if (swing.kind === last.kind) {
      if (swing.index > last.index && (swing.kind === 'HIGH' ? swing.price > last.price : swing.price < last.price)) { zz[zz.length - 1] = swing; return true; }
      return false;
    }
    const scale = scaleAt(swing.index, t);
    if (swing.index <= last.index || !scale || Math.abs(swing.price - last.price) < P.pivotMinLegAtr * scale) return false;
    zz.push(swing);
    return true;
  };

  const candidates = []; // structures awaiting a completion close
  const twoB = { HIGH: null, LOW: null };
  const darvas = { state: 'SEEK_TOP', top: null, topIndex: null, bottom: null };
  let upRun = 0, downRun = 0;

  const pivotDetectors = t => {
    const last = zz.at(-1), atr = scaleAt(t, last.index);
    if (!atr) return;
    const tail = k => zz.slice(-k);
    const sign = last.kind === 'LOW' ? 1 : -1; // +1: completion at a low (bullish reversal implication)
    const dir = sign > 0 ? 'BULLISH' : 'BEARISH';
    const label = names => names.map((name, i) => ({ label: name, index: tail(names.length)[i].index, price: tail(names.length)[i].price }));

    // Harmonics (X A B C D, D newest) and ABCD.
    if (zz.length >= 5) {
      const [X, A, B, C, D] = tail(5);
      const xa = sign * (A.price - X.price), ab = sign * (A.price - B.price), bc = sign * (C.price - B.price), cd = sign * (C.price - D.price);
      if (xa > 0 && ab > 0 && bc > 0 && cd > 0) {
        const r = { b: ab / xa, c: bc / ab, d: sign * (A.price - D.price) / xa, proj: cd / bc };
        for (const h of HARMONICS) {
          if (within(r.b, h.b) && within(r.c, h.c) && within(r.d, h.d) && within(r.proj, h.proj)) {
            emit(t, h.key, dir, `${X.index}:${D.index}`, { family: 'HARMONIC', points: label(['X', 'A', 'B', 'C', 'D']), measures: { XA_B: r.b, AB_C: r.c, XA_D: r.d, BC_CD: r.proj }, extreme: D.price });
          }
        }
      }
      // Cypher: C extends beyond A; D retraces XC.
      const xc = sign * (C.price - X.price);
      if (xa > 0 && ab > 0 && xc > 0) {
        const r = { b: ab / xa, c: xc / xa, d: sign * (C.price - D.price) / xc };
        if (within(r.b, [0.382, 0.618]) && within(r.c, [1.13, 1.414]) && within(r.d, [0.786, 0.786])) {
          emit(t, 'CYPHER', dir, `${X.index}:${D.index}`, { family: 'HARMONIC', points: label(['X', 'A', 'B', 'C', 'D']), measures: { XA_B: r.b, XA_C: r.c, XC_D: r.d }, extreme: D.price });
        }
      }
    }
    if (zz.length >= 4) {
      const [A, B, C, D] = tail(4);
      const ab = sign * (A.price - B.price), bc = sign * (C.price - B.price), cd = sign * (C.price - D.price);
      if (ab > 0 && bc > 0 && cd > 0 && within(bc / ab, [0.382, 0.886]) && within(cd / bc, [1.13, 2.618]) && within(cd / ab, [0.9, 1.1], 0)) {
        emit(t, 'ABCD', dir, `${A.index}:${D.index}`, { family: 'HARMONIC', points: label(['A', 'B', 'C', 'D']), measures: { AB_C: bc / ab, BC_CD: cd / bc, AB_CD: cd / ab }, extreme: D.price });
      }
    }
    // Three drives (P0 D1 C1 D2 C2 D3, D3 newest); drives move against `sign`.
    if (zz.length >= 6) {
      const [P0, D1, C1, D2, C2, D3] = tail(6);
      const s = -sign; // drives up when the newest pivot is a high
      const leg0 = s * (D1.price - P0.price), corr1 = s * (D1.price - C1.price), drive2 = s * (D2.price - C1.price), corr2 = s * (D2.price - C2.price), drive3 = s * (D3.price - C2.price);
      if ([leg0, corr1, drive2, corr2, drive3].every(v => v > 0) && within(corr1 / leg0, [0.618, 0.786]) && within(drive2 / corr1, [1.27, 1.618]) &&
          within(corr2 / drive2, [0.618, 0.786]) && within(drive3 / corr2, [1.27, 1.618])) {
        emit(t, 'THREE_DRIVES', dir, `${P0.index}:${D3.index}`, { family: 'HARMONIC', points: label(['P0', 'D1', 'C1', 'D2', 'C2', 'D3']),
          measures: { C1: corr1 / leg0, D2: drive2 / corr1, C2: corr2 / drive2, D3: drive3 / corr2 }, extreme: D3.price });
      }
    }
    // RSI divergence capped by a guide reversal candle (consecutive pivots of the newest kind).
    if (zz.length >= 3) {
      const [P1, , P2] = tail(3);
      const r1 = rsi[P1.index], r2 = rsi[P2.index];
      const priceExtends = sign > 0 ? P2.price < P1.price : P2.price > P1.price;
      const momentumFails = finite(r1) && finite(r2) && (sign > 0 ? r2 > r1 : r2 < r1);
      if (priceExtends && momentumFails) {
        const cap = [P2.index, P2.index + 1].find(j => j <= t && j > 0 && (sign > 0
          ? hammer(bars[j]) || bullishEngulfing(bars[j - 1], bars[j]) : shootingStar(bars[j]) || bearishEngulfing(bars[j - 1], bars[j])));
        if (cap !== undefined) {
          emit(t, 'RSI_DIVERGENCE_REVERSAL', dir, `${P1.index}:${P2.index}`, { family: 'COMBO', points: label(['P1', 'P2']),
            measures: { rsiP1: r1, rsiP2: r2, capBar: bars[cap].start_ts }, extreme: P2.price });
        }
      }
    }
    // Structures that complete on a later close (registered as candidates).
    if (zz.length >= 3) {
      const [P1, V, P2] = tail(3);
      const depth = sign > 0 ? V.price - Math.max(P1.price, P2.price) : Math.min(P1.price, P2.price) - V.price;
      if (P2.index - P1.index >= P.minPatternBars && depth >= P.doubleMinDepthAtr * atr && Math.abs(P1.price - P2.price) <= P.doublePeakTolerance * depth) {
        candidates.push({ key: sign > 0 ? 'DOUBLE_BOTTOM' : 'DOUBLE_TOP', direction: dir, family: 'STRUCTURE', anchor: `${P1.index}:${P2.index}`,
          level: () => V.price, extreme: sign > 0 ? Math.min(P1.price, P2.price) : Math.max(P1.price, P2.price), expires: P2.index + (P2.index - P1.index),
          points: label(['P1', 'V', 'P2']), measures: { depthAtr: depth / atr }, registeredAt: t,
          lines: [{ label: 'NECKLINE', a: { index: P1.index, price: V.price }, b: { index: P2.index, price: V.price } }] });
      }
    }
    if (zz.length >= 5) {
      const [LS, N1, H, N2, RS] = tail(5);
      const neck = (N1.price + N2.price) / 2, height = -sign * (H.price - neck);
      if (height > 0 && -sign * (H.price - LS.price) >= P.hsHeadMarginAtr * atr && -sign * (H.price - RS.price) >= P.hsHeadMarginAtr * atr &&
          Math.abs(LS.price - RS.price) <= P.hsShoulderTolerance * height && Math.abs(N1.price - N2.price) <= P.hsNecklineTilt * height &&
          RS.index - LS.index >= P.minPatternBars + 1) {
        candidates.push({ key: sign > 0 ? 'INVERSE_HEAD_AND_SHOULDERS' : 'HEAD_AND_SHOULDERS', direction: dir, family: 'STRUCTURE', anchor: `${LS.index}:${RS.index}`,
          level: k => lineAt(N1, N2, k), extreme: H.price, expires: RS.index + (RS.index - LS.index),
          points: label(['LS', 'N1', 'H', 'N2', 'RS']), measures: { headHeightAtr: height / atr }, registeredAt: t,
          lines: [{ label: 'NECKLINE', a: N1, b: N2 }] });
      }
    }
    if (zz.length >= 4) {
      const four = tail(4);
      const highs = four.filter(p => p.kind === 'HIGH'), lows = four.filter(p => p.kind === 'LOW');
      if (highs.length === 2 && lows.length === 2 && four[3].index - four[0].index >= P.minPatternBars) {
        const slope = ([a, b]) => (b.price - a.price) / (b.index - a.index);
        const sh = slope(highs), sl = slope(lows);
        const apex = sl !== sh ? highs[0].index + (lows[0].price + sl * (highs[0].index - lows[0].index) - highs[0].price) / (sh - sl) : Infinity;
        const dh = highs[1].price - highs[0].price, dl = lows[1].price - lows[0].price, flat = P.triangleFlatAtr * atr;
        const height = lineAt(highs[0], highs[1], four[0].index) - lineAt(lows[0], lows[1], four[0].index);
        const shape = Math.abs(dh) <= flat && dl > flat ? 'ASCENDING_TRIANGLE' : Math.abs(dl) <= flat && dh < -flat ? 'DESCENDING_TRIANGLE'
          : dh < -flat && dl > flat ? 'SYMMETRICAL_TRIANGLE' : dh > flat && dl > flat && sl > sh ? 'RISING_WEDGE' : dh < -flat && dl < -flat && sh < sl ? 'FALLING_WEDGE' : null;
        const triangle = shape?.endsWith('TRIANGLE');
        if (shape && apex > four[3].index && (!triangle || height >= P.triangleMinHeightAtr * atr)) {
          const upper = k => lineAt(highs[0], highs[1], k), lower = k => lineAt(lows[0], lows[1], k);
          const direction = { RISING_WEDGE: 'BEARISH', FALLING_WEDGE: 'BULLISH', ASCENDING_TRIANGLE: 'BULLISH', DESCENDING_TRIANGLE: 'BEARISH', SYMMETRICAL_TRIANGLE: 'EITHER' }[shape];
          candidates.push({ key: shape, direction, family: 'STRUCTURE', anchor: `${four[0].index}:${four[3].index}`, registeredAt: t,
            level: direction === 'BULLISH' ? upper : direction === 'BEARISH' ? lower : null, upper, lower,
            stop: direction === 'BULLISH' ? lower : direction === 'BEARISH' ? upper : null,
            extreme: direction === 'BULLISH' ? Math.min(lows[0].price, lows[1].price) : direction === 'BEARISH' ? Math.max(highs[0].price, highs[1].price) : null,
            expires: Math.min(Math.floor(apex), four[3].index + (four[3].index - four[0].index)), points: label(four.map(p => (p.kind === 'HIGH' ? 'H' : 'L'))),
            lines: [{ label: 'UPPER', a: highs[0], b: highs[1] }, { label: 'LOWER', a: lows[0], b: lows[1] }],
            measures: { highSlopeAtrPerBar: sh / atr, lowSlopeAtrPerBar: sl / atr, heightAtr: height / atr } });
        }
      }
      const [A, B, C, D] = four;
      if (A.kind === 'HIGH' && D.kind === 'LOW') {
        const depth = A.price - B.price, cupBars = C.index - A.index;
        const roundBars = bars.slice(A.index, C.index + 1).filter(bar => bar.low <= B.price + 0.25 * depth).length;
        if (depth >= P.cupMinDepthAtr * atr && Math.abs(C.price - A.price) <= P.cupRimTolerance * depth && cupBars >= P.cupMinBars &&
            B.index >= A.index + 0.2 * cupBars && B.index <= C.index - 0.2 * cupBars && roundBars >= P.cupRoundBars &&
            C.price - D.price <= 0.5 * (C.price - B.price) && D.index - C.index <= cupBars / 2) {
          candidates.push({ key: 'CUP_AND_HANDLE', direction: 'BULLISH', family: 'STRUCTURE', anchor: `${A.index}:${D.index}`, level: () => C.price,
            stop: () => D.price, extreme: D.price, expires: D.index + Math.ceil(cupBars / 2), points: label(['A', 'B', 'C', 'D']), registeredAt: t,
            lines: [{ label: 'RIM', a: { index: A.index, price: C.price }, b: { index: C.index, price: C.price } }],
            measures: { cupDepthAtr: depth / atr, cupBars, handleRetrace: (C.price - D.price) / (C.price - B.price) } });
        }
      }
    }
  };

  for (let t = 0; t < n; t += 1) {
    const bar = bars[t], prev = bars[t - 1];
    // 1. Pivots confirmed at t (lows first after a high, so the sequence alternates).
    const fresh = (confirmedAt.get(t) ?? []).sort((a, b) => a.index - b.index || (zz.at(-1)?.kind === 'HIGH' ? (a.kind === 'LOW' ? -1 : 1) : (a.kind === 'HIGH' ? -1 : 1)));
    for (const swing of fresh) {
      if (!pushSwing(swing, t)) continue;
      const newest = zz.at(-1);
      const sameKind = zz.slice(0, -1).reverse().find(p => p.kind === newest.kind);
      if (!twoB[newest.kind]?.brokenAt) twoB[newest.kind] = { pivot: newest, trend: Boolean(sameKind) && (newest.kind === 'HIGH' ? newest.price > sameKind.price : newest.price < sameKind.price), brokenAt: null, excursion: null };
      pivotDetectors(t);
    }
    // 2. Candidates complete on a close beyond their level; they lapse on a close beyond the stop or extreme, or on expiry.
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const c = candidates[i];
      if (c.direction === 'EITHER') { // symmetrical: the break decides the implication; the opposite line is the extreme
        const up = bar.close > c.upper(t), down = bar.close < c.lower(t);
        if (up || down) {
          emit(t, c.key, up ? 'BULLISH' : 'BEARISH', c.anchor, { family: c.family, points: c.points, lines: c.lines,
            measures: { ...c.measures, completionLevel: up ? c.upper(t) : c.lower(t) }, extreme: up ? c.lower(t) : c.upper(t) });
          candidates.splice(i, 1);
        } else if (t > c.expires) candidates.splice(i, 1);
        continue;
      }
      const up = c.direction === 'BULLISH', level = c.level(t), stop = c.stop ? c.stop(t) : c.extreme;
      if (up ? bar.close > level : bar.close < level) {
        emit(t, c.key, c.direction, c.anchor, { family: c.family, points: c.points, lines: c.lines, measures: { ...c.measures, completionLevel: level }, extreme: c.extreme });
        candidates.splice(i, 1);
      } else if ((up ? bar.close < stop : bar.close > stop) || t > c.expires) candidates.splice(i, 1);
    }
    if (!prev) continue;
    const atr = scaleAt(t - 1, t);
    // 3. Bar rules.
    if (t >= P.keyReversalLookback) {
      const window = bars.slice(t - P.keyReversalLookback, t);
      if (bar.high > Math.max(...window.map(b => b.high)) && bar.close < prev.close) emit(t, 'KEY_REVERSAL_BAR', 'BEARISH', t, { family: 'TAPE', extreme: bar.high, measures: { lookback: P.keyReversalLookback } });
      if (bar.low < Math.min(...window.map(b => b.low)) && bar.close > prev.close) emit(t, 'KEY_REVERSAL_BAR', 'BULLISH', t, { family: 'TAPE', extreme: bar.low, measures: { lookback: P.keyReversalLookback } });
    }
    for (const kind of ['HIGH', 'LOW']) {
      const state = twoB[kind];
      if (!state?.trend) continue;
      const up = kind === 'HIGH';
      if (!state.brokenAt && (up ? bar.high > state.pivot.price : bar.low < state.pivot.price) && t > state.pivot.index) { state.brokenAt = t; state.excursion = up ? bar.high : bar.low; }
      if (!state.brokenAt) continue;
      state.excursion = up ? Math.max(state.excursion, bar.high) : Math.min(state.excursion, bar.low);
      if (up ? bar.close < state.pivot.price : bar.close > state.pivot.price) {
        emit(t, 'TWO_B_REVERSAL', up ? 'BEARISH' : 'BULLISH', state.pivot.index, { family: 'TAPE', points: [{ label: up ? 'H' : 'L', index: state.pivot.index, price: state.pivot.price }],
          measures: { barsAfterBreak: t - state.brokenAt }, extreme: state.excursion });
        twoB[kind] = null;
      } else if (t - state.brokenAt >= P.twoBWindowBars) twoB[kind] = null;
    }
    if (t >= 2 && bar.high < prev.high && prev.high < bars[t - 2].high && bar.low > prev.low && prev.low > bars[t - 2].low) {
      emit(t, 'SQUEEZE_ALERT', 'NEUTRAL', t, { family: 'SAKATA', measures: { mother: bars[t - 2].start_ts } });
    }
    upRun = bar.high > prev.high ? upRun + 1 : 0;
    downRun = bar.low < prev.low ? downRun + 1 : 0;
    if (P.newPriceLines.includes(upRun)) emit(t, 'NEW_PRICE_LINES', 'BEARISH', `${t - upRun}:${upRun}`, { family: 'SAKATA', measures: { count: upRun }, extreme: bar.high });
    if (P.newPriceLines.includes(downRun)) emit(t, 'NEW_PRICE_LINES', 'BULLISH', `${t - downRun}:${downRun}`, { family: 'SAKATA', measures: { count: downRun }, extreme: bar.low });
    // Bollinger squeeze then a Marubozu or outside bar closing outside the band.
    if (t > P.squeezeLookback + P.bbPeriod && bands[t]) {
      const recent = [];
      for (let k = t - P.squeezeRecentBars; k < t; k += 1) {
        const widths = bands.slice(k - P.squeezeLookback, k).map(b => b?.width).filter(finite);
        if (finite(bands[k]?.width) && widths.length === P.squeezeLookback && bands[k].width <= Math.min(...widths)) recent.push(k);
      }
      const outside = bar.high > prev.high && bar.low < prev.low;
      if (recent.length && (marubozu(bar) || outside)) {
        if (bar.close > bands[t].upper && bar.close > bar.open) emit(t, 'BB_SQUEEZE_EXPANSION', 'BULLISH', recent.at(-1), { family: 'COMBO', extreme: bar.low, measures: { squeezeBar: bars[recent.at(-1)].start_ts, width: bands[recent.at(-1)].width } });
        if (bar.close < bands[t].lower && bar.close < bar.open) emit(t, 'BB_SQUEEZE_EXPANSION', 'BEARISH', recent.at(-1), { family: 'COMBO', extreme: bar.high, measures: { squeezeBar: bars[recent.at(-1)].start_ts, width: bands[recent.at(-1)].width } });
      }
    }
    // Darvas box state machine.
    const hold = P.darvasHoldBars;
    if (darvas.state === 'SEEK_TOP' && t >= P.darvasHighLookback + hold) {
      const i = t - hold, prior = bars.slice(i - P.darvasHighLookback, i);
      if (bars[i].high > Math.max(...prior.map(b => b.high)) && bars.slice(i + 1, t + 1).every(b => b.high < bars[i].high)) Object.assign(darvas, { state: 'SEEK_BOTTOM', top: bars[i].high, topIndex: i });
    } else if (darvas.state === 'SEEK_BOTTOM') {
      if (bar.high > darvas.top) Object.assign(darvas, { state: 'SEEK_TOP', top: null, topIndex: null });
      else if (t - hold > darvas.topIndex) {
        const j = t - hold;
        const lowest = Math.min(...bars.slice(darvas.topIndex + 1, j + 1).map(b => b.low));
        if (bars[j].low === lowest && bars.slice(j + 1, t + 1).every(b => b.low > bars[j].low)) Object.assign(darvas, { state: 'BOX', bottom: bars[j].low, bottomIndex: j });
      }
    } else if (darvas.state === 'BOX') {
      const breakout = bar.close > darvas.top, breakdown = bar.close < darvas.bottom;
      if (breakout || breakdown) {
        emit(t, 'DARVAS_BOX', breakout ? 'BULLISH' : 'BEARISH', darvas.topIndex, { family: 'STRUCTURE', extreme: breakout ? darvas.bottom : darvas.top,
          points: [{ label: 'TOP', index: darvas.topIndex, price: darvas.top }, { label: 'BOTTOM', index: darvas.bottomIndex, price: darvas.bottom }],
          lines: [{ label: 'BOX_TOP', a: { index: darvas.topIndex, price: darvas.top }, b: { index: darvas.topIndex + 1, price: darvas.top } },
            { label: 'BOX_BOTTOM', a: { index: darvas.topIndex, price: darvas.bottom }, b: { index: darvas.topIndex + 1, price: darvas.bottom } }],
          measures: { heightAtr: atr ? (darvas.top - darvas.bottom) / atr : null } });
        Object.assign(darvas, { state: 'SEEK_TOP', top: null, topIndex: null, bottom: null });
      }
    }
    // Flag or pennant: first close beyond a 3-12 bar consolidation that followed a >= 3 ATR, 2-8 bar pole.
    flag: for (let c = P.flagBars[0]; c <= P.flagBars[1]; c += 1) {
      const end = t - 1 - c; // last pole bar
      for (let p = P.flagPoleBars[0]; p <= P.flagPoleBars[1]; p += 1) {
        const start = end - p + 1;
        if (start < 1) break;
        const poleAtr = scaleAt(start - 1);
        if (!poleAtr) continue;
        const pole = bars[end].close - bars[start - 1].close;
        if (Math.abs(pole) < P.flagPoleMinAtr * poleAtr) continue;
        const up = pole > 0, cons = bars.slice(end + 1, t);
        const hi = Math.max(...cons.map(b => b.high)), lo = Math.min(...cons.map(b => b.low));
        const retrace = up ? bars[end].close - lo : hi - bars[end].close;
        if (retrace < 0 || retrace > P.flagMaxRetrace * Math.abs(pole) || hi - lo > P.flagMaxRetrace * Math.abs(pole)) continue;
        if (!(up ? bar.close > hi && prev.close <= hi : bar.close < lo && prev.close >= lo)) continue;
        const fit = values => { const m = (values.length - 1) / 2, mean = values.reduce((a, b) => a + b, 0) / values.length;
          return values.reduce((s, v, i) => s + (i - m) * (v - mean), 0) / values.reduce((s, _, i) => s + (i - m) ** 2, 0); };
        const pennant = fit(cons.map(b => b.high)) < 0 && fit(cons.map(b => b.low)) > 0;
        emit(t, 'FLAG_PENNANT', up ? 'BULLISH' : 'BEARISH', `${start}:${end}`, { family: 'STRUCTURE', extreme: up ? lo : hi,
          points: [{ label: 'POLE_START', index: start - 1, price: bars[start - 1].close }, { label: 'POLE_END', index: end, price: bars[end].close }],
          measures: { shape: pennant ? 'PENNANT' : 'FLAG', poleAtr: Math.abs(pole) / poleAtr, poleBars: p, consolidationBars: c, retraceShare: retrace / Math.abs(pole) } });
        break flag;
      }
    }
  }
  const counts = {};
  for (const d of detections) counts[d.key] = (counts[d.key] ?? 0) + 1;
  // Emerging: the geometric precondition holds at the last closed bar but no completion close has occurred yet.
  // Latest candidate per key; levels are evaluated at the last bar. Never a forecast that the formation will complete.
  const last = n - 1;
  const latest = new Map();
  for (const c of candidates) if (!latest.has(c.key) || latest.get(c.key).registeredAt <= c.registeredAt) latest.set(c.key, c);
  const emerging = [...latest.values()].map(c => ({ key: c.key, name: DEFINITIONS[c.key].name, guideEntry: DEFINITIONS[c.key].guide, family: c.family,
    state: 'EMERGING', direction: c.direction, since: bars[c.registeredAt].start_ts,
    completionLevel: c.direction === 'EITHER' ? { upper: round(c.upper(last)), lower: round(c.lower(last)) } : round(c.level(last)),
    invalidationLevel: c.direction === 'EITHER' ? null : round(c.stop ? c.stop(last) : c.extreme),
    expiresAt: timeAt(c.expires), points: c.points.map(p => ({ label: p.label, time: bars[p.index].start_ts, price: round(p.price) })),
    lines: (c.lines ?? []).map(line => drawLine(line, last)), measures: Object.fromEntries(Object.entries(c.measures).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])),
    definitionSource: DEFINITIONS[c.key].source }));
  if (darvas.state === 'BOX') {
    emerging.push({ key: 'DARVAS_BOX', name: DEFINITIONS.DARVAS_BOX.name, guideEntry: DEFINITIONS.DARVAS_BOX.guide, family: 'STRUCTURE', state: 'EMERGING',
      direction: 'EITHER', since: bars[darvas.bottomIndex + P.darvasHoldBars].start_ts, completionLevel: { upper: round(darvas.top), lower: round(darvas.bottom) },
      invalidationLevel: null, expiresAt: null, points: [{ label: 'TOP', time: bars[darvas.topIndex].start_ts, price: round(darvas.top) },
        { label: 'BOTTOM', time: bars[darvas.bottomIndex].start_ts, price: round(darvas.bottom) }],
      lines: [{ label: 'BOX_TOP', from: { time: bars[darvas.topIndex].start_ts, price: round(darvas.top) }, to: { time: bars[last].start_ts, price: round(darvas.top) } },
        { label: 'BOX_BOTTOM', from: { time: bars[darvas.topIndex].start_ts, price: round(darvas.bottom) }, to: { time: bars[last].start_ts, price: round(darvas.bottom) } }],
      measures: {}, definitionSource: DEFINITIONS.DARVAS_BOX.source });
  }
  emerging.sort((a, b) => b.since - a.since || a.key.localeCompare(b.key));
  return { ...base, status: 'OK', bars: n, asOfBar: bars.at(-1).start_ts, pivots: zz.length, detections, emerging, counts,
    note: 'Geometric matches on closed contiguous bars with a directional implication; not probabilities and not independently reviewed.' };
}
