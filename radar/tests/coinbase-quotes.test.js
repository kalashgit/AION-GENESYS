import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openChannel } from '../coinbase-quotes.js';
import { createOrderFlow, orderFlow } from '../order-flow.js';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

class FakeSocket {
  constructor(url) { this.url = url; this.sent = []; this.handlers = {}; FakeSocket.last = this; queueMicrotask(() => this.emit('open')); }
  addEventListener(type, fn) { (this.handlers[type] ??= []).push(fn); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.emit('close'); }
  emit(type, data) { for (const fn of this.handlers[type] ?? []) fn(data === undefined ? {} : { data: JSON.stringify(data) }); }
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('the ticker socket subscribes to ticker only and feeds best bid/ask into the order-flow engine', async () => {
  const flow = createOrderFlow(), states = [];
  const conn = openChannel('ticker', ['BTC-USD'], { Socket: FakeSocket, flow, clock: () => 1_000_000, onState: s => states.push(s) });
  await tick();
  const socket = FakeSocket.last;
  assert.deepEqual(socket.sent, [{ type: 'subscribe', product_ids: ['BTC-USD'], channels: ['ticker'] }]);
  socket.emit('message', { type: 'subscriptions', channels: [] });
  flow.ingestTrade('BTC-USD', { id: 1, eventMs: 1_000_000, price: '100', size: '1', aggressor: 'BUY' });
  socket.emit('message', { type: 'ticker', product_id: 'BTC-USD', best_bid: '99.99', best_ask: '100.01', best_bid_size: '2', best_ask_size: '3', time: '2026-12-01T12:00:00Z' });
  socket.emit('message', { type: 'ticker', product_id: 'DOGE-USD', best_bid: '1', best_ask: '2' });
  const view = flow.view('BTC-USD', { nowMs: 1_000_100 });
  assert.equal(view.spread.bid, 99.99); assert.equal(view.spread.ask, 100.01); assert.equal(view.spread.basis, 'COINBASE_BEST_BID_ASK_LIVE_NOT_STORED');
  assert.ok(states.includes('LIVE'));
  conn.close();
  assert.deepEqual(await conn.done, { rejected: null });
});

test('a Coinbase rejection is reported with its text and closes only that socket', async () => {
  const flow = createOrderFlow(), states = [];
  const conn = openChannel('level2_batch', ['BTC-USD'], { Socket: FakeSocket, flow, onState: (s, e) => states.push([s, e]) });
  await tick();
  FakeSocket.last.emit('message', { type: 'error', message: 'Failed to subscribe', reason: 'level2_batch channel requires authentication' });
  const result = await conn.done;
  assert.equal(result.rejected, 'Failed to subscribe: level2_batch channel requires authentication');
  assert.deepEqual(states.at(-1), ['REJECTED', result.rejected]);
});

test('depth snapshot and updates build the book', async () => {
  const flow = createOrderFlow({ clock: () => 5000 });
  const conn = openChannel('level2_batch', ['ETH-USD'], { Socket: FakeSocket, flow, clock: () => 5000 });
  await tick();
  flow.ingestTrade('ETH-USD', { id: 1, eventMs: 5000, price: '3000', size: '1', aggressor: 'SELL' });
  FakeSocket.last.emit('message', { type: 'snapshot', product_id: 'ETH-USD', bids: [['2999', '1'], ['2998', '20']], asks: [['3001', '1']] });
  FakeSocket.last.emit('message', { type: 'l2update', product_id: 'ETH-USD', changes: [['sell', '3002', '2']], time: '2026-12-01T12:00:00Z' });
  const depth = flow.view('ETH-USD', { nowMs: 5000 }).depth;
  assert.deepEqual(depth.asks, [[3001, 1], [3002, 2]]);
  assert.equal(depth.walls.length, 0, 'two bid levels: 20 is not 4x their median of 10.5');
  conn.close();
});

test('the order-flow route: synthetic in DEVELOPMENT, seeded from stored trades in live mode, honest for equities', async () => {
  const { createDevelopmentMarket } = await import('../development-market.js');
  const db = openDatabase(':memory:');
  const now = Date.now();
  let id = 100;
  for (let i = 0; i < 30; i += 1) {
    const ms = now - (30 - i) * 30_000;
    const raw = { trade_id: ++id, time: new Date(ms).toISOString(), price: (90_000 + i).toFixed(2), size: '0.01', sequence: id, product_id: 'BTC-USD', side: i % 3 ? 'sell' : 'buy',
      taker_order_id: `abcdef12-0000-0000-0000-${String(id).padStart(12, '0')}` };
    const trade = normalizeCoinbaseTrade(raw, 'BTC-USD', ms + 5, 'WS_MATCHES');
    persistSentinelTrades(db, 'BTC-USD', [trade], ms + 10);
  }
  orderFlow.reset();
  const live = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, fixtureMode: false, officialSources: [] });
  const dev = createApp(db, { mode: 'DEVELOPMENT', development: createDevelopmentMarket({ clock: () => now }), fixtureMode: false, officialSources: [] });
  for (const server of [live, dev]) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); }
  try {
    const body = await (await fetch(`http://127.0.0.1:${live.address().port}/api/orderflow?instrument=BTC-USD`)).json();
    assert.equal(body.status, 'OK');
    assert.equal(body.tape.length, 30, 'seeded from the last hour of stored trades after a restart');
    assert.equal(body.tape.filter(p => p.aggressor === 'BUY').length, 20, 'maker sell → aggressive buy');
    assert.ok(body.feeds.ticker.state);
    assert.equal((await fetch(`http://127.0.0.1:${live.address().port}/api/orderflow?instrument=NOPE`)).status, 400);
    const synthetic = await (await fetch(`http://127.0.0.1:${dev.address().port}/api/orderflow?instrument=BTC-USD.SIM`)).json();
    assert.equal(synthetic.mode, 'DEVELOPMENT_SYNTHETIC');
  } finally { for (const server of [live, dev]) server.close(); db.close(); orderFlow.reset(); }
});
