// Live push for the Terminal (B1): the in-process bus, the two-clock latency recorder and the /api/stream route.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { openDatabase } from '../migrate.js';
import { loadConfig } from '../config.js';
import { createApp } from '../server.js';
import { MARKET_EVENTS, createLatencyRecorder, listenerCount, publishTrade, subscribeTrades } from '../market-events.js';

const tick = (overrides = {}) => ({ venue: 'COINBASE', instrument: 'BTC-USD', price: 60_000.5, eventMs: 1_795_700_000_000, receivedMs: 1_795_700_000_400, count: 3, ...overrides });

test('stored trades reach subscribers; malformed events are refused and a broken subscriber never stops the others', () => {
  const seen = [];
  const off1 = subscribeTrades(() => { throw new Error('broken'); });
  const off2 = subscribeTrades(event => seen.push(event));
  try {
    assert.equal(publishTrade(tick()), true);
    assert.equal(publishTrade(tick({ price: Number.NaN })), false);
    assert.equal(publishTrade(tick({ instrument: 42 })), false);
    assert.equal(publishTrade(tick({ eventMs: 1.5 })), false);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].instrument, 'BTC-USD');
    assert.ok(Number.isSafeInteger(seen[0].persistedMs));
    assert.ok(Object.isFrozen(seen[0]));
  } finally { off1(); off2(); }
  assert.equal(listenerCount(), 0);
});

test('the number of live streams is bounded', () => {
  const offs = [];
  try {
    for (let i = 0; i < MARKET_EVENTS.maxListeners; i += 1) offs.push(subscribeTrades(() => {}));
    assert.ok(offs.every(Boolean));
    assert.equal(subscribeTrades(() => {}), null, 'one more is refused; the Terminal keeps polling');
  } finally { for (const off of offs) off?.(); }
});

test('latency is kept in two parts with percentiles, and browser samples are validated as a whole batch', () => {
  const recorder = createLatencyRecorder();
  for (let i = 1; i <= 100; i += 1) recorder.sent(1000, 1000 + i * 10);
  recorder.sent(2000, 1000); // a send before its receipt is not a latency
  assert.deepEqual(recorder.summary().receiptToSendMs, { samples: 100, p50: 500, p95: 950, p99: 990, max: 1000 });
  assert.equal(recorder.painted([4, 8, 16.04]), true);
  assert.equal(recorder.painted([4, -1]), false, 'a negative sample refuses the batch');
  assert.equal(recorder.painted(['4']), false);
  assert.equal(recorder.painted(Array.from({ length: MARKET_EVENTS.maxClientBatch + 1 }, () => 1)), false);
  assert.equal(recorder.painted([]), false);
  assert.deepEqual(recorder.summary().arrivalToPaintMs, { samples: 3, p50: 8, p95: 16, p99: 16, max: 16 });
  assert.match(recorder.summary().note, /not measured/);
});

function call(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('/api/stream pushes stored trades as server-sent events in live mode, and records receipt-to-send', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, { ...loadConfig({}), mode: 'LIVE_INTELLIGENCE', coinbaseLive: true });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  try {
    const text = await new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path: '/api/stream', headers: { Host: `127.0.0.1:${port}` } }, res => {
        assert.equal(res.statusCode, 200);
        assert.match(res.headers['content-type'], /text\/event-stream/);
        let body = '';
        res.on('data', chunk => {
          body += chunk;
          if (body.includes('event: trades')) { req.destroy(); resolve(body); }
        });
        setTimeout(() => publishTrade(tick({ receivedMs: Date.now() - 5 })), 50);
        setTimeout(() => { req.destroy(); reject(new Error(`no event in ${body}`)); }, 3000);
      });
      req.on('error', error => { if (error.code !== 'ECONNRESET') reject(error); });
      req.end();
    });
    const data = JSON.parse(/data: (.+)\n/.exec(text)[1]);
    assert.equal(data.instrument, 'BTC-USD');
    assert.equal(data.price, 60_000.5);
    assert.ok(data.sentMs >= data.receivedMs);
    const latency = JSON.parse((await call(port, '/api/stream/latency')).text);
    assert.ok(latency.receiptToSendMs.samples >= 1);
    const post = (headers, body) => call(port, '/api/stream/latency', { method: 'POST', headers, body });
    const json = { 'Content-Type': 'application/json', 'X-Radar-Action': 'latency' };
    assert.equal((await post(json, JSON.stringify({ arrivalToPaintMs: [3.5, 7] }))).status, 200);
    assert.equal((await post(json, JSON.stringify({ arrivalToPaintMs: [-3] }))).status, 400);
    assert.equal((await post({ 'Content-Type': 'application/json' }, JSON.stringify({ arrivalToPaintMs: [3] }))).status, 403);
    assert.equal(JSON.parse((await call(port, '/api/stream/latency')).text).arrivalToPaintMs.samples >= 2, true);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(listenerCount(), 0, 'a closed stream unsubscribes');
  } finally { server.close(); db.close(); }
});

test('outside live mode there is no stream: the Terminal keeps polling', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, loadConfig({}));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { port } = server.address();
    const result = await call(port, '/api/stream');
    assert.notEqual(result.status, 200);
    assert.equal(listenerCount(), 0);
  } finally { server.close(); db.close(); }
});
