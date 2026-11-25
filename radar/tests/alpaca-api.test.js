// Issue #105: the Terminal read API with the Alpaca IEX worker configured (owned synthetic prints, no network).
// Equities share the snapshot, chart frames, episodes, dossiers, attention ranking and pressure matrix under their own
// source and basis; Coinbase behaviour is unchanged; rights and sessions gate what is shown or ranked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { applyAttestations, applyRevocations } from '../provider-rights.js';
import { ALPACA_MARKET, createAlpacaWorker } from '../alpaca-worker.js';
import { correctMarketEpisodes, evaluateMarketMinute } from '../sentinel-live.js';
import { inspectEpisode, snapshot } from '../api.js';
import { opportunityBoard, pressureBoard } from '../opportunities.js';
import { createApp } from '../server.js';

const T0 = Date.parse('2026-11-25T15:00:00Z'); // Wednesday 10:00 ET
const iso = ms => new Date(ms).toISOString();
const trade = (i, p, s, ms, S = 'NVDA') => ({ T: 't', S, x: 'V', z: 'C', i, p, s, t: iso(ms), c: ['@'] });
test.afterEach(() => { applyAttestations(new Map()); applyRevocations(new Map()); });

function liveEquities({ attested = true } = {}) {
  if (attested) applyAttestations(new Map([['alpaca-iex', new Set(['retain', 'derive'])]]));
  const db = openDatabase(':memory:');
  let now = T0 - 90 * 60_000;
  const worker = createAlpacaWorker({ db, symbols: ['NVDA', 'SPY'], clock: () => now,
    onMinuteClosed: (instrument, startMs, id, at) => evaluateMarketMinute(db, ALPACA_MARKET, instrument, startMs, id, at),
    onMinuteRevised: (instrument, startMs, at) => correctMarketEpisodes(db, ALPACA_MARKET, instrument, new Set([startMs]), at) });
  // 80 regular-session minutes of steady prints, then a 3% NVDA displacement in the last minute.
  let id = 0;
  for (let minute = 0; minute < 80; minute += 1) {
    const start = T0 - 90 * 60_000 + minute * 60_000;
    for (const [S, base] of [['NVDA', 100], ['SPY', 500]]) {
      const drift = 1 + 0.0004 * Math.sin(minute / 3) + (S === 'NVDA' && minute === 79 ? 0.03 : 0);
      now = start + 20_000;
      worker.ingestForTest(trade((id += 1), base * drift, 5 + (minute % 3), start + 10_000, S), now);
    }
    now = start + 62_500;
    worker.step(now);
  }
  return { db, worker, now: () => now };
}
const config = worker => ({ mode: 'LIVE_INTELLIGENCE', fixtureMode: false, officialSources: [], newsSource: 'federal-reserve-press', equity: worker,
  sources: [{ id: 'alpaca-iex:stream', kind: 'market', name: 'Alpaca · IEX US equities', interval_ms: 15_000 }] });

test('the snapshot serves IEX equity candles under their own provider, basis, frames, session and coverage note', () => {
  const { db, worker, now } = liveEquities();
  const view = snapshot(db, config(worker), now(), { instrument: 'NVDA.IEX', seconds: 60 });
  assert.equal(view.instrument, 'NVDA.IEX');
  assert.equal(view.market.provider, 'ALPACA_IEX');
  assert.equal(view.market.basis, 'TRADE_LAST_SINGLE_VENUE');
  assert.deepEqual(view.market.frames, [15, 60, 300, 900, 3600, 86_400], 'no 4h or weekly frame is claimed for equities');
  assert.deepEqual(view.market.availableInstruments, ['NVDA.IEX', 'SPY.IEX'], 'no crypto when Coinbase is not live');
  assert.equal(view.market.session.state, 'REGULAR');
  assert.match(view.market.coverageNote, /not the consolidated tape and not an eToro quote/);
  assert.equal(view.candles.length, 80);
  assert.deepEqual(Object.keys(view.candles[0]).sort(), ['close', 'coverage', 'high', 'interval_seconds', 'low', 'open', 'quality', 'retained', 'revision', 'session', 'start_ts', 'volume']);
  assert.equal(view.candles.every(bar => bar.quality === 'PROVISIONAL_IEX_SINGLE_VENUE' && bar.retained), true);
  assert.equal(snapshot(db, config(worker), now(), { instrument: 'NVDA.IEX', seconds: 14_400 }).interval_seconds, 60, 'an unsupported frame falls back');
  assert.equal(snapshot(db, config(worker), now(), { instrument: 'ETH-USD', seconds: 60 }).instrument, 'NVDA.IEX', 'an unavailable instrument falls back');
  const source = view.sources.find(item => item.id === 'alpaca-iex:stream');
  assert.equal(source.session, 'REGULAR');
  assert.equal(source.symbols, 2);
});

test('equity episodes reach the radar and the dossier with Alpaca rights, OIB issuer context and no crypto mix-up', () => {
  const { db, worker, now } = liveEquities();
  appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'sec-edgar:NVDA', key: ['nvda-8k'], instrument: 'NVDA', publishedAt: iso(T0 - 20 * 60_000),
    receivedAt: iso(T0 - 19 * 60_000), processedAt: iso(T0 - 19 * 60_000), producerVersion: 'test', rightsProfile: 'oib-official-metadata/1',
    body: { eventId: 'evt-nvda', summary: 'NVIDIA Corp current report (8-K)', url: 'https://www.sec.gov/', instruments: ['NVDA'] } });
  const view = snapshot(db, config(worker), now(), { instrument: 'NVDA.IEX', seconds: 60 });
  const episode = view.episodes.find(item => item.source_id === 'alpaca-iex');
  assert.ok(episode, 'the 3% IEX minute displacement opened an episode');
  assert.equal(episode.instrument, 'NVDA.IEX');
  assert.ok(view.sentinel.length >= 1);
  const dossier = inspectEpisode(db, config(worker), episode.id, iso(now()));
  assert.equal(dossier.timeline[0].body.detector, 'ADJACENT_CLOSED_MINUTE_DISPLACEMENT');
  assert.equal(dossier.investigations[0].body.basis, 'ALPACA_IEX_TRADE_LAST');
  assert.equal(inspectEpisode(db, { coinbaseLive: true }, episode.id, iso(now())), null, 'not shown when equities are not configured');
  applyRevocations(new Map([['alpaca-iex', new Set(['private_display'])]]));
  assert.equal(inspectEpisode(db, config(worker), episode.id, iso(now())), null, 'display revocation hides the dossier');
});

test('attention ranking and pressure include equities on the same normalized model, gated by session and rights', () => {
  const { db, worker, now } = liveEquities();
  const board = opportunityBoard(db, config(worker), now());
  const all = [...board.ranked, ...board.ineligible];
  const nvda = all.find(item => item.instrument === 'NVDA.IEX');
  assert.ok(nvda, 'the equity is assessed');
  assert.equal(nvda.basis, 'ALPACA_IEX_TRADE_LAST');
  assert.equal(board.universe.scope, 'COINBASE_SENTINEL_PRODUCTS+ALPACA_IEX_EQUITIES');
  assert.ok(!nvda.reasons.includes('OUTSIDE_REGULAR_SESSION'));
  assert.ok(nvda.reasons.includes('SOURCE_STALE'), 'no stream subscription in this test: never presented as live');
  const pressure = pressureBoard(db, config(worker), now());
  const row = pressure.rows.find(item => item.instrument === 'NVDA.IEX');
  assert.ok(row);
  const ticker = pressure.tickers.find(item => item.instrument === 'SPY.IEX');
  assert.equal(ticker.session, 'REGULAR');
  assert.equal(ticker.state, 'STALE');
  // After the close the same bars are not rankable.
  const evening = opportunityBoard(db, config(worker), Date.parse('2026-11-25T22:30:00Z'));
  assert.ok([...evening.ranked, ...evening.ineligible].find(item => item.instrument === 'NVDA.IEX').reasons.includes('OUTSIDE_REGULAR_SESSION'));
});

test('without the founder attestation nothing is derived: no equity candles, no episodes, ranking says rights not allowed', () => {
  const { db, worker, now } = liveEquities({ attested: false });
  const view = snapshot(db, config(worker), now(), { instrument: 'NVDA.IEX', seconds: 60 });
  assert.deepEqual(view.candles, []);
  assert.equal(view.episodes.length, 0);
  assert.deepEqual(view.market.rights, { observe: true, derive: false, retain: false, display: true });
  const nvda = [...opportunityBoard(db, config(worker), now()).ineligible].find(item => item.instrument === 'NVDA.IEX');
  assert.ok(nvda.reasons.includes('RIGHTS_NOT_ALLOWED'));
});

test('routes: status without secrets, provider history refused before connection, health reports the equity phase', async () => {
  const { db, worker } = liveEquities();
  const server = createApp(db, config(worker));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = path => `http://127.0.0.1:${server.address().port}${path}`;
  try {
    const status = await (await fetch(url('/api/alpaca/status'))).json();
    assert.equal(status.model, 'alpaca-iex-worker/1');
    assert.deepEqual(status.symbols, ['NVDA', 'SPY']);
    assert.equal(JSON.stringify(status).match(/secret|apiKey|APCA/i), null, 'no credential material in status');
    assert.equal((await fetch(url('/api/market/history?instrument=NVDA.IEX&seconds=60'))).status, 503, 'no REST client before the stream connects');
    assert.equal((await fetch(url('/api/market/history?instrument=NVDA.IEX&seconds=15'))).status, 400, 'no provider 15-second bars exist');
    const radar = await (await fetch(url('/api/radar?instrument=SPY.IEX&seconds=300'))).json();
    assert.equal(radar.instrument, 'SPY.IEX');
    assert.equal(radar.interval_seconds, 300);
    const health = await (await fetch(url('/api/health'))).json();
    assert.equal(health.equity_phase, 'IDLE');
    assert.equal(health.equity_live, false);
    assert.equal(health.trading, false);
  } finally { server.close(); db.close(); }
});
