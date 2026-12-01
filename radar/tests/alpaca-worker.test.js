// Issue #105: the continuous Alpaca IEX worker on owned synthetic messages, a scripted socket, fake fetch and an
// in-memory evidence store. Proves rights gating per purpose, chained retention, deduplicated bar revisions, restart
// replay without spurious revisions, recorded gaps, labelled backfill, storage pressure and the Sentinel/OIB hooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { applyAttestations, applyRevocations } from '../provider-rights.js';
import { ALPACA_MARKET, createAlpacaWorker, parseSymbols } from '../alpaca-worker.js';
import { correctMarketEpisodes, evaluateMarketMinute } from '../sentinel-live.js';
import { FakeSocket, fakeTimers } from './fixtures/alpaca-fakes.js';

const T0 = Date.parse('2026-11-25T15:00:00Z'); // Wednesday 10:00 ET, regular session
const iso = ms => new Date(ms).toISOString();
const trade = (i, p, s, ms, S = 'NVDA', c = ['@']) => ({ T: 't', S, x: 'V', z: 'C', i, p, s, t: iso(ms), c });
const attest = () => applyAttestations(new Map([['alpaca-iex', new Set(['retain', 'derive'])]]));
const count = (db, kind) => db.prepare('SELECT COUNT(*) AS n FROM evidence WHERE source_id=? AND kind=?').get('alpaca-iex', kind).n;
const head = (db, instrument, frame, startMs) => {
  const row = db.prepare(`SELECT b.revision, e.body, e.lineage FROM sentinel_bar_heads b JOIN evidence e ON e.id=b.evidence_id
    WHERE b.instrument=? AND b.timeframe=? AND b.start_ms=?`).get(instrument, frame, startMs);
  return row && { revision: row.revision, body: JSON.parse(row.body), lineage: JSON.parse(row.lineage) };
};
// Lets the worker's real file reads and promise chains finish; the worker's own waits run on fake timers.
const settle = async () => { for (let i = 0; i < 5; i += 1) await new Promise(resolve => setTimeout(resolve, 5)); };
const cleanup = [];
test.afterEach(async () => {
  for (const stop of cleanup.splice(0)) await stop(); // a failed assertion never leaves a worker running into the next test
  applyAttestations(new Map()); applyRevocations(new Map());
});

test('symbol configuration: defaults, normalisation, the 30-symbol plan limit and no unsafe text', () => {
  assert.deepEqual(parseSymbols(''), ['NVDA', 'AAPL', 'TSLA', 'SPY', 'QQQ']);
  assert.deepEqual(parseSymbols(' nvda, AAPL ,nvda,brk.b'), ['NVDA', 'AAPL', 'BRK.B']);
  assert.throws(() => parseSymbols(Array.from({ length: 31 }, (_, i) => `S${i}`).join(',')), /INVALID/);
  assert.throws(() => parseSymbols('NVDA,../orders'), /INVALID/);
});

test('without the founder attestation the worker only observes: counts and freshness, no bars, no retained receipts', () => {
  const db = openDatabase(':memory:');
  let now = T0 + 1000;
  const w = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now });
  w.ingestForTest(trade(1, 100, 10, T0 + 500), now);
  now = T0 + 62_500;
  w.step(now);
  const status = w.status();
  assert.deepEqual(status.rights, { observe: true, derive: false, retain: false, display: true });
  assert.equal(status.trades, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM evidence WHERE source_id='alpaca-iex'").get().n, 0, 'UNKNOWN retention fails closed');
  assert.deepEqual(w.bars('NVDA.IEX', 60), [], 'derivation is closed too');
  assert.equal(w.lastTrade('NVDA'), null);
  assert.match(status.basis, /IEX single venue/);
});

test('attested: chained receipt batches, one revision per changed bar, live minute hook, late-trade revision and display rights', () => {
  attest();
  const db = openDatabase(':memory:');
  let now = T0;
  const closes = [], revisions = [];
  const w = createAlpacaWorker({ db, symbols: ['NVDA', 'AAPL'], clock: () => now,
    onMinuteClosed: (...args) => closes.push(args), onMinuteRevised: (...args) => revisions.push(args) });
  for (const [i, p, s, offset] of [[1, 100, 10, 500], [2, 101, 5, 20_000], [3, 99, 7, 40_000], [4, 102, 3, 65_000]]) {
    now = T0 + offset + 50;
    w.ingestForTest(trade(i, p, s, T0 + offset), now);
    w.step(now);
  }
  now = T0 + 122_100;
  w.step(now);
  assert.deepEqual(closes.map(([instrument, start]) => [instrument, start - T0]), [['NVDA.IEX', 0], ['NVDA.IEX', 60_000]]);
  const batches = db.prepare("SELECT id, body FROM evidence WHERE kind='EQUITY_RECEIPT_BATCH' ORDER BY first_known_at, rowid").all().map(r => ({ id: r.id, ...JSON.parse(r.body) }));
  assert.equal(batches.length, 4);
  assert.equal(batches[0].previousId, null);
  for (let i = 1; i < batches.length; i += 1) {
    assert.equal(batches[i].previousId, batches[i - 1].id, 'each batch names its predecessor');
    assert.equal(batches[i].previousDigest, batches[i - 1].digest);
  }
  const minute0 = head(db, 'NVDA.IEX', 60, T0);
  assert.equal(minute0.revision, 1);
  assert.deepEqual([minute0.body.open, minute0.body.high, minute0.body.low, minute0.body.close, minute0.body.volume], [100, 101, 99, 99, 22]);
  assert.equal(minute0.body.quality, 'PROVISIONAL_IEX_SINGLE_VENUE');
  assert.equal(minute0.body.provider, 'ALPACA');
  assert.equal(minute0.lineage.length, 3, 'a minute cites each 15-second child that had prints (none is invented for 45-60 s)');
  const bar15 = head(db, 'NVDA.IEX', 15, T0);
  assert.ok(bar15.lineage.includes(batches[0].id), 'a 15-second bar cites the receipt batch that carried its trade');
  const before = count(db, 'BAR_REVISION');
  w.step(now + 1000);
  assert.equal(count(db, 'BAR_REVISION'), before, 'unchanged bars are never re-appended');
  assert.deepEqual(w.bars('NVDA.IEX', 60).map(b => b.start_ts * 1000 - T0), [0, 60_000]);
  assert.deepEqual(w.bars('AAPL.IEX', 60), []);

  now = T0 + 130_000; // a print for minute 0 received 100 s late (inside the late-print bound)
  w.ingestForTest(trade(5, 98, 1, T0 + 30_000), now);
  w.step(now);
  const revised = head(db, 'NVDA.IEX', 60, T0);
  assert.equal(revised.revision, 2);
  assert.equal(revised.body.reason, 'LATE_TRADE');
  assert.equal(revised.body.low, 98);
  assert.deepEqual(revisions.map(([instrument, start]) => [instrument, start - T0]), [['NVDA.IEX', 0]], 'a revised closed minute re-checks episodes');
  assert.equal(closes.length, 2, 'a revision never fires a new minute close');

  applyRevocations(new Map([['alpaca-iex', new Set(['private_display'])]]));
  assert.deepEqual(w.bars('NVDA.IEX', 60), [], 'display revocation hides bars at once');
  assert.equal(w.lastTrade('NVDA'), null);
});

test('restart: hourly seeds plus replay rebuild the same bars without spurious revisions, and the unobserved time is flagged', () => {
  attest();
  const db = openDatabase(':memory:');
  let now = T0;
  const w = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now });
  // Three hours of one print per minute, then a print in the last minute before the crash.
  let i = 0;
  for (let minute = -180; minute < 0; minute += 1) {
    now = T0 + minute * 60_000 + 1000;
    w.ingestForTest(trade((i += 1), 100 + (minute % 7), 1, now - 500), now);
    if (minute % 5 === 0) w.step(now);
  }
  now = T0 + 5000;
  w.ingestForTest(trade(i + 1, 104, 2, T0 + 4000), now);
  w.step(now + 60_000);
  const crashAt = now + 60_000;
  const day = worker => worker.bars('NVDA.IEX', 86_400, { developing: true }).at(-1);
  const revisionsBefore = count(db, 'BAR_REVISION');
  assert.equal(day(w).volume, 182, 'the developing trading day before the crash');
  assert.equal(day(w).developing, true);

  now = crashAt + 600_000; // restart ten minutes later
  const w2 = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now });
  w2.restoreForTest(now);
  const restored = w2.status().restored;
  assert.ok(restored.seededHours >= 1, 'closed hours before the replay floor come from the store');
  assert.ok(restored.replayed > 0 && restored.replayed < 182, 'only receipts after the floor are replayed');
  assert.equal(w2.status().outages.at(-1).reason, 'RESTART');
  assert.equal(w2.status().outages.at(-1).from, iso(T0 + 5000), 'unobserved from the last receipt (no healthy poll recorded)');
  assert.equal(count(db, 'COVERAGE_GAP'), 1);
  assert.equal(day(w2).volume, 182, 'the day is composed from seeded hours, not recomputed from a partial replay');
  assert.equal(day(w2).open, day(w).open);
  const minute = head(db, 'NVDA.IEX', 60, T0);
  assert.match(minute.body.quality, /COVERAGE_GAP/, 'the minute containing the crash is flagged, never silently complete');
  const firstRestoreRevisions = count(db, 'BAR_REVISION') - revisionsBefore;
  assert.ok(firstRestoreRevisions <= 8, `only bars overlapping the gap are revised (${firstRestoreRevisions})`);

  now += 60_000; // a second restart, before any further bar could close, changes nothing
  const before = count(db, 'BAR_REVISION');
  const w3 = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now });
  w3.restoreForTest(now);
  assert.equal(count(db, 'BAR_REVISION'), before, 'stored gaps are re-applied first, so a restart never clears or re-adds a flag');
  assert.match(head(db, 'NVDA.IEX', 60, T0).body.quality, /COVERAGE_GAP/);
  // A late REST print for an hour before the replay floor cannot be applied exactly: it is counted, never used to
  // recompute that hour from one print.
  w3.ingestForTest(trade(1, 100, 1, T0 - 180 * 60_000 + 500), now, 'REST');
  w3.step(now);
  assert.equal(w3.engineStats().outOfWindow >= 1, true);
  assert.equal(count(db, 'BAR_REVISION'), before);
});

test('stream: reconnect records the outage from the disconnect, backfills it from REST labelled BACKFILLED, and never alerts on it', async () => {
  attest();
  const dir = mkdtempSync(join(tmpdir(), 'alpaca-worker-'));
  try {
    const file = join(dir, 'alpaca.json');
    writeFileSync(file, JSON.stringify({ apiKey: 'TESTKEY-0000-NOT-REAL', secretKey: 'TESTSECRET-0000-NOT-REAL' }));
    chmodSync(file, 0o600);
    const db = openDatabase(':memory:');
    const timers = fakeTimers(T0);
    const requests = [];
    const fetchImpl = async url => {
      requests.push(new URL(url));
      return new Response(JSON.stringify({ trades: { NVDA: [{ i: 90, x: 'V', p: 100.5, s: 4, t: iso(T0 + 31_000), c: ['@'], z: 'C' }] }, next_page_token: null }));
    };
    const closes = [];
    FakeSocket.sockets.length = 0;
    const w = createAlpacaWorker({ db, symbols: ['NVDA'], credentialFile: file, Socket: FakeSocket, fetchImpl, clock: timers.now, timers,
      onMinuteClosed: (...args) => closes.push(args) });
    const ac = new AbortController();
    const done = w.run(ac.signal);
    cleanup.push(async () => { ac.abort(); await done; });
    await settle();
    const handshake = socket => {
      socket.fire('open');
      socket.fire('message', [{ T: 'success', msg: 'connected' }]);
      socket.fire('message', [{ T: 'success', msg: 'authenticated' }]);
      socket.fire('message', [{ T: 'subscription', trades: ['NVDA'] }]);
    };
    assert.equal(FakeSocket.sockets.length, 1);
    handshake(FakeSocket.sockets[0]);
    assert.equal(w.status().phase, 'SUBSCRIBED');
    timers.advance(500);
    FakeSocket.sockets[0].fire('message', [trade(1, 100, 10, T0 + 400)]);
    timers.advance(29_500);
    FakeSocket.sockets[0].close();
    await settle();
    assert.equal(w.status().phase, 'DISCONNECTED');
    timers.advance(2000);
    await settle();
    assert.equal(FakeSocket.sockets.length, 2, 'one reconnect after the initial back-off');
    handshake(FakeSocket.sockets[1]);
    await settle();
    const status = w.status();
    assert.equal(status.reconnects, 1);
    assert.deepEqual(status.outages.map(o => [o.reason, o.from, o.to]), [['STREAM_DISCONNECTED', iso(T0 + 30_000), iso(T0 + 32_000)]]);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].origin, 'https://data.alpaca.markets');
    assert.equal(requests[0].searchParams.get('start'), iso(T0 + 30_000));
    assert.equal(status.backfill.state, 'COMPLETE');
    assert.equal(status.backfill.trades, 1);
    assert.equal(count(db, 'COVERAGE_GAP'), 1);
    timers.advance(31_000);
    await settle();
    const minute = head(db, 'NVDA.IEX', 60, T0);
    assert.equal(minute.body.quality, 'PROVISIONAL_IEX_SINGLE_VENUE+COVERAGE_GAP+BACKFILLED');
    assert.equal(minute.body.volume, 14);
    assert.deepEqual(closes, [], 'a gap-flagged, backfilled minute never opens an episode');
    ac.abort();
    await done;
    assert.equal(FakeSocket.sockets[1].closed, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('stream: fatal provider errors wait 15 minutes instead of retrying; a silent stall starts the outage at the last sign of life', async () => {
  attest();
  const dir = mkdtempSync(join(tmpdir(), 'alpaca-worker-'));
  try {
    const file = join(dir, 'alpaca.json');
    writeFileSync(file, JSON.stringify({ apiKey: 'TESTKEY-0000-NOT-REAL', secretKey: 'TESTSECRET-0000-NOT-REAL' }));
    chmodSync(file, 0o600);
    const db = openDatabase(':memory:');
    const timers = fakeTimers(T0);
    FakeSocket.sockets.length = 0;
    const w = createAlpacaWorker({ db, symbols: ['NVDA'], credentialFile: file, Socket: FakeSocket, fetchImpl: async () => new Response('{}'), clock: timers.now, timers });
    const ac = new AbortController();
    const done = w.run(ac.signal);
    cleanup.push(async () => { ac.abort(); await done; });
    await settle();
    FakeSocket.sockets[0].fire('open');
    FakeSocket.sockets[0].fire('message', [{ T: 'error', code: 402, msg: 'auth failed' }]);
    await settle();
    assert.deepEqual([w.status().phase, w.status().code], ['FAILED', 'AUTH_FAILED']);
    timers.advance(14 * 60_000);
    await settle();
    assert.equal(FakeSocket.sockets.length, 1, 'no retry loop on a bad key');
    timers.advance(60_000);
    await settle();
    assert.equal(FakeSocket.sockets.length, 2);
    const socket = FakeSocket.sockets[1];
    socket.fire('open');
    socket.fire('message', [{ T: 'success', msg: 'connected' }]);
    socket.fire('message', [{ T: 'success', msg: 'authenticated' }]);
    socket.fire('message', [{ T: 'subscription', trades: ['NVDA'] }]);
    const subscribedAt = timers.now();
    timers.advance(75_000); // heartbeat sent at +60 s, no reply by +75 s
    await settle();
    assert.equal(w.status().phase, 'STALLED');
    timers.advance(2000);
    await settle();
    FakeSocket.sockets[2].fire('open');
    FakeSocket.sockets[2].fire('message', [{ T: 'success', msg: 'connected' }]);
    FakeSocket.sockets[2].fire('message', [{ T: 'success', msg: 'authenticated' }]);
    FakeSocket.sockets[2].fire('message', [{ T: 'subscription', trades: ['NVDA'] }]);
    await settle();
    assert.equal(w.status().outages.at(-1).from, iso(subscribedAt), 'the stall outage starts at the last confirmed subscription, not at detection');
    ac.abort();
    await done;
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('storage guard: receipts beyond the cap are not retained, the pressure is visible, and the hole becomes a recorded gap', () => {
  attest();
  const db = openDatabase(':memory:');
  let now = T0, space = false;
  const w = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now, storageAvailable: () => space });
  now = T0 + 1000;
  w.ingestForTest(trade(1, 100, 1, T0 + 500), now);
  w.step(now);
  let status = w.status();
  assert.equal(status.storagePressure, true);
  assert.equal(status.retentionDropped, 1);
  assert.equal(count(db, 'EQUITY_RECEIPT_BATCH'), 0);
  now = T0 + 20_000;
  w.step(now);
  assert.equal(count(db, 'BAR_REVISION'), 0, 'bars are not persisted under pressure');
  assert.equal(w.bars('NVDA.IEX', 15).length, 1, 'the live view in memory stays correct');
  space = true;
  now = T0 + 21_000;
  w.ingestForTest(trade(2, 101, 1, T0 + 20_500), now);
  w.step(now);
  status = w.status();
  assert.equal(status.storagePressure, false);
  assert.equal(count(db, 'EQUITY_RECEIPT_BATCH'), 1);
  const hole = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='COVERAGE_GAP'").get().body);
  assert.deepEqual([hole.reason, hole.from, hole.to], ['RETENTION_DROPPED', iso(T0 + 1000), iso(T0 + 1001)]);
  // After a restart, replay knows the retained record has a hole there.
  now = T0 + 40_000;
  const w2 = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now });
  w2.restoreForTest(now);
  assert.equal(head(db, 'NVDA.IEX', 15, T0), undefined, 'the dropped print never becomes a stored bar');
  assert.equal(head(db, 'NVDA.IEX', 15, T0 + 15_000).body.quality, 'PROVISIONAL_IEX_SINGLE_VENUE+COVERAGE_GAP', 'replayed, and flagged for the unobserved time after the last receipt');
});

test('equities share the Sentinel detectors and OIB link: an IEX minute displacement opens an alpaca-iex episode linked to issuer news; a cancel corrects it', () => {
  attest();
  const db = openDatabase(':memory:');
  appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'sec-edgar:NVDA', key: ['claim-nvda'], instrument: 'NVDA', publishedAt: iso(T0 - 600_000),
    receivedAt: iso(T0 - 500_000), processedAt: iso(T0 - 500_000), producerVersion: 'test', rightsProfile: 'oib-official-metadata/1',
    body: { eventId: 'evt-nvda-8k', summary: 'NVIDIA Corp current report (8-K)', url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810', instruments: ['NVDA'] } });
  appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'sec-edgar:COIN', key: ['claim-btc'], instrument: 'BTC-USD', publishedAt: iso(T0 - 600_000),
    receivedAt: iso(T0 - 500_000), processedAt: iso(T0 - 500_000), producerVersion: 'test', rightsProfile: 'oib-official-metadata/1',
    body: { eventId: 'evt-btc', summary: 'Bitcoin network notice', url: 'https://example.org/btc', instruments: ['BTC-USD'] } });
  let now = T0;
  const w = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now,
    onMinuteClosed: (instrument, startMs, id, at) => evaluateMarketMinute(db, ALPACA_MARKET, instrument, startMs, id, at),
    onMinuteRevised: (instrument, startMs, at) => correctMarketEpisodes(db, ALPACA_MARKET, instrument, new Set([startMs]), at) });
  now = T0 + 10_000;
  w.ingestForTest(trade(1, 100, 10, T0 + 5000), now);
  now = T0 + 70_000;
  w.ingestForTest(trade(2, 103, 10, T0 + 65_000), now);
  w.step(now);
  now = T0 + 122_500;
  w.step(now);
  const episode = db.prepare("SELECT * FROM current_episodes WHERE source_id='alpaca-iex'").get();
  assert.ok(episode, 'an equity episode opened');
  assert.equal(episode.instrument, 'NVDA.IEX');
  assert.equal(episode.status, 'active');
  assert.ok(Math.abs(episode.price_change_pct - 3) < 1e-9);
  assert.equal(JSON.parse(episode.rights_tag).profile, 'alpaca-iex-personal/1');
  const opening = db.prepare("SELECT rights_profile, producer_version, body FROM evidence WHERE kind='EPISODE_REVISION' AND source_id='alpaca-iex'").get();
  assert.equal(opening.rights_profile, 'alpaca-iex-personal/1');
  assert.equal(opening.producer_version, 'SentinelEquityBars/1');
  const investigation = db.prepare("SELECT rights_profile, body FROM evidence WHERE kind='INVESTIGATION' AND instrument='NVDA.IEX'").get();
  const body = JSON.parse(investigation.body);
  assert.equal(investigation.rights_profile, 'alpaca-iex-personal/1');
  assert.equal(body.basis, 'ALPACA_IEX_TRADE_LAST');
  assert.equal(body.state, 'CONTEXT_ONLY');
  assert.deepEqual(body.supporting.map(s => s.title), ['NVIDIA Corp current report (8-K)'], 'issuer news only; the crypto claim is not linked');
  assert.equal(body.attribution, 'ABSTAIN', 'context, never causation');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM current_episodes WHERE source_id='coinbase-exchange-private'").get().n, 0, 'no Coinbase episode from equity bars');

  now = T0 + 200_000; // the only minute-1 print is cancelled
  w.ingestForTest({ T: 'x', S: 'NVDA', x: 'V', i: 2, p: 103, s: 10, a: 'C', t: iso(T0 + 65_000), z: 'C' }, now);
  w.step(now);
  const corrected = db.prepare("SELECT * FROM current_episodes WHERE source_id='alpaca-iex'").get();
  assert.equal(corrected.status, 'resolved');
  const correction = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='EPISODE_REVISION' AND source_id='alpaca-iex' ORDER BY first_known_at DESC, rowid DESC LIMIT 1").get().body);
  assert.equal(correction.state, 'CORRECTED_CLOSED');
  assert.equal(correction.voidedMinute, true);
  assert.equal(correction.change, null, 'no percentage is invented for a voided minute');
});

test('live push: after a receipt batch is stored, the newest price-eligible stream print per symbol is published', async () => {
  const { subscribeTrades } = await import('../market-events.js');
  attest();
  const db = openDatabase(':memory:');
  let now = T0 + 1000;
  const events = [];
  const off = subscribeTrades(event => events.push(event));
  try {
    const w = createAlpacaWorker({ db, symbols: ['NVDA', 'AAPL'], clock: () => now });
    w.ingestForTest(trade(1, 100, 10, T0 + 200), now);
    w.ingestForTest(trade(2, 100.5, 10, T0 + 400), now);
    w.ingestForTest(trade(3, 150, 3, T0 + 600, 'NVDA', ['@', 'I']), now); // odd lot: volume only, never the last price
    w.ingestForTest(trade(4, 190, 10, T0 + 500, 'AAPL'), now);
    w.ingestForTest(trade(5, 99, 10, T0 + 300, 'NVDA'), now, 'REST'); // backfill is history, not a live push
    assert.equal(events.length, 0, 'nothing is pushed before it is stored');
    now = T0 + 2000;
    w.step(now);
    const byInstrument = Object.fromEntries(events.map(event => [event.instrument, event]));
    assert.deepEqual(Object.keys(byInstrument).sort(), ['AAPL.IEX', 'NVDA.IEX']);
    assert.equal(byInstrument['NVDA.IEX'].price, 100.5, 'the odd lot and the backfill print do not set the pushed price');
    assert.equal(byInstrument['NVDA.IEX'].venue, 'ALPACA_IEX');
    assert.equal(byInstrument['AAPL.IEX'].price, 190);
    assert.equal(count(db, 'EQUITY_RECEIPT_BATCH'), 1);
  } finally { off(); }
});

test('stock order flow (quotes on): each regular print takes its side from the prevailing IEX quote; off by default', async () => {
  const { orderFlow } = await import('../order-flow.js');
  attest();
  orderFlow.reset();
  const db = openDatabase(':memory:');
  let now = T0 + 1000;
  const quote = (bp, ap, ms) => ({ T: 'q', S: 'NVDA', bx: 'V', bp, bs: 2, ax: 'V', ap, as: 3, t: iso(ms), c: ['R'], z: 'C' });
  const w = createAlpacaWorker({ db, symbols: ['NVDA'], clock: () => now, quotes: true });
  w.ingestQuoteForTest(quote(100, 100.1, T0 + 100), now);
  w.ingestForTest(trade(1, 100.1, 10, T0 + 200), now);   // at the ask: buyer
  w.ingestForTest(trade(2, 100.0, 5, T0 + 300), now);    // at the bid: seller
  w.ingestForTest(trade(3, 100.05, 1, T0 + 400), now);   // exactly the midpoint: unknown
  w.ingestForTest(trade(4, 100.1, 7, T0 + 3000), now);   // the quote is 2.9 s old: unknown
  w.ingestQuoteForTest(quote(0, 100.1, T0 + 3100), now); // one-sided: not used
  now = T0 + 5000;
  const view = orderFlow.view('NVDA.IEX', { nowMs: now });
  assert.equal(view.status, 'OK');
  assert.deepEqual(view.tape.map(p => p.aggressor), [null, null, 'SELL', 'BUY']);
  assert.equal(view.delta.bars[0].buy, 10); assert.equal(view.delta.bars[0].sell, 5); assert.equal(view.delta.bars[0].unknown, 8);
  assert.equal(view.spread.basis, 'IEX_BEST_BID_ASK_LIVE_NOT_STORED');
  assert.deepEqual({ messages: w.status().quotes.messages, classified: w.status().quotes.classified, unclassified: w.status().quotes.unclassified }, { messages: 2, classified: 2, unclassified: 2 });
  orderFlow.reset();
  const off = createAlpacaWorker({ db: openDatabase(':memory:'), symbols: ['NVDA'], clock: () => now });
  off.ingestQuoteForTest(quote(100, 100.1, T0 + 100), now);
  off.ingestForTest(trade(9, 100.1, 10, T0 + 200), now);
  assert.equal(orderFlow.view('NVDA.IEX', { nowMs: now }).status, 'NO_TRADES_YET', 'without quotes nothing enters the order flow');
  orderFlow.reset();
});
