import test from 'node:test';
import assert from 'node:assert/strict';
import { volumeSignals } from '../volume-signals.js';

const T0 = Date.parse('2026-12-01T00:00:00Z') / 1000;
const bars = (n, shape = () => ({}), start = T0) => Array.from({ length: n }, (_, i) => ({ start_ts: start + i * 60, open: 100, high: 100.5, low: 99.5, close: 100, volume: 10, ...shape(i, n) }));

test('RVOL compares the last 5 closed minutes with the median minute before them', () => {
  const quiet = volumeSignals(bars(130));
  assert.equal(quiet.rvol, 1); assert.equal(quiet.surge, false);
  const surge = volumeSignals(bars(130, (i, n) => (i >= n - 5 ? { volume: 40 } : {})));
  assert.equal(surge.rvol, 4); assert.equal(surge.surge, true);
  assert.equal(volumeSignals(bars(20)).rvolReason, 'BASELINE_TOO_SHORT');
  const gap = bars(130).filter((_, i) => i !== 127);
  assert.equal(volumeSignals(gap).rvol, null, 'a missing recent minute is unknown, not zero');
  assert.equal(volumeSignals(gap).rvolReason, 'RECENT_MINUTES_INCOMPLETE');
});

test('a close beyond the prior 60-minute range is a breakout, volume-confirmed at RVOL 2 or more', () => {
  const up = volumeSignals(bars(130, (i, n) => (i === n - 1 ? { close: 101, high: 101.2 } : i >= n - 5 ? { volume: 25 } : {})));
  assert.equal(up.breakout, 'UP'); assert.equal(up.breakoutVolumeConfirmed, true);
  const thin = volumeSignals(bars(130, (i, n) => (i === n - 1 ? { close: 98, low: 97.9 } : {})));
  assert.equal(thin.breakout, 'DOWN'); assert.equal(thin.breakoutVolumeConfirmed, false, 'normal volume does not confirm');
});

test('equities use only the current regular session: no RVOL outside it or before 35 minutes of it', () => {
  const open = Date.parse('2026-12-01T14:30:00Z') / 1000; // NYSE 09:30 EST
  const premarket = bars(60, () => ({ volume: 1 }), open - 3600);
  const session = bars(20, () => ({ volume: 10 }), open);
  assert.equal(volumeSignals([...premarket, ...session], { equity: true }).rvolReason, 'BASELINE_TOO_SHORT', 'pre-market minutes are not a baseline');
  assert.equal(volumeSignals(bars(60, () => ({}), open - 3600), { equity: true }).rvolReason, 'SESSION_NOT_REGULAR');
  assert.equal(volumeSignals(bars(60, () => ({}), open), { equity: true }).rvol, 1);
});

test('a market whose latest bar is older than 3 minutes has no current RVOL', () => {
  const b = bars(130);
  const end = (b.at(-1).start_ts + 60) * 1000;
  assert.equal(volumeSignals(b, { nowMs: end + 60_000 }).rvol, 1);
  assert.equal(volumeSignals(b, { nowMs: end + 4 * 60_000 }).rvolReason, 'LATEST_BAR_TOO_OLD');
});
