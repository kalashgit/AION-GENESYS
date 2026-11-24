import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { openDatabase } from '../migrate.js';
import { loadConfig } from '../config.js';
import { seedSynthetic } from '../seed.js';
import { ingestNews } from '../news.js';
import { createApp } from '../server.js';
import { snapshot } from '../api.js';

const xml = readFileSync(new URL('./fixtures/fed.xml', import.meta.url), 'utf8');

test('snapshot reports source freshness separately from publication date and isolates synthetic records', () => {
  const db = openDatabase(':memory:');
  try {
    seedSynthetic(db);
    const at = '2026-01-03T12:00:00.000Z';
    db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, 'ok', ?, 0)").run('federal-reserve', at, '2026-01-01T12:00:00.000Z');
    const data = snapshot(db, loadConfig({}), Date.parse(at));
    assert.equal(data.episodes.length, 0);
    assert.equal(data.events.length, 0);
    assert.equal(data.counts.pending, 0);
    assert.equal(data.sources[1].stale, false);
    assert.equal(data.sources[0].stale, true);
    assert.equal(data.founder_metric.target_pct, 5);
    assert.equal(data.founder_metric.measured_return_pct, null);
    assert.equal(data.trading_enabled, false);
  } finally { db.close(); }
});

test('HTTP API exposes observations and immutable receipts; rejects foreign writes and trading routes', async () => {
  const db = openDatabase(':memory:');
  ingestNews(db, xml);
  const server = createApp(db, loadConfig({}));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (body, headers = {}) => fetch(`${base}/api/alerts/receipt`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'alert-receipt', ...headers }, body: JSON.stringify(body) });
  try {
    const first = await (await fetch(`${base}/api/radar`)).json();
    const rowId = first.events[0].row_id;
    assert.equal(first.events.length, 2);
    assert.equal(first.counts.pending, 2);
    assert.equal((await send({ kind: 'event', row_id: rowId, action: 'acknowledge' }, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await send({ kind: 'event', row_id: rowId, action: 'acknowledge' }, { 'X-Radar-Action': '' })).status, 403);
    assert.equal((await send({ kind: 'event', row_id: rowId, action: 'trade' })).status, 400);
    assert.equal((await send({ kind: 'event', row_id: 'missing', action: 'dismiss' })).status, 404);
    for (let i = 0; i < 2; i++) assert.equal((await send({ kind: 'event', row_id: rowId, action: 'acknowledge' })).status, 200);
    const after = await (await fetch(`${base}/api/radar`)).json();
    assert.equal(after.counts.pending, 1);
    assert.equal(after.events.find(e => e.row_id === rowId).outbox, false);
    assert.equal(db.prepare('SELECT outbox FROM events WHERE row_id = ?').get(rowId).outbox, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM alert_receipts').get().n, 1);
    assert.equal((await send(null)).status, 400);
    assert.equal((await send({ row_id: 'x'.repeat(5000) })).status, 413);
    assert.equal((await fetch(`${base}/api/orders`, { method: 'POST' })).status, 404);
    assert.equal((await fetch(`${base}/radar/migrate.js`)).status, 404);
    const hostileHostStatus = await new Promise((resolve, reject) => {
      const req = request(`${base}/api/radar`, { headers: { Host: 'evil.example' } }, response => { response.resume(); resolve(response.statusCode); });
      req.once('error', reject); req.end();
    });
    assert.equal(hostileHostStatus, 403);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
