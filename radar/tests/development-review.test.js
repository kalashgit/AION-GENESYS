import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { beaSource, ingestOfficialItems } from '../official-intelligence.js';
import { claimVerification, recordReview } from '../claim-verification.js';
import { claimNotifications } from '../notification-delivery.js';

const at = m => new Date(Date.parse('2026-11-24T13:30:00.000Z') + m * 60_000).toISOString();
const release = (slug, title, minutes) => ({ key: slug, url: `https://www.bea.gov/news/2026/${slug}`, title, publishedAt: at(minutes), facts: [],
  instruments: ['BTC-USD'], tags: ['macro'] });

test('founder flag, withdrawal and override are appended; the machine assessment is never rewritten', () => {
  const db = openDatabase(':memory:');
  try {
    ingestOfficialItems(db, beaSource, [release('a', 'Personal Income and Outlays, October 2026', 0), release('b', 'U.S. International Trade, September 2026', 1)], at(2));
    const [first] = claimVerification(db, at(3)).developments;
    assert.ok(recordReview(db, { development: first.id, action: 'FLAG' }, at(3), appendEvidence));
    assert.ok(recordReview(db, { development: first.id, action: 'OVERRIDE', status: 'DISPUTED', note: 'Numbers look inconsistent with the PDF' }, at(4), appendEvidence));
    let d = claimVerification(db, at(5)).developments[0];
    assert.equal(d.id, first.id, 'flagged developments sort first');
    assert.equal(d.status, 'CONFIRMED', 'machine status unchanged');
    assert.equal(d.displayStatus, 'DISPUTED');
    assert.equal(d.review.override.note, 'Numbers look inconsistent with the PDF');
    assert.equal(claimVerification(db, at(3.5)).developments.find(x => x.id === first.id).review.override, null, 'as-of reads never see later reviews');
    recordReview(db, { development: first.id, action: 'WITHDRAW' }, at(6), appendEvidence);
    d = claimVerification(db, at(7)).developments.find(x => x.id === first.id);
    assert.equal(d.displayStatus, 'WITHDRAWN_BY_FOUNDER');
    assert.deepEqual(d.review.history.map(h => h.action), ['FLAG', 'OVERRIDE', 'WITHDRAW']);
    const titles = claimNotifications(db, { marketSource: 'off', intelligenceSources: [beaSource.id] }, Date.parse(at(7))).map(n => n.body);
    assert.ok(!titles.includes(first.title), 'a development the founder withdrew raises no alert');
    assert.equal(titles.length, 1);
    assert.throws(() => db.prepare("UPDATE evidence SET body='{}' WHERE kind='DEVELOPMENT_REVIEW'").run(), /append-only/);
  } finally { db.close(); }
});

test('review input is validated and unknown developments are refused', () => {
  const db = openDatabase(':memory:');
  try {
    for (const bad of [{ development: 'x', action: 'FLAG' }, { development: 'a'.repeat(64), action: 'DELETE' },
      { development: 'a'.repeat(64), action: 'OVERRIDE' }, { development: 'a'.repeat(64), action: 'FLAG', status: 'CONFIRMED' },
      { development: 'a'.repeat(64), action: 'FLAG', note: 'x'.repeat(281) }]) {
      assert.throws(() => recordReview(db, bad, at(0), appendEvidence), /Invalid development review/);
    }
    assert.equal(recordReview(db, { development: 'a'.repeat(64), action: 'FLAG' }, at(0), appendEvidence), null);
  } finally { db.close(); }
});
