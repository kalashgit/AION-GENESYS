import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { openDatabase } from '../migrate.js';
import { BAR_AUDIT, latestAudits, parseAuditOutput, recordAudit, runAuditOnce } from '../bar-audit.js';

const fake = (stdout, code = 0) => (cmd, args, options) => {
  const child = new EventEmitter(); child.stdout = new PassThrough(); child.pid = undefined; child.kill = () => {};
  child.args = args; child.options = options;
  queueMicrotask(() => { child.stdout.end(stdout); child.stdout.on('end', () => child.emit('close', code)); child.stdout.resume(); });
  fake.last = child;
  return child;
};

test('the audit is bounded to its window, single-threaded, time-limited and records counts only', async () => {
  const out = JSON.stringify({ polars: '1.44.2', tradesRead: 10, uniqueTrades: 10, storedClosedBars: 3, matched: 3, missingRebuild: 0, mismatched: 0, mismatchFields: [], sinceMs: 1, elapsedSeconds: 0.1, price: 60000 });
  const now = Date.parse('2026-11-25T07:00:00Z');
  const result = await runAuditOnce({ python: 'py', database: '/x.sqlite', now, spawnImpl: fake(out) });
  assert.equal(result.status, 'MATCHED');
  assert.ok(!('price' in result), 'provider prices are never copied into audit evidence');
  const args = fake.last.args;
  assert.equal(args[args.indexOf('--since-ms') + 1], String(now - BAR_AUDIT.windowMs));
  assert.equal(fake.last.options.timeout, BAR_AUDIT.timeoutMs);
  assert.equal(fake.last.options.env.POLARS_MAX_THREADS, '1');
  const db = openDatabase(':memory:');
  try {
    recordAudit(db, result, '2026-11-25T07:00:00.000Z');
    assert.equal(latestAudits(db)[0].matched, 3);
  } finally { db.close(); }
});

test('mismatches, malformed output and failures are explicit, never a pass', async () => {
  const mismatch = JSON.stringify({ tradesRead: 10, storedClosedBars: 3, matched: 2, missingRebuild: 0, mismatched: 1, mismatchFields: ['close'] });
  assert.equal((await runAuditOnce({ python: 'py', database: 'x', spawnImpl: fake(mismatch, 1) })).status, 'MISMATCH');
  assert.equal((await runAuditOnce({ python: 'py', database: 'x', spawnImpl: fake('garbage', 1) })).status, 'UNAVAILABLE');
  assert.throws(() => parseAuditOutput(JSON.stringify({ tradesRead: -1, storedClosedBars: 0, matched: 0, missingRebuild: 0, mismatched: 0 })), /Invalid audit field/);
});
