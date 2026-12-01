import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERNALS, marketInternals, sessionMove, z15 } from '../market-internals.js';
import { INTERNALS_TIERS, PROXIES, proxyOf } from '../../terminal/market-proxies.js';

const open = Date.parse('2026-12-01T14:30:00Z') / 1000; // NYSE 09:30 EST
const bar = (t, close, o = close) => ({ start_ts: t, open: o, high: Math.max(o, close), low: Math.min(o, close), close, volume: 1 });

test('z15 scales the last 15 minutes by recent 1-minute volatility and needs 60 returns', () => {
  const bars = [];
  let p = 100;
  for (let i = 0; i < 120; i += 1) { p *= Math.exp(i % 2 ? 0.001 : -0.001); bars.push(bar(open + i * 60, p)); }
  // sd of alternating +/-0.001 returns ~0.001; a +1.5% move over 15 minutes is far outside.
  const jump = [...bars.slice(0, -15), ...bars.slice(-15).map((b, k) => ({ ...b, close: b.close * Math.exp(0.001 * (k + 1)) }))];
  const z = z15(jump);
  assert.ok(z > 3, `z=${z}`);
  assert.ok(Math.abs(z15(bars)) < 1, 'a quiet hour is not unusual');
  assert.equal(z15(bars.slice(-50)), null, 'fewer than 60 returns: not measured');
  assert.equal(z15(bars.filter((_, i) => i !== 104)), null, 'the bar 15 minutes back is missing');
});

test('session change follows the NYSE regular session and says when the opening bar is missing', () => {
  const five = [bar(open - 600, 99, 99), bar(open, 101, 100), bar(open + 300, 102), bar(open + 600, 103)];
  const s = sessionMove(five, { equity: true });
  assert.equal(s.date, '2026-12-01'); assert.equal(s.change, 0.03); assert.equal(s.partial, false, 'pre-market bar ignored');
  const late = sessionMove(five.slice(2), { equity: true });
  assert.equal(late.partial, true);
  const fresher = sessionMove(five, { equity: true, latest: bar(open + 840, 105) });
  assert.equal(fresher.change, 0.05, 'a fresher 1-minute close in the same session is used');
  const crypto = sessionMove([bar(Date.parse('2026-12-01T00:00:00Z') / 1000, 101, 100), bar(Date.parse('2026-12-01T00:05:00Z') / 1000, 99)], { equity: false });
  assert.equal(crypto.basis, 'UTC_DAY'); assert.equal(crypto.change, -0.01); assert.equal(crypto.partial, false);
});

test('internals: macro proxies flagged by z, sectors against SPY, crypto against BTC; nothing invented for missing data', () => {
  const now = (open + 130 * 60) * 1000;
  const series = (drift, jump = 0) => {
    const out = []; let p = 100;
    for (let i = 0; i < 120; i += 1) { p *= Math.exp((i % 2 ? 0.0005 : -0.0005) + drift + (i >= 105 ? jump : 0)); out.push(bar(open + i * 60, p, i ? out[i - 1].close : p)); }
    return out;
  };
  const five = s => s.filter((_, i) => i % 5 === 0).map(b => ({ ...b }));
  const rows = [['SPY.SIM', series(0.0001)], ['XLK.SIM', series(0.0003)], ['UUP.SIM', series(0, 0.002)], ['BTC-USD.SIM', series(0.0002)], ['ETH-USD.SIM', series(0.0004)]]
    .map(([instrument, b]) => ({ instrument, barsByFrame: { 60: b, 300: five(b) } }));
  const tickers = rows.map(r => { const b = r.barsByFrame[60]; return { instrument: r.instrument, state: 'SIMULATED', last: b.at(-1).close,
    change15m: b.at(-1).close / b.at(-16).close - 1, change60m: b.at(-1).close / b.at(-61).close - 1 }; });
  const out = marketInternals(rows, tickers, now);
  const uup = out.macro.find(m => m.symbol === 'UUP');
  assert.equal(uup.label, 'Dollar'); assert.equal(uup.proxyFor, 'US Dollar Index (DXY)');
  assert.ok(uup.z15 >= INTERNALS.alertZ, `UUP z ${uup.z15}`); assert.equal(uup.unusual, true);
  const xlk = out.sectors.find(s => s.symbol === 'XLK');
  assert.ok(xlk.rs60 > 0, 'technology stronger than SPY over the hour');
  assert.ok(xlk.rsSession > 0);
  const eth = out.crypto.find(c => /^ETH/.test(c.instrument));
  assert.ok(eth.rs60VsBtc > 0);
  assert.equal(out.benchmark.instrument, 'SPY.SIM');
  assert.match(out.note, /not the indices themselves/);
  const stale = marketInternals(rows, tickers.map(t => ({ ...t, state: 'STALE' })), now).macro.find(m => m.symbol === 'UUP');
  assert.equal(stale.unusual, false, 'a stale proxy never raises a flag');
});

test('proxy registry: every tier symbol is described, tiers fit the probe steps with the default five', () => {
  for (const symbol of INTERNALS_TIERS.sectors) assert.ok(PROXIES[symbol], symbol);
  assert.equal(5 + INTERNALS_TIERS.macro.length, 10);
  assert.equal(5 + INTERNALS_TIERS.sectors.length, 20);
  assert.equal(PROXIES.IEF.inverse, true);
  assert.equal(proxyOf('UUP.IEX').role, 'MACRO');
  assert.equal(proxyOf('XLK.SIM').role, 'SECTOR');
  assert.equal(proxyOf('NVDA.IEX'), null);
  assert.equal(proxyOf('UUP'), null, 'only venue-suffixed instruments are proxies');
});
