// Sweep 9: REPLAY shows the stored evidence as it was known at a moment, read-only, never the future.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGenesisDatabase } from '../fixture.js';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { barsAt, replaySpan } from '../bars-at.js';
import { normalizeCoinbaseTrade, persistSentinelTrades, sentinelMarketView } from '../sentinel-live.js';
import { createReplayClock, openReplayDatabase, REPLAY, replayConfig, replayView } from '../replay.js';
import { createApp } from '../server.js';
import { createTechnicalAnalysis } from '../technical-analysis.js';
import { appendRecord } from '../store.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');
const product = 'BTC-USD';
const at = ms => epoch + ms;
const trade = (id, ms, price, receive, channel = 'WS_MATCHES') => normalizeCoinbaseTrade({ trade_id: id, time: new Date(at(ms)).toISOString(), price,
  size: '0.001', sequence: id + 99, product_id: product }, product, at(receive), channel);
// 12:00 minute closes at 12:01:05 with low 100; a late REST trade at 99 corrects it at 12:02:10 (revision 2).
function seed(db) {
  for (const group of [[trade(1, 10_000, '100', 10_001)], [trade(3, 35_000, '100', 35_001)], [trade(4, 65_000, '105', 65_001)],
    [trade(5, 125_000, '105', 125_001)], [trade(2, 15_000, '99', 130_001, 'REST_TRADES')]]) persistSentinelTrades(db, product, group, group[0].receivedMs + 1);
}

test('bars at a moment: a correction made later is not shown earlier; a bar not yet closed is not shown', () => {
  const db = openDatabase(':memory:');
  try {
    seed(db);
    const minute = ms => barsAt(db, product, 60, at(ms)).find(bar => bar.start_ts * 1000 === epoch);
    assert.equal(minute(60_500), undefined, 'the 12:00 minute had not closed by 12:01:00.5');
    assert.equal(minute(90_000).low, 100, 'revision 1 at 12:01:30');
    assert.equal(minute(90_000).revision, 1);
    assert.equal(minute(140_000).low, 99, 'the late trade is known from 12:02:10');
    assert.equal(minute(140_000).revision, 2);
    assert.deepEqual(barsAt(db, product, 60, at(90_000)).map(bar => bar.start_ts * 1000 - epoch), [0], 'the 12:01 minute closed only at 12:02:05');
    // The live view is the newest revision; the replay view at the newest moment agrees with it.
    const live = sentinelMarketView(db, product, 60);
    assert.deepEqual(sentinelMarketView(db, product, 60, false, 350, at(200_000)).map(b => [b.start_ts, b.low, b.revision]), live.map(b => [b.start_ts, b.low, b.revision]));
    assert.throws(() => barsAt(db, product, 60, Number.NaN), /asOfMs/);
    const span = replaySpan(db);
    assert.ok(span.markets.includes(product)); assert.ok(span.first <= span.last);
  } finally { db.close(); }
});

test('equity bars replay through the same lookup; a bar stored late is absent before its storage time', () => {
  const db = openDatabase(':memory:');
  try {
    const bar = (startMs, knownMs, close) => {
      const id = appendEvidence(db, { kind: 'BAR_REVISION', source: 'alpaca-iex', key: ['NVDA.IEX', 60, startMs, 1], instrument: 'NVDA.IEX', eventAt: new Date(startMs).toISOString(),
        receivedAt: new Date(knownMs).toISOString(), processedAt: new Date(knownMs).toISOString(), producerVersion: 't', rightsProfile: 'alpaca-iex-market-data/1',
        body: { start_ts: startMs / 1000, interval_seconds: 60, open: close, high: close, low: close, close, volume: 10, closed: true, session: 'REGULAR', revision: 1 } });
      db.prepare('INSERT INTO sentinel_bar_heads VALUES (?,?,?,?,?)').run('NVDA.IEX', 60, startMs, 1, id);
    };
    const t0 = Date.parse('2026-11-24T15:00:00Z');
    bar(t0, t0 + 61_000, 180);
    bar(t0 + 60_000, t0 + 3_600_000, 181); // backfilled an hour later
    assert.deepEqual(barsAt(db, 'NVDA.IEX', 60, t0 + 600_000).map(b => b.close), [180]);
    assert.deepEqual(barsAt(db, 'NVDA.IEX', 60, t0 + 3_600_000).map(b => b.close), [180, 181]);
    const config = replayConfig(db, {}, t0 + 600_000);
    assert.equal(config.mode, 'REPLAY'); assert.equal(config.coinbaseLive, false); assert.deepEqual(config.equity.instruments, ['NVDA.IEX']);
    assert.equal(config.equity.status().replayStale, true, 'no closed minute in the 5 minutes before 15:10');
    assert.equal(replayConfig(db, {}, t0 + 62_000).equity.status().replayStale, false);
  } finally { db.close(); }
});

test('replay clock: plays at speed, pauses, seeks, steps, clamps to the stored span and stops at the end', () => {
  let wall = 0;
  const clock = createReplayClock({ firstMs: 1_000_000, lastMs: 2_000_000, startMs: 1_000_000, speed: 60, wall: () => wall });
  assert.equal(clock.state().playing, false);
  clock.control({ action: 'play' }); wall += 1000;
  assert.equal(clock.now(), 1_060_000, '1 s of wall time at 60x is 60 s');
  clock.control({ action: 'speed', speed: 300 }); wall += 1000;
  assert.equal(clock.now(), 1_360_000);
  clock.control({ action: 'pause' }); wall += 10_000;
  assert.equal(clock.now(), 1_360_000, 'paused');
  clock.control({ action: 'step', stepMs: -900_000 });
  assert.equal(clock.now(), 1_000_000, 'clamped to the first stored moment');
  clock.control({ action: 'seek', at: new Date(5_000_000).toISOString() });
  assert.equal(clock.state().atEnd, true);
  clock.control({ action: 'seek', at: new Date(1_990_000).toISOString() }); clock.control({ action: 'play' }); wall += 10_000;
  const end = clock.state();
  assert.equal(end.atMs, 2_000_000); assert.equal(end.playing, false, 'stops at the end of the stored evidence');
  for (const bad of [{ action: 'step', stepMs: 7 }, { action: 'speed', speed: 2 }, { action: 'seek', at: 'yesterday' }, { action: 'rewrite' }]) {
    assert.throws(() => clock.control(bad), TypeError);
  }
  assert.deepEqual(REPLAY.speeds, [1, 10, 60, 300, 900]);
});

test('the store is opened read-only; a development or fixture database is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'genesis-replay-'));
  try {
    const live = openGenesisDatabase(join(dir, 'live.sqlite'), 'LIVE'); seed(live); live.close();
    const replay = openReplayDatabase(join(dir, 'live.sqlite'));
    try {
      assert.throws(() => replay.exec("INSERT INTO source_polls(source_id, recorded_at, status) VALUES ('x', '2026-01-01T00:00:00.000Z', 'ok')"), /readonly/i);
      assert.equal(barsAt(replay, product, 60, at(140_000)).find(bar => bar.start_ts * 1000 === epoch).low, 99);
    } finally { replay.close(); }
    openGenesisDatabase(join(dir, 'dev.sqlite'), 'DEVELOPMENT').close();
    assert.throws(() => openReplayDatabase(join(dir, 'dev.sqlite')), /GENESIS_REPLAY_LIVE_DATABASE_REQUIRED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('REPLAY server: only replay routes answer, the view is as of the clock, nothing recorded later appears', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'genesis-replay-'));
  const path = join(dir, 'live.sqlite');
  const live = openGenesisDatabase(path, 'LIVE');
  seed(live);
  // Two official releases: one recorded before 12:01:30, one after.
  const release = (id, ms) => appendRecord(live, 'events', { row_id: `${id}:1`, id, revision: 1, recorded_at: new Date(at(ms)).toISOString(),
    published_at: new Date(at(ms)).toISOString(), status: 'verified', source_id: 'federal-reserve', source_item_id: id, summary: `Release ${id}`,
    url: `https://www.federalreserve.gov/${id}.htm`, instrument_tags: '[]', content_hash: id, outbox: 0 });
  release('a'.repeat(64), 30_000); release('b'.repeat(64), 150_000);
  live.close();
  const db = openReplayDatabase(path);
  const config = { mode: 'REPLAY', replayClock: createReplayClock({ firstMs: at(0), lastMs: at(200_000), startMs: at(90_000) }),
    technicalAnalysis: createTechnicalAnalysis(null), notifier: Object.freeze({ replay: true }) };
  const server = createApp(db, config).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = path2 => fetch(`${base}${path2}`);
  const control = body => fetch(`${base}/api/replay/control`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'replay' }, body: JSON.stringify(body) });
  try {
    const view = await (await get('/api/replay/view?instrument=BTC-USD&seconds=60')).json();
    assert.equal(view.mode, 'REPLAY'); assert.equal(view.asOf, new Date(at(90_000)).toISOString()); assert.match(view.label, /Read-only, not live/);
    assert.deepEqual(view.chart.bars.map(b => [b.start_ts * 1000 - epoch, b.low]), [[0, 100]], 'revision 1 only, no later bar');
    assert.deepEqual(view.chart.releases.map(r => r.id), ['a'.repeat(64)], 'the 12:02:30 release is not known at 12:01:30');
    for (const t of view.tickers) assert.notEqual(t.state, 'LIVE', 'nothing in a replay is labelled live');
    assert.equal(view.clock.atMs, view.atMs);
    assert.equal((await control({ action: 'seek', at: new Date(at(160_000)).toISOString() })).status, 200);
    const later = await (await get('/api/replay/view?instrument=BTC-USD&seconds=60')).json();
    assert.equal(later.chart.bars[0].low, 99); assert.equal(later.chart.releases.length, 2);
    // Closed: live boards, writes, account, other pages.
    for (const route of ['/api/market/pressure', '/api/opportunities', '/api/journal', '/api/radar', '/api/orderflow?instrument=BTC-USD', '/radar.html']) {
      assert.equal((await get(route)).status, 404, route);
    }
    const write = await fetch(`${base}/api/journal`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' },
      body: JSON.stringify({ action: 'OPEN', instrument: 'BTC', side: 'LONG', entryPrice: 1, allocated: 1 }) });
    assert.equal(write.status, 404);
    assert.equal((await fetch(`${base}/api/replay/control`, { method: 'POST', body: '{}' })).status, 403, 'header required');
    assert.equal((await control({ action: 'speed', speed: 2 })).status, 400);
    const health = await (await get('/api/health')).json();
    assert.equal(health.mode, 'REPLAY'); assert.equal(health.readOnly, true);
  } finally {
    server.close(); await once(server, 'close'); db.close(); rmSync(dir, { recursive: true, force: true });
  }
});

test('replayView reports its compute time and what is not replayed', async () => {
  const db = openDatabase(':memory:');
  try {
    seed(db);
    const view = await replayView(db, { technicalAnalysis: createTechnicalAnalysis(null) }, at(140_000), { instrument: 'BTC-USD', seconds: 60 });
    assert.ok(Number.isInteger(view.computeMs)); assert.equal(typeof view.slow, 'boolean');
    assert.ok(view.notReplayed.some(item => /order flow/.test(item)));
    assert.equal(view.investigation?.mode ?? 'REPLAY', 'REPLAY');
  } finally { db.close(); }
});

// Regression (found through the replay page): a relevant pattern whose occurrences had no decided outcome has no interval;
// the synthesis used to build its sentence anyway and threw, so the whole Genesis view for the market failed (live too).
test('Genesis synthesis survives a pattern with no decided sample, live and in replay', async () => {
  const db = openDatabase(':memory:');
  try {
    const start = Date.parse('2026-11-24T10:00:00Z');
    for (let i = 0; i < 540; i += 1) {
      const ms = start + i * 20_000;
      const price = (100_000 + 40 * Math.sin(i / 9) + i * 0.8).toFixed(2);
      persistSentinelTrades(db, product, [normalizeCoinbaseTrade({ trade_id: i + 1, time: new Date(ms).toISOString(), price, size: '0.002', sequence: i + 1000,
        product_id: product }, product, ms + 50, 'WS_MATCHES')], ms + 51);
    }
    const { genesisInvestigation } = await import('../genesis-investigation.js');
    const live = genesisInvestigation(db, { coinbaseLive: true }, product, Date.parse('2026-11-24T13:00:10Z'));
    assert.ok(live.stance, 'live synthesis has a stance');
    const at = Date.parse('2026-11-24T12:45:00Z');
    const view = await replayView(db, { technicalAnalysis: createTechnicalAnalysis(null) }, at, { instrument: product, seconds: 60 });
    assert.equal(view.investigation.unavailable, undefined);
    assert.equal(view.investigation.mode, 'REPLAY');
    assert.ok(view.investigation.stance);
  } finally { db.close(); }
});
