// Sweep 8 (Master Codex): central bank feeds, GDELT news mentions and the coverage map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { boeSource, bojSource, fedSpeechSource, ingestOfficialItems } from '../official-intelligence.js';
import { pollIntelligence } from '../live-intelligence.js';
import { gdeltSource, gdeltUrl, ingestMediaMentions, mediaMentions, MENTIONS, parseGdeltArtList, titleFamily } from '../media-mentions.js';
import { CATALOG, sourceCoverage, STATES } from '../source-catalog.js';
import { providerRights } from '../provider-rights.js';
import { isTier1 } from '../../terminal/catalyst.js';

const item = (title, link, date) => `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate></item>`;
const rss = items => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>t</title>${items.join('')}</channel></rss>`;

test('Fed speeches: Board speech pages only; policy and outlook speeches are market-relevant, others quiet', () => {
  const items = fedSpeechSource.parse(rss([
    item('Doe, The Economic Outlook and Monetary Policy', 'https://www.federalreserve.gov/newsevents/speech/doe20261201a.htm', 'Tue, 01 Dec 2026 15:00:00 GMT'),
    item('Roe, Opening Remarks', 'https://www.federalreserve.gov/newsevents/speech/roe20261130a.htm', 'Mon, 30 Nov 2026 14:00:00 GMT'),
    item('Not a speech', 'https://www.federalreserve.gov/newsevents/pressreleases/other20261130a.htm', 'Mon, 30 Nov 2026 14:00:00 GMT'),
  ]));
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Fed speech: Doe, The Economic Outlook and Monetary Policy');
  assert.equal(items[0].quiet, undefined);
  assert.equal(items[1].quiet, true);
  assert.deepEqual(items[1].instruments, []);
  assert.equal(fedSpeechSource.policyId, 'federal-reserve');
  assert.ok(fedSpeechSource.id.startsWith('federal-reserve:'), 'a Fed revocation purge reaches speeches by id prefix');
});

test('Bank of England: statistics left out, Bank Rate decisions tagged, re-dated old pages are quiet updates', () => {
  const items = boeSource.parse(rss([
    item('Bank Rate maintained at 4% - December 2026 Monetary Policy Summary', 'https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/2026/december-2026', 'Thu, 17 Dec 2026 12:00:00 Z'),
    item('Statistical Notice 2026/11', 'https://www.bankofengland.co.uk/statistics/notice/2026/statistical-notice-2026-11', 'Tue, 01 Dec 2026 13:17:16 Z'),
    item('Payments Memorandum', 'https://www.bankofengland.co.uk/news/2024/march/payments-memorandum', 'Thu, 26 Nov 2026 15:00:00 Z'),
    item('New office opened', 'https://www.bankofengland.co.uk/news/2026/november/new-office', 'Wed, 25 Nov 2026 10:00:00 +0100'),
  ]));
  assert.equal(items.length, 3, 'statistical notices are excluded');
  const [policy, updated, office] = items;
  assert.ok(policy.tags.includes('monetary policy') && policy.tags.includes('GBPUSD'));
  assert.equal(policy.quiet, undefined);
  assert.ok(updated.tags.includes('updated page'));
  assert.equal(updated.quiet, true);
  assert.equal(office.quiet, true);
  assert.equal(office.publishedAt, '2026-11-25T09:00:00.000Z');
  assert.throws(() => boeSource.parse(rss([item('x', 'https://www.bankofengland.co.uk.evil.example/news/x', 'Tue, 01 Dec 2026 10:00:00 Z')])));
});

test('Bank of Japan: http links become https on the same host; policy and Governor speeches are relevant, statistics quiet', () => {
  const items = bojSource.parse(rss([
    item('Statement on Monetary Policy', 'http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf', 'Fri, 18 Dec 2026 12:00:00 +0900'),
    item('Speech by Governor UEDA in Osaka', 'http://www.boj.or.jp/en/about/press/koen_2026/ko261201a.htm', 'Tue, 01 Dec 2026 10:05:00 +0900'),
    item('Monetary Base (Nov.)', 'http://www.boj.or.jp/en/statistics/boj/other/mb/mb.htm', 'Wed, 02 Dec 2026 08:50:00 +0900'),
    item('Foreign link', 'http://evil.example/en/x.htm', 'Wed, 02 Dec 2026 08:50:00 +0900'),
  ]));
  assert.equal(items.length, 3, 'a link off the Bank of Japan host is dropped');
  assert.ok(items.every(i => i.url.startsWith('https://www.boj.or.jp/en/')));
  assert.ok(items[0].tags.includes('USDJPY'));
  assert.equal(items[0].publishedAt, '2026-12-18T03:00:00.000Z');
  assert.equal(items[1].quiet, undefined);
  assert.ok(items[1].tags.includes('speech'));
  assert.equal(items[2].quiet, true);
});

test('quiet items are recorded as context: no notification outbox, no market observation, never Tier-1', () => {
  const db = openDatabase(':memory:');
  try {
    const recordedAt = '2026-12-02T00:00:00.000Z';
    ingestOfficialItems(db, bojSource, [
      { key: 'a', url: 'https://www.boj.or.jp/en/statistics/pi/cspi_release/sppi2610.pdf', title: 'Services Producer Price Index (Oct.)', publishedAt: '2026-12-01T23:50:00.000Z', tags: ['macro'], quiet: true, instruments: [] },
      { key: 'b', url: 'https://www.boj.or.jp/en/mopo/mpmdeci/x.pdf', title: 'Statement on Monetary Policy', publishedAt: '2026-12-01T23:00:00.000Z', tags: ['macro', 'monetary policy'] },
    ], recordedAt);
    const rows = db.prepare('SELECT summary, outbox, instrument_tags FROM events ORDER BY summary').all();
    const quiet = rows.find(r => r.summary.startsWith('Services')), policy = rows.find(r => r.summary.startsWith('Statement'));
    assert.equal(quiet.outbox, 0);
    assert.equal(policy.outbox, 1);
    assert.ok(JSON.parse(quiet.instrument_tags).includes('quiet context'));
    assert.equal(isTier1({ summary: quiet.summary, instrument_tags: JSON.parse(quiet.instrument_tags) }), false, 'a producer-price title in quiet context is not Tier-1');
    assert.equal(isTier1({ summary: 'Producer price index rises', instrument_tags: [] }), true);
    const claim = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='INTELLIGENCE_CLAIM' AND json_extract(body,'$.summary') LIKE 'Services%'").get().body);
    assert.equal(claim.relevance, 'QUIET_CONTEXT');
  } finally { db.close(); }
});

test('rights: the new providers allow private observation and display only; AI, training, redistribution and broker writes stay denied', () => {
  for (const id of ['boe-news', 'boj-whatsnew', 'gdelt-doc']) {
    for (const purpose of ['observe', 'retain', 'derive', 'private_display']) assert.equal(providerRights(id, purpose).allowed, true, `${id} ${purpose}`);
    for (const purpose of ['ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write', 'export']) assert.equal(providerRights(id, purpose).allowed, false, `${id} ${purpose}`);
  }
});

const article = (title, seendate, url = `https://news.example/${encodeURIComponent(title)}`, domain = 'news.example') =>
  ({ url, url_mobile: '', title, seendate, socialimage: '', domain, language: 'English', sourcecountry: 'United States' });
const received = Date.parse('2026-12-02T12:00:00.000Z');

test('GDELT reply: titles must name a tracked market; future first-seen times are quarantined; non-JSON replies fail', () => {
  const items = parseGdeltArtList(JSON.stringify({ articles: [
    article('Nvidia shares climb after supplier report', '20261202T114500Z'),
    article('Bitcoin and Ethereum slide as dollar firms - Example Wire', '20261202T113000Z'),
    article('Chipmakers rally on AI demand', '20261202T113000Z'), // the query matched the body, not the title
    article('Tesla recall widens', '20261202T130000Z'), // 1 h ahead of receipt
    { title: 'Solana outage', seendate: 'yesterday', url: 'https://x.example/a' },
    article('Solana fees', '20261202T110000Z', 'javascript:alert(1)'),
  ] }), received);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].instruments, ['NVDA']);
  assert.deepEqual(items[1].instruments, ['BTC-USD', 'ETH-USD']);
  assert.equal(items[0].seenAt, '2026-12-02T11:45:00.000Z');
  assert.equal(items.quarantined, 1);
  assert.deepEqual(parseGdeltArtList('{}', received), []);
  assert.deepEqual(parseGdeltArtList('', received), []);
  assert.throws(() => parseGdeltArtList('Please limit requests to one every 5 seconds', received), /GDELT_REPLY_NOT_JSON/);
  assert.throws(() => parseGdeltArtList('{"articles": 3}', received), /GDELT_REPLY_SHAPE/);
});

test('GDELT request: one documented artlist query, English, newest first, one request per 15 minutes', () => {
  const url = new URL(gdeltUrl());
  assert.equal(url.origin + url.pathname, 'https://api.gdeltproject.org/api/v2/doc/doc');
  assert.equal(url.searchParams.get('mode'), 'artlist');
  assert.equal(url.searchParams.get('format'), 'json');
  assert.equal(url.searchParams.get('sort'), 'datedesc');
  assert.ok(Number(url.searchParams.get('maxrecords')) <= 250);
  assert.match(url.searchParams.get('query'), /sourcelang:english$/);
  assert.equal(gdeltSource.interval_ms, 15 * 60_000);
  assert.equal(gdeltSource.kind, 'media', 'mentions never enter the official-claim and notification path');
});

test('syndicated headlines share a family; outlet suffixes are ignored', () => {
  assert.equal(titleFamily('Bitcoin slides as dollar firms - Reuters'), titleFamily('Bitcoin slides as dollar firms | Yahoo Finance'));
  assert.notEqual(titleFamily('Bitcoin slides as dollar firms'), titleFamily('Bitcoin rises as dollar weakens'));
});

test('mentions are recorded once per URL as unverified, non-training media metadata, and summarised per market', async () => {
  const db = openDatabase(':memory:');
  try {
    const start = Date.parse('2026-12-02T03:00:00.000Z');
    // Seven hours of successful 15-minute polls; NVDA mentions: two per hour before, five in the last hour.
    for (let t = start; t <= start + 7 * 3_600_000; t += MENTIONS.intervalMs) {
      const at = new Date(t).toISOString();
      const seen = new Date(t - 5 * 60_000);
      const stamp = seen.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const recent = t > start + 6 * 3_600_000;
      const list = (t - start) % (30 * 60_000) === 0 || recent ? [article(`Nvidia update ${t}`, stamp, `https://n${t % 7}.example/${t}`, `n${t % 7}.example`)] : [];
      if (recent) list.push(article(`Nvidia supplier news ${t}`, stamp, `https://m.example/${t}`, 'm.example'));
      db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count, error) VALUES (?,?,?,?,?,?)')
        .run('gdelt-doc', at, 'ok', null, ingestMediaMentions(db, parseGdeltArtList(JSON.stringify({ articles: list }), t), at).inserted, null);
    }
    // The same article returned by a later poll adds nothing.
    const again = parseGdeltArtList(JSON.stringify({ articles: [article('Nvidia update repeat', '20261202T060000Z', 'https://m.example/repeat')] }), start + 3 * 3_600_000);
    assert.equal(ingestMediaMentions(db, again, '2026-12-02T06:01:00.000Z').inserted, 1);
    assert.equal(ingestMediaMentions(db, again, '2026-12-02T06:16:00.000Z').inserted, 0);
    const body = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='MEDIA_MENTION' LIMIT 1").get().body);
    assert.equal(body.state, 'UNVERIFIED');
    assert.equal(body.training_eligible, false);
    assert.equal(body.citation, MENTIONS.citation);
    const nowMs = start + 7 * 3_600_000 + 60_000;
    const view = mediaMentions(db, { instrument: 'NVDA.IEX', nowMs });
    assert.equal(view.instrument, 'NVDA');
    assert.equal(view.state, 'CURRENT');
    assert.ok(view.mentions24h > 10);
    assert.ok(view.velocity, 'velocity after 6 h of polling');
    assert.ok(view.velocity.ratio > 1.5, `last hour faster than before (${JSON.stringify(view.velocity)})`);
    assert.ok(view.families.length <= 8);
    assert.equal(mediaMentions(db, { instrument: 'BTC-USD', nowMs }).mentions24h, 0);
    // Too little history: no pace number.
    const early = mediaMentions(db, { instrument: 'NVDA', nowMs: start + 2 * 3_600_000 });
    assert.equal(early.velocity, null);
    assert.equal(early.velocityReason, 'BASELINE_TOO_SHORT');
    // A stale feed shows no pace and says so.
    const stale = mediaMentions(db, { instrument: 'NVDA', nowMs: start + 9 * 3_600_000 });
    assert.equal(stale.state, 'STALE');
    assert.equal(stale.velocity, null);
  } finally { db.close(); }
});

test('a rate-limited GDELT poll is recorded as a failed poll and stores nothing', async () => {
  const db = openDatabase(':memory:');
  try {
    await pollIntelligence(db, gdeltSource, { clock: () => received,
      fetchImpl: async () => new Response('Please limit requests to one every 5 seconds', { status: 429 }) });
    assert.equal(db.prepare('SELECT status, error FROM source_polls').get().error, 'HTTP 429');
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='MEDIA_MENTION'").get().n, 0);
    assert.equal(mediaMentions(db, { instrument: 'NVDA', nowMs: received + 60_000 }).state, 'LAST_POLL_FAILED');
    await pollIntelligence(db, gdeltSource, { clock: () => received + MENTIONS.intervalMs,
      fetchImpl: async () => new Response(JSON.stringify({ articles: [article('Tesla deliveries beat estimates', '20261202T120500Z')] })) });
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='MEDIA_MENTION'").get().n, 1);
  } finally { db.close(); }
});

test('coverage map: every Master Codex source has a decision; connected entries report health; held and excluded are explicit', () => {
  const ids = new Set(CATALOG.map(e => e.id));
  for (const id of ['sec-edgar', 'finnhub', 'fmp', 'alpha-vantage', 'coinbase', 'binance', 'kraken', 'finnhub-ws', 'tiingo', 'twelve-data', 'yfinance',
    'fred-alfred', 'federal-reserve', 'ecb-releases', 'boe-news', 'boj-whatsnew', 'gdelt-doc', 'gdelt-events', 'weather', 'geodata', 'finnhub-social', 'reddit',
    'gdelt-quotes', 'stocktwits', 'hacker-news', 'openbb', 'stock-prediction-models', 'finvizfinance', 'hf-models', 'pattern-triad', 'five-stage-loop', 'paper-ledger']) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
  assert.equal(ids.size, CATALOG.length, 'ids are unique');
  for (const e of CATALOG) assert.ok(STATES[e.state], `${e.id} has a known state`);
  const db = openDatabase(':memory:');
  try {
    db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count, error) VALUES (?,?,?,?,?,?)')
      .run('boe-news', '2026-12-02T11:50:00.000Z', 'ok', null, 3, null);
    db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count, error) VALUES (?,?,?,?,?,?)')
      .run('gdelt-doc', '2026-12-02T11:55:00.000Z', 'error', null, 0, 'HTTP 429');
    const map = sourceCoverage(db, { coinbaseLive: false, officialSources: [] }, received);
    const by = Object.fromEntries(map.entries.map(e => [e.id, e]));
    assert.equal(by['boe-news'].health, 'OK 10 min ago');
    assert.match(by['gdelt-doc'].health, /LAST_POLL_FAILED \(HTTP 429\)/);
    assert.equal(by['boj-whatsnew'].health, 'NOT_POLLED_YET');
    assert.equal(by.coinbase.state, 'FOUNDER_ENABLED', 'not connected when the runtime has it off');
    assert.equal(by['sec-edgar'].state, 'FOUNDER_ENABLED', 'no SEC contact, no EDGAR');
    assert.equal(by.yfinance.state, 'EXCLUDED');
    assert.equal(by['hf-models'].state, 'HELD');
    assert.equal(by.finnhub.health, null);
    assert.ok(map.founderActions.some(a => a.id === 'fred-alfred'));
    assert.equal(map.layers.length, 8);
    const live = sourceCoverage(db, { coinbaseLive: true, officialSources: [{ id: 'sec-edgar:NVDA', kind: 'news' }] }, received);
    assert.equal(live.entries.find(e => e.id === 'coinbase').state, 'CONNECTED');
    assert.equal(live.entries.find(e => e.id === 'sec-edgar').state, 'CONNECTED');
  } finally { db.close(); }
});
