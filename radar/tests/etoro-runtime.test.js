import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEtoroClient } from '../etoro-client.js';
import { createBrokerRuntime } from '../etoro-runtime.js';

const start = Date.parse('2026-11-24T12:05:00Z');
const readScopes = ['market-data', 'trade.real', 'money.balance', 'user-info'].map(scope => `etoro-public:${scope}:read`);
const secret = 'owned-example-token';
const fixtures = (credentials = { accessToken: secret }) => {
  const dir = mkdtempSync(join(tmpdir(), 'etoro-readonly-'));
  const path = join(dir, 'secret.json');
  writeFileSync(path, JSON.stringify(credentials), { mode: 0o600 });
  return { path, remove: () => rmSync(dir, { recursive: true, force: true }) };
};
const profile = { realCid: 42, scopes: readScopes };

test('broker requests are fixed GET routes, validate read-only grants, and obey Retry-After', async () => {
  const fixture = fixtures();
  try {
    let now = start;
    let scope = profile;
    let ran = 0;
    const read = createEtoroClient(fixture.path, { clock: () => now, fetchImpl: async (url, options) => {
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      assert.equal(url.origin, 'https://public-api.etoro.com');
      assert.equal(options.headers.Authorization, `Bearer ${secret}`);
      assert.match(options.headers['x-request-id'], /^[a-f0-9-]+$/i);
      ran++;
      return url.pathname === '/api/v1/me' ? Response.json(scope) : new Response(null, { status: 429, headers: { 'Retry-After': '10' } });
    } });
    await assert.rejects(read('placeOrder'), /OPERATION_NOT_ALLOWED/);
    assert.equal(ran, 0);
    await assert.rejects(read('rates'), /HTTP_429/);
    assert.equal(ran, 2);
    await assert.rejects(read.streamRates([100000], new AbortController().signal), /STREAM_KEY_PAIR_REQUIRED/);
    await assert.rejects(read('portfolio'), /RATE_LIMITED/);
    assert.equal(ran, 2);
    now += 16 * 60_000;
    scope = { ...profile, scopes: [...readScopes, 'etoro-public:trade.real:write'] };
    await assert.rejects(read('portfolio'), /READ_ONLY_SCOPE_REQUIRED/);
    assert.equal(ran, 3);
  } finally { fixture.remove(); }
});

test('runtime validates broker identity, projects only selected fields, preserves unavailability and serves closed bid candles', async () => {
  const fixture = fixtures();
  try {
    let now = start;
    const runtime = createBrokerRuntime(fixture.path, { clock: () => now, fetchImpl: async (url, options) => {
      switch (url.pathname) {
        case '/api/v1/me': return Response.json(profile);
        case '/api/v1/market-data/instruments': return Response.json({ instrumentDisplayDatas: [
          { instrumentID: 100000, symbolFull: 'BTC', instrumentDisplayName: 'Bitcoin' },
          { instrumentID: 100001, symbolFull: 'INVALID', instrumentDisplayName: 'Do not display' },
        ] });
        case '/api/v1/market-data/instruments/rates': return Response.json({ rates: [
          { instrumentID: 100000, bid: 99.5, ask: 100, date: '2026-11-24T12:04:59Z' },
          { instrumentID: 100001, bid: 99.5, ask: 101, date: '2026-11-24T12:04:59Z' },
        ] });
        case '/api/v2/trading/info/eligibility':
          assert.equal(options.method, 'POST');
          assert.deepEqual(JSON.parse(options.body), { instrumentIds: [100000] });
          return Response.json({ eligibilities: [{ instrumentId: 100000, symbol: 'BTC',
            allowOpenPosition: false, allowClosePosition: true, maxUnitsPerOrder: 100 }] });
        case '/api/v2/trading/info/costs':
          assert.equal(options.method, 'POST');
          assert.deepEqual(JSON.parse(options.body), {
            action: 'open', transaction: 'buy', instrumentId: 100000, orderType: 'mkt', leverage: 1, amount: 100, orderCurrency: 'usd',
          });
          return Response.json({ instrumentId: 100000, symbol: 'BTC', lastUpdated: new Date(start).toISOString(),
            costs: [{ costType: 'overnightFee', value: 0, currency: 'USD' }, { costType: 'transactionFee', value: 0.99, currency: 'USD' }] });
        case '/api/v1/balances': return Response.json({
          balances: [{ accountType: 'Trading', accountId: 'private-id', balance: 12, currency: 'USD', equityDetails: { available: 8 } }],
        });
        case '/api/v1/trading/info/portfolio': return Response.json({ clientPortfolio: { positions: [] } });
        case '/api/v2/trading/info/instrument-breakdown':
          assert.equal(url.searchParams.get('orderLevel'), 'None');
          return Response.json({ accountCurrency: 'USD', instruments: [] });
        case '/api/v2/market-data/instruments/search':
          assert.equal(url.searchParams.get('query'), 'S&P 500');
          return Response.json({ results: [{ instrumentId: 3000, symbol: 'SPY', displayName: 'S&P 500 ETF', type: 'ETF' }] });
        case '/api/v1/trading/info/aggregate-portfolio': return new Response(null, { status: 415 });
        case '/api/v1/data/instruments/100000/candles':
          assert.equal(url.searchParams.get('side'), 'bid');
          return Response.json({ symbol: 'BTC', instrumentId: 100000, interval: '1m', side: 'bid',
            results: [{ time: '2026-11-24T12:04:00Z', open: 98, high: 101, low: 97, close: 100, volume: null }] });
        default: assert.fail(url.pathname);
      }
    } });
    await runtime.refresh();
    const snapshot = runtime.snapshot();
    assert.equal(snapshot.instruments.length, 1);
    assert.equal(snapshot.instruments[0].quote.spread, 0.5);
    assert.deepEqual(snapshot.instruments[0].eligibility, { canOpen: false, canClose: true });
    assert.equal(snapshot.balances[0].available, 8);
    assert.deepEqual(snapshot.positions, []);
    assert.equal(snapshot.positionCurrency, 'USD');
    assert.equal(snapshot.aggregates, null);
    const matches = await runtime.search('S&P 500');
    assert.deepEqual(matches, [{ id: 3000, symbol: 'SPY', name: 'S&P 500 ETF', type: 'ETF' }]);
    await assert.rejects(runtime.search('S&P 500'), /SEARCH_REQUEST_LIMIT/);
    assert.equal(snapshot.sources.aggregates.status, 'HTTP_415');
    assert(!JSON.stringify(snapshot).includes('private-id'));
    assert(!JSON.stringify(snapshot).includes(secret));
    const candle = await runtime.candles(100000, '1m');
    assert.equal(candle.basis, 'BROKER_BID');
    assert.equal(candle.candles[0].volume, null);
    await assert.rejects(runtime.candles(100001, '1m'), TypeError);
    const request = { amount: 100, leverage: 1, direction: 'buy', currency: 'USD' };
    await assert.rejects(runtime.costs(100001, request), TypeError);
    const estimate = await runtime.costs(100000, request);
    assert.deepEqual(estimate.costs, [{ costType: 'overnightFee', value: 0, currency: 'USD' },
      { costType: 'transactionFee', value: 0.99, currency: 'USD' }]);
    assert.equal(estimate.updatedAt, new Date(start).toISOString());
    assert(!JSON.stringify(runtime.snapshot()).includes('transactionFee'));
    await assert.rejects(runtime.costs(100000, request), /COST_REQUEST_LIMIT/);
    now += 10 * 60_000 + 1;
    assert.equal(runtime.snapshot().instruments[0].eligibility, null);
    await assert.rejects(runtime.costs(100000, request), /COST_ESTIMATE_STALE/);
  } finally { fixture.remove(); }
});

test('documented eToro stream feeds the quote snapshot and sampled custody, then falls back to REST', { timeout: 5000 }, async () => {
  const credentials = { userKey: 'owned-stream-user', apiKey: 'owned-stream-api' };
  const fixture = fixtures(credentials);
  const controller = new AbortController();
  const seenOperations = [];
  let socket, running;
  let now = start;
  const { promise: received, resolve: notify } = Promise.withResolvers();
  const push = (topic, bid, timestamp, rateId, type = 'Trading.Instrument.Rate') => ({
    topic, type, content: JSON.stringify({ Bid: bid, Ask: Number(bid) + 0.5, Date: new Date(timestamp).toISOString(),
      PriceRateID: rateId }),
  });
  class OwnedSocket extends EventTarget {
    constructor(url) {
      super();
      assert.equal(url, 'wss://ws.etoro.com/ws');
      socket = this;
      queueMicrotask(() => this.dispatchEvent(new Event('open')));
    }
    send(message) {
      const frame = JSON.parse(message);
      seenOperations.push(frame.operation);
      if (frame.operation === 'Authenticate') assert.deepEqual(frame.data, credentials);
      else assert.deepEqual(frame.data, { topics: ['instrument:100000', 'instrument:3025'], snapshot: false });
      queueMicrotask(() => {
        this.receipt({ id: frame.id, operation: frame.operation, success: true });
        if (frame.operation === 'Subscribe') {
          now += 16_000;
          this.receipt({ messages: [
            push('instrument:100001', '75', now - 1, '51'),
            push('instrument:100000', '101.25', now - 1, '52'),
            push('instrument:100000', '200', now, '52'),
            push('instrument:100000', '3', now - 2, '53'),
            push('instrument:100000', '200', now + 200, '54'),
            push('instrument:3025', '301', now - 1, '59'),
          ] });
        }
      });
    }
    receipt(value) {
      this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) }));
    }
    close() { this.dispatchEvent(new Event('close')); }
  }
  try {
    const runtime = createBrokerRuntime(fixture.path, {
      clock: () => now, Socket: OwnedSocket,
      watchlist: { read: () => [[3025, 'GLD']] },
      persistQuotes: quotes => { if (quotes[0].transport === 'WEBSOCKET') notify(quotes); },
      fetchImpl: async url => {
        if (url.pathname === '/api/v1/me') return Response.json(profile);
        if (url.pathname.endsWith('/instruments')) return Response.json({ instrumentDisplayDatas: [
          { instrumentID: 100000, symbolFull: 'BTC' }, { instrumentID: 3025, symbolFull: 'GLD', instrumentTypeID: 6 },
        ] });
        if (url.pathname.endsWith('/rates')) return Response.json({ rates: [{ instrumentID: 100000, bid: 99.5, ask: 100,
          date: new Date(start - 1).toISOString() }] });
        return new Response(null, { status: 503 });
      },
    });
    await runtime.refresh();
    running = runtime.run(controller.signal);
    const quotes = await received;
    assert.deepEqual(seenOperations, ['Authenticate', 'Subscribe']);
    assert.equal(quotes[0].bid, 101.25);
    const snapshot = runtime.snapshot();
    assert.equal(snapshot.sources.stream.status, 'OK');
    assert.equal(snapshot.instruments[0].quote.providerRateId, '52');
    assert.equal(snapshot.instruments[0].quote.bid, 101.25);
    assert.equal(snapshot.instruments.find(row => row.id === 3025).quote.bid, 301);
    assert.doesNotMatch(JSON.stringify(snapshot), /owned-stream/);
    socket.close();
    assert.equal(runtime.snapshot().sources.stream.status, 'DISCONNECTED');
    assert.equal(runtime.snapshot().instruments[0].quote.transport, 'REST');
  } finally {
    controller.abort();
    await running;
    fixture.remove();
  }
});

test('authorized broker quote receipts reach Sentinel and OIB with their separate bid basis', async () => {
  const { openDatabase } = await import('../migrate.js');
  const { persistBrokerQuotes } = await import('../broker-evidence.js');
  const { ingestOfficialItems, fedSource } = await import('../official-intelligence.js');
  const { liveInvestigations, settleMarketObservations } = await import('../live-investigations.js');
  const { transaction } = await import('../store.js');
  const stamp = offset => new Date(start + offset).toISOString();
  const db = openDatabase(':memory:');
  try {
    transaction(db, () => ingestOfficialItems(db, fedSource, [{
      key: 'nvidia-issuer-context', title: 'Board releases NVIDIA market information',
      url: 'https://www.federalreserve.gov/newsevents/pressreleases/test.htm', publishedAt: stamp(1000), tags: ['macro'],
    }], stamp(2000)));
    const quote = (offset, bid) => ({ id: 1137, symbol: 'NVDA', type: 'EQUITY', bid, ask: bid + 0.2, sourceAt: stamp(offset) });
    assert.equal(persistBrokerQuotes(db, [quote(5000, 100)], { enabled: false, receivedAt: stamp(5001) }), 0);
    for (const [ms, bid] of [[5000, 100], [45_000, 103], [95_000, 103], [155_000, 104], [210_000, 104], [270_000, 104], [291_000, 104]]) {
      persistBrokerQuotes(db, [quote(ms, bid)], { enabled: true, receivedAt: stamp(ms + 1) });
    }
    assert.equal(persistBrokerQuotes(db, [quote(291_000, 104)], { enabled: true, receivedAt: stamp(291_002) }), 0);
    assert.equal(settleMarketObservations(db, start + 304_000, false, true), 1);
    const cases = liveInvestigations(db, false, stamp(305_000), true);
    assert.equal(new Set(cases.map(item => item.body.caseId)).size, 1);
    const reverse = cases.find(item => item.body.state === 'OBSERVED_SAMPLED_BID_RESPONSE');
    assert.equal(reverse.body.basis, 'ETORO_BID');
    assert.ok(Math.abs(reverse.body.observed - 4) < 1e-9);
    assert.equal(cases.find(item => item.body.direction === 'MARKET_TO_NEWS').body.state, 'CONTEXT_ONLY');
    assert.equal(liveInvestigations(db, false, stamp(305_000), false).length, 1);
    const episode = db.prepare("SELECT body FROM evidence WHERE kind='EPISODE_REVISION' ORDER BY rowid LIMIT 1").get();
    assert.equal(JSON.parse(episode.body).confirmed, false);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='MARKET_OBSERVATION'").get().n, 0);
  } finally { db.close(); }
});

test('shared technical analysis is gated and receives broker candle identity and bid basis', async () => {
  const { once } = await import('node:events');
  const { openDatabase } = await import('../migrate.js');
  const { createApp } = await import('../server.js');
  const db = openDatabase(':memory:');
  const candles = [{ start_ts: 1795521900, open: 100, high: 103, low: 98, close: 101, volume: null }];
  const config = {
    broker: { candles: async (id, interval) => {
      assert.deepEqual([id, interval], [100000, '5m']);
      return { instrument: { id }, interval_seconds: 300, candles };
    } },
    brokerQuoteCustody: false, mode: 'LIVE_INTELLIGENCE',
    technicalAnalysis: async (connection, id, seconds, rows, basis) => {
      assert.deepEqual([connection, id, seconds, rows, basis], [db, 100000, 300, candles, 'ETORO_BID']);
      return { basis };
    },
  };
  const app = createApp(db, config);
  try {
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const base = `http://127.0.0.1:${app.address().port}`;
    const broker = base + '/api/broker/analysis?id=100000&interval=5m';
    assert.equal((await fetch(broker)).status, 404);
    config.brokerQuoteCustody = true;
    assert.deepEqual(await (await fetch(broker)).json(), { basis: 'ETORO_BID' });
    assert.equal((await fetch(base + '/api/market/analysis?instrument=BTC-USD&seconds=300')).status, 404);
  } finally {
    app.closeAllConnections();
    await new Promise(resolve => app.close(resolve));
    db.close();
  }
});

test('Terminal follows a verified broker product in the same ledger and rejects an incorrect identity', async () => {
  const { once } = await import('node:events');
  const { openDatabase } = await import('../migrate.js');
  const { createApp } = await import('../server.js');
  const { brokerWatchlist, setBrokerWatch } = await import('../watchlist.js');
  const { persistBrokerQuotes } = await import('../broker-evidence.js');
  const fixture = fixtures();
  const path = join(fixture.path, '..', 'terminal.sqlite');
  let db = openDatabase(path);
  let now = start;
  const reached = [];
  const buildBroker = () => createBrokerRuntime(fixture.path, {
    clock: () => now,
    watchlist: { read: () => brokerWatchlist(db), set: (...args) => setBrokerWatch(db, ...args) },
    persistQuotes: (quotes, receivedAt) => persistBrokerQuotes(db, quotes, { enabled: true, receivedAt }),
    fetchImpl: async (url, options) => {
      assert.equal(options.method, url.pathname.endsWith('/eligibility') ? 'POST' : 'GET');
      if (url.pathname.endsWith('/me')) return Response.json(profile);
      const ids = (url.searchParams.get('instrumentIds') ?? '').split(',').map(Number);
      if (url.pathname.endsWith('/instruments')) {
        reached.push(ids);
        return Response.json({ instrumentDisplayDatas: [{ instrumentID: 100000, symbolFull: 'BTC' },
          { instrumentID: 222, symbolFull: 'BRK.B', instrumentTypeID: 5 }].filter(row => ids.includes(row.instrumentID)) });
      }
      if (url.pathname.endsWith('/rates')) return Response.json({ rates: ids.map(instrumentID => ({
        instrumentID, bid: 50, ask: 51, date: new Date(now - 1).toISOString(),
      })) });
      if (url.pathname.endsWith('/222/candles')) return Response.json({
        instrumentId: 222, symbol: 'BRK.B', interval: '1m', side: 'bid', results: [],
      });
      return new Response(null, { status: 403 });
    },
  });
  const broker = buildBroker();
  const app = createApp(db, { broker, mode: 'LIVE_INTELLIGENCE' });
  try {
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const base = `http://127.0.0.1:${app.address().port}`;
    const action = (symbol, action = 'FOLLOW', id = 222) => fetch(base + '/api/broker/watch', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-radar-action': 'broker-watch' },
      body: JSON.stringify({ id, symbol, action }),
    });
    assert.equal((await fetch(base + '/api/broker/watch', { method: 'POST' })).status, 403);
    assert.equal((await action('BTC', 'FOLLOW', 100000)).status, 400);
    assert.equal((await action('WRONG')).status, 409);
    assert.deepEqual(brokerWatchlist(db), []);
    now += 1000;
    assert.deepEqual(await (await action('BRK.B')).json(), { watchlist: [{ id: 222, symbol: 'BRK.B', available: false }] });
    assert.equal((await action('BRK.B')).status, 200);
    assert.deepEqual(reached, [[222], [222]]);
    await broker.refresh();
    assert.equal(broker.snapshot().instruments.find(row => row.id === 222).quote.bid, 50);
    assert.equal((await broker.candles(222, '1m')).instrument.marketInstrument, 'ETORO-222');
    assert.equal(db.prepare("SELECT count(*) AS total FROM evidence WHERE kind='BROKER_QUOTE' AND instrument='ETORO-222'").get().total, 1);
    assert.equal(db.prepare("SELECT count(*) AS total FROM evidence WHERE kind='BROKER_WATCH_PREFERENCE'").get().total, 1);
    await new Promise(resolve => app.close(resolve));
    db.close();
    db = openDatabase(path);
    const reopened = buildBroker();
    assert.deepEqual(reopened.snapshot().watchlist, [{ id: 222, symbol: 'BRK.B', available: false }]);
    await reopened.refresh();
    assert.equal(reopened.snapshot().watchlist[0].available, true);
    await reopened.setWatch({ id: 222, symbol: 'BRK.B', action: 'UNFOLLOW' });
    assert.deepEqual(brokerWatchlist(db), []);
    assert.equal(reopened.snapshot().instruments.some(row => row.id === 222), false);
    await assert.rejects(reopened.candles(222, '1m'), TypeError);
    assert.equal(db.prepare("SELECT count(*) AS total FROM evidence WHERE kind='BROKER_WATCH_PREFERENCE'").get().total, 2);
  } finally {
    if (app.listening) {
      app.closeAllConnections();
      await new Promise(resolve => app.close(resolve));
    }
    db.close();
    fixture.remove();
  }
});
