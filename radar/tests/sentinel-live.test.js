import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { coinbaseSourceId, normalizeCoinbaseTrade, persistSentinelTrades, sentinelMarketView, verifySentinelBarWindow } from '../sentinel-live.js';
import { verifyMarketReceiptChain } from '../market-receipt-chain.js';
import { appendEvidence } from '../evidence.js';
import { providerRights } from '../provider-rights.js';
import { openCoinbaseStream } from '../coinbase-stream.js';
import { HOST_CLOCK_TOLERANCE_MS } from '../clock-tolerance.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');
const product = 'BTC-USD';
const raw = (id, ms, price, size = '0.001') => ({
  trade_id: id, time: new Date(epoch + ms).toISOString(), price, size, sequence: id + 99, product_id: product,
});
const trade = (id, ms, price, receive, channel = 'WS_MATCHES') =>
  normalizeCoinbaseTrade(raw(id, ms, price), product, epoch + receive, channel);
const run = db => {
  const initial = [
    [trade(1, 10_000, '100', 10_001)], [trade(3, 35_000, '100', 35_001)],
    [trade(4, 65_000, '105', 65_001)], [trade(5, 125_000, '105', 125_001)],
    [trade(2, 15_000, '99', 130_001, 'REST_TRADES')],
  ];
  for (const group of initial) persistSentinelTrades(db, product, group, group[0].receivedMs + 1);
  persistSentinelTrades(db, product, initial[0], epoch + 132_000);
  return db.prepare('SELECT id, kind, body, lineage FROM evidence ORDER BY rowid').all();
};

test('durable event-time bars append late revisions, deduplicate trade IDs, and replay the same receipt sequence', () => {
  const a = openDatabase(':memory:'), b = openDatabase(':memory:');
  try {
    const journal = run(a);
    assert.deepEqual(run(b), journal);
    const minute = sentinelMarketView(a, product, 60)[0];
    assert.equal(minute.low, 99);
    assert.equal(minute.volume, 0.003);
    assert.equal(minute.quality, 'PROVISIONAL_CONTIGUOUS_IDS');
    assert(journal.some(row => row.kind === 'BAR_REVISION' && JSON.parse(row.body).reason === 'LATE_TRADE_CORRECTION'));
    assert.equal(journal.filter(row => row.kind === 'MARKET_OBSERVATION').length, 5);
    assert.equal(journal.filter(row => row.kind === 'EPISODE_REVISION').length, 0, 'gap and late receipt cannot create a backdated episode');
    assert.equal(providerRights(coinbaseSourceId, 'ai_inference', product).allowed, false);
    assert.equal(providerRights(coinbaseSourceId, 'retain', 'SPY').allowed, false);
  } finally { a.close(); b.close(); }
});

test('developing bars resume from legacy evidence and persist only closed revisions with verifiable input windows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-developing-'));
  const path = join(dir, 'store.sqlite');
  let db = openDatabase(path);
  const legacy = openDatabase(':memory:');
  const initial = trade(1, 10_000, '100', 10_001);
  const intake = (database, item, legacyReplay = false) =>
    persistSentinelTrades(database, product, [item], item.receivedMs, undefined, { legacyReplay });
  const barRows = () => db.prepare(`SELECT body,producer_version,instrument,processed_at,lineage FROM evidence
    WHERE kind='BAR_REVISION' AND json_extract(body,'$.interval_seconds')=60 ORDER BY rowid`).all();
  try {
    intake(db, initial, true);
    intake(legacy, initial, true);
    const original = barRows()[0].body;
    const second = trade(3, 21_000, '102', 21_001);
    intake(db, second);
    intake(legacy, second, true);
    assert.equal(barRows().length, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM sentinel_developing_bars WHERE timeframe=60').get().n, 1);
    assert.deepEqual(sentinelMarketView(db, product, 60), []);
    db.close();
    db = openDatabase(path);
    for (const item of [trade(4, 61_000, '105', 61_001), trade(2, 13_000, '97', 63_001, 'REST_TRADES')]) {
      intake(db, item);
      intake(legacy, item, true);
    }
    const [before, closed, corrected] = barRows();
    assert.equal(before.body, original);
    assert.equal(JSON.parse(closed.body).reason, 'LATER_TRADE_OBSERVED');
    assert.equal(JSON.parse(corrected.body).reason, 'LATE_TRADE_CORRECTION');
    assert.equal(verifySentinelBarWindow(db, closed), 1);
    assert.equal(verifySentinelBarWindow(db, corrected), 2);
    const tampered = JSON.parse(corrected.body);
    tampered.receiptWindow.digest = '0'.repeat(64);
    assert.throws(() => verifySentinelBarWindow(db, { ...corrected, body: JSON.stringify(tampered) }), /BAR_RECEIPT_WINDOW_MISMATCH/);
    assert.deepEqual(sentinelMarketView(db, product, 60).map(({ revision: _revision, ...bar }) => bar),
      sentinelMarketView(legacy, product, 60).map(({ revision: _revision, ...bar }) => bar));
    assert.equal(db.prepare('SELECT count(*) AS n FROM sentinel_developing_bars WHERE timeframe=60').get().n, 1);
  } finally {
    db.close();
    legacy.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('closed observed move writes a provisional episode and idempotent local notification together', () => {
  const db = openDatabase(':memory:');
  try {
    for (const item of [trade(1, 25_000, '100', 25_001), trade(2, 65_000, '103', 65_001), trade(3, 125_000, '103', 125_001)]) {
      persistSentinelTrades(db, product, [item], item.receivedMs);
    }
    const row = db.prepare("SELECT body FROM evidence WHERE kind = 'EPISODE_REVISION'").get();
    assert.equal(JSON.parse(row.body).firstDetectedAtMs, epoch + 125_001);
    assert.equal(JSON.parse(row.body).confirmed, false);
    assert.equal(db.prepare('SELECT count(*) AS n FROM current_episodes WHERE pending_outbox = 1').get().n, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind = 'NOTIFICATION_INTENT'").get().n, 1);
  } finally { db.close(); }
});

test('Coinbase receipt batches chain every accepted trade and detect changed payloads', () => {
  const db = openDatabase(':memory:');
  try {
    run(db);
    const verify = () => verifyMarketReceiptChain(db, coinbaseSourceId, product, new Date(epoch + 150_000).toISOString());
    const result = verify();
    assert.equal(result.batchCount, 5);
    assert.equal(result.receiptCount, 5);
    assert.match(result.digest, /^[a-f0-9]{64}$/);
    assert.throws(() => db.exec(`UPDATE evidence SET body='{}' WHERE kind='MARKET_OBSERVATION'`), /append-only/);
    db.exec('DROP TRIGGER evidence_no_update');
    db.exec(`UPDATE evidence SET body=json_set(body,'$.price','1') WHERE kind='MARKET_OBSERVATION'
      AND json_extract(body,'$.id')=2`);
    assert.throws(verify, /MARKET_RECEIPT_CHAIN_DIGEST_MISMATCH/);
  } finally { db.close(); }
});

test('identical trade IDs flag sub-millisecond timestamp conflicts and deduplicate equivalent representations', () => {
  const db = openDatabase(':memory:');
  try {
    const sample = raw(1, 12_000, '100');
    const seenAt = epoch + 12_005;
    const normalized = suffix => normalizeCoinbaseTrade({
      ...sample, time: sample.time.replace('.000Z', suffix),
    }, product, seenAt, 'WS_MATCHES');
    for (const suffix of ['.000100Z', '.0001Z', '.000900Z', '.000900Z']) {
      persistSentinelTrades(db, product, [normalized(suffix)], seenAt);
    }
    assert.equal(normalized('.0009000000Z'), null);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='MARKET_OBSERVATION'").get().n, 1);
    const rows = db.prepare("SELECT body,lineage FROM evidence WHERE kind='SOURCE_INTEGRITY'").all();
    assert.equal(rows.length, 1);
    assert.equal(JSON.parse(rows[0].body).state, 'TRADE_ID_CONFLICT');
    assert.equal(JSON.parse(rows[0].lineage).length, 1);
  } finally { db.close(); }
});

test('Coinbase WebSocket distinguishes filtered sequence gaps, trade IDs, and liveness', () => {
  let socket;
  class Socket extends EventTarget {
    constructor(url) { super(); assert.match(url, /^wss:\/\/ws-feed\.exchange\.coinbase\.com$/); socket = this; }
    send(raw) { assert.deepEqual(JSON.parse(raw).channels, ['matches', 'heartbeat']); }
    close() { this.dispatchEvent(new Event('close')); }
  }
  let clock = epoch + 20_000;
  const stream = openCoinbaseStream({ Socket, clock: () => clock });
  assert.equal(stream.status(), 'CONNECTING');
  socket.dispatchEvent(new Event('open'));
  for (const payload of [
    { type: 'match', ...raw(1, 15_000, '100') },
    { type: 'heartbeat', sequence: 115, last_trade_id: 2, product_id: product, time: new Date(clock).toISOString() },
    { type: 'match', ...raw(2, 17_000, '101') },
  ]) socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(payload) }));
  assert.equal(stream.heartbeat(product).highTrade, 2);
  assert.deepEqual(stream.transport(product), { max: 115, jumps: 1, reordered: 1 });
  assert.deepEqual(stream.drain(product).map(row => row.id), [1, 2]);
  assert.equal(stream.status(), 'OPEN');
  clock += 15001;
  assert.equal(stream.status(), 'STALE');
  const sendBeat = (instrument, time, sequence = 115) => socket.dispatchEvent(new MessageEvent('message', {
    data: JSON.stringify({ type: 'heartbeat', sequence, last_trade_id: 2,
      product_id: instrument, time: new Date(time).toISOString() }),
  }));
  sendBeat(product, clock + HOST_CLOCK_TOLERANCE_MS + 1, 116); // beyond the host-clock tolerance: still rejected
  assert.equal(stream.status(), 'STALE');
  sendBeat(product, clock);
  assert.equal(stream.status(), 'PARTIAL_STALE');
  sendBeat('ETH-USD', clock);
  sendBeat('SOL-USD', clock);
  assert.equal(stream.status(), 'OPEN');
  stream.close();
});

test('a host clock up to the tolerance behind the provider is tolerated; further ahead is still rejected (founder TV, 25-26 Nov)', () => {
  assert.equal(HOST_CLOCK_TOLERANCE_MS, 8000);
  assert.ok(trade(1, 2_900, '100', 0), 'source time 2.9 s ahead of receipt (the TV measured 2.4 s behind plus latency) is accepted');
  assert.ok(trade(3, HOST_CLOCK_TOLERANCE_MS, '100', 0), 'source time exactly at the bound is accepted');
  assert.equal(trade(2, HOST_CLOCK_TOLERANCE_MS + 1, '100', 0), null, 'source time over the bound ahead is rejected');
  let socket, clock = epoch + 20_000;
  class Socket extends EventTarget {
    constructor() { super(); socket = this; }
    send() {}
    close() { this.dispatchEvent(new Event('close')); }
  }
  const stream = openCoinbaseStream({ Socket, clock: () => clock });
  socket.dispatchEvent(new Event('open'));
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'heartbeat', sequence: 5, last_trade_id: 2,
    product_id: product, time: new Date(clock + 2_900).toISOString() }) }));
  assert.equal(stream.heartbeat(product).highTrade, 2, 'a heartbeat 2.9 s ahead (TV clock 2.4 s behind) counts as progress');
  stream.close();
});

test('Coinbase records checked REST overlap without promoting uncertain trades or rewriting WebSocket receipts', async () => {
  const { snapshot } = await import('../api.js');
  const db = openDatabase(':memory:');
  try {
    const normalized = (id, micros, channel, price = '100', size = '0.02') => {
      const provider = raw(id, 2_000, price, size);
      provider.time = provider.time.replace('.000Z', `.${micros}Z`);
      return normalizeCoinbaseTrade(provider, product, epoch + 2_030, channel);
    };
    const owned = [1, 2, 3].map(id => normalized(id, '000300', 'WS_MATCHES'));
    persistSentinelTrades(db, product, owned, epoch + 2_030);
    const before = db.prepare("SELECT body FROM evidence WHERE kind='MARKET_OBSERVATION' ORDER BY id").all();
    const rest = [
      normalized(1, '0003', 'REST_TRADES', '0100.000', '0.0200'),
      normalized(2, '000301', 'REST_TRADES'),
      normalized(3, '000300', 'REST_TRADES', '100.000000000001'),
    ];
    assert.equal(persistSentinelTrades(db, product, rest, epoch + 2_031), 0);
    const { id, body } = db.prepare("SELECT id,body FROM evidence WHERE kind='TRADE_TRANSPORT_CHECK'").get();
    const check = JSON.parse(body);
    assert.equal(check.compared, 3);
    assert.deepEqual(check.exact, [1]);
    assert.deepEqual(check.timestampDisagreements, [2]);
    assert.deepEqual(check.conflicts, [3]);
    assert.deepEqual(db.prepare("SELECT body FROM evidence WHERE kind='MARKET_OBSERVATION' ORDER BY id").all(), before);
    const statusTime = new Date(epoch + 2_031).toISOString();
    const source = { id: `${coinbaseSourceId}:${product}`, kind: 'market', interval_ms: 15_000 };
    db.prepare("INSERT INTO source_polls(source_id,recorded_at,status,inserted_count) VALUES (?,?,'ok',0)")
      .run(`${coinbaseSourceId}:rest:${product}`, statusTime);
    const config = { coinbaseLive: true, marketSource: coinbaseSourceId, mode: 'LIVE_INTELLIGENCE', sources: [source] };
    assert.equal(snapshot(db, config, epoch + 2_030).sources[0].reconciliation.overlap, undefined);
    assert.deepEqual(snapshot(db, config, epoch + 2_031).sources[0].reconciliation.overlap,
      { compared: 3, exact: 1, timestampDisagreements: 1, conflicts: 1, recordedAt: statusTime, evidenceId: id });
  } finally { db.close(); }
});

test('the same persistent case connects contemporaneous official metadata to an episode and a subsequent market response', async () => {
  const { inspectEpisode } = await import('../api.js');
  const { ingestOfficialItems, fedSource } = await import('../official-intelligence.js');
  const { settleMarketObservations, liveInvestigations } = await import('../live-investigations.js');
  const { transaction } = await import('../store.js');
  const db = openDatabase(':memory:');
  try {
    const stamp = ms => new Date(epoch + ms).toISOString();
    transaction(db, () => ingestOfficialItems(db, fedSource, [{
      key: 'board-record-1', url: 'https://www.federalreserve.gov/newsevents/pressreleases/test.htm',
      title: 'Federal Reserve publishes Bitcoin research note', publishedAt: stamp(20_000), tags: ['crypto'],
    }], stamp(22_000)));
    const trades = [[1, 25_000, '100'], [2, 65_000, '103'], [3, 125_000, '103'], [4, 310_000, '102']];
    for (const [id, ms, price] of trades) {
      persistSentinelTrades(db, product, [trade(id, ms, price, ms + 1)], epoch + ms + 1);
    }
    assert.equal(settleMarketObservations(db, epoch + 321_000, true), 0);
    assert.equal(settleMarketObservations(db, epoch + 323_000, true), 1);
    assert.equal(settleMarketObservations(db, epoch + 324_000, true), 0);
    const slices = liveInvestigations(db, true, stamp(324_000));
    assert.equal(new Set(slices.map(row => row.body.caseId)).size, 1);
    const context = slices.find(row => row.body.direction === 'MARKET_TO_NEWS');
    assert.equal(context.body.state, 'CONTEXT_ONLY');
    assert.equal(context.body.supporting.length, 1);
    const response = slices.find(row => row.body.revision === 2);
    assert.equal(response.body.state, 'OBSERVED_PROVISIONAL_RESPONSE');
    assert.ok(Math.abs(response.body.observed - 2) < 1e-9);
    assert.equal(response.body.attribution, 'ABSTAIN');
    assert.equal(liveInvestigations(db, false, stamp(324_000)).length, 1);
    assert.equal(inspectEpisode(db, { coinbaseLive: false }, context.body.episodeId, stamp(324_000)), null);
    const inspection = inspectEpisode(db, { coinbaseLive: true }, context.body.episodeId, stamp(324_000));
    assert.equal(inspection.episode.id, context.body.episodeId);
    assert.equal(inspection.timeline.at(-1).body.revision, 1);
    assert.deepEqual(inspection.investigations.map(item => item.body.supporting), [context.body.supporting]);
  } finally { db.close(); }
});

test('the OIB case endpoint reports response windows using precise event time and only processed receipts', async () => {
  const { createApp } = await import('../server.js');
  const { once } = await import('node:events');
  const { ingestOfficialItems, fedSource } = await import('../official-intelligence.js');
  const { settleMarketObservations } = await import('../live-investigations.js');
  const { transaction } = await import('../store.js');
  const db = openDatabase(':memory:');
  const stamp = offset => new Date(epoch + offset).toISOString();
  const app = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, officialSources: [fedSource] });
  try {
    transaction(db, () => ingestOfficialItems(db, fedSource, [{
      key: 'precise-window', url: 'https://www.federalreserve.gov/newsevents/pressreleases/test.htm',
      title: 'Board publishes Bitcoin market study', publishedAt: stamp(1000), tags: ['crypto'],
    }], stamp(2000)));
    const sameMs = (id, microseconds, price, received) => {
      const source = raw(id, 3000, price);
      source.time = source.time.replace('.000Z', `.${microseconds}Z`);
      return normalizeCoinbaseTrade(source, product, epoch + received, 'WS_MATCHES');
    };
    persistSentinelTrades(db, product, [
      sameMs(2, '000900', '103', 3003), sameMs(1, '000100', '100', 3004),
    ], epoch + 3005);
    persistSentinelTrades(db, product, [trade(3, 295_000, '105', 295_001)], epoch + 295_002);
    // Received during the window, but still unprocessed at its close.
    persistSentinelTrades(db, product, [trade(4, 301_700, '110', 301_800)], epoch + 302_100);
    assert.equal(settleMarketObservations(db, epoch + 302_500, true), 1);
    const { id } = db.prepare('SELECT id FROM events').get();
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const endpoint = `http://127.0.0.1:${app.address().port}/api/intelligence/case?id=${id}&source=${fedSource.id}`;
    assert.equal((await fetch(endpoint + '&as_of=' + stamp(1001))).status, 404);
    const { timeline, investigations } = await (await fetch(endpoint + '&as_of=' + stamp(303_000))).json();
    assert.equal(timeline.length, 1);
    const result = investigations.find(item => item.body.state === 'OBSERVED_PROVISIONAL_RESPONSE').body;
    assert.ok(Math.abs(result.observed - 5) < 1e-9);
    assert.equal(result.count, 3);
    assert.equal(result.windowStart, stamp(2000));
    assert.equal(result.windowEnd, stamp(302_000));
    assert.equal(result.lastSampleAt, stamp(295_000));
    assert.equal(result.attribution, 'ABSTAIN');
  } finally {
    if (app.listening) {
      app.closeAllConnections();
      await new Promise(resolve => app.close(resolve));
    }
    db.close();
  }
});

test('storage pressure aborts the whole receipt batch while a WAL reader preserves committed evidence', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { DatabaseSync } = await import('node:sqlite');
  const { marketStorageAvailable } = await import('../coinbase-stream.js');
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-capacity-'));
  const file = join(dir, 'evidence.sqlite');
  const db = openDatabase(file);
  const reader = new DatabaseSync(file, { readOnly: true });
  try {
    persistSentinelTrades(db, product, [trade(1, 25_000, '100', 25_001)], epoch + 25_001);
    const count = connection => connection.prepare('SELECT count(*) AS n FROM evidence').get().n;
    const before = count(reader);
    assert.equal(marketStorageAvailable(db, file, 0), false);
    const pages = db.prepare('PRAGMA page_count').get().page_count;
    db.exec(`PRAGMA max_page_count = ${pages};`);
    const batch = Array.from({ length: 300 }, (_, index) => trade(index + 2, 65_000 + index, '101', 65_301));
    assert.throws(() => persistSentinelTrades(db, product, batch, epoch + 65_301), /database or disk is full/i);
    assert.equal(count(reader), before);
    assert.equal(count(db), before);
    db.exec(`PRAGMA max_page_count = ${pages + 1000};`);
    assert.equal(persistSentinelTrades(db, product, batch, epoch + 65_301), 300);
    assert(count(reader) > before);
  } finally {
    reader.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Sentinel and the linked OIB case consume only technical observations known at episode detection', async () => {
  const { captureTechnicalObservation } = await import('../technical-analysis.js');
  const db = openDatabase(':memory:');
  try {
    for (let id = 1; id <= 6; id++) {
      const at = (id - 1) * 60_000 + 10_000;
      persistSentinelTrades(db, product, [trade(id, at, '100', at + 1)], epoch + at + 1);
    }
    const analyze = async (_db, _asset, frame, bars) => ({
      asOfBar: bars.at(-1).start_ts, candlesUsed: bars.length, intervalSeconds: frame,
      indicators: { RSI: { real: 55 } }, taLibVersion: '0.6.8', talippVersion: '2.7.0',
      structure: { priorLow: null, priorHigh: null }, patterns: [],
      incremental: [{ SMA5: 100, EMA5: 100, time: bars.at(-1).start_ts }],
    });
    assert.equal(await captureTechnicalObservation(db, analyze, product, 60, undefined, () => epoch + 315_000), true);
    assert.equal(await captureTechnicalObservation(db, analyze, product, 60, undefined, () => epoch + 316_000), false);
    for (const [id, at, price] of [[7, 370_000, '104'], [8, 430_000, '104']]) {
      persistSentinelTrades(db, product, [trade(id, at, price, at + 1)], epoch + at + 1);
    }
    const technical = db.prepare("SELECT id FROM evidence WHERE kind='TECHNICAL_OBSERVATION'").get();
    const episode = db.prepare("SELECT lineage,body FROM evidence WHERE kind='EPISODE_REVISION'").get();
    const investigation = db.prepare("SELECT body FROM evidence WHERE kind='INVESTIGATION'").get();
    assert(JSON.parse(episode.lineage).includes(technical.id));
    const context = JSON.parse(episode.body).technicalContext;
    assert.equal(context.rsi, 55);
    assert.deepEqual(context, JSON.parse(investigation.body).technicalContext);
  } finally { db.close(); }
});

test('the durable trade-ID ledger retains gap boundaries and partial repairs independently of transport', async () => {
  const { tradeContinuity } = await import('../trade-continuity.js');
  const { coinbaseBackfill } = await import('../coinbase-stream.js');
  const db = openDatabase(':memory:');
  try {
    persistSentinelTrades(db, product, [trade(1, 10_000, '100', 10_001), trade(6, 20_000, '100', 20_001)], epoch + 20_001);
    const before = tradeContinuity(db, product);
    assert.equal(before.gaps, 1);
    assert.equal(before.missingIds, 4);
    assert.equal(before.contiguousThrough, 1);
    const repair = await coinbaseBackfill(product, { after: 6, clock: () => epoch + 25_000, fetchImpl: async url => {
      assert.equal(new URL(url).searchParams.get('after'), '6');
      return Response.json([raw(3, 14_000, '100')]);
    } });
    persistSentinelTrades(db, product, repair, epoch + 25_001);
    const after = tradeContinuity(db, product);
    assert.equal(after.gaps, 2);
    assert.equal(after.missingIds, 3);
    assert.equal(after.highestObservedId, 6);
    assert.equal(after.contiguousThrough, 1);
    const actions = db.prepare("SELECT json_extract(body,'$.action') AS action FROM evidence WHERE kind='TRADE_CONTINUITY' ORDER BY rowid").all();
    assert.deepEqual(actions.map(row => row.action), ['GAP_OPENED', 'TRADE_ID_REPAIRED']);
  } finally { db.close(); }
});

test('late market corrections preserve the original episode and notify the linked OIB case', async () => {
  const { liveInvestigations } = await import('../live-investigations.js');
  const { claimNotifications } = await import('../notification-delivery.js');
  const db = openDatabase(':memory:');
  try {
    for (const item of [trade(1, 25_000, '100', 25_001), trade(2, 65_000, '103', 65_001), trade(3, 125_000, '103', 125_001)]) {
      persistSentinelTrades(db, product, [item], item.receivedMs);
    }
    const original = db.prepare('SELECT id,observed_at FROM current_episodes').get();
    const late = trade(4, 85_000, '100', 130_001, 'REST_TRADES');
    persistSentinelTrades(db, product, [late], epoch + 130_001);
    persistSentinelTrades(db, product, [late], epoch + 130_002);
    const latest = db.prepare('SELECT id,observed_at,revision,status,pending_outbox FROM current_episodes').get();
    assert.equal(latest.id, original.id);
    assert.equal(latest.observed_at, original.observed_at);
    assert.equal(latest.revision, 2);
    assert.equal(latest.status, 'resolved');
    assert.equal(latest.pending_outbox, 1);
    const investigations = liveInvestigations(db, true, new Date(epoch + 130_002).toISOString());
    assert.equal(investigations[0].body.state, 'MARKET_EVIDENCE_CORRECTED_CLOSED');
    assert.equal(investigations[0].body.caseId, investigations[1].body.caseId);
    assert.equal(investigations[0].body.basis, 'COINBASE_TRADE_LAST');
    const timestamps = db.prepare("SELECT DISTINCT event_at FROM evidence WHERE kind='INVESTIGATION'").all();
    assert.equal(timestamps.length, 1, 'a correction preserves the original market valid time');
    const notifications = claimNotifications(db, { marketSource: coinbaseSourceId, intelligenceSources: ['federal-reserve'] }, epoch + 130_002);
    assert.equal(notifications.length, 1);
    assert.match(notifications[0].body, /Updated evidence/);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE kind='NOTIFICATION_INTENT'").get().n, 2);
  } finally { db.close(); }
});

test('volume-supported range breaks require a causal gap-free window and keep one episode through continuation', () => {
  const db = openDatabase(':memory:');
  try {
    for (let id = 1; id <= 25; id++) {
      const at = (id - 1) * 60_000 + 10_000;
      const price = id >= 21 ? String(100.5 + (id - 21) * 0.1) : id % 2 === 0 ? '100.1' : '100';
      const size = id >= 21 ? '3' : '1';
      const receipt = normalizeCoinbaseTrade(raw(id, at, price, size), product, epoch + at + 1, 'WS_MATCHES');
      persistSentinelTrades(db, product, [receipt], receipt.receivedMs);
    }
    const [first] = db.prepare("SELECT body,lineage FROM evidence WHERE kind='EPISODE_REVISION' ORDER BY rowid").all();
    const episode = JSON.parse(first.body);
    assert.equal(episode.detector, 'VOLUME_SUPPORTED_RANGE_BREAK');
    assert.equal(episode.structure.lookback, 20);
    assert.equal(episode.structure.relativeVolume, 3);
    assert.equal(episode.direction, 'UP');
    assert.equal(episode.confirmed, false);
    assert.equal(JSON.parse(first.lineage).length, 22);
    assert.equal(db.prepare('SELECT count(*) AS n FROM current_episodes').get().n, 1);
    const late = trade(26, 4 * 60_000 + 15_000, '101', 25 * 60_000, 'REST_TRADES');
    assert.equal(late, null, 'the oldest bars cannot be altered by an out-of-policy REST receipt');
    const recentContext = trade(26, 15 * 60_000 + 15_000, '101', 25 * 60_000, 'REST_TRADES');
    persistSentinelTrades(db, product, [recentContext], recentContext.receivedMs);
    const latest = db.prepare('SELECT id,revision,status FROM current_episodes').get();
    assert.equal(latest.revision, 2);
    assert.equal(latest.id, episode.episodeId);
    assert.equal(latest.status, 'resolved');
  } finally { db.close(); }
});

test('evidence accepts a provider time up to the shared clock tolerance ahead of receipt and refuses more (TV, 26 Nov)', () => {
  const db = openDatabase(':memory:');
  try {
    const at = ms => new Date(ms).toISOString();
    const receipt = Date.parse('2026-11-26T14:30:00Z');
    const record = (ahead, key) => ({ kind: 'MARKET_OBSERVATION', source: 'clock-test', key: ['BTC-USD', key], instrument: 'BTC-USD',
      eventAt: at(receipt + ahead), receivedAt: at(receipt), firstKnownAt: at(receipt), processedAt: at(receipt),
      rightsProfile: 'test', producerVersion: 'test', body: { ahead } });
    assert.ok(appendEvidence(db, record(0, 1)));
    assert.ok(appendEvidence(db, record(1000, 2)));
    assert.ok(appendEvidence(db, record(HOST_CLOCK_TOLERANCE_MS, 3)));
    assert.throws(() => appendEvidence(db, record(HOST_CLOCK_TOLERANCE_MS + 1, 4)), /EVIDENCE_TIME_ORDER/);
    assert.throws(() => appendEvidence(db, { ...record(0, 5), receivedAt: at(receipt + 1), firstKnownAt: at(receipt) }), /EVIDENCE_TIME_ORDER/);
  } finally { db.close(); }
});

test('order-flow fields: the aggressor is the opposite of the maker side, the taker order id is kept from matches only', async () => {
  const { normalizeCoinbaseTrade } = await import('../sentinel-live.js');
  const base = { trade_id: 7, time: '2026-12-01T12:00:00.123456Z', price: '90000.01', size: '0.5', sequence: 99, product_id: 'BTC-USD' };
  const received = Date.parse('2026-12-01T12:00:00.200Z');
  const lifted = normalizeCoinbaseTrade({ ...base, side: 'sell', taker_order_id: '1b9f3c2e-7a1d-4b8e-9a52-6f1b2c3d4e5f', maker_order_id: 'x' }, 'BTC-USD', received, 'WS_MATCHES');
  assert.equal(lifted.makerSide, 'sell');
  assert.equal(lifted.aggressor, 'BUY', 'a resting sell was lifted by an aggressive buyer');
  assert.equal(lifted.takerOrderId, '1b9f3c2e-7a1d-4b8e-9a52-6f1b2c3d4e5f');
  const hit = normalizeCoinbaseTrade({ ...base, side: 'buy' }, 'BTC-USD', received, 'WS_MATCHES');
  assert.equal(hit.aggressor, 'SELL');
  assert.equal('takerOrderId' in hit, false);
  const rest = normalizeCoinbaseTrade({ trade_id: 8, time: base.time, price: '1', size: '1', side: 'sell', taker_order_id: 'abcdef12' }, 'BTC-USD', received, 'REST_TRADES');
  assert.equal(rest.aggressor, 'BUY');
  assert.equal('takerOrderId' in rest, false, 'REST trades carry no order ids');
  const odd = normalizeCoinbaseTrade({ ...base, side: 'BUY ', taker_order_id: 'not hex!' }, 'BTC-USD', received, 'WS_MATCHES');
  assert.equal('aggressor' in odd, false, 'an unexpected side value is unknown, never guessed');
  assert.equal('takerOrderId' in odd, false);
});
