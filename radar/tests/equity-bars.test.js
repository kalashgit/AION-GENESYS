// Golden owned fixtures for the issue #105 equity bar engine (synthetic; no provider data).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EQUITY_BARS, createEquityBarEngine } from '../equity-bars.js';
import { conditionFlags } from '../equity-conditions.js';
import { easternToUtc, sessionAt, timeZoneVerified } from '../equity-session.js';
import { replayAlpacaFixtures } from '../alpaca-fixture-bars.js';

const T = '2026-01-05T15:00:'; // 10:00 ET, a regular session
const now = Date.parse(`${T}00Z`);
const trade = (i, p, s, ts, c = ['@'], S = 'NVDA') => ({ T: 't', S, x: 'V', z: 'C', i, p, s, t: `${T}${ts}`, c });
const engine = () => createEquityBarEngine({ symbols: ['NVDA', 'AAPL'] });
const ohlcv = b => [b.start_ts * 1000 - now, b.open, b.high, b.low, b.close, b.volume];
const a = trade(1, 100, 2, '00.000000009Z'), b = trade(2, 105, 3, '14.999999999Z'), c = trade(3, 99, 4, '15.000000000Z'), d = trade(4, 101, 5, '00.000000001Z');

test('the session calendar knows today, Thanksgiving, the early close and refuses unknown years', () => {
  assert.equal(timeZoneVerified, true);
  assert.equal(sessionAt(Date.parse('2026-11-25T15:00:00Z')).state, 'REGULAR');
  assert.equal(sessionAt(Date.parse('2026-11-26T15:00:00Z')).reason, 'HOLIDAY');
  assert.equal(sessionAt(Date.parse('2026-11-27T17:30:00Z')).state, 'REGULAR', '12:30 ET before the 13:00 early close');
  assert.equal(sessionAt(Date.parse('2026-11-27T18:30:00Z')).state, 'EXTENDED', '13:30 ET after the early close');
  assert.equal(sessionAt(Date.parse('2026-11-28T15:00:00Z')).reason, 'WEEKEND');
  assert.equal(sessionAt(Date.parse('2028-03-01T15:00:00Z')).state, 'UNKNOWN', 'outside the published table');
  assert.equal(new Date(easternToUtc('2026-07-06', 570)).toISOString(), '2026-07-06T13:30:00.000Z', 'EDT open');
  assert.equal(new Date(easternToUtc('2026-11-25', 570)).toISOString(), '2026-11-25T14:30:00.000Z', 'EST open');
});

test('15-second boundaries use nanosecond event order, never receipt order, and nothing is published before close', () => {
  const e = engine();
  // d is received last but carries the earliest event time, inside the 2 s grace after the bucket ends.
  for (const [m, r] of [[a, 1000], [b, 15000], [c, 16000], [d, 16500]]) e.ingest(m, now + r);
  assert.deepEqual(e.drain(), [], 'no bar is published before its end + grace');
  e.tick(now + 15_000 + EQUITY_BARS.graceMs);
  const closed = e.drain().filter(x => x.frame === 15);
  assert.equal(closed.length, 1);
  assert.deepEqual(ohlcv(closed[0].body), [0, 101, 105, 100, 105, 10], 'open is the earliest event (d), not the first received (a)');
  e.tick(now + 60_000 + EQUITY_BARS.graceMs);
  const all = e.drain();
  assert.deepEqual(all.filter(x => x.frame === 15).map(x => ohlcv(x.body)), [[15000, 99, 99, 99, 99, 4]]);
  assert.deepEqual(all.filter(x => x.frame === 60).map(x => ohlcv(x.body)), [[0, 101, 105, 99, 99, 14]]);
  assert.ok(all.every(x => x.body.closed && x.body.basis === 'TRADE_LAST_SINGLE_VENUE' && /SINGLE_VENUE/.test(x.body.quality)));
});

test('after close, a correction and a cancel are explicit revisions that recompute high, low, open and close', () => {
  const e = engine();
  for (const [m, r] of [[a, 1000], [b, 15000], [c, 16000], [d, 17000]]) e.ingest(m, now + r);
  e.tick(now + 20_000); e.drain();
  e.ingest({ T: 'c', S: 'NVDA', x: 'V', z: 'C', oi: 2, ci: 5, op: 105, os: 3, oc: ['@'], cp: 98, cs: 6, cc: ['@'], t: `${T}18Z` }, now + 18_000, 'STREAM', now + 21_000);
  e.ingest({ T: 'x', S: 'NVDA', x: 'V', z: 'C', i: 4, p: 101, s: 5, a: 'C', t: `${T}19Z` }, now + 19_000, 'STREAM', now + 22_000);
  const revisions = e.drain().filter(x => x.frame === 15);
  assert.deepEqual(revisions.map(x => [x.revision, x.reason]), [[2, 'CORRECTION'], [3, 'CANCEL']]);
  assert.deepEqual(ohlcv(revisions.at(-1).body), [0, 100, 100, 98, 98, 8], 'high 105 removed by the correction, open 101 removed by the cancel');
  e.ingest({ T: 'x', S: 'NVDA', x: 'V', z: 'C', i: 4, p: 101, s: 5, a: 'C', t: `${T}19Z` }, now + 19_500, 'STREAM', now + 23_000);
  assert.deepEqual(e.drain(), [], 'a repeated cancel is idempotent');
});

test('duplicates are ignored, a conflicting trade id is refused, and a cancel of the only print voids the bar', () => {
  const e = engine();
  assert.equal(e.ingest(a, now + 1000).status, 'ACCEPTED');
  assert.equal(e.ingest(a, now + 1100).status, 'DUPLICATE');
  assert.equal(e.ingest({ ...a, p: 101 }, now + 1200).status, 'CONFLICT');
  e.tick(now + 20_000);
  assert.equal(e.drain().find(x => x.frame === 15).body.open, 100);
  e.ingest({ T: 'x', S: 'NVDA', x: 'V', i: 1, p: 100, s: 2, a: 'E', t: `${T}00.000000009Z` }, now + 21_000);
  const voided = e.drain().find(x => x.frame === 15);
  assert.equal(voided.reason, 'VOIDED_BY_CANCEL_OR_CORRECTION');
  assert.equal(voided.body.open, null);
});

test('condition policy: odd lots add volume only, unknown codes are excluded and counted, extended prints set prices only in extended hours', () => {
  assert.deepEqual(conditionFlags(['@', 'I'], 'REGULAR'), { highLow: false, last: false, volume: true, unknown: [] });
  assert.equal(conditionFlags([], 'REGULAR').volume, false, 'no codes is not assumed regular');
  assert.deepEqual(conditionFlags(['@', 'T'], 'EXTENDED'), { highLow: true, last: true, volume: true, unknown: [] });
  assert.deepEqual(conditionFlags(['@', 'T'], 'REGULAR'), { highLow: false, last: false, volume: true, unknown: [] });
  const e = engine();
  e.ingest(a, now + 1000);
  e.ingest(trade(9, 500, 7, '02Z', ['@', 'I']), now + 2000);
  e.ingest(trade(10, 900, 1, '03Z', ['?']), now + 3000);
  e.tick(now + 20_000);
  const bar = e.drain().find(x => x.frame === 15).body;
  assert.deepEqual([bar.high, bar.close, bar.volume, bar.volumeOnly], [100, 100, 9, 1], 'the odd lot at 500 never sets a price but adds 7 shares');
  assert.deepEqual(bar.excluded, { '?': 1 });
});

test('a correction for an unseen trade never crashes; it flags the bucket and applies when the original arrives by backfill', () => {
  const e = engine();
  e.ingest(trade(1, 100, 2, '01Z'), now + 1000);
  const corr = { T: 'c', S: 'NVDA', x: 'V', oi: 7, ci: 8, op: 103, os: 1, oc: ['@'], cp: 102, cs: 1, cc: ['@'], t: `${T}05Z` };
  assert.equal(e.ingest(corr, now + 6000).status, 'UNRESOLVED');
  e.tick(now + 20_000);
  assert.match(e.drain().find(x => x.frame === 15).body.quality, /UNRESOLVED_CORRECTION/);
  e.ingest(trade(7, 103, 1, '04Z'), now + 30_000, 'REST', now + 30_000);
  const revised = e.drain().filter(x => x.frame === 15).at(-1).body;
  assert.deepEqual([revised.high, revised.close, revised.unresolvedCorrections], [102, 102, 0], 'the original is replaced by its correction');
  assert.match(revised.quality, /BACKFILLED/);
});

test('future and stale stream prints are quarantined, not binned', () => {
  const e = engine();
  assert.equal(e.ingest(trade(1, 100, 1, '30Z'), now + 10_000).code, 'FUTURE_SOURCE_TIME');
  assert.equal(e.ingest(trade(2, 100, 1, '00Z'), now + EQUITY_BARS.maxLateMs + 1000).code, 'LATE_STREAM_TRADE');
  assert.equal(e.ingest(trade(2, 100, 1, '00Z'), now + EQUITY_BARS.maxLateMs + 1000, 'REST').status, 'ACCEPTED', 'backfill may deliver older prints');
});

test('a recorded coverage gap revises overlapping bars; empty intervals are never filled', () => {
  const e = engine();
  e.ingest(trade(1, 100, 1, '01Z'), now + 1000);
  e.ingest(trade(2, 101, 1, '50Z'), now + 50_000);
  e.tick(now + 70_000);
  const first = e.drain();
  assert.deepEqual(first.filter(x => x.frame === 15).map(x => x.body.start_ts * 1000 - now), [0, 45_000], 'no bars for the empty 15s and 30s buckets');
  e.markGap(now + 20_000, now + 48_000, now + 71_000);
  const revised = e.drain();
  assert.ok(revised.some(x => x.frame === 15 && x.reason === 'COVERAGE_GAP_RECORDED' && x.body.coverage === 'GAP_IN_BUCKET'));
  assert.ok(revised.some(x => x.frame === 60 && x.body.coverage === 'GAP_IN_BUCKET'));
});

test('the ET trading day is composed from hourly children across midnight UTC', () => {
  const e = createEquityBarEngine({ symbols: ['SPY'] });
  const at = iso => ({ T: 't', S: 'SPY', x: 'V', i: Date.parse(iso) / 1000, p: 600 + (Date.parse(iso) % 7), s: 10, c: ['@'], t: iso });
  const late = '2026-11-25T21:30:00Z', early = '2026-11-25T14:31:00Z'; // 16:30 and 09:31 ET on the same ET date
  e.ingest(at(early), Date.parse(early) + 5); e.ingest(at(late), Date.parse(late) + 5);
  e.tick(Date.parse('2026-11-26T05:10:00Z'));
  const day = e.drain().filter(x => x.frame === 86_400);
  assert.equal(day.length, 1);
  assert.equal(new Date(day[0].startMs).toISOString(), '2026-11-25T05:00:00.000Z', 'midnight ET');
  assert.equal(day[0].body.volume, 20);
  assert.equal(day[0].body.session, 'DAY');
});

test('differential check against the founder fixture replay where both policies agree ("@" prints only)', () => {
  const script = [[a, 1000], [b, 15000], [c, 16000], [d, 17000], [trade(5, 97, 2, '33Z'), 34_000], [trade(6, 103, 1, '47Z'), 48_000]];
  const e = engine();
  for (const [m, r] of script) e.ingest(m, now + r);
  e.tick(now + 120_000);
  const mine = e.drain().filter(x => [15, 60].includes(x.frame)).map(x => [x.frame, ...ohlcv(x.body)]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const theirs = replayAlpacaFixtures(script.map(([m, r]) => ({ source: 'OWNED_SYNTHETIC', message: m, receivedMs: now + r })), { cutoffMs: now + 120_000, frames: [15, 60] })
    .map(x => [x.frame, x.startMs - now, x.open, x.high, x.low, x.close, x.volume]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  assert.deepEqual(mine, theirs);
});

test('bounded cost: 20,000 prints in one hour stay fast and memory is released by the rolling window', () => {
  const e = engine();
  const start = Date.parse('2026-11-25T15:00:00Z');
  const t0 = performance.now();
  for (let i = 0; i < 20_000; i += 1) {
    const ms = start + Math.floor(i * 180);
    e.ingest({ T: 't', S: i % 2 ? 'NVDA' : 'AAPL', x: 'V', i: i + 1, p: 100 + (i % 50) / 10, s: 1 + (i % 9), c: ['@'], t: new Date(ms).toISOString() }, ms + 3);
    if (i % 100 === 0) { e.tick(ms + 3); e.drain(); }
  }
  const elapsed = performance.now() - t0;
  // Real-time budget: one simulated hour of prints must take under 1% of that hour (>=100x real time) on the target
  // host. The founder's ARMv7 TV measured 57.8 s before the per-minute Eastern-time memo and deferred day refresh
  // (about 3x faster on this engine), so this bound fails the old code there; developer hosts take about 1 s.
  assert.ok(elapsed < 36_000, `20k prints took ${Math.round(elapsed)} ms (budget 36000 ms = 1% of the simulated hour)`);
  e.tick(start + 4 * 3_600_000); e.drain();
  e.prune(start + 4 * 3_600_000);
  assert.equal(e.stats().trades, 0, 'trades older than the window are released');
});
