import test from 'node:test';
import assert from 'node:assert/strict';
import { EXCHANGES, exchangeState, formatCountdown, formatIn, nextReleases, zonedToUtc } from '../market-clock.js';
import { FOMC_SCHEDULE } from '../fomc-schedule.js';

const ex = id => EXCHANGES.find(item => item.id === id);
const at = iso => Date.parse(iso);

test('zone conversion follows daylight saving in each market', () => {
  assert.equal(new Date(zonedToUtc('America/New_York', '2026-12-01', 9 * 60 + 30)).toISOString(), '2026-12-01T14:30:00.000Z', 'EST');
  assert.equal(new Date(zonedToUtc('America/New_York', '2026-07-01', 9 * 60 + 30)).toISOString(), '2026-07-01T13:30:00.000Z', 'EDT');
  assert.equal(new Date(zonedToUtc('Europe/London', '2026-07-01', 8 * 60)).toISOString(), '2026-07-01T07:00:00.000Z', 'BST');
  assert.equal(new Date(zonedToUtc('Australia/Sydney', '2026-12-01', 10 * 60)).toISOString(), '2026-11-30T23:00:00.000Z', 'AEDT');
  assert.equal(new Date(zonedToUtc('Asia/Tokyo', '2026-12-01', 9 * 60)).toISOString(), '2026-12-01T00:00:00.000Z', 'JST, no DST');
});

test('New York uses the NYSE holiday and early-close calendar', () => {
  const open = exchangeState(ex('NYSE'), at('2026-12-01T15:00:00Z'));
  assert.equal(open.state, 'OPEN'); assert.equal(open.atMs, at('2026-12-01T21:00:00Z')); assert.equal(open.holidaysChecked, true);
  const early = exchangeState(ex('NYSE'), at('2026-11-27T17:30:00Z'));
  assert.equal(early.state, 'OPEN'); assert.equal(early.earlyClose, true); assert.equal(early.atMs, at('2026-11-27T18:00:00Z'), '13:00 ET half day');
  const weekend = exchangeState(ex('NYSE'), at('2026-12-05T15:00:00Z'));
  assert.equal(weekend.state, 'CLOSED'); assert.equal(weekend.reason, 'WEEKEND'); assert.equal(weekend.atMs, at('2026-12-07T14:30:00Z'));
  const christmas = exchangeState(ex('NYSE'), at('2026-12-25T15:00:00Z'));
  assert.equal(christmas.reason, 'HOLIDAY'); assert.equal(christmas.atMs, at('2026-12-28T14:30:00Z'), 'Friday holiday, next open Monday');
  const before = exchangeState(ex('NYSE'), at('2026-12-01T13:00:00Z'));
  assert.equal(before.state, 'CLOSED'); assert.equal(before.atMs, at('2026-12-01T14:30:00Z'), 'opens later today');
});

test('London, Tokyo and Sydney follow their own clocks and say holidays are not checked', () => {
  const summer = exchangeState(ex('LSE'), at('2026-07-01T07:30:00Z'));
  assert.equal(summer.state, 'OPEN', '08:30 BST');
  const winter = exchangeState(ex('LSE'), at('2026-12-01T07:30:00Z'));
  assert.equal(winter.state, 'CLOSED'); assert.equal(winter.atMs, at('2026-12-01T08:00:00Z'));
  assert.equal(winter.holidaysChecked, false);
  const lunch = exchangeState(ex('TSE'), at('2026-12-01T03:00:00Z'));
  assert.equal(lunch.state, 'LUNCH'); assert.equal(lunch.atMs, at('2026-12-01T03:30:00Z'));
  const morning = exchangeState(ex('TSE'), at('2026-12-01T01:00:00Z'));
  assert.equal(morning.closesFor, 'LUNCH'); assert.equal(morning.atMs, at('2026-12-01T02:30:00Z'));
  const sydney = exchangeState(ex('ASX'), at('2026-12-01T00:00:00Z'));
  assert.equal(sydney.state, 'OPEN'); assert.equal(sydney.atMs, at('2026-12-01T05:00:00Z'), '16:00 AEDT');
});

test('the countdown merges the stored BLS schedule with FOMC statements and labels the FOMC time basis', () => {
  const calendar = { publisher: 'BLS', sourceUrl: 'https://www.bls.gov/schedule/', events: [
    { title: 'Employment Situation', status: 'SCHEDULED', scheduledAt: '2026-12-04T13:30:00Z' },
    { title: 'Old release', status: 'PUBLISHED', scheduledAt: '2026-11-20T13:30:00Z' },
  ] };
  const next = nextReleases(calendar, at('2026-12-01T12:00:00Z'));
  assert.equal(next[0].title, 'Employment Situation');
  assert.equal(next[0].timeBasis, 'OFFICIAL_SCHEDULE');
  assert.equal(next[1].title, 'FOMC statement + projections');
  assert.equal(next[1].atMs, at('2026-12-09T19:00:00Z'), '14:00 EST on the decision day');
  assert.equal(next[1].timeBasis, 'USUAL_TIME_NOT_ON_CALENDAR_PAGE');
  assert.equal(next[1].sourceUrl, FOMC_SCHEDULE.source);
  assert.equal(nextReleases(null, at('2027-06-01T00:00:00Z'))[0].atMs, at('2027-06-09T18:00:00Z'), 'EDT in June');
  assert.ok(nextReleases(null, at('2027-12-01T00:00:00Z')).length === 0, 'nothing is invented past the published schedule');
});

test('countdown formatting', () => {
  assert.equal(formatCountdown(102_000), '00:01:42');
  assert.equal(formatCountdown(3 * 86_400_000 + 3_723_000), '3d 01:02:03');
  assert.equal(formatCountdown(-5), '00:00:00');
  assert.equal(formatIn(134 * 60_000), '2h 14m');
  assert.equal(formatIn(3 * 86_400_000), '3d 0h');
});
