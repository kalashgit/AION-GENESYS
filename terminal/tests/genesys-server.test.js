import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createGenesysServer } from '../genesys-server.js';
import { createReviewRequest, validateReviewResponse } from '../genesys-contract.js';

const snapshot = () => ({ provider: 'COINBASE_EXCHANGE', basis: 'TRADE_LAST', symbol: 'BTC-USD', timeframe_seconds: 15,
  as_of_ms: 15000, data_class: 'REPLAY', candles: [{ open_time_ms: 0, open: 100, high: 101, low: 99, close: 100, closed: true }] });
async function serve(t, options) {
  const server = createGenesysServer(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  return `http://127.0.0.1:${server.address().port}`;
}
const post = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('HTTP bridge invokes extracted Python Genesys with no model or broker writes', async t => {
  const base = await serve(t);
  const health = await (await fetch(base + '/api/genesys/health')).json();
  assert.equal(health.engine, 'genesys');
  assert.equal(health.training_started, false);
  const request = await createReviewRequest(snapshot(), 1);
  const response = await fetch(base + '/api/genesys/review', post(request));
  assert.equal(response.status, 200);
  const result = await response.json();
  validateReviewResponse(result, request);
  assert.equal(result.action, 'NO_TRADE'); assert.equal(result.evidence_state, 'unverified');
  assert.equal(result.model_inference, false); assert.equal(result.broker_writes, false);
});
test('malformed and future evidence returns 400', async t => {
  const base = await serve(t);
  assert.equal((await fetch(base + '/api/genesys/review', post(await createReviewRequest({ ...snapshot(), as_of_ms: 14999 }, 1)))).status, 400);
  assert.equal((await fetch(base + '/api/genesys/review', { ...post({}), body: '{' })).status, 400);
});
test('rejects remote origins, DNS rebinding hosts, non-JSON, and broker paths', async t => {
  const base = await serve(t);
  assert.equal((await fetch(base + '/api/genesys/review', { ...post(snapshot()), headers: { 'Content-Type': 'application/json', Origin: 'https://example.com' } })).status, 403);
  // fetch normalizes Host; use a raw HTTP client to exercise DNS rebinding.
  const rebound = await new Promise((resolve, reject) => {
    http.get(base + '/api/genesys/health', { headers: { Host: 'example.com' } }, res => {
      res.resume(); resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(rebound, 403);
  assert.equal((await fetch(base + '/api/genesys/review', { method: 'POST', body: 'text' })).status, 415);
  assert.equal((await fetch(base + '/orders/real', post(snapshot()))).status, 404);
  assert.equal((await fetch(base + '/api/genesys/health', post({}))).status, 405);
});
test('oversized bodies are rejected before invoking Python', async t => {
  let invoked = false;
  const base = await serve(t, { invoke: async () => { invoked = true; } });
  const response = await fetch(base + '/api/genesys/review', post({ data: 'x'.repeat(65536) }));
  assert.equal(response.status, 413); assert.equal(invoked, false);
});
test('unavailable worker is explicit and does not return successful research', async t => {
  const base = await serve(t, { invoke: async () => { throw new Error('private details'); } });
  const response = await fetch(base + '/api/genesys/health');
  assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'Genesys unavailable' });
});
