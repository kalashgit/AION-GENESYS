// T03: the Langfuse exporter on a fake fetch: fixed hosts, private key file, structural redaction, the 'export' rights gate
// failing closed (also at send time), receipts, auth and rate failures. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { applyAttestations, applyRevocations, providerRights } from '../provider-rights.js';
import { LANGFUSE, SPAN_NAMES, createLangfuseExporter, readLangfuseKeys, resolveHost, spanName, structuralBatch, testBatch } from '../langfuse-export.js';

const dir = mkdtempSync(join(tmpdir(), 'langfuse-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
test.afterEach(() => { applyAttestations(new Map()); applyRevocations(new Map()); });
const PK = 'pk-lf-0123456789abcdef', SK = 'sk-lf-fedcba9876543210';
const keyFile = (mode = 0o600, body = { publicKey: PK, secretKey: SK }) => {
  const file = join(dir, `keys-${Math.random().toString(16).slice(2)}.json`);
  writeFileSync(file, JSON.stringify(body)); chmodSync(file, mode); return file;
};
const attest = (...pairs) => applyAttestations(new Map(pairs.map(([provider, purpose]) => [provider, new Set([purpose])])));
const fakeFetch = (status = 207, bodyOf = batch => ({ successes: batch.map(e => ({ id: e.id, status: 201 })), errors: [] })) => {
  const calls = [];
  const impl = async (url, init) => { const payload = JSON.parse(init.body); calls.push({ url, init, payload }); return { status, json: async () => bodyOf(payload.batch) }; };
  impl.calls = calls; return impl;
};

test('only the two Langfuse Cloud hosts are accepted', () => {
  assert.equal(resolveHost(undefined), 'https://cloud.langfuse.com');
  assert.equal(resolveHost('https://us.cloud.langfuse.com/'), 'https://us.cloud.langfuse.com');
  for (const bad of ['https://evil.example', 'http://cloud.langfuse.com', 'https://cloud.langfuse.com.evil.example', 'https://cloud.langfuse.com@evil.example']) {
    assert.throws(() => resolveHost(bad), /HOST_NOT_ALLOWED/, bad);
  }
});

test('the key file must be owner-only and well formed', async () => {
  assert.deepEqual(await readLangfuseKeys(keyFile()), { publicKey: PK, secretKey: SK });
  await assert.rejects(readLangfuseKeys(keyFile(0o644)), /NOT_PRIVATE/);
  await assert.rejects(readLangfuseKeys(keyFile(0o600, { publicKey: 'x', secretKey: SK })), /KEYS_INVALID/);
});

test('the receipt test sends one trace with no market-derived content, needs no rights decision and is recorded as a receipt', async () => {
  const db = openDatabase(':memory:');
  const fetchImpl = fakeFetch();
  const exporter = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl, clock: () => Date.parse('2026-11-27T10:00:00Z') });
  const result = await exporter.sendTest();
  assert.deepEqual(result, { ok: true, http: 207, accepted: 1, rejected: 0 });
  const [call] = fetchImpl.calls;
  assert.equal(call.url, 'https://cloud.langfuse.com/api/public/ingestion');
  assert.equal(call.init.headers.Authorization, `Basic ${Buffer.from(`${PK}:${SK}`).toString('base64')}`);
  assert.equal(call.payload.batch.length, 1);
  assert.equal(call.payload.batch[0].body.name, 'send-receipt-test');
  assert.equal(call.payload.batch[0].body.environment, 'production');
  assert.doesNotMatch(JSON.stringify(call.payload), /BTC|price|stance|sk-lf|balance/);
  assert.equal(exporter.status().lastReceipt.tier, 'RECEIPT_TEST');
  const receipt = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='LANGFUSE_RECEIPT'").get().body);
  assert.deepEqual([receipt.http, receipt.accepted, receipt.events], [207, 1, 1]);
  assert.doesNotMatch(JSON.stringify(receipt), /sk-lf|pk-lf/, 'the receipt never holds a key');
  db.close();
});

test('structural redaction keeps identifiers, kinds, times, producers and revisions and nothing else', () => {
  const batch = [
    { type: 'trace-create', body: { id: 'a'.repeat(64), name: 'genesis:GENESIS_SYNTHESIS', timestamp: '2026-11-27T10:00:00Z',
      metadata: { source: 'genesis-synthesis', instrument: 'BTC-USD', price: 60000, secret: 'x', direction: 'UP', text: 'leans up', apiKey: 'k' } } },
    { type: 'span-create', body: { id: 'b'.repeat(64), traceId: 'a'.repeat(64), parentObservationId: null, name: 'BAR_REVISION', startTime: 't0', endTime: 't1',
      metadata: { source: 'coinbase-exchange-private', producer: 'SentinelTradeBars/4.0', revision: 3, state: 'CONFIRMED', direction: 'UP', confirmed: true } } },
  ];
  const out = structuralBatch(batch, Date.parse('2026-11-27T10:00:00Z'));
  assert.deepEqual(out[0].body.metadata, { source: 'genesis-synthesis', instrument: 'BTC-USD', evidenceKind: 'GENESIS_SYNTHESIS', exporter: LANGFUSE.version });
  assert.deepEqual(out[1].body.metadata, { source: 'coinbase-exchange-private', producer: 'SentinelTradeBars/4.0', revision: 3, evidenceKind: 'BAR_REVISION' });
  assert.doesNotMatch(JSON.stringify(out), /60000|secret|leans up|apiKey|CONFIRMED|direction/);
  assert.equal(out[0].id, structuralBatch(batch, 0)[0].id, 'deterministic event ids make a resend idempotent');
  assert.equal(testBatch(1).length, 1);
});

function memoryRecord(db, instrument = 'BTC-USD') {
  const bar = appendEvidence(db, { kind: 'BAR_REVISION', source: 'coinbase-exchange-private', key: [instrument, 60, 1], instrument, eventAt: '2026-11-27T09:59:00.000Z',
    receivedAt: '2026-11-27T10:00:00.000Z', processedAt: '2026-11-27T10:00:00.000Z', producerVersion: 'SentinelTradeBars/4.0', rightsProfile: 'coinbase-founder-private-deterministic/1',
    body: { close: 60000.5, state: 'CONFIRMED' } });
  return appendEvidence(db, { kind: 'GENESIS_SYNTHESIS', source: 'genesis-synthesis', key: [instrument, 1], instrument, receivedAt: '2026-11-27T10:00:01.000Z',
    processedAt: '2026-11-27T10:00:01.000Z', producerVersion: 'genesis-memory/1', rightsProfile: 'coinbase-founder-private-deterministic/1', lineage: [bar],
    body: { stance: 'EVIDENCE_LEANS_UP', conclusion: 'secret conclusion text 60000.5', revision: 1 } });
}

test('rights gate: nothing is queued or sent without the export attestation; with it, only the structural lineage leaves', async () => {
  const db = openDatabase(':memory:');
  const id = memoryRecord(db);
  const fetchImpl = fakeFetch();
  const exporter = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl, clock: () => Date.parse('2026-11-27T10:05:00Z') });
  const inv = { basis: 'COINBASE_TRADE_LAST', instrument: 'BTC-USD' };
  assert.equal(providerRights('coinbase-exchange-private', 'export', 'BTC-USD').allowed, false, 'denied by default');
  assert.equal(exporter.enqueue({ evidenceId: id, inv }), false);
  assert.equal(exporter.status().blockedByRights, 1);
  await exporter.flush();
  assert.equal(fetchImpl.calls.length, 0);

  attest(['coinbase-exchange-private', 'export']);
  assert.equal(exporter.enqueue({ evidenceId: id, inv }), true);
  await exporter.flush();
  assert.equal(fetchImpl.calls.length, 1);
  const sent = JSON.stringify(fetchImpl.calls[0].payload);
  assert.match(sent, /record-investigation/);
  assert.match(sent, /build-bar/);
  assert.doesNotMatch(sent, /secret conclusion|60000\.5|EVIDENCE_LEANS|CONFIRMED|sk-lf/, 'no content, values, direction or key');
  assert.equal(exporter.status().sent, 2);
  assert.equal(exporter.status().content, 'NOT_EXPORTED');

  // Queued while attested, revoked before the send: it never leaves.
  assert.equal(exporter.enqueue({ evidenceId: id, inv }), true);
  applyRevocations(new Map([['coinbase-exchange-private', new Set(['export'])]]));
  await exporter.flush();
  assert.equal(fetchImpl.calls.length, 1, 'revocation wins at send time');
  db.close();
});

test('an unknown market source or the eToro basis never exports, even when attested elsewhere', () => {
  const db = openDatabase(':memory:');
  attest(['coinbase-exchange-private', 'export'], ['alpaca-iex', 'export']);
  const exporter = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl: fakeFetch() });
  assert.equal(exporter.enqueue({ evidenceId: 'a'.repeat(64), inv: { basis: 'ETORO_BID', instrument: 'AAPL' } }), false);
  assert.equal(exporter.enqueue({ evidenceId: 'a'.repeat(64), inv: { basis: 'GENESIS_DEVELOPMENT_SYNTHETIC', instrument: 'BTC-USD.SIM' } }), false);
  assert.equal(providerRights('etoro', 'export', 'AAPL').allowed, false);
  assert.equal(providerRights('coinbase-exchange-private', 'external_model_transfer', 'BTC-USD').allowed, false, 'model transfer stays closed');
  db.close();
});

test('rejected keys pause the exporter; transport failures retry then drop; the queue is bounded', async () => {
  const db = openDatabase(':memory:');
  const id = memoryRecord(db);
  attest(['coinbase-exchange-private', 'export']);
  let now = Date.parse('2026-11-27T10:05:00Z');
  const denied = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl: fakeFetch(401, () => ({ message: 'Invalid credentials' })), clock: () => now });
  const inv = { basis: 'COINBASE_TRADE_LAST', instrument: 'BTC-USD' };
  denied.enqueue({ evidenceId: id, inv });
  await denied.flush();
  assert.equal(denied.status().state, 'AUTH_ERROR');
  assert.equal(denied.status().lastError, 'HTTP_401');
  const before = denied.status().queued;
  await denied.flush(); // paused: no second call
  assert.equal(denied.status().queued, before);

  const broken = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl: async () => { throw new Error('offline'); }, clock: () => now });
  broken.enqueue({ evidenceId: id, inv });
  for (let i = 0; i < LANGFUSE.maxAttempts; i += 1) await broken.flush();
  assert.equal(broken.status().queued, 0);
  assert.equal(broken.status().dropped, 1);

  const flooded = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl: fakeFetch() });
  for (let i = 0; i < LANGFUSE.maxQueue + 5; i += 1) flooded.enqueue({ evidenceId: id, inv });
  assert.equal(flooded.status().queued, LANGFUSE.maxQueue);
  assert.equal(flooded.status().dropped, 5);
  db.close();
});

test('the local test route sends the content-free trace and needs its header; health reports the exporter without secrets', async () => {
  const { once } = await import('node:events');
  const { request } = await import('node:http');
  const { loadConfig } = await import('../config.js');
  const { createApp } = await import('../server.js');
  const db = openDatabase(':memory:');
  const fetchImpl = fakeFetch();
  const config = { ...loadConfig({}), fixtureMode: true, langfuse: createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl }) };
  const server = createApp(db, config);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  const call = (path, method = 'GET', headers = {}) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, res => {
      let text = ''; res.on('data', c => { text += c; }); res.on('end', () => resolve({ status: res.statusCode, json: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject); req.end();
  });
  try {
    assert.equal((await call('/api/langfuse/test', 'POST')).status, 403, 'the header is required');
    assert.equal(fetchImpl.calls.length, 0);
    const done = await call('/api/langfuse/test', 'POST', { 'X-Radar-Action': 'langfuse-test' });
    assert.equal(done.status, 200);
    assert.deepEqual(done.json.result, { ok: true, http: 207, accepted: 1, rejected: 0 });
    const health = (await call('/api/health')).json.langfuse;
    assert.equal(health.state, 'READY');
    assert.equal(health.lastReceipt.http, 207);
    assert.equal(health.content, 'NOT_EXPORTED');
    assert.doesNotMatch(JSON.stringify(health), /pk-lf|sk-lf/, 'health never carries a key');
  } finally { server.close(); db.close(); }
});

test('observation names are a stable API: verb-first, low-cardinality, no run-specific value and no model name', () => {
  assert.deepEqual(SPAN_NAMES, {
    GENESIS_SYNTHESIS: 'record-investigation', BAR_REVISION: 'build-bar', MARKET_OBSERVATION: 'receive-trade', EQUITY_RECEIPT_BATCH: 'receive-trade-batch',
    MARKET_RECEIPT_BATCH: 'receive-trade-batch', INTELLIGENCE_CLAIM: 'publish-official-claim', INVESTIGATION: 'investigate-event',
    MARKET_RESPONSE: 'measure-market-response', COVERAGE_GAP: 'record-coverage-gap', HOST_CLOCK_OBSERVATION: 'measure-host-clock' }, 'renaming breaks evaluators and dashboards: change deliberately');
  const verbs = new Set(['record', 'build', 'receive', 'publish', 'investigate', 'measure', 'send']);
  for (const name of [...Object.values(SPAN_NAMES), 'send-receipt-test', spanName('SOMETHING_NEW')]) {
    assert.match(name, /^[a-z]+(-[a-z]+)*$/, name);
    assert.ok(verbs.has(name.split('-')[0]), `${name} starts with an action`);
    assert.doesNotMatch(name, /gpt|claude|sonnet|opus|haiku|llama|gemini|qwen/i, `${name} names no model`);
  }
  assert.equal(spanName('SOMETHING_NEW'), 'record-something-new');
  assert.equal(spanName('weird kind 8945!'), 'record-weird-kind-8945', 'unknown kinds stay inside the fixed record- namespace');
});

test('a trace is one investigation: readable input and output, session per instrument per day, environment, release, tags, no content', () => {
  const batch = [
    { type: 'trace-create', body: { id: 'a'.repeat(64), name: 'genesis:GENESIS_SYNTHESIS', timestamp: '2026-11-27T10:00:00Z', metadata: { source: 'genesis-synthesis', instrument: 'BTC-USD' } } },
    { type: 'span-create', body: { id: 'b'.repeat(64), traceId: 'a'.repeat(64), parentObservationId: null, name: 'BAR_REVISION', startTime: 't0', endTime: 't1', metadata: { source: 'coinbase-exchange-private' } } },
    { type: 'span-create', body: { id: 'c'.repeat(64), traceId: 'a'.repeat(64), parentObservationId: 'b'.repeat(64), name: 'MARKET_OBSERVATION', startTime: 't0', endTime: 't1', metadata: {} } },
  ];
  const out = structuralBatch(batch, Date.parse('2026-11-27T10:05:00Z'), { environment: 'production', release: '4f95bfc', instrument: 'BTC-USD', truncated: false });
  const [trace, ...spans] = out.map(event => event.body);
  assert.equal(trace.name, 'record-investigation');
  assert.equal(trace.sessionId, 'BTC-USD:2026-11-27');
  assert.equal(trace.environment, 'production');
  assert.equal(trace.release, '4f95bfc');
  assert.deepEqual(trace.tags, ['genesis', 'investigation', 'structural']);
  assert.deepEqual(trace.input, { instrument: 'BTC-USD', trigger: 'stance or conditions changed' });
  assert.deepEqual(trace.output, { lineageRecords: 2, truncated: false });
  assert.deepEqual(spans.map(span => span.name), ['build-bar', 'receive-trade']);
  assert.equal(spans[1].parentObservationId, 'b'.repeat(64), 'nesting is kept: a step sits under the step that produced it');
  assert.ok(spans.every(span => span.environment === 'production' && !('input' in span) && !('output' in span)));
  assert.equal(out.some(event => /userId|user_id/.test(JSON.stringify(event))), false, 'no user id: one founder, nothing to attribute');
  assert.doesNotMatch(JSON.stringify(out), /price|EVIDENCE_LEANS|conclusion|generation/);
  assert.throws(() => createLangfuseExporter({ keyFile: '/none', environment: 'Production' }), /ENVIRONMENT_INVALID/);
  assert.throws(() => createLangfuseExporter({ keyFile: '/none', environment: 'langfuse-x' }), /ENVIRONMENT_INVALID/);
});

test('pending traces are flushed when the runtime stops, and nothing is lost silently', async () => {
  const db = openDatabase(':memory:');
  const id = memoryRecord(db);
  attest(['coinbase-exchange-private', 'export']);
  const fetchImpl = fakeFetch();
  const exporter = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl, release: '4f95bfc' });
  exporter.enqueue({ evidenceId: id, inv: { basis: 'COINBASE_TRADE_LAST', instrument: 'BTC-USD' } });
  const stop = new AbortController();
  stop.abort();
  await exporter.run(stop.signal);
  assert.equal(fetchImpl.calls.length, 1, 'the queued trace was sent on shutdown');
  assert.equal(exporter.status().queued, 0);
  assert.equal(fetchImpl.calls[0].payload.batch[0].body.release, '4f95bfc');
  const offline = createLangfuseExporter({ db, keyFile: keyFile(), fetchImpl: async () => { throw new Error('offline'); } });
  offline.enqueue({ evidenceId: id, inv: { basis: 'COINBASE_TRADE_LAST', instrument: 'BTC-USD' } });
  await offline.drain(50);
  assert.equal(offline.status().queued, 0);
  assert.ok(offline.status().dropped >= 1, 'what could not be sent is counted as dropped, not forgotten');
  db.close();
});
