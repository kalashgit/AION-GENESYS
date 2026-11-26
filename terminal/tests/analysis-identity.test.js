import test from 'node:test';
import assert from 'node:assert/strict';
import { reusePreviousAnalysis } from '../analysis-identity.js';

const key = (start, revision = 1, instrument = 'BTC-USD', seconds = 15) => `coinbase/${instrument}/${seconds}/${start}/${revision}`;

test('the previous analysis is kept while the next bar loads, within three bars', () => {
  assert.equal(reusePreviousAnalysis(key(1000), key(1015)), true, 'next bar');
  assert.equal(reusePreviousAnalysis(key(1000, 1), key(1000, 2)), true, 'revision of the same bar');
  assert.equal(reusePreviousAnalysis(key(1000), key(1045)), true, 'three bars behind');
  assert.equal(reusePreviousAnalysis(key(1000), key(1046)), false, 'older than three bars is dropped, never shown silently stale');
});

test('nothing is reused across instruments, timeframes, identical keys, the past or other venues', () => {
  assert.equal(reusePreviousAnalysis(key(1000), key(1000)), false, 'same key needs no reuse');
  assert.equal(reusePreviousAnalysis(key(1000), key(1015, 1, 'ETH-USD')), false);
  assert.equal(reusePreviousAnalysis(key(1000), key(1015, 1, 'BTC-USD', 60)), false);
  assert.equal(reusePreviousAnalysis(key(1015), key(1000)), false, 'a newer analysis is never replaced by an older one');
  assert.equal(reusePreviousAnalysis('etoro/100/OneMinute/3', 'etoro/100/OneMinute/4'), false);
  assert.equal(reusePreviousAnalysis('coinbase-history/BTC-USD/60/abc', 'coinbase-history/BTC-USD/60/def'), false);
  assert.equal(reusePreviousAnalysis(null, key(1000)), false);
  assert.equal(reusePreviousAnalysis(key(1000), null), false);
});
