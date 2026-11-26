// S05.04 / guide Part VIII: causal market structure from closed bars only.
// Volume profile (POC, value area, HVN/LVN), swing-cluster support/resistance, base-and-impulse supply/demand
// zones and the pattern setup lifecycle (next-candle follow-through, volume confirmation, ATR-buffer
// invalidation, time decay). Pure functions; every output depends only on the bars passed in.
// Parameters marked GUIDE come from the pattern guide; the others are declared Genesis conventions.

export const STRUCTURE_MODEL = Object.freeze({
  version: 'genesis-structure/1',
  atrPeriod: 14, // GUIDE Part VIII.1 ATR-normalized geometry
  invalidationAtrBuffer: 0.25, // GUIDE Part VIII.4 range 0.25-0.50 ATR; lower bound chosen
  decayBars: 3, // GUIDE Part VIII.4 range 3-5 bars; lower bound chosen
  volumeSma: 20, volumeConfirmRatio: 1.5, // GUIDE Part VI.3 volume confirmation
  profileBins: 24, valueAreaShare: 0.7, hvnRatio: 1.5, lvnRatio: 0.5, // Genesis conventions
  swingWing: 2, levelToleranceAtr: 0.25, levelMinTouches: 2, // Genesis conventions
  zoneImpulseAtr: 1.5, zoneImpulseBodyShare: 0.6, zoneBaseMaxAtr: 0.6, zoneMaxBaseBars: 3, // Genesis conventions
  confluenceAtr: 0.5, // Genesis convention: a location within 0.5 ATR of the signal extreme counts as confluence
});
const M = STRUCTURE_MODEL;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(12)) : null);

export function validBars(bars) {
  return Array.isArray(bars) && bars.every(bar => finite(bar.start_ts) && finite(bar.open) && finite(bar.high) && finite(bar.low) &&
    finite(bar.close) && bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close));
}

const contiguous = (bars, from, to) => {
  for (let i = from + 1; i <= to; i += 1) if (bars[i].start_ts - bars[i - 1].start_ts !== (bars[i].interval_seconds ?? bars[i - 1].interval_seconds)) return false;
  return true;
};

// Wilder ATR with the TA-Lib seed: first value at index `period` is the mean of true ranges 1..period.
export function atrSeries(bars, period = M.atrPeriod) {
  const out = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  const tr = bars.map((bar, i) => (i === 0 ? null : Math.max(bar.high - bar.low, Math.abs(bar.high - bars[i - 1].close), Math.abs(bar.low - bars[i - 1].close))));
  let value = tr.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  out[period] = value;
  for (let i = period + 1; i < bars.length; i += 1) { value = (value * (period - 1) + tr[i]) / period; out[i] = value; }
  return out;
}

function relativeVolume(bars, index) {
  if (index < M.volumeSma) return null;
  const prior = bars.slice(index - M.volumeSma, index).map(bar => bar.volume);
  if (!finite(bars[index].volume) || !prior.every(v => finite(v) && v >= 0)) return null;
  const mean = prior.reduce((a, b) => a + b, 0) / prior.length;
  return mean > 0 ? bars[index].volume / mean : null;
}

// POC, 70% value area and HVN/LVN from binned volume (shared by both profile methods).
function profileFromBins(volume, low, width, total, last, extra) {
  const bins = volume.length;
  const centre = b => low + (b + 0.5) * width;
  let poc = 0;
  for (let b = 1; b < bins; b += 1) {
    if (volume[b] > volume[poc] || (volume[b] === volume[poc] && Math.abs(centre(b) - last) < Math.abs(centre(poc) - last))) poc = b;
  }
  let lo = poc, hi = poc, inside = volume[poc];
  while (inside < M.valueAreaShare * total && (lo > 0 || hi < bins - 1)) {
    const below = lo > 0 ? volume[lo - 1] : -1, above = hi < bins - 1 ? volume[hi + 1] : -1;
    if (above >= below) { hi += 1; inside += volume[hi]; } else { lo -= 1; inside += volume[lo]; }
  }
  const mean = total / bins;
  const nodes = volume.map((v, b) => ({ b, v })).filter(({ b, v }) => b > 0 && b < bins - 1 && (
    (v >= M.hvnRatio * mean && v >= volume[b - 1] && v >= volume[b + 1]) || (v <= M.lvnRatio * mean && v <= volume[b - 1] && v <= volume[b + 1])));
  return { status: 'OK', ...extra, low: round(low), high: round(low + bins * width), binWidth: round(width),
    bins: volume.map((v, b) => ({ low: round(low + b * width), high: round(low + (b + 1) * width), share: round(v / total) })),
    poc: round(centre(poc)), valueAreaLow: round(low + lo * width), valueAreaHigh: round(low + (hi + 1) * width), valueAreaShare: round(inside / total),
    nodes: nodes.map(({ b, v }) => ({ kind: v >= mean ? 'HVN' : 'LVN', price: round(centre(b)), share: round(v / total) })),
    lastCloseLocation: last > low + (hi + 1) * width ? 'ABOVE_VALUE' : last < low + lo * width ? 'BELOW_VALUE' : 'INSIDE_VALUE' };
}

// S05.07 exact method: each trade's size at its own price (deduplicated by trade id), over the bars' window.
export function tradeVolumeProfile(trades, bars, bins = M.profileBins) {
  const usable = trades.filter(t => finite(t.price) && finite(t.size) && t.size > 0);
  if (usable.length < 2) return { status: 'INSUFFICIENT_TRADES', method: 'TRADED_AT_PRICE', trades: usable.length };
  const low = Math.min(...bars.map(b => b.low)), high = Math.max(...bars.map(b => b.high));
  if (!(high > low)) return { status: 'INSUFFICIENT_RANGE', method: 'TRADED_AT_PRICE' };
  const width = (high - low) / bins;
  const volume = new Array(bins).fill(0);
  let total = 0, outside = 0;
  for (const t of usable) {
    if (t.price < low || t.price > high) { outside += 1; continue; }
    volume[Math.min(bins - 1, Math.floor((t.price - low) / width))] += t.size; total += t.size;
  }
  if (!(total > 0)) return { status: 'INSUFFICIENT_TRADES', method: 'TRADED_AT_PRICE', trades: usable.length };
  return profileFromBins(volume, low, width, total, bars.at(-1).close,
    { method: 'TRADED_AT_PRICE', trades: usable.length, outsideBarRange: outside, bars: bars.length, from: bars[0].start_ts, to: bars.at(-1).start_ts });
}

// Volume spread uniformly over each bar's high-low range: an OHLCV approximation, not traded-at-price volume.
export function volumeProfile(bars, bins = M.profileBins) {
  const usable = bars.filter(bar => finite(bar.volume) && bar.volume >= 0);
  if (usable.length < 2 || usable.length !== bars.length) return { status: 'VOLUME_UNAVAILABLE', method: 'OHLC_UNIFORM_RANGE_ALLOCATION' };
  const low = Math.min(...bars.map(bar => bar.low)), high = Math.max(...bars.map(bar => bar.high));
  const total = bars.reduce((sum, bar) => sum + bar.volume, 0);
  if (!(high > low) || !(total > 0)) return { status: 'INSUFFICIENT_RANGE', method: 'OHLC_UNIFORM_RANGE_ALLOCATION' };
  const width = (high - low) / bins;
  const volume = new Array(bins).fill(0);
  const binOf = price => Math.min(bins - 1, Math.max(0, Math.floor((price - low) / width)));
  for (const bar of bars) {
    if (bar.high === bar.low) { volume[binOf(bar.close)] += bar.volume; continue; }
    for (let b = binOf(bar.low); b <= binOf(bar.high); b += 1) {
      const overlap = Math.min(bar.high, low + (b + 1) * width) - Math.max(bar.low, low + b * width);
      if (overlap > 0) volume[b] += bar.volume * overlap / (bar.high - bar.low);
    }
  }
  return profileFromBins(volume, low, width, total, bars.at(-1).close,
    { method: 'OHLC_UNIFORM_RANGE_ALLOCATION', bars: bars.length, from: bars[0].start_ts, to: bars.at(-1).start_ts });
}

// Fractal swings confirmed only once `wing` later bars have closed (confirmation time recorded).
export function confirmedSwings(bars, wing = M.swingWing) {
  const swings = [];
  for (let i = wing; i < bars.length - wing; i += 1) {
    if (!contiguous(bars, i - wing, i + wing)) continue;
    const side = [...bars.slice(i - wing, i), ...bars.slice(i + 1, i + 1 + wing)];
    const confirmedAt = bars[i + wing].start_ts;
    if (side.every(bar => bar.high < bars[i].high)) swings.push({ kind: 'HIGH', index: i, time: bars[i].start_ts, price: bars[i].high, confirmedAt });
    if (side.every(bar => bar.low > bars[i].low)) swings.push({ kind: 'LOW', index: i, time: bars[i].start_ts, price: bars[i].low, confirmedAt });
  }
  return swings;
}

export function supportResistance(bars, atr) {
  const scale = atr ?? null;
  if (!finite(scale) || scale <= 0) return { status: 'INSUFFICIENT_WARMUP', levels: [] };
  const swings = confirmedSwings(bars).sort((a, b) => a.price - b.price || a.time - b.time);
  const clusters = [];
  for (const swing of swings) {
    const current = clusters.at(-1);
    if (current && swing.price - current.members.at(-1).price <= M.levelToleranceAtr * scale) current.members.push(swing);
    else clusters.push({ members: [swing] });
  }
  const last = bars.at(-1).close;
  const levels = clusters.filter(c => c.members.length >= M.levelMinTouches).map(({ members }) => {
    const price = members.reduce((sum, m) => sum + m.price, 0) / members.length;
    return { price: round(price), touches: members.length, highs: members.filter(m => m.kind === 'HIGH').length, lows: members.filter(m => m.kind === 'LOW').length,
      firstTouch: Math.min(...members.map(m => m.time)), lastTouch: Math.max(...members.map(m => m.time)), confirmedAt: Math.max(...members.map(m => m.confirmedAt)),
      role: price < last ? 'SUPPORT' : 'RESISTANCE', distanceAtr: round((price - last) / scale) };
  }).sort((a, b) => Math.abs(a.distanceAtr) - Math.abs(b.distanceAtr)).slice(0, 8);
  return { status: 'OK', toleranceAtr: M.levelToleranceAtr, swings: swings.length, levels };
}

export function supplyDemandZones(bars, atrs) {
  const zones = [];
  for (let i = 1; i < bars.length; i += 1) {
    const scale = atrs[i - 1];
    if (!finite(scale) || scale <= 0) continue;
    const impulse = bars[i], range = impulse.high - impulse.low;
    if (range < M.zoneImpulseAtr * scale || Math.abs(impulse.close - impulse.open) < M.zoneImpulseBodyShare * range) continue;
    let start = i;
    while (start > 0 && i - start < M.zoneMaxBaseBars && bars[start - 1].high - bars[start - 1].low <= M.zoneBaseMaxAtr * scale) start -= 1;
    if (start === i || !contiguous(bars, start, i)) continue;
    const base = bars.slice(start, i);
    const zone = { kind: impulse.close > impulse.open ? 'DEMAND' : 'SUPPLY', low: Math.min(...base.map(b => b.low)), high: Math.max(...base.map(b => b.high)),
      baseFrom: base[0].start_ts, impulseAt: impulse.start_ts, impulseAtr: round(range / scale), status: 'FRESH', tests: 0, brokenAt: null };
    for (let k = i + 1; k < bars.length; k += 1) {
      const bar = bars[k], buffer = M.invalidationAtrBuffer * (atrs[k - 1] ?? scale);
      const broken = zone.kind === 'DEMAND' ? bar.close < zone.low - buffer : bar.close > zone.high + buffer;
      if (broken) { zone.status = 'BROKEN'; zone.brokenAt = bar.start_ts; break; }
      const touched = zone.kind === 'DEMAND' ? bar.low <= zone.high : bar.high >= zone.low;
      if (touched && (k === i + 1 || !(zone.kind === 'DEMAND' ? bars[k - 1].low <= zone.high : bars[k - 1].high >= zone.low))) { zone.tests += 1; zone.status = 'TESTED'; }
    }
    zones.push({ ...zone, low: round(zone.low), high: round(zone.high) });
  }
  return zones.filter(zone => zone.status !== 'BROKEN').slice(-6).concat(zones.filter(zone => zone.status === 'BROKEN').slice(-2));
}

// Guide Part VIII.4 / Quick-Reference 3: a closed-bar match becomes an opportunity only after a later close
// beyond the signal extreme with relative volume >= 1.5; it is invalidated by a close beyond the opposite extreme
// plus the ATR buffer or a breakout without volume, and expires after `decayBars` bars without follow-through.
export function setupLifecycle(bars, atrs, pattern) {
  const index = bars.findIndex(bar => bar.start_ts === pattern.time);
  const direction = pattern.value > 0 ? 'BULLISH' : pattern.value < 0 ? 'BEARISH' : null;
  const base = { key: pattern.key, name: pattern.name ?? pattern.key, engine: pattern.engine ?? null, time: pattern.time, direction,
    extremeBasis: 'SIGNAL_BAR', decayBars: M.decayBars, invalidationAtrBuffer: M.invalidationAtrBuffer };
  if (index < 0) return { ...base, state: 'OUTSIDE_WINDOW' };
  if (!direction) return { ...base, state: 'NOT_DIRECTIONAL' };
  const atr = atrs[index];
  if (!finite(atr) || atr <= 0) return { ...base, state: 'INSUFFICIENT_WARMUP' };
  const signal = bars[index];
  const trigger = direction === 'BULLISH' ? signal.high : signal.low;
  // Guide Part VIII.4: invalidate beyond the pattern's extreme wick; multi-bar structures supply their own extreme.
  const patternExtreme = finite(pattern.extreme) && (direction === 'BULLISH' ? pattern.extreme <= signal.low : pattern.extreme >= signal.high);
  const extreme = patternExtreme ? pattern.extreme : direction === 'BULLISH' ? signal.low : signal.high;
  const invalidation = direction === 'BULLISH' ? extreme - M.invalidationAtrBuffer * atr : extreme + M.invalidationAtrBuffer * atr;
  if (patternExtreme) base.extremeBasis = 'PATTERN_EXTREME';
  const out = { ...base, atr: round(atr), triggerLevel: round(trigger), invalidationLevel: round(invalidation), barsElapsed: 0,
    confirmedAt: null, invalidatedAt: null, relativeVolume: null, reason: null };
  const beyond = (bar, level, up) => (up ? bar.close > level : bar.close < level);
  let state = 'PENDING';
  for (let k = index + 1; k < bars.length; k += 1) {
    if (!contiguous(bars, k - 1, k)) return { ...out, state: state === 'CONFIRMED' ? 'CONFIRMED' : 'COVERAGE_GAP', reason: 'NON_CONTIGUOUS_BARS', gapAt: bars[k].start_ts };
    const bar = bars[k];
    if (state === 'PENDING') out.barsElapsed = k - index;
    if (beyond(bar, invalidation, direction === 'BEARISH')) {
      return { ...out, state: state === 'CONFIRMED' ? 'CONFIRMED_THEN_INVALIDATED' : 'INVALIDATED', reason: 'CLOSE_BEYOND_EXTREME_PLUS_ATR_BUFFER', invalidatedAt: bar.start_ts };
    }
    if (state === 'PENDING' && beyond(bar, trigger, direction === 'BULLISH')) {
      const rvol = relativeVolume(bars, k);
      out.relativeVolume = round(rvol);
      if (rvol === null) return { ...out, state: 'TRIGGERED_VOLUME_UNAVAILABLE', reason: 'NO_VALID_VOLUME_WINDOW', triggeredAt: bar.start_ts };
      if (rvol < M.volumeConfirmRatio) return { ...out, state: 'INVALIDATED', reason: 'BREAKOUT_VOLUME_NOT_CONFIRMED', invalidatedAt: bar.start_ts };
      state = 'CONFIRMED'; out.confirmedAt = bar.start_ts; continue;
    }
    if (state === 'PENDING' && k - index >= M.decayBars) return { ...out, state: 'EXPIRED', reason: 'NO_FOLLOW_THROUGH_WITHIN_DECAY', expiredAt: bar.start_ts };
  }
  return { ...out, state, barsRemaining: state === 'PENDING' ? M.decayBars - out.barsElapsed : null };
}

function confluence(setup, structure, atr) {
  if (!finite(setup.triggerLevel) || !finite(atr) || atr <= 0) return [];
  const anchor = setup.direction === 'BULLISH' ? setup.invalidationLevel + M.invalidationAtrBuffer * setup.atr : setup.invalidationLevel - M.invalidationAtrBuffer * setup.atr;
  const near = (kind, price) => (Math.abs(price - anchor) <= M.confluenceAtr * atr ? [{ kind, price, distanceAtr: round((price - anchor) / atr) }] : []);
  const profile = structure.profile.status === 'OK' ? structure.profile : null;
  return [
    ...structure.levels.levels.flatMap(level => near(`${level.role}_${level.touches}_TOUCH`, level.price)),
    ...(profile ? [...near('POC', profile.poc), ...near('VALUE_AREA_LOW', profile.valueAreaLow), ...near('VALUE_AREA_HIGH', profile.valueAreaHigh),
      ...profile.nodes.flatMap(node => near(node.kind, node.price))] : []),
    ...structure.zones.filter(zone => zone.status !== 'BROKEN' && anchor >= zone.low - M.confluenceAtr * atr && anchor <= zone.high + M.confluenceAtr * atr)
      .map(zone => ({ kind: `${zone.kind}_ZONE`, price: zone.kind === 'DEMAND' ? zone.high : zone.low, distanceAtr: 0 })),
  ];
}

// The contiguous tail of a bar list: analysis never bridges a coverage gap.
export function contiguousTail(input) {
  if (!validBars(input) || !input.length) return { bars: [], excluded: Array.isArray(input) ? input.length : 0 };
  let tail = input.length - 1;
  while (tail > 0 && contiguous(input, tail - 1, tail)) tail -= 1;
  return { bars: input.slice(tail), excluded: tail };
}

export function analyzeStructure(input, patterns = [], { trades = null } = {}) {
  if (!validBars(input)) return { model: M.version, status: 'INVALID_BARS', bars: Array.isArray(input) ? input.length : 0 };
  // Only the contiguous tail is analysed: ATR, swings, zones and the profile never bridge a coverage gap.
  const { bars, excluded } = contiguousTail(input);
  if (bars.length < M.atrPeriod + 2) return { model: M.version, status: 'INSUFFICIENT_CONTIGUOUS_BARS', bars: bars.length, required: M.atrPeriod + 2, excludedBeforeGap: excluded };
  const atrs = atrSeries(bars);
  const atr = atrs.at(-1);
  // Traded-at-price when the caller supplies the window's trades (Coinbase); otherwise the declared OHLC approximation.
  const fromTrades = typeof trades === 'function' ? trades(bars[0].start_ts, bars.at(-1).start_ts + (bars.at(-1).interval_seconds ?? 60)) : trades;
  const exact = Array.isArray(fromTrades) ? tradeVolumeProfile(fromTrades, bars) : null;
  const profile = exact?.status === 'OK' ? exact : { ...volumeProfile(bars), ...(exact ? { tradeProfileStatus: exact.status } : {}), ...(fromTrades === 'CAPPED' ? { tradeProfileStatus: 'TRADE_CAP_EXCEEDED' } : {}) };
  const structure = { profile, levels: supportResistance(bars, atr), zones: supplyDemandZones(bars, atrs) };
  const setups = patterns.filter(p => p && finite(p.time) && finite(p.value)).map(pattern => {
    const setup = setupLifecycle(bars, atrs, pattern);
    return { ...setup, confluence: confluence(setup, structure, atr) };
  });
  return { model: M.version, parameters: M, status: 'OK', asOfBar: bars.at(-1).start_ts, bars: bars.length, contiguousFrom: bars[0].start_ts, excludedBeforeGap: excluded,
    atr: round(atr), ...structure, setups,
    note: 'Closed contiguous bars only. Setup states are rule outcomes, not probabilities; the volume profile spreads bar volume across each range.' };
}
