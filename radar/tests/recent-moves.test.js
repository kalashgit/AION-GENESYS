import test from 'node:test';
import assert from 'node:assert/strict';
import { recentMoves } from '../opportunities.js';

const bar = (minute, close) => ({ start_ts: 1_800_000_000 + minute * 60, interval_seconds: 60, open: close, high: close, low: close, close });

test('the strip measures 15 and 60 minute changes only from the exact bars, and keeps gaps as gaps', () => {
  const bars = Array.from({ length: 61 }, (_, i) => bar(i, 100 + i));
  const moves = recentMoves(bars);
  assert.equal(moves.spark.length, 60, 'the last hour of closes');
  assert.deepEqual(moves.spark.at(-1), [bars.at(-1).start_ts, 160]);
  assert.equal(moves.change15m, 160 / 145 - 1);
  assert.equal(moves.change60m, 160 / 100 - 1);
  const gapped = bars.filter((_, i) => i !== 45 && i !== 0);
  const g = recentMoves(gapped);
  assert.equal(g.change15m, null, 'the bar 15 minutes back is missing: no estimate');
  assert.equal(g.change60m, null);
  assert.equal(g.spark.length, 59, 'minute 0 was already outside the last hour; only the missing minute 45 is absent');
  assert.deepEqual(recentMoves([]), { spark: [], change15m: null, change60m: null });
});
