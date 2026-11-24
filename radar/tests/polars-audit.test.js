import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const python = new URL('../../.local/polars-bench/bin/python', import.meta.url).pathname;
const script = new URL('../../scripts/audit_bars_polars.py', import.meta.url).pathname;
const epoch = Date.parse('2026-11-24T12:00:00Z');

test('the Polars audit reproduces Sentinel closed bars and detects an unexplained receipt', { skip: !existsSync(python) && 'isolated Polars venv not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'genesis-audit-'));
  const path = join(dir, 'audit.sqlite');
  let db = openDatabase(path);
  try {
    let id = 1;
    for (let minute = 0; minute < 12; minute += 1) {
      const batch = [3_000, 21_000, 47_500].map((offset, index) => {
        const ms = minute * 60_000 + offset;
        const raw = { trade_id: id, time: new Date(epoch + ms).toISOString().replace('Z', `${index}21Z`.slice(-4)), price: (100 + minute + index * 0.25).toFixed(2),
          size: `0.0${index + 1}25`, sequence: id + 7, product_id: 'BTC-USD' };
        id += 1;
        return normalizeCoinbaseTrade(raw, 'BTC-USD', epoch + ms + 3, 'WS_MATCHES');
      });
      persistSentinelTrades(db, 'BTC-USD', batch, batch.at(-1).receivedMs + 1);
    }
    db.close();
    const clean = spawnSync(python, ['-I', script, path], { encoding: 'utf8' });
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    const summary = JSON.parse(clean.stdout.split('\n')[0]);
    assert.equal(summary.storedClosedBars, 11);
    assert.equal(summary.matched, 11);
    db = openDatabase(path);
    db.prepare("INSERT INTO evidence VALUES (?,1,'MARKET_OBSERVATION','coinbase-exchange-private','BTC-USD',?,?,?,?,?,'coinbase-founder-private-deterministic/1','tamper/1','[]',?)")
      .run('f'.repeat(64), new Date(epoch + 90_000).toISOString(), null, new Date(epoch + 90_000).toISOString(), new Date(epoch + 90_000).toISOString(), new Date(epoch + 90_000).toISOString(),
        JSON.stringify({ product: 'BTC-USD', eventMs: epoch + 90_000, sourceTime: new Date(epoch + 90_000).toISOString(), id: 999, price: '1.00', size: '1' }));
    db.close();
    const tampered = spawnSync(python, ['-I', script, path], { encoding: 'utf8' });
    assert.equal(tampered.status, 1);
    const report = JSON.parse(tampered.stdout.split('\n')[0]);
    assert.equal(report.mismatched, 1);
    assert.ok(report.mismatchFields.includes('count'));
  } finally { try { db.close(); } catch { /* closed */ } rmSync(dir, { recursive: true, force: true }); }
});
