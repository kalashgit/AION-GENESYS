// Historical base rates of pattern follow-through on the instrument's own stored bars: a causal event study, descriptive
// only. Not a calibrated probability, a win rate of a strategy, a P&L or an expected return: no position, cost or sizing is
// modelled (FEAT02 stays frozen), and nothing is trained.
//
// Outcome of one occurrence, measured from the close of the bar it was detected on (known at that time) with that bar's
// ATR14: FOLLOW_THROUGH if price reaches +targetAtr in the implied direction before -stopAtr against it within horizonBars
// later closed bars; FAILED if the adverse level is reached first; AMBIGUOUS if one bar touches both (the order inside a bar
// is unknown, so no side is credited); UNRESOLVED if neither is reached. Occurrences whose horizon is not yet complete are
// PENDING and excluded. Repeats of the same key and direction inside one horizon are skipped so samples do not overlap.
//
// Every rate comes with its sample size, a Wilson 95% interval and the baseline: the same test applied to every bar in the
// window for that direction. A pattern only says something when its interval clears the baseline; there is no correction for
// testing many patterns, so a single clearance is weak evidence and is labelled as such.
import { atrSeries } from './market-structure.js';

export const PATTERN_OUTCOMES = Object.freeze({
  version: 'genesis-pattern-outcomes/1', horizonBars: 6, targetAtr: 1, stopAtr: 1, atrPeriod: 14, minSample: 20, z: 1.959964,
});
const O = PATTERN_OUTCOMES;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(4)) : null);

export function wilson(successes, n, z = O.z) {
  if (!n) return null;
  const p = successes / n, z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

// Outcome of an entry at bar t's close in direction side (+1 up, -1 down).
export function outcomeAt(bars, atrs, t, side, { horizonBars = O.horizonBars, targetAtr = O.targetAtr, stopAtr = O.stopAtr } = {}) {
  const atr = atrs[t];
  if (!finite(atr) || atr <= 0) return { outcome: 'NO_SCALE' };
  if (t + horizonBars >= bars.length) return { outcome: 'PENDING' };
  const entry = bars[t].close, target = entry + side * targetAtr * atr, stop = entry - side * stopAtr * atr;
  let mfe = 0, mae = 0;
  for (let k = t + 1; k <= t + horizonBars; k += 1) {
    const bar = bars[k];
    const favourable = side > 0 ? bar.high - entry : entry - bar.low, adverse = side > 0 ? entry - bar.low : bar.high - entry;
    mfe = Math.max(mfe, favourable / atr); mae = Math.max(mae, adverse / atr);
    const hit = side > 0 ? bar.high >= target : bar.low <= target, hurt = side > 0 ? bar.low <= stop : bar.high >= stop;
    if (hit && hurt) return { outcome: 'AMBIGUOUS', mfe, mae, bars: k - t };
    if (hit) return { outcome: 'FOLLOW_THROUGH', mfe, mae, bars: k - t };
    if (hurt) return { outcome: 'FAILED', mfe, mae, bars: k - t };
  }
  return { outcome: 'UNRESOLVED', mfe, mae, bars: horizonBars };
}

const median = values => { if (!values.length) return null; const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

function summarize(results) {
  const decided = results.filter(r => r.outcome === 'FOLLOW_THROUGH' || r.outcome === 'FAILED');
  const follow = decided.filter(r => r.outcome === 'FOLLOW_THROUGH').length;
  const interval = wilson(follow, decided.length);
  return { occurrences: results.length, decided: decided.length, followThrough: follow, failed: decided.length - follow,
    ambiguous: results.filter(r => r.outcome === 'AMBIGUOUS').length, unresolved: results.filter(r => r.outcome === 'UNRESOLVED').length,
    rate: decided.length ? round(follow / decided.length) : null, ci95: interval ? interval.map(round) : null,
    medianMfeAtr: round(median(results.map(r => r.mfe).filter(finite))), medianMaeAtr: round(median(results.map(r => r.mae).filter(finite))) };
}

// Base rates for the given detections on these bars (detections carry key, direction and the bar start time).
export function patternOutcomes(bars, detections, options = {}) {
  const horizonBars = options.horizonBars ?? O.horizonBars;
  const n = bars?.length ?? 0;
  const window = n ? { from: bars[0].start_ts, to: bars.at(-1).start_ts, bars: n } : { bars: 0 };
  const base = { model: O.version, horizonBars, targetAtr: O.targetAtr, stopAtr: O.stopAtr, window,
    note: 'Descriptive base rates on this instrument\'s stored bars: not a probability, win rate or expected return; no costs modelled.' };
  if (n < O.atrPeriod + horizonBars + 2) return { ...base, status: 'INSUFFICIENT_BARS', baseline: {}, patterns: [] };
  const atrs = atrSeries(bars, O.atrPeriod);
  const index = new Map(bars.map((bar, i) => [bar.start_ts, i]));
  const baseline = {};
  for (const [label, side] of [['BULLISH', 1], ['BEARISH', -1]]) {
    const all = [];
    for (let t = 0; t < n; t += 1) { const r = outcomeAt(bars, atrs, t, side, options); if (r.outcome !== 'PENDING' && r.outcome !== 'NO_SCALE') all.push(r); }
    baseline[label] = summarize(all);
  }
  const groups = new Map();
  for (const detection of [...(detections ?? [])].sort((a, b) => a.time - b.time)) {
    const side = detection.direction === 'BULLISH' ? 1 : detection.direction === 'BEARISH' ? -1 : 0;
    const t = index.get(detection.time);
    if (!side || t === undefined) continue;
    const id = `${detection.key}|${detection.direction}`;
    if (!groups.has(id)) groups.set(id, { key: detection.key, name: detection.name ?? detection.key, direction: detection.direction, last: -Infinity, results: [], pending: 0 });
    const group = groups.get(id);
    if (t - group.last <= horizonBars) continue; // non-overlapping samples
    group.last = t;
    const result = outcomeAt(bars, atrs, t, side, options);
    if (result.outcome === 'PENDING') group.pending += 1;
    else if (result.outcome !== 'NO_SCALE') group.results.push(result);
  }
  const patterns = [...groups.values()].map(group => {
    const summary = summarize(group.results);
    const reference = baseline[group.direction];
    const enough = summary.decided >= O.minSample;
    const verdict = !enough ? 'INSUFFICIENT_SAMPLE'
      : summary.ci95[0] > reference.rate ? 'ABOVE_BASELINE'
        : summary.ci95[1] < reference.rate ? 'BELOW_BASELINE' : 'NOT_DIFFERENT_FROM_BASELINE';
    return { key: group.key, name: group.name, direction: group.direction, ...summary, pending: group.pending,
      baselineRate: reference.rate, verdict };
  }).sort((a, b) => b.decided - a.decided);
  return { ...base, status: 'OK', baseline, patterns };
}
