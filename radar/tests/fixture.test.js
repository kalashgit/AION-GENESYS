import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { fixtureConfig, loadOwnedFixtures, openFixtureDatabase } from '../fixture.js';
import { snapshot, acknowledge } from '../api.js';

test('owned observation and alert receipt survive an idempotent runtime restart', () => {
  const folder = mkdtempSync(join(tmpdir(), 'genesis-evidence-'));
  const config = fixtureConfig({ GENESIS_DB: join(folder, 'owned.sqlite') });
  try {
    const first = openFixtureDatabase(config.database);
    let saved;
    try {
      loadOwnedFixtures(first, config);
      const data = snapshot(first, config);
      assert.equal(data.mode, 'SYNTHETIC');
      assert.equal(data.candles.length, 4);
      assert.ok(data.candles.every(c => c.source_id === config.marketSource));
      assert.equal(data.episodes.length, 2);
      assert.equal(data.events.length, 2);
      saved = data.episodes[0];
      assert.equal(acknowledge(first, { kind: 'episode', row_id: saved.row_id, action: 'acknowledge' }), true);
    } finally { first.close(); }
    const restarted = openFixtureDatabase(config.database);
    try {
      loadOwnedFixtures(restarted, config);
      const data = snapshot(restarted, config);
      assert.equal(data.counts.pending, 3);
      assert.equal(data.episodes.find(e => e.row_id === saved.row_id).outbox, false);
      assert.equal(restarted.prepare('SELECT count(*) AS n FROM alert_receipts').get().n, 1);
      assert.equal(restarted.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    } finally { restarted.close(); }
    const old = join(folder, 'legacy.sqlite');
    openDatabase(old).close();
    assert.throws(() => openFixtureDatabase(old), /GENESIS_SYNTHETIC_DATABASE_REQUIRED/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
