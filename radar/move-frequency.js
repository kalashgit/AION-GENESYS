// U04 / S07: hurdle reality check. How often did this instrument's own stored price touch a move of the size your plan
// needs, within a fixed horizon, starting from an arbitrary bar close? A fact about the instrument's realised volatility on
// this venue and basis, so the founder can see whether a +5% net target is ordinary or rare for it before committing.
//
// What it is NOT: the chance that a given trade works, a win rate, an expected return or advice. It is unconditional (every
// window, no signal), touch-based (a high or low crossing the level, not a fill you could have captured; a stop is never a
// guaranteed fill) and descriptive only. No position, sizing or strategy is simulated (FEAT02 stays frozen); nothing is tuned.
//
// Method (fixed, versioned): non-overlapping windows. A window starts at the close of bar t (known at that time) and covers
// every later bar that closes within horizonMs. The horizon must be complete in stored history, otherwise the window is
// PENDING and not counted. For 24/7 venues any missing bar inside a window is a coverage gap and the window is skipped (never
// bridged); for session venues (equities) closed sessions are expected, the next session's bars are the real continuation and
// an opening gap counts as observed movement. With an adverse level, each window is TARGET_FIRST, STOP_FIRST, AMBIGUOUS
// (one bar touched both: the order inside a bar is unknown, so neither is credited) or NEITHER.
import { wilson } from './pattern-outcomes.js';

export const MOVE_FREQUENCY = Object.freeze({
  version: 'genesis-move-frequency/1',
  horizons: Object.freeze([['4h', 4 * 3_600_000], ['1d', 86_400_000], ['3d', 3 * 86_400_000], ['1w', 7 * 86_400_000]]),
  frames: Object.freeze([300, 900, 3600]), // finest first; a frame is used only if a window fits in maxBarsPerWindow bars
  maxBarsPerWindow: 400, minSample: 20, historyLimit: 5000, maxMovePct: 100,
});
const F = MOVE_FREQUENCY;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 4) => (finite(value) ? Number(value.toFixed(digits)) : null);
const quantile = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null);

function validBar(bar) {
  return bar && finite(bar.start_ts) && finite(bar.interval_seconds) && bar.interval_seconds > 0 &&
    [bar.open, bar.high, bar.low, bar.close].every(v => finite(v) && v > 0) && bar.high >= bar.low;
}

// One horizon on one frame. bars: closed bars of a single timeframe, any order.
export function moveFrequency(input, { movePct, side, adversePct = null, horizonMs, sessionGaps = false }) {
  if (!finite(movePct) || movePct <= 0 || movePct > F.maxMovePct) throw new RangeError('movePct must be in (0, 100]');
  if (side !== 'LONG' && side !== 'SHORT') throw new TypeError('side must be LONG or SHORT');
  if (adversePct !== null && (!finite(adversePct) || adversePct <= 0 || adversePct > F.maxMovePct)) throw new RangeError('adversePct must be in (0, 100]');
  const bars = (input ?? []).filter(validBar).sort((a, b) => a.start_ts - b.start_ts);
  const s = bars[0]?.interval_seconds;
  const result = { horizonMs, frame: s ?? null, windows: 0, touched: 0, skippedGaps: 0, pending: 0, sessionGaps };
  if (!bars.length || bars.some(bar => bar.interval_seconds !== s)) return { ...result, status: bars.length ? 'MIXED_FRAMES' : 'NO_BARS' };
  const sign = side === 'LONG' ? 1 : -1, m = movePct / 100, a = adversePct === null ? null : adversePct / 100;
  const perWindow = Math.floor(horizonMs / (s * 1000));
  const lastCloseMs = (bars.at(-1).start_ts + s) * 1000;
  const excursions = [], order = { TARGET_FIRST: 0, STOP_FIRST: 0, AMBIGUOUS: 0, NEITHER: 0 };
  let t = 0;
  while (t < bars.length) {
    const entryAtMs = (bars[t].start_ts + s) * 1000, endMs = entryAtMs + horizonMs;
    if (endMs > lastCloseMs) { result.pending += 1; break; }
    let k = t + 1;
    while (k < bars.length && (bars[k].start_ts + s) * 1000 <= endMs) k += 1;
    const inside = bars.slice(t + 1, k);
    const next = k < bars.length ? k : bars.length;
    if (!inside.length || (!sessionGaps && inside.length !== perWindow)) { result.skippedGaps += 1; t = next; continue; }
    const entry = bars[t].close, target = entry * (1 + sign * m), stop = a === null ? null : entry * (1 - sign * a);
    let best = 0, outcome = 'NEITHER', touched = false;
    for (const bar of inside) {
      best = Math.max(best, sign > 0 ? bar.high / entry - 1 : 1 - bar.low / entry);
      const hit = sign > 0 ? bar.high >= target : bar.low <= target;
      touched ||= hit;
      if (stop !== null && outcome === 'NEITHER') {
        const hurt = sign > 0 ? bar.low <= stop : bar.high >= stop;
        if (hit && hurt) outcome = 'AMBIGUOUS'; else if (hit) outcome = 'TARGET_FIRST'; else if (hurt) outcome = 'STOP_FIRST';
      }
    }
    result.windows += 1;
    if (touched) result.touched += 1;
    if (stop !== null) order[outcome] += 1;
    excursions.push(best * 100);
    t = next;
  }
  excursions.sort((x, y) => x - y);
  const interval = wilson(result.touched, result.windows);
  return { ...result, status: result.windows < F.minSample ? 'INSUFFICIENT_SAMPLE' : 'OK',
    rate: result.windows ? round(result.touched / result.windows) : null, ci95: interval ? interval.map(v => round(v)) : null,
    medianBestMovePct: round(quantile(excursions, 0.5), 3), p90BestMovePct: round(quantile(excursions, 0.9), 3),
    ...(a === null ? {} : { order: { ...order, decided: order.TARGET_FIRST + order.STOP_FIRST,
      targetFirstRate: order.TARGET_FIRST + order.STOP_FIRST ? round(order.TARGET_FIRST / (order.TARGET_FIRST + order.STOP_FIRST)) : null } }),
    from: new Date(bars[0].start_ts * 1000).toISOString(), to: new Date(lastCloseMs).toISOString() };
}

// Every fixed horizon, each on the finest frame that holds the window and reaches the minimum sample (else the frame with the
// most windows, reported as INSUFFICIENT_SAMPLE). barsByFrame: { [seconds]: bars }.
export function moveFrequencyReport(barsByFrame, { movePct, side, adversePct = null, sessionGaps = false, basis = 'UNSPECIFIED' }) {
  const horizons = F.horizons.map(([label, horizonMs]) => {
    const candidates = F.frames.filter(frame => horizonMs / (frame * 1000) <= F.maxBarsPerWindow && horizonMs >= frame * 1000)
      .map(frame => moveFrequency(barsByFrame?.[frame] ?? [], { movePct, side, adversePct, horizonMs, sessionGaps }));
    const ok = candidates.find(row => row.status === 'OK');
    const best = ok ?? [...candidates].sort((x, y) => y.windows - x.windows)[0] ?? { horizonMs, status: 'NO_BARS', windows: 0 };
    return { label, ...best };
  });
  return { model: F.version, movePct, side, adversePct, basis, minSample: F.minSample, horizons,
    status: horizons.some(row => row.status === 'OK') ? 'OK' : 'INSUFFICIENT_HISTORY',
    note: 'How often this instrument\'s stored price touched a move of this size from an arbitrary bar close, in non-overlapping windows. '
      + 'Unconditional and touch-based: not the chance this trade works, not a win rate, not a capturable return; no costs, fills or sizing modelled.' };
}
