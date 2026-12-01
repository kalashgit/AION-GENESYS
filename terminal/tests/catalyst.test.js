import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLatency, intakeLatencyMs, isTier1 } from '../catalyst.js';

test('Tier-1 is a fixed keyword rule on the item text', () => {
  for (const summary of ['FOMC statement', 'Consumer Price Index, October 2026', 'The Employment Situation — November', 'Federal Reserve announces interest rate decision',
    'Company files 8-K: earnings release', 'Nasdaq halts trading in XYZ', 'Treasury announces new sanctions', 'Gross Domestic Product, third estimate']) {
    assert.equal(isTier1({ summary }), true, summary);
  }
  for (const summary of ['Board announces policy meeting', 'Speech by Governor at a conference', 'Agencies issue joint guidance on bank liquidity', 'Defaulting to plain text']) {
    assert.equal(isTier1({ summary }), false, summary);
  }
});

test('intake latency is measured from publication to first record only', () => {
  assert.equal(intakeLatencyMs({ published_at: '2026-12-01T13:30:00Z', recorded_at: '2026-12-01T13:32:30Z', revision: 1 }), 150_000);
  assert.equal(intakeLatencyMs({ published_at: '2026-12-01T13:30:00Z', recorded_at: '2026-12-01T15:00:00Z', revision: 2 }), null, 'a revision is not intake');
  assert.equal(intakeLatencyMs({ published_at: 'unknown', recorded_at: '2026-12-01T15:00:00Z' }), null);
  assert.equal(formatLatency(42_000), 'taken in 42 s after publication');
  assert.equal(formatLatency(150_000), 'taken in 3 min after publication');
  assert.match(formatLatency(-5000), /source clock/);
});
