import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { beaSource, blsIndicatorSource, ecbSource, fedSource, officialTimeline } from '../official-intelligence.js';
import { pollIntelligence } from '../live-intelligence.js';
import { linkMarketEpisode } from '../live-investigations.js';
import { providerRights } from '../provider-rights.js';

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

test('ECB institutional announcements preserve attribution and scope to the applicable market instruments', async () => {
  const db = openDatabase(':memory:');
  const canonical = 'https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261123~abcdef.en.html';
  const item = (title, url) => `<item><title>${title}</title><link>${url}</link>
    <description>Do not retain external document content</description><pubDate>${publishedAt}</pubDate></item>`;
  const rss = doubleSlash => `<rss><channel>
    ${item('Monetary policy decisions', doubleSlash ? canonical.replace('/press', '//press') : canonical)}
    ${item('ECB updates DLT collateral eligibility', 'https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr261123~0123.en.html')}
    ${item('Named author: research paper', 'https://www.ecb.europa.eu/press/key/date/2026/html/ecb.sp261123~1234.en.html')}
    ${item('Offsite impersonation', canonical.replace('www.ecb.europa.eu', 'example.org'))}
    </channel></rss>`;
  try {
    let pollTime = Date.parse(initial);
    const poll = doubleSlash => pollIntelligence(db, ecbSource, {
      clock: () => pollTime, fetchImpl: async () => new Response(rss(doubleSlash)),
    });
    assert.equal((await poll(true)).inserted, 2);
    const event = db.prepare('SELECT id,url FROM current_events WHERE summary=?').get('Monetary policy decisions');
    assert.equal(event.url, canonical);
    assert.equal(officialTimeline(db, ecbSource.id, { eventId: event.id, cutoff: publishedAt }).length, 0);
    const [evidence] = officialTimeline(db, ecbSource.id, { eventId: event.id, cutoff: initial });
    assert.equal(evidence.body.publisher, 'European Central Bank');
    assert.equal(evidence.body.verificationScope, 'OFFICIAL_PUBLICATION_METADATA');
    assert.equal(evidence.body.attribution, 'ABSTAIN');
    assert(!JSON.stringify(evidence).includes('external document'));
    const requests = db.prepare("SELECT instrument FROM evidence WHERE kind='INVESTIGATION' ORDER BY instrument").all();
    assert.deepEqual(requests.map(row => row.instrument), ['BTC-USD', 'ETH-USD', 'ETORO-1', 'SOL-USD']);
    const dltTags = db.prepare("SELECT instrument_tags FROM current_events WHERE summary LIKE '%DLT%'").get().instrument_tags;
    assert.deepEqual(JSON.parse(dltTags), ['macro', 'euro area', 'digital finance']);
    pollTime += ecbSource.interval_ms;
    assert.equal((await poll(false)).inserted, 0);
    assert.equal(providerRights(ecbSource.id, 'external_model_transfer').allowed, false);
  } finally { db.close(); }
});

test('BEA national releases enter both investigation paths with shared identity and bounded metadata', async () => {
  const db = openDatabase(':memory:');
  const rss = (title, url, date = publishedAt) => `<item><title>${title}</title><link>${url}</link>
    <description>Full release body must stay outside custody.</description><pubDate>${date}</pubDate></item>`;
  const releaseUrl = 'www.bea.gov/news/2026/gdp-second-estimate';
  const xml = `<rss><channel>${[
    rss('GDP (Second Estimate), 3rd Quarter 2026', releaseUrl),
    rss('GDP by County', 'https://www.bea.gov/news/2026/gdp-by-county'),
    rss('Personal Income and Outlays, October 2026', 'https://bea.gov.evil.invalid/news/2026/false'),
    rss('Personal Income and Outlays, November 2026', 'https://bea.gov/news/2026/future', corrected),
  ].join('')}</channel></rss>`;
  try {
    assert.equal((await pollIntelligence(db, beaSource, {
      clock: () => Date.parse(initial), fetchImpl: async (url, options) => {
        assert.equal(url, 'https://apps.bea.gov/rss/rss.xml');
        assert.equal(options.headers.Accept, 'text/xml');
        return new Response(xml);
      },
    })).inserted, 1);
    const [event] = db.prepare('SELECT id,url FROM events').all();
    assert.equal(event.url, `https://${releaseUrl}`);
    assert.equal(officialTimeline(db, beaSource.id, { eventId: event.id, cutoff: publishedAt }).length, 0);
    const [claim] = officialTimeline(db, beaSource.id, { eventId: event.id, cutoff: initial });
    assert.equal(claim.body.publisher, 'U.S. Bureau of Economic Analysis');
    assert.doesNotMatch(JSON.stringify(claim.body), /Full release body/);
    assert.equal(providerRights(beaSource.id, 'ai_inference').allowed, false);
    const cases = db.prepare("SELECT instrument,body FROM evidence WHERE kind='INVESTIGATION'");
    assert.deepEqual(cases.all().map(row => row.instrument).sort(), ['BTC-USD', 'ETH-USD', 'SOL-USD']);
    const revisionId = appendEvidence(db, {
      kind: 'EPISODE_REVISION', source: 'owned-test', key: ['example', 1],
      receivedAt: corrected, processedAt: corrected, producerVersion: 'test/1', body: {},
    });
    linkMarketEpisode(db, { revisionId, episodeId: 'example',
      instrument: 'BTC-USD', marketAt: corrected, receiptAt: corrected });
    const reverse = cases.all().map(row => JSON.parse(row.body)).find(body => body.direction === 'MARKET_TO_NEWS');
    assert.equal(reverse.caseId, event.id);
    assert.deepEqual(reverse.supporting, [{ title: claim.body.summary, url: event.url }]);
    assert.equal(reverse.attribution, 'ABSTAIN');
  } finally { db.close(); }
});

test('a late official release adds source evidence to an existing market case without changing past knowledge', async () => {
  const { liveInvestigations } = await import('../live-investigations.js');
  const db = openDatabase(':memory:');
  try {
    const revisionId = appendEvidence(db, {
      kind: 'EPISODE_REVISION', source: 'owned-test', key: ['late-news', 1],
      receivedAt: initial, processedAt: initial, producerVersion: 'test/1', body: {},
    });
    linkMarketEpisode(db, { revisionId, episodeId: 'earlier-market-case',
      instrument: 'BTC-USD', marketAt: initial, receiptAt: initial });
    let title = 'Board publishes statement on Bitcoin';
    let knownAt = Date.parse(corrected);
    const poll = () => pollIntelligence(db, fedSource, { clock: () => knownAt,
      fetchImpl: async () => new Response(feed(title)) });
    assert.equal((await poll()).inserted, 1);
    assert.deepEqual(liveInvestigations(db, true, initial).map(item => item.body.state), ['NO_MATCH']);
    const amendment = liveInvestigations(db, true, corrected).find(item => item.body.state === 'SOURCE_ADDED');
    assert.ok(amendment);
    assert.equal(amendment.body.caseId, 'earlier-market-case');
    assert.deepEqual(amendment.body.supporting, [{
      title, url: 'https://www.federalreserve.gov/newsevents/pressreleases/test.htm',
    }]);
    assert.equal(amendment.body.attribution, 'ABSTAIN');
    const event = db.prepare('SELECT id FROM events').get();
    assert.equal(amendment.body.relatedEventId, event.id);
    knownAt += fedSource.interval_ms;
    assert.equal((await poll()).inserted, 0);
    title = 'Board updates statement on Bitcoin';
    knownAt += fedSource.interval_ms;
    assert.equal((await poll()).inserted, 1);
    const current = liveInvestigations(db, true, new Date(knownAt).toISOString());
    assert.deepEqual(current.map(item => item.body.state), ['SOURCE_METADATA_UPDATED', 'SOURCE_ADDED', 'OBSERVATION_WINDOW_OPEN', 'NO_MATCH']);
  } finally { db.close(); }
});

test('late official evidence reaches an entitled broker episode and preserves point-in-time inspection', async () => {
  const { inspectEpisode } = await import('../api.js');
  const { persistBrokerQuotes, brokerRightsProfile } = await import('../broker-evidence.js');
  const { liveInvestigations } = await import('../live-investigations.js');
  const db = openDatabase(':memory:');
  const base = Date.parse(initial);
  const iso = offset => new Date(base + offset).toISOString();
  const quote = (offset, bid) => persistBrokerQuotes(db, [{ id: 1137, symbol: 'NVDA', type: 'EQUITY',
    bid, ask: bid + 0.2, sourceAt: iso(offset) }], { enabled: true, receivedAt: iso(offset + 1) });
  try {
    quote(5000, 100);
    quote(10_000, 103);
    quote(20_000, 103.5);
    const episode = db.prepare('SELECT id FROM current_episodes').get();
    const poll = (date, brokerEnabled, title, key) => pollIntelligence(db, fedSource, {
      clock: () => base + date, brokerEnabled, fetchImpl: async () => new Response(feed(title, iso(1000)).replace('/test.htm', `/${key}.htm`)),
    });
    await poll(30_000, false, 'NVIDIA context without broker custody', 'nvda-first');
    const off = db.prepare("SELECT id FROM current_events WHERE summary LIKE '%without%'").get().id;
    assert(!liveInvestigations(db, false, iso(30_000), true, off).some(row => row.body.episodeId));
    await poll(150_000, true, 'NVIDIA official context is received later', 'nvda-second');
    const on = db.prepare("SELECT id FROM current_events WHERE summary LIKE '%received%'").get().id;
    assert(!liveInvestigations(db, false, iso(150_000), false, on).some(row => row.body.episodeId));
    const [linked] = liveInvestigations(db, false, iso(150_000), true, on).filter(row => row.body.episodeId);
    assert.equal(linked.body.episodeId, episode.id);
    assert.equal(linked.body.basis, 'ETORO_BID');
    assert.equal(linked.body.attribution, 'ABSTAIN');
    assert.equal(db.prepare('SELECT rights_profile FROM evidence WHERE id=?').get(linked.id).rights_profile, brokerRightsProfile);
    const config = { brokerQuoteCustody: true };
    assert.equal(inspectEpisode(db, config, episode.id, iso(150_100)).episode.revision, 2);
    const earlier = inspectEpisode(db, config, episode.id, iso(10_002));
    assert.equal(earlier.episode.revision, 1);
    assert(!earlier.investigations.some(row => row.body.relatedEventId));
  } finally { db.close(); }
});

test('BEA preserves typed reported values, enrichment and revisions on the as-of timeline', async () => {
  const db = openDatabase(':memory:');
  try {
    const publication = '2026-10-29T12:30:00.000Z';
    let now = Date.parse('2026-11-24T10:00:00.000Z');
    const feed = value => `<rss><channel><item><title>GDP (Advance Estimate), 3rd Quarter 2026</title>
      <link>https://www.bea.gov/news/2026/gdp-estimate</link><pubDate>${publication}</pubDate>
      ${value === undefined ? '' : `<data><main><current><infoDate>Q3 2026</infoDate><percentChange>${value}</percentChange></current>
        <previous><infoDate>Q2 2026</infoDate><percentChange>ignore untyped content</percentChange></previous></main></data>`}
      </item></channel></rss>`;
    const poll = value => pollIntelligence(db, beaSource, {
      clock: () => now, fetchImpl: async () => new Response(feed(value)),
    });
    assert.equal((await poll()).inserted, 1);
    const eventId = db.prepare('SELECT id FROM events').get().id;
    const originalTime = new Date(now).toISOString();
    now += 18 * 60_000;
    await poll('+3.4');
    const enrichmentTime = new Date(now).toISOString();
    const timeline = cutoff => officialTimeline(db, beaSource.id, { eventId, cutoff });
    assert.equal(timeline(originalTime)[0].body.facts, undefined);
    const [enriched] = timeline(enrichmentTime);
    assert.equal(enriched.body.change, 'OFFICIAL_FACTS_ADDED');
    assert.equal(enriched.body.verificationScope, 'OFFICIAL_REPORTED_VALUES');
    assert.deepEqual(enriched.body.facts.map(({ id, value, unit }) => [id, value, unit]),
      [['REAL_GDP:2026-Q3', 3.4, 'ANNUAL_RATE_PERCENT']]);
    assert.equal(db.prepare('SELECT outbox FROM current_events WHERE id=?').get(eventId).outbox, 0);
    now += 18 * 60_000;
    assert.equal((await poll(undefined)).inserted, 0);
    now += 18 * 60_000;
    assert.equal((await poll(3.5)).inserted, 1);
    const [corrected] = timeline(new Date(now).toISOString());
    assert.equal(corrected.body.change, 'OFFICIAL_FACT_CORRECTION');
    assert.equal(corrected.body.facts[0].value, 3.5);
    assert.equal(corrected.lineage[0], enriched.id);
    assert.equal(db.prepare('SELECT outbox FROM current_events WHERE id=?').get(eventId).outbox, 1);
    assert.equal(timeline(enrichmentTime)[0].body.facts[0].value, 3.4);
    assert.equal(db.prepare("SELECT count(*) n FROM evidence WHERE kind='INVESTIGATION'").get().n, 0);
  } finally { db.close(); }
});

test('BLS snapshots preserve typed numbers, times and revisions without retrospective market requests', async () => {
  const fields = [
    ['Consumer Price Index (CPI)', 'cpi', 'CUSR0000SA0', '+0.3%'],
    ['Unemployment Rate', 'empsit', 'LNS14000000', '4.0%'],
    ['Payroll Employment', 'empsit', 'CES0000000001', '+100,000(p)'],
    ['Average Hourly Earnings', 'empsit', 'CES0500000003', '+$0.11(p)'],
    ['Producer Price Index - Final Demand', 'ppi', 'WPSFD4', '+0.6%'],
    ['Employment Cost Index (ECI)', 'eci', 'CIS1010000000000Q', '+0.9%', '3rd Qtr of 2026'],
    ['Productivity', 'prod2', 'PRS85006092', '+1.6%', '3rd Qtr of 2026'],
    ['U.S. Import Price Index', 'ximpim', 'EIUIR', '-0.4%'],
    ['U.S. Export Price Index', 'ximpim', 'EIUIQ', '-0.2%'],
  ];
  const rss = ({ date = publishedAt, count = fields.length, pay = fields[2][3] } = {}) => `<rss><channel><item>
    <title>Major Economic Indicators Latest Numbers</title><link>https://www.bls.gov/bls/</link><pubDate>${date}</pubDate>
    <description><![CDATA[${fields.slice(0, count).map(([label, release, series, value, period = 'Oct 2026'], index) =>
      `<p>${label}: <br><strong><span title="Official value" class="data">${index === 2 ? pay : value} in ${period}</span></strong>
       <a href="https://www.bls.gov/news.release/${release}.toc.htm">News Release</a>
       <a href="https://data.bls.gov/pdq/SurveyOutputServlet?series_id=${series}">Historical Data</a></p>`).join('')}]]></description>
    </item></channel></rss>`;
  const db = openDatabase(':memory:');
  try {
    let now = Date.parse(initial);
    const poll = input => pollIntelligence(db, blsIndicatorSource, {
      clock: () => now, fetchImpl: async () => new Response(rss(input)),
    });
    assert.equal((await poll()).inserted, 1);
    const event = db.prepare('SELECT * FROM current_events').get();
    assert.equal(event.pending_outbox, 0);
    const timeline = cutoff => officialTimeline(db, blsIndicatorSource.id, { eventId: event.id, cutoff });
    const [original] = timeline(initial);
    assert.equal(original.published_at, publishedAt);
    assert.equal(original.body.verificationScope, 'OFFICIAL_REPORTED_SNAPSHOT');
    const payroll = body => body.facts.find(item => item.metric === 'PAYROLL_EMPLOYMENT');
    assert.deepEqual(payroll(original.body), {
      id: 'PAYROLL_EMPLOYMENT:2026-10', metric: 'PAYROLL_EMPLOYMENT', unit: 'JOBS', period: '2026-10', role: 'CURRENT',
      value: 100000, preliminary: true, sourceUrl: 'https://www.bls.gov/news.release/empsit.toc.htm', series: 'CES0000000001',
    });
    now += blsIndicatorSource.interval_ms;
    assert.equal((await poll({ date: corrected, pay: '+123,000' })).inserted, 1);
    const [next] = timeline(new Date(now).toISOString());
    assert.equal(next.body.change, 'OFFICIAL_SNAPSHOT_UPDATE');
    assert.deepEqual(next.lineage, [original.id]);
    assert.equal(payroll(next.body).value, 123000);
    assert.equal(payroll(timeline(initial)[0].body).value, 100000);
    now += blsIndicatorSource.interval_ms;
    assert.equal((await poll({ date: corrected, count: 8 })).inserted, 0);
    assert.equal(db.prepare('SELECT status FROM source_polls ORDER BY id DESC LIMIT 1').get().status, 'error');
    now += blsIndicatorSource.interval_ms;
    assert.equal((await poll({ pay: '+99,000' })).inserted, 0);
    assert.equal(db.prepare("SELECT count(*) n FROM evidence WHERE kind='INVESTIGATION'").get().n, 0);
    assert.equal(db.prepare('SELECT count(*) n FROM events WHERE outbox=1').get().n, 0);
  } finally { db.close(); }
});

test('prospective reporting separates dated releases, secondary snapshots, queueing and delivery', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { openGenesisDatabase } = await import('../fixture.js');
  const { ingestOfficialItems } = await import('../official-intelligence.js');
  const { settleMarketObservations } = await import('../live-investigations.js');
  const { claimNotifications, recordNotificationDispatch } = await import('../notification-delivery.js');
  const { transaction } = await import('../store.js');
  const directory = mkdtempSync(join(tmpdir(), 'oib-prospective-'));
  const file = join(directory, 'owned.sqlite');
  const db = openGenesisDatabase(file, false);
  const start = Date.now() - 600_000;
  const iso = offset => new Date(start + offset).toISOString();
  const inspect = offset => JSON.parse(execFileSync(process.execPath, [
    fileURLToPath(new URL('../../scripts/verify_sentinel_soak.mjs', import.meta.url)), file, iso(0), iso(offset),
  ], { encoding: 'utf8' })).officialIntelligence;
  try {
    transaction(db, () => {
      ingestOfficialItems(db, fedSource, [{ key: 'single-release', title: 'Board releases cryptocurrency statement',
        url: 'https://www.federalreserve.gov/newsevents/pressreleases/test.htm', publishedAt: iso(1000), tags: ['crypto'] }], iso(3000));
      ingestOfficialItems(db, blsIndicatorSource, [{ key: 'single-snapshot', title: 'BLS indicators',
        url: 'https://www.bls.gov/bls/', publishedAt: iso(2000), instruments: [], tags: ['macro'] }], iso(4000));
    });
    const [delivery] = claimNotifications(db, { marketSource: 'unused', intelligenceSources: [fedSource.id] }, start + 5000);
    assert.equal(recordNotificationDispatch(db, delivery, start + 6000), true);
    settleMarketObservations(db, start + 310_000, false);
    const earlier = inspect(8000);
    assert.equal(earlier.freshClaims, 1);
    assert.equal(earlier.meanPublicationToReceiptMs, 2000);
    assert.equal(earlier.measuredResponses, 0);
    assert.equal(earlier.windows.length, 3);
    assert(earlier.windows.every(window => window.state === 'WINDOW_OPEN'));
    assert.deepEqual(earlier.sources.map(row => [row.source, row.queuedAlerts, row.browserDispatches, row.meanReceiptToBrowserDispatchMs]),
      [['bls-indicators', 0, 0, null], ['federal-reserve', 1, 1, 3000]]);
    const later = inspect(330_000);
    assert(later.windows.every(window => window.state === 'MARKET_UNAVAILABLE'));
    assert.equal(later.measuredResponses, 0);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('prospective reporting preserves a market health gap after a subsequent healthy poll', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { openGenesisDatabase } = await import('../fixture.js');
  const { coinbaseSourceId } = await import('../sentinel-live.js');
  const { marketPollFreshnessMs } = await import('../coinbase-stream.js');
  const directory = mkdtempSync(join(tmpdir(), 'sentinel-prospective-gap-'));
  const file = join(directory, 'owned.sqlite');
  const db = openGenesisDatabase(file, false);
  const start = Date.now() - 200_000;
  const iso = offset => new Date(start + offset).toISOString();
  const inspect = offset => JSON.parse(execFileSync(process.execPath, [
    fileURLToPath(new URL('../../scripts/verify_sentinel_soak.mjs', import.meta.url)), file, iso(0), iso(offset),
  ], { encoding: 'utf8' }));
  try {
    const insert = db.prepare('INSERT INTO source_polls(source_id,recorded_at,status,inserted_count) VALUES (?,?,?,0)');
    for (const asset of ['BTC-USD', 'ETH-USD', 'SOL-USD']) {
      const times = asset === 'BTC-USD' ? [10_000, 20_000, 120_000] : [10_000, 40_000, 70_000, 100_000, 120_000];
      for (const time of times) insert.run(`${coinbaseSourceId}:${asset}`, iso(time), 'ok');
    }
    insert.run(`${coinbaseSourceId}:BTC-USD`, iso(60_000), 'error');
    assert.equal(inspect(70_000).state, 'WINDOW_IN_PROGRESS');
    assert.equal(inspect(20_000 + marketPollFreshnessMs).state, 'WINDOW_HAS_MARKET_HEALTH_GAP');
    const recovered = inspect(124_000);
    assert.equal(recovered.state, 'WINDOW_HAS_MARKET_HEALTH_GAP');
    assert.equal(recovered.durationElapsed, false);
    const [btc, eth, sol] = recovered.markets;
    assert.equal(btc.lastOkAt, iso(120_000));
    assert.deepEqual(btc.longestHealthyPollGap, { intervalFrom: iso(20_000), intervalTo: iso(120_000), durationMs: 100_000 });
    assert([eth, sol].every(market => market.pollContinuity === 'WITHIN_RUNTIME_HEALTH_LIMIT'));
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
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
