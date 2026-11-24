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

test('SEC filing metadata uses acceptance time and supports as-of search and stable muting', async () => {
  const { secSources } = await import('../official-intelligence.js');
  const { findOfficialEvents, setEventMute } = await import('../intelligence-controls.js');
  const db = openDatabase(':memory:');
  try {
    const source = secSources('project@example.org').find(src => src.id === 'sec-edgar:NVDA');
    const filing = {
      cik: '0001045810',
      filings: { recent: { accessionNumber: ['0001045810-26-000001'], form: ['8-K/A'],
        acceptanceDateTime: [publishedAt], reportDate: ['2026-11-20'], primaryDocument: ['report.htm'] } },
    };
    await pollIntelligence(db, source, { clock: () => Date.parse(initial), fetchImpl: async (url, options) => {
      assert.equal(new URL(url).hostname, 'data.sec.gov');
      assert.match(options.headers['User-Agent'], /project@example.org/);
      return Response.json(filing);
    } });
    const ids = [source.id];
    const search = (cutoff, view = 'all', asset = 'NVDA') =>
      findOfficialEvents(db, ids, new URLSearchParams({ as_of: cutoff, view, asset, query: '8-k/a' }));
    assert.equal(search(publishedAt).length, 0);
    const [event] = search(initial);
    assert.equal(event.published_at, publishedAt);
    assert.equal(event.source_id, source.id);
    assert.equal(search(initial, 'all', 'AAPL').length, 0);
    assert.match(event.url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1045810\//);
    assert.equal(setEventMute(db, ids, { id: event.id, action: 'MUTE' }, corrected), true);
    assert.equal(setEventMute(db, ids, { id: event.id, action: 'MUTE' }, corrected), true);
    assert.equal(search(initial).length, 1);
    assert.equal(search(corrected).length, 0);
    assert.equal(search(corrected, 'muted')[0].muted, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM intelligence_controls').get().n, 1);
  } finally { db.close(); }
});

test('local browser notification dispatch is fenced, deduplicated and separate from alert review', async () => {
  const { claimNotifications, recordNotificationDispatch } = await import('../notification-delivery.js');
  const db = openDatabase(':memory:');
  try {
    await pollIntelligence(db, fedSource, { clock: () => Date.parse(initial),
      fetchImpl: async () => new Response(feed('Board publishes statement')) });
    const config = { marketSource: 'market-off', intelligenceSources: [fedSource.id] };
    const now = Date.parse(initial);
    const [first] = claimNotifications(db, config, now);
    assert.equal(first.title, 'OIB · official release');
    assert.equal(claimNotifications(db, config, now + 1).length, 0);
    assert.equal(recordNotificationDispatch(db, first, now + 46_000), false);
    const [retry] = claimNotifications(db, config, now + 46_000);
    assert.equal(first.id, retry.id);
    assert.notEqual(first.token, retry.token);
    assert.equal(recordNotificationDispatch(db, first, now + 46_001), false);
    assert.equal(recordNotificationDispatch(db, retry, now + 46_002), true);
    assert.equal(recordNotificationDispatch(db, retry, now + 46_003), true);
    assert.equal(claimNotifications(db, config, now + 120_000).length, 0);
    assert.equal(db.prepare('SELECT pending_outbox FROM current_events').get().pending_outbox, 1);
  } finally { db.close(); }
});

test('public BLS schedule preserves scheduled versus known time and resolves Eastern daylight time', async () => {
  const { blsCalendarSource, projectBlsCalendar } = await import('../economic-calendar.js');
  const db = openDatabase(':memory:');
  try {
    const receipt = Date.parse('2026-08-25T12:00:00Z');
    const content = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:01234567-1234-1234-1234-012345678901
DTSTART;TZID=US-Eastern:20260901T083000
SUMMARY:Employment report
END:VEVENT
BEGIN:VEVENT
UID:abcdefab-1234-1234-1234-012345678901
DTSTART;TZID=US-Eastern:20261112T083000
SUMMARY:Price index
END:VEVENT
END:VCALENDAR`;
    const result = await pollIntelligence(db, blsCalendarSource, {
      clock: () => receipt, fetchImpl: async () => new Response(content),
    });
    assert.equal(result.inserted, 2);
    assert.equal(projectBlsCalendar(db, new Date(receipt - 1).toISOString()), null);
    const calendar = projectBlsCalendar(db, new Date(receipt).toISOString());
    assert.deepEqual(calendar.events.map(row => row.scheduledAt),
      ['2026-09-01T12:30:00.000Z', '2026-11-12T13:30:00.000Z']);
    assert.equal(db.prepare("SELECT published_at FROM evidence WHERE kind='ECONOMIC_CALENDAR'").get().published_at, null);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='INVESTIGATION'").get().n, 0);
  } finally { db.close(); }
});

test('SEC regulatory releases enter the same OIB registry with agency metadata and a canonical source', async () => {
  const { secPressSource } = await import('../official-intelligence.js');
  const { findOfficialEvents } = await import('../intelligence-controls.js');
  const db = openDatabase(':memory:');
  try {
    const rss = feed('SEC reports an Ethereum market action')
      .replace('https://www.federalreserve.gov/newsevents/pressreleases/test.htm',
        'https://www.sec.gov/newsroom/press-releases/2026-118-digital-assets');
    assert.equal((await pollIntelligence(db, secPressSource, {
      clock: () => Date.parse(initial), fetchImpl: async () => new Response(rss),
    })).inserted, 1);
    const [item] = findOfficialEvents(db, [secPressSource.id], new URLSearchParams({ asset: 'CRYPTO', as_of: initial }));
    assert.deepEqual(item.instrument_tags, ['regulatory', 'crypto', 'ETH-USD']);
    const [revision] = officialTimeline(db, secPressSource.id, { eventId: item.id, cutoff: initial });
    assert.equal(revision.body.verificationScope, 'OFFICIAL_PUBLICATION_METADATA');
    assert.equal(revision.body.publisher, 'U.S. Securities and Exchange Commission');
    const requests = db.prepare("SELECT instrument FROM evidence WHERE kind='INVESTIGATION'").all();
    assert.deepEqual(requests.map(row => row.instrument), ['ETH-USD']);
  } finally { db.close(); }
});

test('SEC company facts use a matched filing and period with bitemporal dossier visibility', async () => {
  const { companyFactSources, projectCompanyFundamentals } = await import('../company-fundamentals.js');
  const db = openDatabase(':memory:');
  try {
    const source = companyFactSources('project@example.org').find(item => item.id === 'sec-facts:NVDA');
    const annual = { start: '2025-01-01', end: '2025-12-31', form: '10-K', filed: '2026-01-25', accn: '0001045810-26-000001' };
    const quarterly = { end: '2026-09-30', form: '10-Q', filed: '2026-11-17', accn: '0001045810-26-000002' };
    const data = { cik: 1045810, facts: { 'us-gaap': {
      AssetsCurrent: { units: { USD: [{ ...quarterly, val: 100 }, { ...quarterly, filed: '2027-11-17', val: 1000 }] } },
      LiabilitiesCurrent: { units: { USD: [{ ...quarterly, val: 25 }, { ...quarterly, accn: annual.accn, val: 500 }] } },
      NetIncomeLoss: { units: { USD: [{ ...annual, val: 20 }] } },
      RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [{ ...annual, val: 200 }] } },
    } } };
    const poll = await pollIntelligence(db, source, {
      clock: () => Date.parse(initial), fetchImpl: async url => {
        assert.equal(new URL(url).pathname, '/api/xbrl/companyfacts/CIK0001045810.json');
        return Response.json(data);
      },
    });
    assert.equal(poll.inserted, 1);
    assert.deepEqual(projectCompanyFundamentals(db, [source.id], publishedAt), []);
    const [metrics] = projectCompanyFundamentals(db, [source.id], initial);
    assert.equal(metrics.currentRatio.ratio, 4);
    assert.equal(metrics.annualNetMargin.ratio, 0.1);
    assert.equal(metrics.currentRatio.numerator.accession, metrics.currentRatio.denominator.accession);
    assert.match(metrics.annualNetMargin.url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1045810\//);
  } finally { db.close(); }
});

test('watchlist preference survives repeat submissions and filters the same release and notification registry', async () => {
  const { setWatchlist, watchlistAt } = await import('../watchlist.js');
  const { findOfficialEvents } = await import('../intelligence-controls.js');
  const { claimNotifications } = await import('../notification-delivery.js');
  const db = openDatabase(':memory:');
  try {
    await pollIntelligence(db, fedSource, { clock: () => Date.parse(initial),
      fetchImpl: async () => new Response(feed('Board publishes a Bitcoin policy item')) });
    assert.deepEqual(setWatchlist(db, { asset: 'ETH', action: 'FOLLOW' }, initial), ['ETH-USD']);
    assert.deepEqual(setWatchlist(db, { asset: 'ETH', action: 'FOLLOW' }, initial), ['ETH-USD']);
    assert.deepEqual(watchlistAt(db, publishedAt), []);
    const config = { marketSource: 'off', intelligenceSources: [fedSource.id] };
    assert.deepEqual(claimNotifications(db, config, Date.parse(initial)), []);
    assert.deepEqual(setWatchlist(db, { asset: 'BTC', action: 'FOLLOW' }, corrected), ['BTC-USD', 'ETH-USD']);
    assert.equal(findOfficialEvents(db, [fedSource.id], new URLSearchParams({ as_of: corrected, view: 'watchlist' })).length, 1);
    assert.equal(claimNotifications(db, config, Date.parse(corrected)).length, 1);
    assert.throws(() => setWatchlist(db, { asset: 'REAL ACCOUNT', action: 'FOLLOW' }, corrected), TypeError);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='WATCHLIST_PREFERENCE'").get().n, 2);
  } finally { db.close(); }
});
