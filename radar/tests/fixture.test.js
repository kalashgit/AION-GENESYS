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

test('Sentinel episode lineage, correction and notification survive backup and restore', async () => {
  const { copyFixtureDatabase } = await import('../recovery.js');
  const folder = mkdtempSync(join(tmpdir(), 'genesis-restore-'));
  const config = fixtureConfig({ GENESIS_DB: join(folder, 'evidence.sqlite') });
  const backup = join(folder, 'backup.sqlite');
  const restored = join(folder, 'restore.sqlite');
  try {
    const original = openFixtureDatabase(config.database);
    let initial;
    try {
      loadOwnedFixtures(original, config);
      const data = snapshot(original, config);
      initial = data.sentinel;
      const advisory = data.advisory[0];
      assert.equal(advisory.body.recommendation, 'ABSTAIN');
      assert.equal(advisory.body.executionAuthority, 'NONE');
      assert.equal(advisory.body.accountCosts, 'UNKNOWN');
      assert.ok(advisory.lineage.includes(initial[0].id));
      assert.ok(initial.length > 1);
      assert.equal(initial[0].body.mode, 'SYNTHETIC');
      assert.equal(initial[0].body.confirmed, false);
      assert.ok(initial.every(row => row.body.firstDetectedAtMs === initial[0].body.firstDetectedAtMs));
      assert.equal(original.prepare("SELECT count(*) AS n FROM evidence WHERE kind = 'NOTIFICATION_INTENT'").get().n, 1);
      assert.equal(original.prepare("SELECT count(*) AS n FROM evidence WHERE kind = 'MARKET_CORRECTION'").get().n, 2);
      assert.ok(original.prepare("SELECT 1 FROM evidence WHERE kind = 'SOURCE_INTEGRITY' AND json_array_length(body, '$.tradeGaps') > 0").get());
      assert.throws(() => original.exec("UPDATE evidence SET kind = 'bad'"), /append-only/);
      await copyFixtureDatabase(config.database, backup);
      await assert.rejects(copyFixtureDatabase(config.database, backup), /EEXIST/);
    } finally { original.close(); }
    await copyFixtureDatabase(backup, restored);
    const db = openFixtureDatabase(restored);
    try {
      loadOwnedFixtures(db, config);
      assert.deepEqual(snapshot(db, config).sentinel, initial);
      assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind = 'NOTIFICATION_INTENT'").get().n, 1);
      assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind = 'RAW_OBSERVATION'").get().n, 17);
    } finally { db.close(); }
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
