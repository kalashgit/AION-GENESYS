import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDatabase } from '../migrate.js';
import { ingestNews, parseNews } from '../news.js';
import { clearAlert } from '../store.js';

const xml = readFileSync(new URL('./fixtures/fed.xml', import.meta.url), 'utf8');
const nowMs = Date.parse('2026-01-03T00:00:00Z');

test('official RSS fields, publication time, source identity and tags parse correctly', () => {
  const items = parseNews(xml);
  assert.equal(items.length, 2);
  assert.equal(items[0].sourceItemId, 'fed-release-001');
  assert.equal(items[0].publishedAt, '2026-01-01T12:00:00.000Z');
  assert.match(items[0].summary, /Bitcoin & stablecoins/);
  assert.doesNotMatch(items[0].summary, /<p>/);
  assert.deepEqual(items[0].tags, ['macro', 'BTC', 'crypto']);
  assert.deepEqual(items[1].tags, ['macro']);
  assert.equal(items[1].sourceItemId, items[1].url);
});

test('same RSS adds no duplicates; changed item appends unverified revision and fresh outbox', () => {
  const db = openDatabase(':memory:');
  try {
    assert.equal(ingestNews(db, xml, { nowMs }).inserted, 2);
    assert.equal(ingestNews(db, xml, { nowMs }).inserted, 0);
    const original = db.prepare("SELECT * FROM current_events WHERE source_item_id = 'fed-release-001'").get();
    assert.equal(original.source_id, 'federal-reserve');
    assert.equal(original.status, 'unverified');
    assert.deepEqual(JSON.parse(original.rights_tag), { display: true, ai: false });
    clearAlert(db, 'event', original.row_id, 'dismiss');
    const corrected = xml.replace('Publication concerning', 'Corrected publication concerning');
    assert.equal(ingestNews(db, corrected, { nowMs }).inserted, 1);
    assert.equal(ingestNews(db, corrected, { nowMs }).inserted, 0);
    const latest = db.prepare('SELECT * FROM current_events WHERE id = ?').get(original.id);
    assert.equal(ingestNews(db, xml, { nowMs }).inserted, 0);
    assert.equal(latest.revision, 2);
    assert.equal(latest.pending_outbox, 1);
    assert.equal(db.prepare('SELECT summary FROM events WHERE row_id = ?').get(original.row_id).summary, original.summary);
  } finally { db.close(); }
});

test('future news is withheld, invalid feeds fail atomically and external links are rejected', () => {
  const db = openDatabase(':memory:');
  try {
    assert.equal(ingestNews(db, xml, { nowMs: Date.parse('2026-01-02T00:00:00Z') }).inserted, 1);
    for (const bad of [xml.replace('Fri, 02 Jan 2026 12:00:00 GMT', 'bad date'), xml.replace('https://www.federalreserve.gov/', 'javascript:alert(1)//'), '<rss>', '<!DOCTYPE rss><rss/>', '<html/>']) {
      assert.throws(() => ingestNews(db, bad, { nowMs }));
    }
    assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 1);
  } finally { db.close(); }
});
