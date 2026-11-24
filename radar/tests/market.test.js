import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { ingestCandles, parseCandles } from '../market.js';
import { loadConfig } from '../config.js';

const sample = JSON.parse(readFileSync(new URL('./fixtures/coinbase.json', import.meta.url)));
const cutoff = Date.parse('2026-01-01T00:03:00Z');

test('stored Coinbase bars parse in time order; open/future bars cannot affect decisions', () => {
  const db = openDatabase(':memory:');
  try {
    assert.equal(parseCandles(sample, cutoff).length, 3);
    const result = ingestCandles(db, sample, { nowMs: cutoff });
    assert.deepEqual(result, { inserted: 3, alerts: 2, dataAt: '2026-01-01T00:03:00.000Z' });
    const rows = db.prepare('SELECT * FROM episodes ORDER BY revision').all();
    assert.equal(rows.length, 2);
    assert.equal(rows[0].status, 'active');
    assert.ok(Math.abs(rows[0].price_change_pct - 3) < 1e-9);
    assert.equal(rows[0].observed_at, '2026-01-01T00:01:00.000Z');
    assert.equal(rows[1].status, 'resolved');
    assert.equal(rows[1].end_at, '2026-01-01T00:03:00.000Z');
    assert.equal(rows[0].id, rows[1].id);
    assert.equal(rows[1].outbox, 1);
    assert.equal(ingestCandles(db, sample, { nowMs: cutoff }).inserted, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM episodes').get().n, 2);
    assert.equal(ingestCandles(db, sample, { nowMs: cutoff + 60_000 }).alerts, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM current_episodes WHERE status = 'active'").get().n, 1);
  } finally { db.close(); }
});

test('detector resumes from disk and keeps original episode thresholds across config changes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'radar-'));
  try {
    let db = openDatabase(join(directory, 'test.sqlite'));
    ingestCandles(db, sample, { nowMs: cutoff - 120_000 });
    db.close();
    db = openDatabase(join(directory, 'test.sqlite'));
    try {
      ingestCandles(db, sample, { nowMs: cutoff, threshold: 8, resolve: 0 });
      assert.equal(db.prepare('SELECT status FROM current_episodes').get().status, 'resolved');
      assert.equal(db.prepare('SELECT count(*) AS n FROM candles').get().n, 3);
      assert.throws(() => db.exec('DELETE FROM candles'), /append-only/);
    } finally { db.close(); }
  } finally { rmSync(directory, { recursive: true }); }
});

test('negative moves resolve on recovery and duplicate/late corrections do not rewrite history', () => {
  const db = openDatabase(':memory:');
  try {
    const t = 1767225600;
    const down = [[t, 96, 100, 100, 97, 1]];
    ingestCandles(db, down, { nowMs: cutoff });
    assert.equal(db.prepare('SELECT status FROM current_episodes').get().status, 'active');
    ingestCandles(db, [[t, 90, 100, 100, 91, 1], [t + 60, 97, 100, 97, 99.5, 1]], { nowMs: cutoff });
    assert.equal(db.prepare('SELECT status FROM current_episodes').get().status, 'resolved');
    assert.equal(db.prepare('SELECT close FROM candles ORDER BY start_ts LIMIT 1').get().close, 97);
  } finally { db.close(); }
});

test('invalid OHLCV and configuration fail without partial writes', () => {
  const db = openDatabase(':memory:');
  try {
    for (const bad of [{ message: 'rate limit' }, [[1, 1, 2, 1, 2, 0]], [[1767225600, 4, 3, 2, 1, 1]], [[1767225600, 1, 2, 1, NaN, 1]]]) {
      assert.throws(() => ingestCandles(db, bad, { nowMs: cutoff }), /Invalid/);
    }
    assert.equal(db.prepare('SELECT count(*) AS n FROM candles').get().n, 0);
    assert.throws(() => parseCandles([...sample, [1767225600, 99, 104, 100, 102, 5]], cutoff), /Conflicting/);
    for (const env of [{ RADAR_THRESHOLD_PCT: '0' }, { RADAR_RESOLVE_PCT: '2' }, { RADAR_THRESHOLD_PCT: 'NaN' }, { RADAR_PORT: '0' }]) {
      assert.throws(() => loadConfig(env));
    }
  } finally { db.close(); }
});

test('exact threshold does not trigger, and resolution at the exact recovery boundary does', () => {
  const db = openDatabase(':memory:');
  try {
    const t = 1767225600;
    ingestCandles(db, [[t, 100, 102, 100, 102, 1]], { nowMs: cutoff });
    assert.equal(db.prepare('SELECT count(*) AS n FROM episodes').get().n, 0);
    ingestCandles(db, [[t + 60, 100, 103, 100, 103, 1], [t + 120, 100, 103, 103, 101, 1]], { nowMs: cutoff });
    assert.equal(db.prepare('SELECT status FROM current_episodes').get().status, 'resolved');
  } finally { db.close(); }
});

test('historical chart fetch preserves native timeframe and records the closed REST window without creating episodes', async () => {
  const { once } = await import('node:events');
  const { createApp } = await import('../server.js');
  const { createCoinbaseHistory, readCoinbaseHistoryWindow } = await import('../coinbase-history.js');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const directory = mkdtempSync(join(tmpdir(), 'market-history-'));
  const database = join(directory, 'evidence.sqlite');
  const db = openDatabase(database);
  try {
    const now = Date.parse('2026-11-24T12:03:00.000Z');
    const end = Date.parse('2026-11-24T12:00:00.000Z') / 1000;
    let calls = 0;
    const history = createCoinbaseHistory({ db, database, maxMiB: 32, clock: () => now, fetchImpl: async url => {
      calls++;
      const requested = new URL(url);
      assert.equal(requested.pathname, '/products/ETH-USD/candles');
      assert.equal(requested.searchParams.get('granularity'), '3600');
      return Response.json([[end - 3600, 90, 108, 100, 101, 4], [end, 100, 110, 105, 108, 2]]);
    } });
    const result = await history('ETH-USD', 3600);
    assert.equal(result.basis, 'EXCHANGE_REST_OHLC');
    assert.equal(result.interval_seconds, 3600);
    assert.equal(result.candles.length, 1);
    assert.deepEqual(await history('ETH-USD', 3600), result);
    assert.equal(calls, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='HISTORICAL_CANDLE_WINDOW'").get().n, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM episodes').get().n, 0);
    await assert.rejects(history('SPX500', 3600), TypeError);
    assert.deepEqual(readCoinbaseHistoryWindow(db, 'ETH-USD', 3600, result.contentHash).candles, result.candles);
    assert.equal(readCoinbaseHistoryWindow(db, 'BTC-USD', 3600, result.contentHash), null);
    const app = createApp(db, { coinbaseLive: true, marketHistory: history,
      technicalAnalysis: (evidence, instrument, seconds, candles, basis) => {
        assert.deepEqual([evidence, instrument, seconds, candles, basis], [db, 'ETH-USD', 3600, result.candles, 'EXCHANGE_REST_OHLC']);
        return { basis };
      } });
    try {
      app.listen(0, '127.0.0.1');
      await once(app, 'listening');
      const route = `http://127.0.0.1:${app.address().port}/api/market/analysis?seconds=3600`;
      assert.equal((await fetch(`${route}&instrument=ETH-USD&history=invalid`)).status, 400);
      assert.equal((await fetch(`${route}&instrument=BTC-USD&history=${result.contentHash}`)).status, 404);
      const response = await fetch(`${route}&instrument=ETH-USD&history=${result.contentHash}`);
      assert.deepEqual(await response.json(), { basis: 'EXCHANGE_REST_OHLC' });
      assert.equal(calls, 1);
    } finally {
      app.closeAllConnections();
      await new Promise(resolve => app.close(resolve));
    }
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
