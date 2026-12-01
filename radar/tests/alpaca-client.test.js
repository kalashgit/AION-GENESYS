// Issue #105: the Alpaca client against a scripted fake WebSocket, a fake fetch and real temporary credential files.
// No network, no provider data, no real keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALPACA, createAlpacaRest, openAlpacaStream, readAlpacaCredentials } from '../alpaca-client.js';
import { FakeSocket, fakeTimers } from './fixtures/alpaca-fakes.js';

const KEY = 'TESTKEY-0000-NOT-REAL', SECRET = 'TESTSECRET-0000-NOT-REAL';
const credentials = { ok: true, apiKey: KEY, secretKey: SECRET };

function session(symbols = ['NVDA', 'AAPL']) {
  FakeSocket.sockets.length = 0;
  const timers = fakeTimers(Date.parse('2026-11-25T15:00:00Z'));
  const states = [], messages = [];
  const stream = openAlpacaStream({ credentials, symbols, Socket: FakeSocket, clock: timers.now, timers,
    onMessage: (m, at) => messages.push([m, at]), onState: s => states.push(s) });
  return { stream, socket: FakeSocket.sockets[0], timers, states, messages };
}
const handshake = (socket, acked = ['NVDA', 'AAPL']) => {
  socket.fire('open');
  socket.fire('message', [{ T: 'success', msg: 'connected' }]);
  socket.fire('message', [{ T: 'success', msg: 'authenticated' }]);
  socket.fire('message', [{ T: 'subscription', trades: acked, quotes: [], bars: [] }]);
};

test('the stream connects only to the fixed IEX host, authenticates, subscribes to trades and forwards trade/correction/cancel only', () => {
  const { socket, states, messages, stream } = session();
  assert.equal(socket.url, 'wss://stream.data.alpaca.markets/v2/iex');
  handshake(socket, ['NVDA']);
  assert.deepEqual(socket.sent[0], { action: 'auth', key: KEY, secret: SECRET });
  assert.deepEqual(socket.sent[1], { action: 'subscribe', trades: ['NVDA', 'AAPL'] }, 'trades only: no quotes, bars or trading channel');
  assert.deepEqual(states.map(s => s.phase), ['CONNECTED', 'AUTHENTICATING', 'SUBSCRIBING', 'SUBSCRIBED']);
  assert.deepEqual(states.at(-1).missing, ['AAPL'], 'an unacknowledged symbol is reported, not assumed');
  assert.equal(stream.phase(), 'SUBSCRIBED');
  socket.fire('message', [{ T: 't', S: 'NVDA', i: 1, x: 'V', p: 100, s: 1, t: '2026-11-25T15:00:00.1Z', c: ['@'], z: 'C' },
    { T: 'q', S: 'NVDA' }, { T: 'b', S: 'NVDA' }, { T: 'c', S: 'NVDA' }, { T: 'x', S: 'NVDA' }]);
  socket.fire('message', 'not json');
  assert.deepEqual(messages.map(([m]) => m.T), ['t', 'c', 'x']);
  assert.equal(JSON.stringify(states).includes(SECRET), false, 'state events never carry the secret');
  assert.equal(JSON.stringify(states).includes(KEY), false, 'state events never carry the key id');
});

test('a quiet market is checked by re-subscribing; no reply within the timeout stalls and closes the session', () => {
  const { socket, states, timers } = session();
  handshake(socket);
  timers.advance(ALPACA.heartbeatMs);
  assert.deepEqual(socket.sent.at(-1), { action: 'subscribe', trades: ['NVDA', 'AAPL'] });
  socket.fire('message', [{ T: 'subscription', trades: ['NVDA', 'AAPL'] }]);
  assert.equal(states.at(-1).phase, 'HEARTBEAT', 'a heartbeat reply keeps the session subscribed');
  timers.advance(ALPACA.heartbeatMs + ALPACA.heartbeatTimeoutMs);
  assert.equal(states.at(-1).phase, 'STALLED');
  assert.equal(states.at(-1).code, 'NO_SUBSCRIPTION_REPLY');
  assert.equal(socket.closed, true);
  assert.equal(timers.pending(), 0, 'no timer survives a stopped session');
});

test('provider errors: bad key, symbol and subscription limits are fatal; the connection limit asks for a longer wait', () => {
  for (const [code, phase, name, fatal, limit] of [[402, 'FAILED', 'AUTH_FAILED', true, false], [405, 'FAILED', 'SYMBOL_LIMIT_EXCEEDED', true, false],
    [409, 'FAILED', 'INSUFFICIENT_SUBSCRIPTION', true, false], [406, 'DISCONNECTED', 'CONNECTION_LIMIT_EXCEEDED', false, true], [500, 'DISCONNECTED', 'ERROR_500', false, false]]) {
    const { socket, states, messages } = session();
    socket.fire('open');
    socket.fire('message', [{ T: 'error', code, msg: 'x' }]);
    assert.deepEqual([states.at(-1).phase, states.at(-1).code, states.at(-1).fatal, states.at(-1).connectionLimit], [phase, name, fatal, limit], String(code));
    socket.fire('message', [{ T: 't', S: 'NVDA', i: 1, x: 'V', p: 1, s: 1, t: '2026-11-25T15:00:00Z' }]);
    assert.equal(messages.length, 0, 'nothing is forwarded after the session stops');
  }
  const { socket, states, stream } = session();
  handshake(socket);
  stream.close();
  assert.equal(states.at(-1).phase, 'CLOSED');
  assert.equal(states.filter(s => ['CLOSED', 'DISCONNECTED'].includes(s.phase)).length, 1, 'the close event after a local close is not a second outcome');
});

test('symbol lists are bounded and validated before any connection', () => {
  FakeSocket.sockets.length = 0;
  const open = symbols => () => openAlpacaStream({ credentials, symbols, Socket: FakeSocket });
  assert.throws(open([]), /Invalid symbols/);
  assert.throws(open(Array.from({ length: 31 }, (_, i) => `S${i}`)), /Invalid symbols/, 'Basic plan limit is 30');
  assert.throws(open(['nvda']), /Invalid symbols/);
  assert.throws(open(['NVDA', 'wss://x']), /Invalid symbols/);
  assert.equal(FakeSocket.sockets.length, 0);
});

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url: new URL(url), options });
    const next = responses.length > 1 ? responses.shift() : responses[0];
    if (next instanceof Error) throw next;
    return new Response(next.body ?? '{}', { status: next.status ?? 200, headers: next.headers ?? {} });
  };
  return { impl, calls };
}

test('REST: fixed data host, GET only, IEX feed, no redirects, header credentials and bounded windows', async () => {
  const { impl, calls } = fakeFetch([{ body: JSON.stringify({ trades: { NVDA: [] }, next_page_token: null }) }]);
  const rest = createAlpacaRest({ credentials, fetchImpl: impl, clock: () => 0 });
  const result = await rest.trades({ symbols: ['NVDA'], start: '2026-11-25T15:00:00Z', end: '2026-11-25T15:05:00Z' });
  assert.deepEqual(result.json, { trades: { NVDA: [] }, next_page_token: null });
  const [{ url, options }] = calls;
  assert.equal(url.origin, 'https://data.alpaca.markets');
  assert.equal(url.pathname, '/v2/stocks/trades');
  assert.equal(url.searchParams.get('feed'), 'iex');
  assert.equal(url.searchParams.get('symbols'), 'NVDA');
  assert.equal(url.search.includes(SECRET), false, 'the secret never goes in a URL');
  assert.equal(options.method, 'GET');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers['APCA-API-KEY-ID'], KEY);
  assert.equal(options.headers['APCA-API-SECRET-KEY'], SECRET);
  await rest.bars({ symbols: ['SPY', 'QQQ'], timeframe: '1Min', start: '2026-11-25T15:00:00Z', end: '2026-11-25T16:00:00Z' });
  assert.equal(calls[1].url.pathname, '/v2/stocks/bars');
  assert.equal(calls[1].url.searchParams.get('adjustment'), 'raw');
  assert.throws(() => rest.trades({ symbols: ['NVDA'], start: '2026-11-25T15:05:00Z', end: '2026-11-25T15:00:00Z' }), /Invalid trade window/);
  assert.throws(() => rest.trades({ symbols: ['NVDA'], start: 'yesterday', end: '2026-11-25T15:00:00Z' }), /Invalid trade window/);
  assert.throws(() => rest.bars({ symbols: ['NVDA'], timeframe: '1Sec', start: '2026-11-25T15:00:00Z', end: '2026-11-25T16:00:00Z' }), /Invalid bar window/);
  assert.throws(() => rest.trades({ symbols: ['../v2/orders'], start: '2026-11-25T15:00:00Z', end: '2026-11-25T15:05:00Z' }), /Invalid symbols/);
});

test('REST: client budget below the plan limit, provider 429 back-off, errors and oversized or invalid bodies fail closed', async () => {
  let now = 1_000_000;
  const window = { symbols: ['NVDA'], start: '2026-11-25T15:00:00Z', end: '2026-11-25T15:05:00Z' };
  const ok = fakeFetch([{ body: '{}' }]);
  const rest = createAlpacaRest({ credentials, fetchImpl: ok.impl, clock: () => now });
  for (let i = 0; i < ALPACA.restPerMinute; i += 1) assert.equal((await rest.trades(window)).error, undefined);
  assert.equal((await rest.trades(window)).error, 'CLIENT_RATE_BUDGET');
  assert.equal(ok.calls.length, ALPACA.restPerMinute, 'the refused request never left the client');
  now += 60_001;
  assert.equal((await rest.trades(window)).error, undefined, 'the budget refills after a minute');

  const limited = fakeFetch([{ status: 429, headers: { 'x-ratelimit-reset': String(Math.floor(now / 1000) + 30) } }, { body: '{}' }]);
  const rest2 = createAlpacaRest({ credentials, fetchImpl: limited.impl, clock: () => now });
  assert.equal((await rest2.trades(window)).error, 'RATE_LIMITED');
  assert.equal((await rest2.trades(window)).error, 'RATE_LIMITED', 'no request until the provider reset time');
  assert.equal(limited.calls.length, 1);

  for (const [response, code] of [[{ status: 403 }, 'HTTP_403'], [{ body: 'not json' }, 'RESPONSE_INVALID'], [{ body: 'x'.repeat(200) }, 'RESPONSE_LIMIT'], [new Error('offline'), 'PROVIDER_UNAVAILABLE']]) {
    const f = fakeFetch([response]);
    assert.equal((await createAlpacaRest({ credentials, fetchImpl: f.impl, clock: () => now, maxBytes: 100 }).trades(window)).error, code);
  }
});

test('credentials: owner-only regular file with the two expected fields; anything else fails closed without echoing contents', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'alpaca-cred-'));
  try {
    const file = join(dir, 'alpaca.json');
    writeFileSync(file, JSON.stringify({ apiKey: KEY, secretKey: SECRET }));
    chmodSync(file, 0o600);
    assert.deepEqual(await readAlpacaCredentials(file), { ok: true, apiKey: KEY, secretKey: SECRET });
    chmodSync(file, 0o644);
    assert.deepEqual(await readAlpacaCredentials(file), { ok: false, code: 'CREDENTIAL_FILE_ACCESS' }, 'group/world-readable is refused');
    chmodSync(file, 0o600);
    const link = join(dir, 'link.json');
    symlinkSync(file, link);
    assert.deepEqual(await readAlpacaCredentials(link), { ok: false, code: 'CREDENTIAL_FILE_UNREADABLE' }, 'a symlink is never followed');
    assert.deepEqual(await readAlpacaCredentials(join(dir, 'missing.json')), { ok: false, code: 'CREDENTIAL_FILE_MISSING' });
    for (const content of [JSON.stringify({ apiKey: KEY }), JSON.stringify({ apiKey: 'short', secretKey: SECRET }), JSON.stringify({ apiKey: `${KEY} x`, secretKey: SECRET }), '{not json', ' '.repeat(5000)]) {
      writeFileSync(file, content);
      chmodSync(file, 0o600);
      const result = await readAlpacaCredentials(file);
      assert.equal(result.ok, false);
      assert.equal(JSON.stringify(result).includes(SECRET), false);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('quotes are subscribed and passed on only when stock order flow is switched on', () => {
  for (const quotes of [false, true]) {
    const timers = fakeTimers(0), seen = [];
    openAlpacaStream({ credentials: { apiKey: 'k', secretKey: 's' }, symbols: ['NVDA'], Socket: FakeSocket, clock: timers.now, timers, quotes,
      onMessage: () => {}, onQuote: q => seen.push(q.S) });
    const socket = FakeSocket.sockets.at(-1);
    socket.fire('message', [{ T: 'success', msg: 'connected' }]);
    socket.fire('message', [{ T: 'success', msg: 'authenticated' }]);
    const subscribe = socket.sent.find(m => m.action === 'subscribe');
    assert.deepEqual(subscribe, quotes ? { action: 'subscribe', trades: ['NVDA'], quotes: ['NVDA'] } : { action: 'subscribe', trades: ['NVDA'] });
    socket.fire('message', [{ T: 'q', S: 'NVDA', bp: 1, ap: 2, t: '2026-12-01T15:00:00Z' }]);
    assert.deepEqual(seen, quotes ? ['NVDA'] : []);
  }
});
