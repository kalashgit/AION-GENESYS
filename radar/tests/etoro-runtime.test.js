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
