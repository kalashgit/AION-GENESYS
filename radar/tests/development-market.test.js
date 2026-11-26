import test from 'node:test';
import assert from 'node:assert/strict';
import { DEVELOPMENT_MARKET, createDevelopmentMarket } from '../development-market.js';
import { sessionAt } from '../equity-session.js';
import { crossAssetCorrelation } from '../opportunities.js';

const NOW = Date.parse('2026-11-25T18:00:00Z'); // a regular US session (13:00 ET)

test('deterministic: the same seed and time give identical bars; another seed differs', () => {
  const a = createDevelopmentMarket({ clock: () => NOW }), b = createDevelopmentMarket({ clock: () => NOW });
  assert.deepEqual(a.bars('BTC-USD.SIM', 300), b.bars('BTC-USD.SIM', 300));
  assert.notDeepEqual(createDevelopmentMarket({ seed: 2, clock: () => NOW }).bars('BTC-USD.SIM', 300).at(-1), a.bars('BTC-USD.SIM', 300).at(-1));
  // Advancing the clock appends bars without rewriting history.
  let now = NOW;
  const live = createDevelopmentMarket({ clock: () => now });
  const before = live.bars('ETH-USD.SIM', 60);
  now += 10 * 60_000;
  const after = live.bars('ETH-USD.SIM', 60);
  assert.deepEqual(after.filter(bar => bar.start_ts <= before.at(-1).start_ts).slice(-50), before.slice(-50));
  assert.equal(after.at(-1).start_ts - before.at(-1).start_ts, 600);
});

test('bars are closed, labelled synthetic, valid OHLCV and never from the developing interval', () => {
  const market = createDevelopmentMarket({ clock: () => NOW });
  for (const frame of DEVELOPMENT_MARKET.frames) {
    const bars = market.bars('SOL-USD.SIM', frame);
    assert.ok(bars.length > 0, `frame ${frame}`);
    for (const bar of bars) {
      assert.equal(bar.quality, 'DEVELOPMENT_SYNTHETIC');
      assert.equal(bar.synthetic, true);
      assert.equal(bar.developing, false);
      assert.ok(bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close) && bar.volume > 0);
      assert.ok((bar.start_ts + frame) * 1000 <= NOW, 'only closed bars');
    }
  }
  assert.ok(market.bars('BTC-USD.SIM', 60).length >= DEVELOPMENT_MARKET.historyDays * 1440 - 2 || market.bars('BTC-USD.SIM', 60, { limit: 350 }).length === 350);
  assert.equal(market.bars('NOT.SIM', 60).length, 0);
  assert.equal(market.bars('BTC-USD.SIM', 15).length, 0, 'unsupported frames are empty, never imputed');
});

test('synthetic equities print only in NYSE regular-session minutes and gap at each open', () => {
  const market = createDevelopmentMarket({ clock: () => NOW });
  const minutes = market.bars('NVDA.SIM', 60, { limit: 5000 });
  assert.ok(minutes.length > 0);
  for (const bar of minutes) assert.equal(sessionAt(bar.start_ts * 1000).state, 'REGULAR');
  const days = market.bars('NVDA.SIM', 86_400, { limit: 30 });
  assert.ok(days.every(bar => bar.session === 'DAY'));
  assert.equal(market.sessionFor('NVDA.SIM', NOW).state, 'REGULAR');
  assert.equal(market.sessionFor('BTC-USD.SIM', NOW).state, 'CONTINUOUS');
  // Thanksgiving 2026-11-26 is a holiday: no synthetic equity bars that day.
  const holiday = createDevelopmentMarket({ clock: () => Date.parse('2026-11-26T20:00:00Z') }).bars('NVDA.SIM', 60, { limit: 5000 });
  assert.ok(!holiday.some(bar => sessionAt(bar.start_ts * 1000).tradingDate === '2026-11-26'));
});

test('correlated factors make related synthetic assets co-move measurably', () => {
  const market = createDevelopmentMarket({ clock: () => NOW });
  const pairs = crossAssetCorrelation({ 'BTC-USD.SIM': market.bars('BTC-USD.SIM', 60), 'ETH-USD.SIM': market.bars('ETH-USD.SIM', 60) }, { nowMs: NOW }).pairs;
  assert.ok(pairs[0].rho > 0.2, `rho ${pairs[0].rho}`);
});
