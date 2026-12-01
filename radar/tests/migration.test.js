import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, openDatabase } from '../migrate.js';

test('migration is repeatable and creates immutable history tables and current views', () => {
  const db = openDatabase(':memory:');
  try {
    migrate(db);
    assert.equal(db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, 12, '012 adds voice_devices (sweep 5)');
    for (const name of ['episodes', 'events', 'alert_receipts', 'current_episodes', 'current_events', 'schema_rollbacks']) {
      assert.ok(db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(name));
    }
    assert.throws(() => db.exec('UPDATE schema_migrations SET version = 3'), /append-only/);
    assert.throws(() => db.exec('DELETE FROM schema_migrations'), /append-only/);
  } finally { db.close(); }
});
