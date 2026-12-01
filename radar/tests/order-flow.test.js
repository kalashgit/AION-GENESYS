import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDER_FLOW, createOrderFlow, syntheticOrderFlow } from '../order-flow.js';

const T0 = Date.parse('2026-12-01T12:00:00Z');
const trade = (id, sec, price, size, aggressor, takerOrderId) => ({ id, eventMs: T0 + sec * 1000, price: String(price), size: String(size), aggressor, takerOrderId });

test('fills of one taker order form one print; a new order id or a REST fill starts another', () => {
  const flow = createOrderFlow({ clock: () => T0 + 10_000 });
  flow.ingestTrades('BTC-USD', [
    trade(1, 1, 100, 0.5, 'BUY', 'aaaaaaaa-1'), trade(2, 1, 100.5, 0.25, 'BUY', 'aaaaaaaa-1'), trade(3, 1, 101, 0.25, 'BUY', 'aaaaaaaa-1'),
    trade(4, 2, 100.9, 0.1, 'SELL', 'bbbbbbbb-2'), trade(5, 3, 100.8, 0.2, 'SELL', undefined),
  ]);
  assert.equal(flow.ingestTrade('BTC-USD', trade(2, 1, 100.5, 0.25, 'BUY', 'aaaaaaaa-1')), false, 'a repeated trade id is ignored');
  const v = flow.view('BTC-USD', { nowMs: T0 + 10_000 });
  assert.equal(v.tape.length, 3);
  const [rest, second, first] = v.tape;
  assert.equal(first.fills, 3); assert.equal(first.size, 1); assert.equal(first.levels, 3); assert.equal(first.aggressor, 'BUY');
  assert.equal(first.notional, 100.38, '100×0.5 + 100.5×0.25 + 101×0.25 = 100.375, shown to the cent');
  assert.equal(second.aggressor, 'SELL'); assert.equal(second.aggregated, true);
  assert.equal(rest.aggregated, false, 'no order id: a single fill');
  assert.equal(v.threshold.basis, 'WARMING_UP');
  assert.equal(flow.view('BTC-USD', { minNotional: 60, nowMs: T0 + 10_000 }).tape.filter(p => p.large).length, 1, 'your own notional threshold');
});

test('delta, CVD and unknown volume per minute; nothing is assigned to a side that was not sent', () => {
  const flow = createOrderFlow();
  flow.ingestTrades('BTC-USD', [trade(1, 5, 100, 2, 'BUY'), trade(2, 20, 100, 0.5, 'SELL'), trade(3, 65, 101, 1, 'SELL'), trade(4, 70, 101, 3, undefined)]);
  const v = flow.view('BTC-USD', { nowMs: T0 + 90_000 });
  assert.deepEqual(v.delta.bars.map(b => [b.buy, b.sell, b.unknown, b.delta, b.cvd]), [[2, 0.5, 0, 1.5, 1.5], [0, 1, 3, -1, 0.5]]);
  assert.equal(v.delta.bars[1].open, true, 'the current minute is marked open');
  assert.equal(v.delta.unknownShare, 0.4615);
});

test('p99 threshold needs 500 prints; absorption fires only when heavy one-sided aggression does not move price', () => {
  const flow = createOrderFlow();
  let id = 0;
  // 70 minutes: small balanced flow, then 5 minutes of heavy selling while price holds.
  for (let m = 0; m < 70; m += 1) {
    const heavy = m >= 64 && m < 69;
    for (let k = 0; k < 8; k += 1) {
      // Normal minutes: 5 buys, 3 sells (delta +2). Buys print on the uptick, sells on the downtick (tick rule consistent).
      const sell = heavy ? k < 7 : k === 1 || k === 3 || k === 5;
      flow.ingestTrade('BTC-USD', trade(++id, m * 60 + k * 5, sell ? 100 : 100.01, heavy && sell ? 3 : 1, sell ? 'SELL' : 'BUY', `ord${String(id).padStart(6, '0')}`));
    }
  }
  const v = flow.view('BTC-USD', { nowMs: T0 + 70 * 60_000 });
  assert.equal(v.threshold.basis, 'P99_RECENT_PRINTS');
  assert.ok(v.threshold.samples >= ORDER_FLOW.minThresholdSamples);
  assert.equal(v.absorption.state, 'SELLING_ABSORBED', JSON.stringify(v.absorption));
  assert.ok(v.absorption.priceChange >= 0);
});

test('the side convention is checked against the tick rule and delta is withheld when contradicted', () => {
  const flow = createOrderFlow();
  let price = 100;
  for (let i = 1; i <= 300; i += 1) {
    const up = i % 2 === 0;
    price += up ? 0.5 : -0.5;
    // Deliberately inverted: upticks labelled SELL.
    flow.ingestTrade('ETH-USD', trade(i, i, price, 1, up ? 'SELL' : 'BUY'));
  }
  const v = flow.view('ETH-USD', { nowMs: T0 + 400_000 });
  assert.equal(v.side.state, 'CONTRADICTED');
  assert.equal(v.delta.state, 'WITHHELD_SIDE_CONTRADICTED');
  assert.ok(v.tape.every(p => p.aggressor === null), 'no colour on a side that cannot be trusted');
});

test('spread from best bid/ask: widening against the 5-minute median, stale after 30 s', () => {
  const flow = createOrderFlow();
  flow.ingestTrade('SOL-USD', trade(1, 0, 200, 1, 'BUY'));
  for (let i = 0; i < 40; i += 1) flow.ingestQuote('SOL-USD', { bid: 199.99, ask: 200.01, receivedMs: T0 + i * 1000 });
  assert.equal(flow.view('SOL-USD', { nowMs: T0 + 40_000 }).spread.state, 'NORMAL');
  flow.ingestQuote('SOL-USD', { bid: 199.9, ask: 200.1, receivedMs: T0 + 41_000 });
  const wide = flow.view('SOL-USD', { nowMs: T0 + 41_000 }).spread;
  assert.equal(wide.state, 'WIDENING'); assert.equal(wide.bps, 10); assert.equal(wide.medianBps5m, 1);
  assert.equal(flow.view('SOL-USD', { nowMs: T0 + 80_000 }).spread.state, 'STALE');
  assert.equal(flow.ingestQuote('SOL-USD', { bid: 201, ask: 200, receivedMs: T0 }), false, 'a crossed quote is rejected');
});

test('depth: book from snapshot and updates, levels within 1% of mid, walls at 4x the median level', () => {
  const flow = createOrderFlow();
  flow.ingestTrade('BTC-USD', trade(1, 0, 100, 1, 'BUY'));
  flow.bookSnapshot('BTC-USD', { bids: [['99.9', '1'], ['99.8', '1'], ['99.7', '9'], ['90', '50']], asks: [['100.1', '1'], ['100.2', '1'], ['100.3', '1']], receivedMs: T0 });
  flow.bookUpdate('BTC-USD', { changes: [['buy', '99.8', '0'], ['sell', '100.4', '12'], ['sell', '100.1', '2']], receivedMs: T0 + 100 });
  const d = flow.view('BTC-USD', { nowMs: T0 + 200 }).depth;
  assert.equal(d.state, 'LIVE');
  assert.deepEqual(d.bids, [[99.9, 1], [99.7, 9]], '99.8 removed; 90 is outside the 1% band');
  assert.deepEqual(d.asks.map(a => a[0]), [100.1, 100.2, 100.3, 100.4]);
  assert.deepEqual(d.walls.map(w => `${w.side}@${w.price}`), ['ASK@100.4']);
  assert.equal(flow.view('BTC-USD', { nowMs: T0 + 60_000 }).depth.state, 'STALE');
});

test('development order flow is synthetic, labelled and deterministic', () => {
  const bars = Array.from({ length: 90 }, (_, i) => ({ start_ts: T0 / 1000 + i * 60, open: 100 + i, close: 100.5 + i, high: 101 + i, low: 99.5 + i, volume: 10 }));
  const a = syntheticOrderFlow('BTC-USD.SIM', bars, T0 + 91 * 60_000), b = syntheticOrderFlow('BTC-USD.SIM', bars, T0 + 91 * 60_000);
  assert.equal(a.mode, 'DEVELOPMENT_SYNTHETIC');
  assert.match(a.note, /not market data/);
  assert.deepEqual(a, b);
  assert.ok(a.tape.length > 0 && a.delta.bars.length > 0);
});

test('quote rule for stocks: at or beyond the touch, then the midpoint side; stale, crossed or exact-mid quotes give no side', async () => {
  const { quoteRule } = await import('../order-flow.js');
  const q = { bid: 100, ask: 100.1, eventMs: 1000 };
  assert.equal(quoteRule(100.1, q, 1500), 'BUY');
  assert.equal(quoteRule(100.2, q, 1500), 'BUY', 'through the ask');
  assert.equal(quoteRule(100, q, 1500), 'SELL');
  assert.equal(quoteRule(100.07, q, 1500), 'BUY', 'above the midpoint');
  assert.equal(quoteRule(100.03, q, 1500), 'SELL');
  assert.equal(quoteRule(100.05, q, 1500), null, 'exactly at the midpoint');
  assert.equal(quoteRule(100.1, q, 2500), null, 'the quote is older than 1 s');
  assert.equal(quoteRule(100.1, q, 900), null, 'the quote came after the trade');
  assert.equal(quoteRule(100, { bid: 100, ask: 100 }), null, 'locked');
  assert.equal(quoteRule(100, undefined), null);
});
