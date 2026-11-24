import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { coinbaseSourceId, normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';
import { opportunityBoard } from '../opportunities.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');
const minutes = 90;

// Two contiguous trades per minute; BTC drifts up then impulses, ETH oscillates without a move.
function load(db, product, priceAt, firstId, untilMinute = minutes) {
  let id = firstId;
  for (let minute = 0; minute < untilMinute; minute += 1) {
    const batch = [10_000, 40_000].map(offset => {
      const ms = minute * 60_000 + offset;
      const raw = { trade_id: id, time: new Date(epoch + ms).toISOString(), price: priceAt(minute, offset).toFixed(2),
        size: '0.01', sequence: id + 1000, product_id: product };
      id += 1;
      return normalizeCoinbaseTrade(raw, product, epoch + ms + 5, 'WS_MATCHES');
    });
    persistSentinelTrades(db, product, batch, batch[1].receivedMs + 1);
  }
  for (let minute = 0; minute <= untilMinute; minute += 1) {
    db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, 'ok', ?, 2)")
      .run(`${coinbaseSourceId}:${product}`, new Date(epoch + minute * 60_000 + 50_000).toISOString(), new Date(epoch + minute * 60_000).toISOString());
  }
}

const btc = (minute, offset) => 90_000 * Math.exp(0.00015 * minute + (minute >= 84 ? 0.0025 * (minute - 83) : 0) + 0.0003 * Math.sin(minute * 1.7 + offset));
const eth = (minute, offset) => 3_000 * Math.exp(0.0006 * Math.sin(minute * 2.3 + offset / 7_000));

test('the live board ranks retained Sentinel bars causally and rejects instruments without healthy coverage', () => {
  const db = openDatabase(':memory:');
  try {
    load(db, 'BTC-USD', btc, 1);
    load(db, 'ETH-USD', eth, 10_000);
    const asOf = epoch + minutes * 60_000 + 55_000;
    const board = opportunityBoard(db, { coinbaseLive: true }, asOf);
    assert.equal(board.model, 'sentinel-attention/1');
    assert.equal(board.coverage.requested, 3);
    const sol = board.ineligible.find(item => item.instrument === 'SOL-USD');
    assert.ok(sol.reasons.includes('SOURCE_STALE') && sol.reasons.includes('NO_CLOSED_BARS'));
    const [first] = board.ranked;
    assert.equal(first.instrument, 'BTC-USD');
    assert.notEqual(first.phase, 'QUIET');
    assert.equal(first.basis, 'COINBASE_TRADE_LAST');
    assert.equal(first.feasibility.status, 'NO_EXECUTABLE_BROKER_QUOTE');
    assert.ok(board.ranked.find(item => item.instrument === 'ETH-USD'));
    assert.ok(board.computeMs >= 0);

    // Causal prefix: the board at an earlier cutoff equals the board built from only the data known then.
    const cutoff = epoch + 70 * 60_000 + 55_000;
    const prefix = openDatabase(':memory:');
    try {
      // Trades received in minute 70 (before the cutoff) are what close minute 69's bar, so they are known data.
      load(prefix, 'BTC-USD', btc, 1, 71);
      load(prefix, 'ETH-USD', eth, 10_000, 71);
      const strip = value => ({ ...value, computeMs: 0 });
      // Bars after the cutoff exist only in the full store; developing projections are excluded by closure time.
      // Limitation: bar heads are latest revisions, so a late correction recorded after a historical cutoff is not
      // filtered here. The route serves the current time only; bitemporal as-of boards remain open.
      const full = strip(opportunityBoard(db, { coinbaseLive: true }, cutoff));
      const known = strip(opportunityBoard(prefix, { coinbaseLive: true }, cutoff));
      assert.deepEqual(full.ranked.map(item => [item.instrument, item.score, item.phase]), known.ranked.map(item => [item.instrument, item.score, item.phase]));
    } finally { prefix.close(); }
  } finally { db.close(); }
});

test('read-only routes expose the board only in live mode and abstain on the hurdle without an executable quote', async () => {
  const db = openDatabase(':memory:');
  load(db, 'BTC-USD', btc, 1, 40);
  const live = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, fixtureMode: false, officialSources: [] });
  const synthetic = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  for (const server of [live, synthetic]) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); }
  const url = (server, path) => `http://127.0.0.1:${server.address().port}${path}`;
  try {
    const board = await fetch(url(live, '/api/opportunities'));
    assert.equal(board.status, 200);
    assert.equal((await board.json()).semantics, 'ATTENTION_PRIORITY_NOT_PROBABILITY');
    assert.equal((await fetch(url(synthetic, '/api/opportunities'))).status, 404);
    const abstain = await (await fetch(url(live, '/api/hurdle?instrument=BTC-USD&capital=1000&entryFeeRate=0.01&exitFeeRate=0.01'))).json();
    assert.equal(abstain.status, 'ABSTAIN');
    assert.equal(abstain.quoteBasis, 'NO_EXECUTABLE_BROKER_QUOTE');
    assert.deepEqual(abstain.missing, ['entryAsk', 'exitBid']);
    const scenario = await (await fetch(url(live, '/api/hurdle?capital=1000&entryAsk=100&exitBid=99.9&entryFeeRate=0.01&exitFeeRate=0.01&priceTick=0.01'))).json();
    assert.equal(scenario.status, 'SOLVED');
    assert.equal(scenario.quoteBasis, 'FOUNDER_SCENARIO_INPUT');
    assert.equal(scenario.requiredExitBidAtTick, '107.13');
    assert.equal((await fetch(url(live, '/api/hurdle?capital=1e3&entryAsk=1&exitBid=1&entryFeeRate=0&exitFeeRate=0'))).status, 400);
    assert.equal((await fetch(url(live, '/api/hurdle'), { method: 'POST' })).status, 404);
  } finally {
    for (const server of [live, synthetic]) server.close();
    db.close();
  }
});

test('an executable broker quote feeds the hurdle while a stale one abstains', async () => {
  const db = openDatabase(':memory:');
  let stale = false;
  const broker = { snapshot: () => ({ instruments: [{ id: 100000, symbol: 'BTC', marketInstrument: 'BTC-USD',
    quote: { bid: 90_000, ask: 90_150, stale, sourceAt: '2026-11-24T12:00:00.000Z' } }] }) };
  const server = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, fixtureMode: false, officialSources: [], broker });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const get = async () => (await fetch(`http://127.0.0.1:${server.address().port}/api/hurdle?instrument=BTC-USD&capital=1000&entryFeeRate=0.01&exitFeeRate=0.01`)).json();
  try {
    const solved = await get();
    assert.equal(solved.status, 'SOLVED');
    assert.equal(solved.quoteBasis, 'ETORO_BROKER_BID_ASK@2026-11-24T12:00:00.000Z');
    assert.ok(Number(solved.requiredMoveFromBid) > 0.05);
    stale = true;
    const withheld = await get();
    assert.equal(withheld.status, 'ABSTAIN');
    assert.equal(withheld.quoteBasis, 'ETORO_QUOTE_STALE');
    const board = opportunityBoard(db, { coinbaseLive: true, broker }, epoch);
    assert.equal(board.ranked.length + board.ineligible.length, 3);
  } finally { server.close(); db.close(); }
});
