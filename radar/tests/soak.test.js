// Soak continuity analysis: duration, restarts, commit pinning, poll gaps, ok share and growth. A measurement, never a pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOAK, analyzeSoak } from '../soak.js';

const H = 3_600_000, T0 = Date.parse('2026-12-01T00:00:00Z');
const pinned = { commit: 'abc1234', startedAtMs: T0, dbBytes: 50 * 1_048_576 };
const steady = (source, hours, everyMs = 15_000, status = 'ok') => Array.from({ length: Math.floor(hours * H / everyMs) + 1 }, (_, i) => ({ source, status, atMs: T0 + i * everyMs }));

test('an uninterrupted pinned 72 hours with steady polls qualifies, and says it is not a pass', () => {
  const r = analyzeSoak({ pinned, nowMs: T0 + 72 * H, currentCommit: 'abc1234', dbBytesNow: 120 * 1_048_576,
    polls: [...steady('coinbase-exchange-private:BTC-USD', 72), ...steady('alpaca-iex:stream', 72)] });
  assert.equal(r.verdict, 'QUALIFYING_UNINTERRUPTED');
  assert.deepEqual(r.reasons, []);
  assert.equal(r.observedHours, 72);
  assert.equal(r.sources.length, 2);
  assert.ok(r.sources.every(s => s.okShare === 1 && s.maxGapMs <= 15_000));
  assert.equal(r.databaseGrowthMiBPerHour, Number((70 / 72).toFixed(2)));
  assert.ok(r.projectedHoursTo256MiB > 100);
  assert.match(r.note, /Not a pass/);
});

test('a short run, a restart, a commit change, a gap or a poor ok share each disqualify; interrupted runs are never spliced', () => {
  const steadyPolls = [...steady('coinbase-exchange-private:BTC-USD', 80)];
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 48 * H, currentCommit: 'abc1234', polls: steady('a', 48) }).reasons.some(x => x.startsWith('DURATION_48')));
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: steadyPolls, restartsAtMs: [T0 + 30 * H] }).reasons.includes('PROCESS_RESTARTED_1X'));
  assert.equal(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: steadyPolls, restartsAtMs: [T0 - H] }).verdict, 'QUALIFYING_UNINTERRUPTED', 'a start before the soak is not an interruption');
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'def5678', polls: steadyPolls }).reasons.includes('COMMIT_CHANGED'));
  const gap = steadyPolls.filter(p => p.atMs < T0 + 10 * H || p.atMs > T0 + 10 * H + 600_000);
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: gap }).reasons.some(x => x.startsWith('GAP_coinbase-exchange-private:BTC-USD_')));
  const poor = steady('s', 80).map((p, i) => ({ ...p, status: i % 10 === 0 ? 'error' : 'ok' }));
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: poor }).reasons.some(x => x.startsWith('OK_SHARE_s_')));
  assert.ok(analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: [] }).reasons.includes('NO_SOURCE_POLLS'));
});

test('a source that stops reporting before the end is caught by the trailing gap', () => {
  const r = analyzeSoak({ pinned, nowMs: T0 + 80 * H, currentCommit: 'abc1234', polls: steady('coinbase-exchange-private:ETH-USD', 60) });
  const s = r.sources[0];
  assert.ok(s.maxGapMs >= 20 * H - 15_000);
  assert.equal(r.verdict, 'NOT_QUALIFYING');
  assert.equal(SOAK.minHours, 72);
});
