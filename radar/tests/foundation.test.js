import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { seedSynthetic } from '../seed.js';
import { appendRecord, clearAlert } from '../store.js';

test('synthetic BTC and headline persist with outbox markers; seeding is idempotent', () => {
  const db = openDatabase(':memory:');
  try {
    assert.deepEqual(seedSynthetic(db), { episodes: 1, events: 1 });
    assert.deepEqual(seedSynthetic(db), { episodes: 0, events: 0 });
    const episode = db.prepare('SELECT * FROM current_episodes').get();
    assert.equal(episode.price_change_pct, 3);
    assert.equal(episode.status, 'active');
    assert.equal(episode.instrument, 'BTC-USD');
    const event = db.prepare('SELECT * FROM current_events').get();
    assert.match(event.summary, /SYNTHETIC/);
    assert.equal(event.status, 'unverified');
    for (const row of [episode, event]) {
      assert.equal(row.outbox, 1);
      assert.equal(row.pending_outbox, 1);
      assert.deepEqual(JSON.parse(row.rights_tag), { display: true, ai: false });
    }
    for (const table of ['episodes', 'events']) {
      assert.throws(() => db.exec(`UPDATE ${table} SET outbox = 0`), /append-only/);
      assert.throws(() => db.exec(`DELETE FROM ${table}`), /append-only/);
    }
  } finally { db.close(); }
});

test('alert receipts clear only the selected revision, preserving all history', () => {
  const db = openDatabase(':memory:');
  try {
    seedSynthetic(db);
    assert.equal(clearAlert(db, 'episode', 'missing', 'dismiss'), false);
    assert.throws(() => clearAlert(db, 'trade', 'synthetic-btc:1', 'dismiss'), /Invalid/);
    clearAlert(db, 'episode', 'synthetic-btc:1', 'acknowledge');
    clearAlert(db, 'episode', 'synthetic-btc:1', 'acknowledge');
    assert.equal(db.prepare('SELECT count(*) AS n FROM alert_receipts').get().n, 1);
    assert.equal(db.prepare('SELECT pending_outbox FROM current_episodes').get().pending_outbox, 0);
    const original = db.prepare('SELECT * FROM episodes').get();
    assert.equal(original.outbox, 1);
    appendRecord(db, 'episodes', { ...original, row_id: 'synthetic-btc:2', revision: 2,
      status: 'resolved', end_at: '2026-01-01T00:02:00.000Z' });
    assert.equal(db.prepare('SELECT pending_outbox FROM current_episodes').get().pending_outbox, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM episodes').get().n, 2);
    assert.throws(() => db.exec('DELETE FROM alert_receipts'), /append-only/);
  } finally { db.close(); }
});

test('SQLite REPLACE cannot overwrite immutable records or alert receipts', () => {
  const db = openDatabase(':memory:');
  try {
    seedSynthetic(db);
    clearAlert(db, 'event', 'synthetic-event:1', 'acknowledge');
    // Explicitly test with SQLite's default nonrecursive trigger behavior.
    db.exec('PRAGMA recursive_triggers = OFF');
    for (const table of ['episodes', 'events', 'alert_receipts', 'schema_migrations']) {
      const before = db.prepare(`SELECT * FROM ${table}`).all();
      const fields = Object.keys(before[0]);
      const values = { ...before[0], recorded_at: '2099-01-01T00:00:00.000Z', applied_at: '2099-01-01T00:00:00.000Z' };
      db.prepare(`INSERT OR REPLACE INTO ${table} (${fields.join(',')}) VALUES (${fields.map(() => '?').join(',')})`).run(...fields.map(field => values[field]));
      assert.deepEqual(db.prepare(`SELECT * FROM ${table}`).all(), before);
    }
  } finally { db.close(); }
});
