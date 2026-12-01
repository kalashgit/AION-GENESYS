// Sweep 3 market internals from bars Genesis already holds (no new requests): the macro proxies and sector ETFs (IEX),
// relative strength against SPY, crypto against BTC, and how unusual each proxy's last 15 minutes are.
//
// - Session change: equities from the first to the latest bar of the latest NYSE regular session in the loaded 5-minute
//   bars (marked partial when the session's opening bar is missing); crypto from 00:00 UTC (a convention, no session).
// - z15: the last 15-minute log return divided by (standard deviation of 1-minute log returns over up to the last 240
//   minutes x sqrt 15). It assumes independent minutes, which understates fat tails: a measure of how unusual, not a
//   probability. Needs 60 returns and the bar exactly 15 minutes back.
// - Relative strength: difference in percentage change over the same window and session; nothing is estimated.
import { PROXIES, BENCHMARK, symbolOf } from '../terminal/market-proxies.js';
import { sessionAt } from './equity-session.js';

export const INTERNALS = Object.freeze({ version: 'genesis-market-internals/1', minReturns: 60, maxReturns: 240, flagZ: 2, alertZ: 3 });
const I = INTERNALS;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 6) => (finite(value) ? Number(value.toFixed(digits)) : null);

export function z15(bars) {
  const last = bars?.at(-1);
  if (!last) return null;
  const back = bars.find(bar => bar.start_ts === last.start_ts - 900);
  if (!back || !(back.close > 0) || !(last.close > 0)) return null;
  const returns = [];
  for (let i = 1; i < bars.length; i += 1) {
    if (bars[i].start_ts - bars[i - 1].start_ts === 60 && bars[i].close > 0 && bars[i - 1].close > 0) returns.push(Math.log(bars[i].close / bars[i - 1].close));
  }
  const recent = returns.slice(-I.maxReturns);
  if (recent.length < I.minReturns) return null;
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  const sd = Math.sqrt(recent.reduce((a, r) => a + (r - mean) ** 2, 0) / (recent.length - 1));
  return sd > 0 ? Math.log(last.close / back.close) / (sd * Math.sqrt(15)) : null;
}

// Change over the latest NYSE regular session (equities) or UTC day (crypto). `latest` may be a fresher 1-minute close.
export function sessionMove(bars5, { equity, latest = null } = {}) {
  if (!bars5?.length) return null;
  if (equity) {
    const tagged = bars5.map(bar => ({ bar, s: sessionAt(bar.start_ts * 1000) })).filter(x => x.s.state === 'REGULAR');
    if (!tagged.length) return null;
    const date = tagged.at(-1).s.tradingDate;
    const day = tagged.filter(x => x.s.tradingDate === date);
    const first = day[0], lastBar = day.at(-1).bar;
    const close = latest && latest.start_ts > lastBar.start_ts && sessionAt(latest.start_ts * 1000).tradingDate === date && sessionAt(latest.start_ts * 1000).state === 'REGULAR' ? latest.close : lastBar.close;
    return { basis: 'NYSE_REGULAR_SESSION', date, change: round(close / first.bar.open - 1), partial: first.bar.start_ts * 1000 !== first.s.regularOpenMs };
  }
  const lastBar = bars5.at(-1);
  const midnight = Math.floor(lastBar.start_ts / 86_400) * 86_400;
  const day = bars5.filter(bar => bar.start_ts >= midnight);
  const close = latest && latest.start_ts > lastBar.start_ts ? latest.close : lastBar.close;
  return { basis: 'UTC_DAY', date: new Date(midnight * 1000).toISOString().slice(0, 10), change: round(close / day[0].open - 1), partial: day[0].start_ts !== midnight };
}

// rows: the pressure board's instrument rows (barsByFrame keyed by seconds); tickers: its ticker rows (state, 15/60 m change).
export function marketInternals(rows, tickers, nowMs = Date.now()) {
  const byInstrument = new Map(tickers.map(t => [t.instrument, t]));
  const measure = row => {
    const bars1 = (row.barsByFrame?.[60] ?? []).filter(bar => (bar.start_ts + 60) * 1000 <= nowMs);
    const ticker = byInstrument.get(row.instrument) ?? {};
    const equity = /\.(IEX|SIM)$/.test(row.instrument) && !/-USD\./.test(row.instrument);
    return { instrument: row.instrument, symbol: symbolOf(row.instrument), state: ticker.state ?? 'UNAVAILABLE', last: ticker.last ?? null,
      change15m: ticker.change15m ?? null, change60m: ticker.change60m ?? null, z15: round(z15(bars1), 3),
      session: sessionMove(row.barsByFrame?.[300] ?? [], { equity, latest: bars1.at(-1) ?? null }) };
  };
  const measured = rows.filter(row => !row.unavailableReason).map(measure);
  const find = symbol => measured.find(m => m.symbol === symbol && /\.(IEX|SIM)$/.test(m.instrument)) ?? null;
  const spy = find(BENCHMARK);
  const fresh = m => m.state === 'LIVE' || m.state === 'SIMULATED';
  const rs = (a, b, key) => (finite(a?.[key]) && finite(b?.[key]) ? round(a[key] - b[key]) : null);
  const rsSession = (a, b) => (a?.session && b?.session && a.session.date === b.session.date ? round(a.session.change - b.session.change) : null);
  const macro = measured.filter(m => PROXIES[m.symbol]?.role === 'MACRO' && /\.(IEX|SIM)$/.test(m.instrument)).map(m => ({ ...m, ...PROXIES[m.symbol],
    fresh: fresh(m), unusual: fresh(m) && finite(m.z15) && Math.abs(m.z15) >= I.flagZ }));
  const sectors = measured.filter(m => PROXIES[m.symbol]?.role === 'SECTOR' && /\.(IEX|SIM)$/.test(m.instrument)).map(m => ({ ...m, label: PROXIES[m.symbol].label,
    fresh: fresh(m), rsSession: rsSession(m, spy), rs60: rs(m, spy, 'change60m') }));
  const btc = measured.find(m => /^BTC-USD/.test(m.instrument));
  const crypto = measured.filter(m => /^(ETH|SOL)-USD/.test(m.instrument)).map(m => ({ instrument: m.instrument, change60m: m.change60m,
    session: m.session, rs60VsBtc: rs(m, btc, 'change60m'), rsDayVsBtc: rsSession(m, btc) }));
  return { model: I.version, benchmark: spy ? { instrument: spy.instrument, session: spy.session, change60m: spy.change60m } : null,
    macro, sectors, crypto, thresholds: { flagZ: I.flagZ, alertZ: I.alertZ },
    note: 'ETF proxies on IEX, a single venue: not the indices themselves (no licensed DXY, VIX, yields or futures). z15 assumes independent minutes; relative strength is a difference in percentage change.' };
}
