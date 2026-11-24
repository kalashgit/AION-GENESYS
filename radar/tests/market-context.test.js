import test from 'node:test';
import assert from 'node:assert/strict';
import { marketContext } from '../market-context.js';

test('timeframe observations preserve warmup, gaps, provisional status and unknown volume', () => {
  const first = { t: 0, closedByLaterEvent: true, c: 100, v: 1 };
  const second = { t: 15000, closedByLaterEvent: true, c: 105, v: null };
  const open = { t: 30000, closedByLaterEvent: false, c: 2, v: 1 };
  const [short, minute, five, fifteen] = marketContext({
    15: [first, second, open], 60: [first],
    300: [first, { ...second, t: 600000 }],
  });
  assert.deepEqual([short.movePct, short.direction, short.status, short.relativeVolume], [5, 'UP', 'PROVISIONAL', null]);
  assert.equal(minute.reason, 'INSUFFICIENT_CLOSED_BUCKETS');
  assert.equal(five.reason, 'BUCKET_GAP');
  assert.equal(fifteen.reason, 'TIMEFRAME_NOT_SUPPORTED');
});
