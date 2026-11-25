// S06.02: explicit reversal, split, merge, invalidation and expiry transitions on live-reconstructed episodes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');
const product = 'BTC-USD';
// One trade per minute at second 5, received a millisecond later; `id` sets trade-id continuity.
const feed = (db, steps) => {
  for (const [id, minute, price, size = '0.001'] of steps) {
    const ms = minute * 60_000 + 5_000;
    const trade = normalizeCoinbaseTrade({ trade_id: id, time: new Date(epoch + ms).toISOString(), price: String(price), size, sequence: id + 99, product_id: product },
      product, epoch + ms + 1, 'WS_MATCHES');
    persistSentinelTrades(db, product, [trade], epoch + ms + 2);
  }
};
const revisions = db => db.prepare("SELECT body FROM evidence WHERE kind='EPISODE_REVISION' ORDER BY rowid").all().map(r => JSON.parse(r.body));

test('a reversal closes the episode as REVERSED and links it to the opposite episode both ways', () => {
  const db = openDatabase(':memory:');
  try {
    feed(db, [[1, 0, 100], [2, 1, 103], [3, 2, 99], [4, 3, 99]]);
    const all = revisions(db);
    const up = all.find(r => r.revision === 1 && r.direction === 'UP');
    const down = all.find(r => r.revision === 1 && r.direction === 'DOWN');
    const closed = all.find(r => r.episodeId === up.episodeId && r.revision === 2);
    assert.equal(closed.state, 'REVERSED');
    assert.deepEqual(closed.transition, { type: 'REVERSED_INTO', episodeId: down.episodeId });
    assert.deepEqual(down.transition, { type: 'REVERSAL_OF', episodeId: up.episodeId });
    assert.equal(closed.firstDetectedAtMs, up.firstDetectedAtMs, 'first detection is never moved');
  } finally { db.close(); }
});

test('a move that fades closes as SUBSIDED with no successor', () => {
  const db = openDatabase(':memory:');
  try {
    feed(db, [[1, 0, 100], [2, 1, 103], [3, 2, 103.5], [4, 3, 103.5]]);
    const closed = revisions(db).find(r => r.revision === 2);
    assert.equal(closed.state, 'SUBSIDED');
    assert.equal(closed.transition, null);
  } finally { db.close(); }
});

test('a coverage gap splits the episode; a continuation after the gap links back to it', () => {
  const db = openDatabase(':memory:');
  try {
    // The episode opens at minute 1 and stays active at minute 2; trade ids then jump from 3 to 10, so minute 3
    // is not contiguous with minute 2.
    feed(db, [[1, 0, 100], [2, 1, 103], [3, 2, 106.2], [10, 3, 106.2], [11, 4, 109.5], [12, 5, 109.5]]);
    const all = revisions(db);
    const first = all.find(r => r.revision === 1);
    const split = all.find(r => r.episodeId === first.episodeId && r.state === 'SPLIT');
    assert.ok(split, JSON.stringify(all.map(r => [r.state, r.revision])));
    assert.equal(split.transition.type, 'SPLIT_BY_COVERAGE_GAP');
    const continuation = all.find(r => r.revision === 1 && r.episodeId !== first.episodeId);
    assert.deepEqual(continuation.transition, { type: 'CONTINUATION_AFTER_SPLIT', episodeId: first.episodeId });
  } finally { db.close(); }
});

test('a second detector in the same direction is merged into the evolving episode once', () => {
  const db = openDatabase(':memory:');
  try {
    const steps = Array.from({ length: 22 }, (_, i) => [i + 1, i, i % 2 ? 100.2 : 100]);
    steps.push([23, 22, 103.3, '0.004'], [24, 23, 104.9, '0.004'], [25, 24, 106.5, '0.004'], [26, 25, 106.5]);
    feed(db, steps);
    const all = revisions(db);
    const episodes = new Set(all.map(r => r.episodeId));
    assert.equal(episodes.size, 1, 'one evolving episode, not a duplicate per detector');
    const merges = all.filter(r => r.transition?.type === 'MERGED_SIGNAL');
    assert.equal(merges.length, 1, 'merged once per detector');
    assert.match(merges[0].transition.detector, /range/i);
    assert.equal(merges[0].state, 'DEVELOPING');
  } finally { db.close(); }
});

test('a range-break episode that closes back through its break anchor is INVALIDATED', () => {
  const db = openDatabase(':memory:');
  try {
    const steps = Array.from({ length: 22 }, (_, i) => [i + 1, i, i % 2 ? 100.2 : 100]);
    steps.push([23, 22, 101.7, '0.004'], [24, 23, 100.1], [25, 24, 100.1]);
    feed(db, steps);
    const all = revisions(db);
    assert.match(all[0].detector, /range/i);
    const closed = all.find(r => r.revision === 2);
    assert.equal(closed.state, 'INVALIDATED');
    assert.equal(closed.reason, 'CLOSE_BACK_THROUGH_BREAK_ANCHOR');
  } finally { db.close(); }
});
