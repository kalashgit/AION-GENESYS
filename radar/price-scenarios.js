// Conditional price scenarios from closed bars: a historical-dispersion envelope and structure-conditioned levels.
// Transparent and descriptive only: no probability, no expected return, no prediction. Projected points carry
// projected=true and never share a type with candles.
export const SCENARIO_MODEL = Object.freeze({
  version: 'genesis-scenarios/1', horizonBars: 12, minReturns: 60, minWindows: 30, quantiles: [0.1, 0.5, 0.9],
  label: 'Past h-bar move dispersion in this window (10th/50th/90th percentile). Descriptive and uncalibrated; not a forecast or probability.',
});
const M = SCENARIO_MODEL;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(12)) : null);

// Linear interpolation between order statistics (type 7, the NumPy default).
export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * q, lower = Math.floor(position), upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function contiguousTail(bars) {
  let start = bars.length - 1;
  while (start > 0 && bars[start].start_ts - bars[start - 1].start_ts === (bars[start].interval_seconds ?? 0) && bars[start - 1].close > 0) start -= 1;
  return bars.slice(start);
}

export function dispersionEnvelope(bars, horizon = M.horizonBars) {
  const tail = contiguousTail(bars);
  const returns = tail.slice(1).map((bar, i) => Math.log(bar.close / tail[i].close));
  if (returns.length < M.minReturns || !returns.every(finite)) {
    return { status: 'INSUFFICIENT_CONTIGUOUS_BARS', contiguousReturns: returns.length, required: M.minReturns };
  }
  const last = tail.at(-1), step = last.interval_seconds;
  const prefix = [0];
  for (const r of returns) prefix.push(prefix.at(-1) + r);
  const points = [];
  for (let h = 1; h <= horizon; h += 1) {
    const windows = [];
    for (let i = h; i < prefix.length; i += 1) windows.push(prefix[i] - prefix[i - h]);
    if (windows.length < M.minWindows) break;
    windows.sort((a, b) => a - b);
    const [lo, mid, hi] = M.quantiles.map(q => quantile(windows, q));
    points.push({ projected: true, step: h, time: last.start_ts + h * step, windows: windows.length,
      p10: round(last.close * Math.exp(lo)), p50: round(last.close * Math.exp(mid)), p90: round(last.close * Math.exp(hi)),
      p10Pct: round((Math.exp(lo) - 1) * 100), p90Pct: round((Math.exp(hi) - 1) * 100) });
  }
  return { status: 'OK', method: 'EMPIRICAL_OVERLAPPING_LOG_RETURNS', from: tail[0].start_ts, anchorTime: last.start_ts, anchorClose: last.close,
    contiguousReturns: returns.length, overlappingWindows: true, label: M.label, points };
}

// Conditional levels: what price would have to do for each structural reading to change. Each scenario names its
// condition; none carries a likelihood.
export function conditionalScenarios(structure, lastClose) {
  if (structure?.status !== 'OK' || !finite(lastClose) || !finite(structure.atr) || structure.atr <= 0) return [];
  const atr = structure.atr;
  const make = (kind, condition, level, source) => ({ kind, condition, level: round(level), source,
    distancePct: round((level / lastClose - 1) * 100), distanceAtr: round((level - lastClose) / atr) });
  const above = [], below = [];
  for (const level of structure.levels?.levels ?? []) (level.price > lastClose ? above : below).push([level.price, `${level.touches}-touch ${level.role.toLowerCase()}`]);
  for (const zone of structure.zones ?? []) {
    if (zone.status === 'BROKEN') continue;
    if (zone.kind === 'SUPPLY' && zone.low > lastClose) above.push([zone.low, `${zone.status.toLowerCase()} supply zone`]);
    if (zone.kind === 'DEMAND' && zone.high < lastClose) below.push([zone.high, `${zone.status.toLowerCase()} demand zone`]);
  }
  const profile = structure.profile?.status === 'OK' ? structure.profile : null;
  if (profile) for (const [price, name] of [[profile.poc, 'volume POC'], [profile.valueAreaHigh, 'value-area high'], [profile.valueAreaLow, 'value-area low']]) {
    if (price > lastClose) above.push([price, name]); else if (price < lastClose) below.push([price, name]);
  }
  const nearest = (list, up) => list.sort((a, b) => (up ? a[0] - b[0] : b[0] - a[0]))[0];
  const scenarios = [];
  const up = nearest(above, true), down = nearest(below, false);
  if (up) scenarios.push(make('UPSIDE_STRUCTURE', `A close above ${up[1]} would remove the nearest overhead structure`, up[0], up[1]));
  if (down) scenarios.push(make('DOWNSIDE_STRUCTURE', `A close below ${down[1]} would remove the nearest support structure`, down[0], down[1]));
  for (const setup of structure.setups ?? []) {
    if (setup.state === 'PENDING') {
      scenarios.push(make('SETUP_FOLLOW_THROUGH', `${setup.name}: a close beyond ${setup.triggerLevel} with relative volume >= 1.5 within ${setup.barsRemaining} bar(s) confirms`, setup.triggerLevel, setup.key));
      scenarios.push(make('SETUP_INVALIDATION', `${setup.name}: a close beyond ${setup.invalidationLevel} invalidates`, setup.invalidationLevel, setup.key));
    } else if (setup.state === 'CONFIRMED') {
      scenarios.push(make('SETUP_INVALIDATION', `${setup.name} (confirmed): a close beyond ${setup.invalidationLevel} invalidates`, setup.invalidationLevel, setup.key));
    }
  }
  return scenarios.slice(0, 8);
}

export function priceScenarios(bars, structure) {
  const envelope = dispersionEnvelope(bars);
  const lastClose = bars.at(-1)?.close;
  return { model: M.version, envelope, scenarios: conditionalScenarios(structure, lastClose),
    note: 'Projected values are hypothetical and are never drawn or stored as candles. No probability or expected return is estimated.' };
}

// Compares a required gross move (for example the U04 +5% net hurdle) with the past dispersion at the horizon.
export function hurdleAgainstDispersion(envelope, requiredGrossPct, horizon) {
  if (envelope?.status !== 'OK' || !finite(requiredGrossPct)) return { status: 'UNAVAILABLE' };
  const point = envelope.points.find(item => item.step === horizon) ?? envelope.points.at(-1);
  if (!point) return { status: 'UNAVAILABLE' };
  return { status: 'OK', horizonBars: point.step, requiredGrossPct: round(requiredGrossPct), pastP90Pct: point.p90Pct, pastP10Pct: point.p10Pct,
    reading: requiredGrossPct > point.p90Pct ? 'BEYOND_PAST_90TH_PERCENTILE' : requiredGrossPct > 0 ? 'WITHIN_PAST_DISPERSION' : 'NOT_APPLICABLE' };
}
