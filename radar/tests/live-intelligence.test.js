import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { fedSource, officialTimeline } from '../official-intelligence.js';
import { pollIntelligence } from '../live-intelligence.js';

const publishedAt = '2026-11-23T12:00:00.000Z';
const initial = '2026-11-23T12:02:00.000Z';
const corrected = '2026-11-23T12:05:00.000Z';
const feed = (title, date = publishedAt) => `<rss><channel><item><title>${title}</title>
  <description>Material outside the retained metadata</description><guid>arbitrary guid</guid>
  <link>https://www.federalreserve.gov/newsevents/pressreleases/test.htm</link>
  <pubDate>${date}</pubDate></item></channel></rss>`;

test('official metadata corrections are immutable, deduplicated and visible only after receipt', async () => {
  const db = openDatabase(':memory:');
  try {
    let now = Date.parse(initial);
    let title = 'Board releases statement';
    const poll = () => pollIntelligence(db, fedSource, { clock: () => now, fetchImpl: async () => new Response(feed(title)) });
    assert.equal((await poll()).inserted, 1);
    assert.equal(await poll(), undefined);
    const event = db.prepare('SELECT * FROM current_events').get();
    assert.equal(event.summary, title);
    assert.equal(event.outbox, 1);
    assert.equal(event.status, 'verified');
    assert.equal(officialTimeline(db, fedSource.id, { eventId: event.id, cutoff: publishedAt }).length, 0);
    now = Date.parse(corrected);
    title = 'Board releases amended statement';
    assert.equal((await poll()).inserted, 1);
    const timeline = cutoff => officialTimeline(db, fedSource.id, { eventId: event.id, cutoff });
    assert.equal(timeline(initial).length, 1);
    assert.deepEqual(timeline(corrected).map(row => row.body.revision), [2, 1]);
    assert.deepEqual(timeline(corrected)[0].lineage, [timeline(initial)[0].id]);
    assert.equal(timeline(corrected)[0].body.attribution, 'ABSTAIN');
    now += fedSource.interval_ms;
    assert.equal((await poll()).inserted, 0);
  } finally { db.close(); }
});

test('expired workers cannot commit and a replacement poll records provider failure separately', async () => {
  const db = openDatabase(':memory:');
  try {
    let now = Date.parse(initial);
    let resolveFeed;
    const options = { clock: () => now };
    const slow = pollIntelligence(db, fedSource, { ...options, fetchImpl: () => new Promise(resolve => { resolveFeed = resolve; }) });
    assert.equal(await pollIntelligence(db, fedSource, { ...options, fetchImpl: () => assert.fail('overlapping fetch') }), undefined);
    now += 31_000;
    await pollIntelligence(db, fedSource, { ...options, fetchImpl: async () => new Response('', { status: 503 }) });
    resolveFeed(new Response(feed('Expired response')));
    assert.equal(await slow, undefined);
    assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 0);
    assert.equal(db.prepare('SELECT error FROM source_polls').get().error, 'HTTP 503');
  } finally { db.close(); }
});
