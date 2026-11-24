import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { investigationTrace } from '../investigation-trace.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');

function seed(db) {
  let id = 1;
  for (let minute = 0; minute < 4; minute += 1) {
    const batch = [5_000, 35_000].map(offset => {
      const ms = minute * 60_000 + offset;
      const raw = { trade_id: id, time: new Date(epoch + ms).toISOString(), price: (100 + minute * 3).toFixed(2), size: '0.5', sequence: id + 3, product_id: 'BTC-USD' };
      id += 1;
      return normalizeCoinbaseTrade(raw, 'BTC-USD', epoch + ms + 2, 'WS_MATCHES');
    });
    persistSentinelTrades(db, 'BTC-USD', batch, batch[1].receivedMs + 1);
  }
}

test('a bar trace walks lineage to its receipts, stays redacted and bounded, and builds an unsent Langfuse batch', () => {
  const db = openDatabase(':memory:');
  try {
    seed(db);
    const bar = db.prepare("SELECT id FROM evidence WHERE kind='BAR_REVISION' ORDER BY rowid DESC LIMIT 1").get();
    const trace = investigationTrace(db, bar.id, new Date(epoch + 3_600_000).toISOString());
    assert.equal(trace.spans[0].id, bar.id);
    assert.equal(trace.spans[0].kind, 'BAR_REVISION');
    assert.ok(trace.spans.length > 1, 'lineage inputs are reached');
    assert.ok(trace.spans.every(span => span.parents.every(parent => trace.spans.some(other => other.id === parent))));
    const text = JSON.stringify(trace);
    for (const forbidden of ['"price"', '"size"', '"open"', '"close"', '"high"', '"low"', 'http']) assert.ok(!text.includes(forbidden), forbidden);
    assert.ok(!JSON.stringify(trace.spans).includes('"body"'), 'spans never carry evidence bodies');
    const allowed = new Set(['id', 'traceId', 'parentObservationId', 'name', 'startTime', 'endTime', 'timestamp', 'metadata']);
    for (const entry of trace.langfuse.batch) assert.ok(Object.keys(entry.body).every(key => allowed.has(key)), JSON.stringify(Object.keys(entry.body)));
    assert.equal(trace.langfuse.transmitted, false);
    assert.equal(trace.langfuse.batch[0].type, 'trace-create');
    assert.equal(trace.langfuse.batch.length, trace.spans.filter(span => !span.missing).length);
    const before = investigationTrace(db, bar.id, new Date(epoch).toISOString());
    assert.equal(before.spans[0].missing, true, 'evidence not yet known at the cutoff is not revealed');
    assert.throws(() => investigationTrace(db, 'nope', new Date().toISOString()), TypeError);
  } finally { db.close(); }
});

test('the trace route is read-only and validates the evidence identity', async () => {
  const db = openDatabase(':memory:');
  seed(db);
  const server = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/trace`;
  try {
    const bar = db.prepare("SELECT id FROM evidence WHERE kind='BAR_REVISION' LIMIT 1").get();
    const ok = await fetch(`${base}?evidence=${bar.id}`);
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).schema, 'GenesisInvestigationTrace/1');
    assert.equal((await fetch(`${base}?evidence=x`)).status, 400);
    assert.equal((await fetch(base, { method: 'POST' })).status, 404);
  } finally { server.close(); db.close(); }
});
