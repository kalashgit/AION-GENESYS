// Pure event-time OHLC aggregation. Missing buckets remain missing.
export const intervals = [15, 30, 60, 300, 900, 3600];
export const intervalLabel = seconds => seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${seconds / 60}m` : `${seconds / 3600}h`;
export const rangeDuration = range => ({ live: 3600000, four: 14400000, day: 86400000, week: 604800000 })[range];
export function appendTick(series, seconds, price, timestamp, maxCount = 5000, size) {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  if (!(price > 0) || !Number.isFinite(price) || !Number.isFinite(timestamp)) return;
  const t = Math.floor(timestamp / (seconds * 1000)) * seconds * 1000;
  let lo = 0, hi = series.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (series[mid].t < t) lo = mid + 1; else hi = mid; }
  let c = series[lo];
  if (!c || c.t !== t) {
    c = { t, o: price, h: price, l: price, c: price, firstEvent: timestamp, lastEvent: timestamp };
    if (Number.isFinite(size) && size >= 0) c.v = size;
    series.splice(lo, 0, c);
  } else {
    // Closed exchange bars are authoritative; replayed trades must not add volume.
    if (c.finalized) return c;
    c.h = Math.max(c.h, price); c.l = Math.min(c.l, price);
    if (timestamp < (c.firstEvent ?? t)) { c.o = price; c.firstEvent = timestamp; }
    if (timestamp >= (c.lastEvent ?? t)) { c.c = price; c.lastEvent = timestamp; }
    // Unknown volume stays unknown; never invent volume for legacy cache.
    if (c.v != null && Number.isFinite(size) && size >= 0) c.v += size; else delete c.v;
  }
  if (series.length > maxCount) series.splice(0, series.length - maxCount);
  return c;
}
export function aggregateCandles(candles, seconds) {
  const grouped = new Map();
  for (const c of [...candles].sort((a,b) => a.t-b.t)) {
    const t = Math.floor(c.t / (seconds * 1000)) * seconds * 1000, p = grouped.get(t);
    if (!p) grouped.set(t, { ...c, t });
    else { p.h = Math.max(p.h,c.h); p.l = Math.min(p.l,c.l); p.c = c.c; p.lastEvent = c.lastEvent; if (p.v != null && c.v != null) p.v += c.v; else delete p.v; }
  }
  return [...grouped.values()];
}
export function parseCandles(rows, start, seconds, finish = Infinity) {
  const values = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [stamp,l,h,o,c,v] = row.map(Number), t = stamp * 1000;
    if (Number.isFinite(seconds) && seconds > 0 && t % (seconds * 1000) === 0 && [t,l,h,o,c].every(Number.isFinite) && l > 0 && h >= Math.max(o,c,l) && l <= Math.min(o,c) && t >= start && t <= finish) {
      values.set(t,{t,o,h,l,c,...(Number.isFinite(v) && v >= 0 ? {v} : {})});
    }
  }
  return [...values.values()].sort((a,b)=>a.t-b.t);
}
export function gapCount(candles, seconds) { return candles.reduce((n,c,i)=> n + (i > 0 && c.t - candles[i-1].t > seconds * 1000 ? 1 : 0),0); }
export function historyWindows(start, finish, seconds) {
  const step = seconds * 1000, result = [];
  for (let t = Math.floor(start / step) * step; t < finish; t += 299 * step) result.push([t,Math.min(finish,t + 299 * step)]);
  return result;
}

// Never let an incomplete browser bucket replace a completed exchange candle.
export function mergeHistory(historical, observed, maxCount = 5000) {
  const combined = new Map(observed.map(c => [c.t, { ...c }]));
  for (const c of historical) combined.set(c.t, { ...c, finalized: true });
  return [...combined.values()].sort((a,b) => a.t-b.t).slice(-maxCount);
}
export function closedCandles(candles, seconds, now) {
  return candles.filter(c => c.t + seconds * 1000 <= now).map(c => ({ ...c, finalized: true }));
}
