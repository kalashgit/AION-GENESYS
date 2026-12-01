import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, openDatabase, rollbackMigration } from '../migrate.js';
import { recordAttention } from '../attention-history.js';
import { DELIVERY, claimNotifications, recordNotificationDispatch } from '../notification-delivery.js';

const item = (tier, extra = {}) => ({ instrument: 'BTC-USD', tier, eligible: tier !== 'INELIGIBLE', phase: tier === 'ATTENTION' ? 'CONTINUATION' : 'QUIET',
  direction: tier === 'ATTENTION' ? 'UP' : 'NONE', score: 0.6, urgentCandidate: false, suppressed: [], reasons: [], ...extra });
const board = (...items) => ({ model: 'sentinel-attention/1', ranked: items.filter(i => i.tier !== 'INELIGIBLE'), ineligible: items.filter(i => i.tier === 'INELIGIBLE') });
const base = Date.parse('2026-11-24T12:00:00Z');
const t = minutes => new Date(base + minutes * 60_000).toISOString();
const sources = { marketSource: 'coinbase-exchange', intelligenceSources: ['federal-reserve'] };
const claim = (db, minutes) => claimNotifications(db, sources, base + minutes * 60_000);
const columns = db => db.prepare("SELECT sql FROM sqlite_master WHERE name='notification_deliveries'").get().sql;

test('migration 011 preserves receipts written under 008 and its rollback restores the 008 table', () => {
  const db = openDatabase(':memory:');
  try {
    rollbackMigration(db, 12); // later migrations are unwound first (012 voice devices)
    rollbackMigration(db, 11);
    assert.doesNotMatch(columns(db), /attention/);
    db.prepare("INSERT INTO notification_deliveries VALUES ('a'||hex(randomblob(31)),'episode','row-1','00000000-0000-0000-0000-000000000000',1,'2026-11-24T00:00:00Z')").run();
    migrate(db);
    assert.match(columns(db), /'attention'/);
    const row = db.prepare('SELECT destination,policy,kind,row_id,dispatched_at FROM notification_deliveries').get();
    assert.deepEqual({ ...row }, { destination: 'local-browser/1', policy: 'delivery/1', kind: 'episode', row_id: 'row-1', dispatched_at: '2026-11-24T00:00:00Z' });
    db.prepare("INSERT INTO notification_deliveries VALUES ('b','local-browser/1','delivery/2','attention','ev-1','t',1,NULL)").run();
    rollbackMigration(db, 12);
    rollbackMigration(db, 11);
    assert.deepEqual(db.prepare('SELECT kind,row_id FROM notification_deliveries').all().map(r => ({ ...r })), [{ kind: 'episode', row_id: 'row-1' }]);
    assert.deepEqual(db.prepare('SELECT version,action FROM schema_rollbacks WHERE version = 11 ORDER BY seq').all().map(r => ({ ...r })),
      [{ version: 11, action: 'ROLLBACK' }, { version: 11, action: 'REAPPLY' }, { version: 11, action: 'ROLLBACK' }]);
    assert.throws(() => db.prepare('DELETE FROM schema_rollbacks').run(), /append-only/);
    assert.throws(() => rollbackMigration(db, 11), /not applied/);
    migrate(db);
    assert.throws(() => db.prepare("INSERT INTO notification_deliveries VALUES ('c','local-browser/1','delivery/2','order','x','t',1,NULL)").run(), /CHECK/);
  } finally { db.close(); }
});

test('an uncapped urgent attention interruption is delivered once, with a dispatch receipt, and never as a probability', () => {
  const db = openDatabase(':memory:');
  try {
    recordAttention(db, board(item('ATTENTION', { urgentCandidate: true })), t(0));
    const [delivery] = claim(db, 1);
    assert.equal(delivery.kind, 'attention');
    assert.equal(delivery.title, 'BTC-USD · urgent attention');
    assert.match(delivery.body, /not a probability or trade advice/);
    assert.doesNotMatch(delivery.body, /%/);
    assert.deepEqual(claim(db, 1), [], 'a live lease blocks a second claim');
    assert.equal(recordNotificationDispatch(db, { id: delivery.id, token: delivery.token }, base + 61_000), true);
    assert.deepEqual(claim(db, 2), [], 'a dispatched interruption is never repeated');
    const stored = db.prepare('SELECT destination,policy FROM notification_deliveries WHERE kind=?').get('attention');
    assert.deepEqual({ ...stored }, { destination: DELIVERY.destination, policy: DELIVERY.policy });
  } finally { db.close(); }
});

test('the 30-minute cap, deterioration and expired leases decide what reaches the browser', () => {
  const db = openDatabase(':memory:');
  try {
    recordAttention(db, board(item('ATTENTION', { urgentCandidate: true })), t(0));
    const [first] = claim(db, 0);
    recordNotificationDispatch(db, first, base + 1000);
    recordAttention(db, board(item('OBSERVE')), t(5));
    recordAttention(db, board(item('ATTENTION', { urgentCandidate: true, phase: 'BREAKOUT' })), t(10));
    assert.deepEqual(claim(db, 10), [], 'a repeat inside the cap is suppressed, not delivered');
    recordAttention(db, board(item('OBSERVE')), t(40));
    recordAttention(db, board(item('ATTENTION', { urgentCandidate: true, phase: 'PULLBACK' })), t(41));
    recordAttention(db, board(item('OBSERVE', { phase: 'FADING' })), t(42));
    assert.deepEqual(claim(db, 42), [], 'an interruption superseded by deterioration is not delivered late');
    recordAttention(db, board(item('ATTENTION', { urgentCandidate: true, instrument: 'ETH-USD' })), t(43));
    const [eth] = claim(db, 43);
    assert.equal(eth.title, 'ETH-USD · urgent attention');
    assert.equal(claim(db, 43.5).length, 0);
    assert.equal(recordNotificationDispatch(db, eth, base + 44 * 60_000), false, 'an expired lease cannot be receipted');
    assert.equal(claim(db, 44)[0].title, 'ETH-USD · urgent attention', 'an expired undelivered lease is offered again');
    assert.deepEqual(claim(db, 80), [], 'interruptions older than the retention window are not delivered');
  } finally { db.close(); }
});
