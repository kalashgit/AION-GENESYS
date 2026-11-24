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
const fixtures = () => {
  const dir = mkdtempSync(join(tmpdir(), 'etoro-readonly-'));
  const path = join(dir, 'secret.json');
  writeFileSync(path, JSON.stringify({ accessToken: secret }), { mode: 0o600 });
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
    const runtime = createBrokerRuntime(fixture.path, { clock: () => start, fetchImpl: async url => {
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
  } finally { fixture.remove(); }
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
