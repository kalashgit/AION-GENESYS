// Genesis market intelligence (directive III; guide Part VIII; UX spec indicators): trend strength, VWAP, market
// structure, liquidity and multi-timeframe alignment over closed, contiguous bars. Pure functions; every output depends
// only on the bars passed in. Measurements, not forecasts: no value here is a probability or an expected return.
//
// Conventions (declared, pending independent review):
//   EMA: TA-Lib seed (SMA of the first `period` values). ADX/DMI: Wilder smoothing as in TA-Lib (first DX at index
//   `period`, first ADX at 2*period-1). ADX strength bands 20/25/40 follow Wilder's common reading.
//   VWAP: typical price (H+L+C)/3 weighted by bar volume, reset at a declared anchor. Equities: NYSE regular session
//   (verified calendar); crypto: UTC day (a convention, crypto has no session). Never computed without real volume.
//   Structure: confirmed swings only (a swing is usable once `wing` later bars have closed).
import { atrSeries, confirmedSwings, contiguousTail } from './market-structure.js';
import { sessionAt } from './equity-session.js';

export const INTELLIGENCE_MODEL = Object.freeze({
  version: 'genesis-market-intelligence/1',
  emaFast: 20, emaSlow: 50, adxPeriod: 14, atrPeriod: 14, swingWing: 2,
  adxBands: [20, 25, 40],          // WEAK < 20 <= DEVELOPING < 25 <= TRENDING < 40 <= STRONG
  equalLevelAtr: 0.1,              // Genesis: swing extremes within 0.1 ATR form an equal-highs/lows liquidity pool
  slopeBars: 5,                    // EMA20 slope measured over the last 5 bars, in ATR per bar
  minAlignedFrames: 2,
});
const M = INTELLIGENCE_MODEL;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => (finite(value) ? Number(value.toPrecision(10)) : null);

export function emaSeries(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i += 1) { ema += k * (values[i] - ema); out[i] = ema; }
  return out;
}

// Wilder DMI/ADX with the TA-Lib seeding.
export function adxSeries(bars, period = M.adxPeriod) {
  const n = bars.length;
  const plusDI = new Array(n).fill(null), minusDI = new Array(n).fill(null), adx = new Array(n).fill(null);
  if (n <= 2 * period) return { plusDI, minusDI, adx };
  let tr = 0, plus = 0, minus = 0;
  const step = i => {
    const up = bars[i].high - bars[i - 1].high, down = bars[i - 1].low - bars[i].low;
    return { tr: Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close)),
      plus: up > down && up > 0 ? up : 0, minus: down > up && down > 0 ? down : 0 };
  };
  for (let i = 1; i < period; i += 1) { const s = step(i); tr += s.tr; plus += s.plus; minus += s.minus; }
  const dx = [];
  for (let i = period; i < n; i += 1) {
    const s = step(i);
    tr = tr - tr / period + s.tr; plus = plus - plus / period + s.plus; minus = minus - minus / period + s.minus;
    const pdi = tr > 0 ? 100 * plus / tr : 0, mdi = tr > 0 ? 100 * minus / tr : 0;
    plusDI[i] = pdi; minusDI[i] = mdi;
    dx.push(pdi + mdi > 0 ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0);
    if (dx.length === period) adx[i] = dx.reduce((a, b) => a + b, 0) / period;
    else if (dx.length > period) adx[i] = (adx[i - 1] * (period - 1) + dx.at(-1)) / period;
  }
  return { plusDI, minusDI, adx };
}

// Session anchors. A null anchor means the bar is outside any VWAP session.
export const VWAP_ANCHORS = Object.freeze({
  UTC_DAY: { label: 'UTC-day anchored (convention; crypto has no session)', key: bar => Math.floor(bar.start_ts / 86_400) },
  NYSE_REGULAR: { label: 'NYSE regular-session anchored (verified calendar)', key: bar => {
    const session = sessionAt(bar.start_ts * 1000);
    return session.state === 'REGULAR' ? session.tradingDate : null;
  } },
});

export function vwapSeries(bars, anchor = VWAP_ANCHORS.UTC_DAY) {
  let key = null, pv = 0, pv2 = 0, volume = 0;
  return bars.map(bar => {
    const k = anchor.key(bar);
    if (k === null || !finite(bar.volume) || bar.volume < 0) { key = null; pv = pv2 = volume = 0; return null; }
    if (k !== key) { key = k; pv = pv2 = volume = 0; }
    const typical = (bar.high + bar.low + bar.close) / 3;
    pv += typical * bar.volume; pv2 += typical * typical * bar.volume; volume += bar.volume;
    if (!(volume > 0)) return null;
    const vwap = pv / volume, sd = Math.sqrt(Math.max(0, pv2 / volume - vwap * vwap));
    return { vwap, upper: vwap + sd, lower: vwap - sd, anchor: String(k) };
  });
}

// Swing labels (HH/HL/LH/LL/EH/EL), trend from the latest high and low, and break-of-structure events on closes.
export function marketStructure(input, { wing = M.swingWing } = {}) {
  const { bars } = contiguousTail(input);
  if (bars.length < M.atrPeriod + 2 * wing + 2) return { status: 'INSUFFICIENT_CONTIGUOUS_BARS', bars: bars.length, swings: [], events: [] };
  const atrs = atrSeries(bars, M.atrPeriod);
  const byConfirm = new Map();
  for (const swing of confirmedSwings(bars, wing)) {
    const at = swing.index + wing;
    if (!byConfirm.has(at)) byConfirm.set(at, []);
    byConfirm.get(at).push(swing);
  }
  const labelled = [], events = [];
  let lastHigh = null, lastLow = null, trend = 'UNDETERMINED', bias = null; // bias: direction of the last structure break
  const trendOf = () => {
    const h = [...labelled].reverse().find(s => s.kind === 'HIGH'), l = [...labelled].reverse().find(s => s.kind === 'LOW');
    if (!h?.label || !l?.label) return 'UNDETERMINED';
    if (h.label === 'HH' && l.label === 'HL') return 'UPTREND';
    if (h.label === 'LH' && l.label === 'LL') return 'DOWNTREND';
    return 'RANGE';
  };
  for (let t = 0; t < bars.length; t += 1) {
    for (const swing of byConfirm.get(t) ?? []) {
      const previous = swing.kind === 'HIGH' ? lastHigh : lastLow;
      const tolerance = M.equalLevelAtr * (atrs[swing.index] ?? atrs[t] ?? 0);
      const label = !previous ? null : Math.abs(swing.price - previous.price) <= tolerance ? (swing.kind === 'HIGH' ? 'EH' : 'EL')
        : swing.kind === 'HIGH' ? (swing.price > previous.price ? 'HH' : 'LH') : (swing.price > previous.price ? 'HL' : 'LL');
      const entry = { kind: swing.kind, label, time: bars[swing.index].start_ts, price: round(swing.price), confirmedAt: bars[t].start_ts, broken: false };
      labelled.push(entry);
      if (swing.kind === 'HIGH') lastHigh = { ...swing, entry }; else lastLow = { ...swing, entry };
      trend = trendOf();
    }
    const close = bars[t].close;
    const prevailing = bias ?? (trend === 'UPTREND' ? 'UP' : trend === 'DOWNTREND' ? 'DOWN' : null);
    if (lastHigh && !lastHigh.entry.broken && close > lastHigh.price && t > lastHigh.index + wing - 1) {
      lastHigh.entry.broken = true;
      events.push({ kind: prevailing === 'DOWN' ? 'CHOCH_UP' : 'BOS_UP', time: bars[t].start_ts, level: round(lastHigh.price), swingTime: lastHigh.entry.time, trendBefore: trend, biasBefore: prevailing });
      bias = 'UP';
    }
    if (lastLow && !lastLow.entry.broken && close < lastLow.price && t > lastLow.index + wing - 1) {
      lastLow.entry.broken = true;
      events.push({ kind: prevailing === 'UP' ? 'CHOCH_DOWN' : 'BOS_DOWN', time: bars[t].start_ts, level: round(lastLow.price), swingTime: lastLow.entry.time, trendBefore: trend, biasBefore: prevailing });
      bias = 'DOWN';
    }
  }
  return { status: 'OK', trend, bias, swings: labelled.slice(-12), events: events.slice(-8), lastEvent: events.at(-1) ?? null,
    note: 'Confirmed swings only. Bias is the direction of the last close beyond a confirmed swing: BOS continues it, CHoCH is the first break against it. Descriptive, not predictive.' };
}

// Equal highs/lows (resting liquidity) and their later sweep (wick through, close back) or break (close through).
export function liquidityPools(input, { wing = M.swingWing } = {}) {
  const { bars } = contiguousTail(input);
  if (bars.length < M.atrPeriod + 2 * wing + 2) return { status: 'INSUFFICIENT_CONTIGUOUS_BARS', pools: [] };
  const atrs = atrSeries(bars, M.atrPeriod);
  const pools = [];
  for (const kind of ['HIGH', 'LOW']) {
    const swings = confirmedSwings(bars, wing).filter(s => s.kind === kind);
    const used = new Set();
    for (let i = 0; i < swings.length; i += 1) {
      if (used.has(i)) continue;
      const scale = atrs[swings[i].index] ?? atrs.find(finite);
      if (!finite(scale)) continue;
      const members = [swings[i]];
      for (let j = i + 1; j < swings.length; j += 1) {
        if (!used.has(j) && Math.abs(swings[j].price - swings[i].price) <= M.equalLevelAtr * scale) { members.push(swings[j]); used.add(j); }
      }
      if (members.length < 2) continue;
      const level = kind === 'HIGH' ? Math.max(...members.map(m => m.price)) : Math.min(...members.map(m => m.price));
      const formedAt = Math.max(...members.map(m => m.index)) + wing;
      let status = 'RESTING', eventAt = null;
      for (let t = formedAt + 1; t < bars.length; t += 1) {
        const bar = bars[t];
        const through = kind === 'HIGH' ? bar.high > level : bar.low < level, closedThrough = kind === 'HIGH' ? bar.close > level : bar.close < level;
        if (closedThrough) { status = 'BROKEN'; eventAt = bar.start_ts; break; }
        if (through) { status = 'SWEPT'; eventAt = bar.start_ts; break; }
      }
      pools.push({ side: kind === 'HIGH' ? 'EQUAL_HIGHS' : 'EQUAL_LOWS', level: round(level), touches: members.length,
        formedAt: bars[Math.min(formedAt, bars.length - 1)].start_ts, status, eventAt,
        implication: status === 'SWEPT' ? (kind === 'HIGH' ? 'BEARISH_REJECTION' : 'BULLISH_REJECTION') : status === 'BROKEN' ? (kind === 'HIGH' ? 'BULLISH_BREAK' : 'BEARISH_BREAK') : null });
    }
  }
  pools.sort((a, b) => b.formedAt - a.formedAt);
  return { status: 'OK', equalLevelAtr: M.equalLevelAtr, pools: pools.slice(0, 8),
    note: 'Equal highs/lows mark where resting orders are plausible; a sweep is a wick through and close back, a break is a close through.' };
}

export function trendState(input) {
  const { bars } = contiguousTail(input);
  if (bars.length < M.emaSlow + 1) return { status: 'INSUFFICIENT_WARMUP', bars: bars.length, required: M.emaSlow + 1 };
  const closes = bars.map(bar => bar.close);
  const fast = emaSeries(closes, M.emaFast), slow = emaSeries(closes, M.emaSlow);
  const { plusDI, minusDI, adx } = adxSeries(bars, M.adxPeriod);
  const atr = atrSeries(bars, M.atrPeriod).at(-1);
  const last = bars.length - 1, close = closes[last];
  const slope = finite(fast[last - M.slopeBars]) && finite(atr) && atr > 0 ? (fast[last] - fast[last - M.slopeBars]) / M.slopeBars / atr : null;
  const direction = fast[last] > slow[last] && close > fast[last] ? 'UP' : fast[last] < slow[last] && close < fast[last] ? 'DOWN' : 'MIXED';
  const a = adx[last];
  const strength = !finite(a) ? 'UNMEASURED' : a < M.adxBands[0] ? 'WEAK' : a < M.adxBands[1] ? 'DEVELOPING' : a < M.adxBands[2] ? 'TRENDING' : 'STRONG';
  return { status: 'OK', asOfBar: bars[last].start_ts, direction, strength, ema20: round(fast[last]), ema50: round(slow[last]),
    ema20SlopeAtrPerBar: round(slope), adx: round(a), plusDI: round(plusDI[last]), minusDI: round(minusDI[last]), atr: round(atr) };
}

// Trend state per frame and how many usable frames agree. A count share, never a probability.
export function multiTimeframe(barsByFrame) {
  const frames = Object.entries(barsByFrame).map(([frame, bars]) => ({ frame: Number(frame), ...trendState(bars ?? []) }))
    .sort((a, b) => a.frame - b.frame);
  const usable = frames.filter(f => f.status === 'OK');
  const up = usable.filter(f => f.direction === 'UP').length, down = usable.filter(f => f.direction === 'DOWN').length;
  const alignment = usable.length < M.minAlignedFrames ? 'INSUFFICIENT' : up === usable.length ? 'ALIGNED_UP' : down === usable.length ? 'ALIGNED_DOWN'
    : up > down ? 'LEANING_UP' : down > up ? 'LEANING_DOWN' : 'MIXED';
  return { frames, usableFrames: usable.length, up, down, alignment, agreement: usable.length ? round((up - down) / usable.length) : null,
    note: 'Agreement is (up - down) / usable frames: a count of trend states, not a probability.' };
}

// Plausible stop clusters for the cockpit: the prior day's and today's high and low on the chart's own bars, and the nearest
// round numbers. A day counts only when the loaded bars reach back past its start (otherwise its high or low would be a
// partial-day value); today's levels then say "so far". Days follow the same session anchor as VWAP (UTC day for crypto,
// NYSE regular session for equities). Resting orders there are plausible, not observed: no order-book data is used.
export function stopClusters(input, { anchor = VWAP_ANCHORS.UTC_DAY } = {}) {
  const bars = (Array.isArray(input) ? input : []).filter(bar => bar && finite(bar.high) && finite(bar.low) && finite(bar.close) && finite(bar.start_ts))
    .sort((a, b) => a.start_ts - b.start_ts);
  const note = 'Plausible stop clusters: prior-day and today\'s highs and lows (only days whose start is inside the loaded bars) and the nearest round numbers. Not observed orders.';
  if (!bars.length) return { status: 'NO_BARS', levels: [], note };
  const days = [];
  for (const bar of bars) {
    const key = anchor.key(bar);
    if (key === null) continue;
    const day = days.at(-1);
    if (day && day.key === key) { day.high = Math.max(day.high, bar.high); day.low = Math.min(day.low, bar.low); day.last = bar.start_ts; }
    else days.push({ key, high: bar.high, low: bar.low, first: bar.start_ts, last: bar.start_ts });
  }
  const levels = [];
  const today = days.at(-1), prior = days.at(-2);
  if (today && days.length >= 2) {
    levels.push({ kind: 'DAY_HIGH', label: 'Day high so far', price: round(today.high) }, { kind: 'DAY_LOW', label: 'Day low so far', price: round(today.low) });
  }
  if (prior && days.length >= 3) {
    levels.push({ kind: 'PRIOR_DAY_HIGH', label: 'Prior day high', price: round(prior.high) }, { kind: 'PRIOR_DAY_LOW', label: 'Prior day low', price: round(prior.low) });
  }
  const close = bars.at(-1).close;
  if (close > 0) {
    const step = 10 ** (Math.floor(Math.log10(close)) - 1);
    const below = Math.floor(close / step) * step, above = below + step;
    for (const price of [below, above]) levels.push({ kind: 'ROUND_NUMBER', label: 'Round number', price: Number(price.toPrecision(12)) });
  }
  return { status: 'OK', anchor: anchor.label, levels, daysLoaded: days.length, note };
}

// One call for the analysis panel: trend, structure, liquidity and VWAP on the same closed bars.
export function analyzeIntelligence(bars, { anchor = VWAP_ANCHORS.UTC_DAY, volumeEligible = true } = {}) {
  const { bars: tail } = contiguousTail(bars);
  const vwap = volumeEligible && tail.length ? vwapSeries(tail, anchor) : [];
  const lastVwap = vwap.at(-1) ?? null;
  return { model: M.version, trend: trendState(bars), structure: marketStructure(bars), liquidity: liquidityPools(bars), stopClusters: stopClusters(bars, { anchor }),
    vwap: !volumeEligible ? { status: 'VOLUME_NOT_ELIGIBLE' } : lastVwap ? { status: 'OK', vwap: round(lastVwap.vwap), upper: round(lastVwap.upper), lower: round(lastVwap.lower),
      anchor: anchor.label, anchorKey: lastVwap.anchor,
      series: tail.map((bar, i) => (vwap[i] ? { time: bar.start_ts, vwap: round(vwap[i].vwap), upper: round(vwap[i].upper), lower: round(vwap[i].lower), anchor: vwap[i].anchor } : null)).filter(Boolean).slice(-350) }
      : { status: 'NO_ANCHORED_VOLUME', anchor: anchor.label } };
}
