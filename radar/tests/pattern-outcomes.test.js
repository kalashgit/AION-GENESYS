// Base rates of pattern follow-through: outcome rules, non-overlap, pending exclusion, Wilson intervals, the baseline and
// the verdict gate; and the synthesis using them only when an interval clears the baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATTERN_OUTCOMES, adjustedZ, normalQuantile, outcomeAt, patternOutcomes, wilson } from '../pattern-outcomes.js';
import { atrSeries } from '../market-structure.js';
import { synthesizeInvestigation } from '../genesis-synthesis.js';

const T0 = 1_764_000_000;
const flat = (n, at = 100) => Array.from({ length: n }, (_, i) => ({ start_ts: T0 + i * 300, open: at, high: at + 0.5, low: at - 0.5, close: at, volume: 10 }));

test('Wilson interval: known values and empty samples', () => {
  const [lo, hi] = wilson(15, 20);
  assert.ok(Math.abs(lo - 0.5313) < 1e-3 && Math.abs(hi - 0.8881) < 1e-3);
  assert.equal(wilson(0, 0), null);
});

test('outcomes: follow-through, failure, a bar touching both is ambiguous, and an unfinished horizon is pending', () => {
  const bars = flat(30);
  const atrs = atrSeries(bars, 14); // ATR 1.0 on the flat series
  const at = 20;
  const up = bars.map(b => ({ ...b })); up[22] = { ...up[22], high: 101.2 };
  assert.equal(outcomeAt(up, atrs, at, 1).outcome, 'FOLLOW_THROUGH');
  const down = bars.map(b => ({ ...b })); down[21] = { ...down[21], low: 98.8 };
  assert.equal(outcomeAt(down, atrs, at, 1).outcome, 'FAILED');
  const both = bars.map(b => ({ ...b })); both[21] = { ...both[21], high: 101.5, low: 98.5 };
  assert.equal(outcomeAt(both, atrs, at, 1).outcome, 'AMBIGUOUS', 'the order inside a bar is unknown: no side is credited');
  assert.equal(outcomeAt(bars, atrs, at, 1).outcome, 'UNRESOLVED');
  assert.equal(outcomeAt(bars, atrs, 26, 1).outcome, 'PENDING');
});

test('a pattern followed by moves clears the baseline; repeats inside one horizon do not add samples', () => {
  // Every 10th bar is a "pattern": 2 bars later price spikes up, 5 bars later it spikes down. Any bar therefore follows through
  // about two times in three (the baseline), while the pattern bar always sees the up spike first.
  const bars = flat(400);
  const detections = [];
  for (let t = 20; t < 380; t += 10) {
    bars[t + 2] = { ...bars[t + 2], high: 102 };
    bars[t + 5] = { ...bars[t + 5], low: 98 };
    detections.push({ key: 'TEST_PATTERN', name: 'Test pattern', direction: 'BULLISH', time: bars[t].start_ts });
    detections.push({ key: 'TEST_PATTERN', name: 'Test pattern', direction: 'BULLISH', time: bars[t + 1].start_ts }); // overlapping repeat
  }
  const result = patternOutcomes(bars, detections);
  const row = result.patterns.find(p => p.key === 'TEST_PATTERN');
  assert.equal(row.occurrences, 36, 'one sample per horizon');
  assert.equal(row.followThrough, 36);
  assert.equal(row.verdict, 'ABOVE_BASELINE');
  assert.ok(result.baseline.BULLISH.rate < row.ci95[0]);
  const few = patternOutcomes(bars, detections.slice(0, 10));
  assert.equal(few.patterns[0].verdict, 'INSUFFICIENT_SAMPLE', `fewer than ${PATTERN_OUTCOMES.minSample} decided samples say nothing`);
  assert.match(result.note, /not a probability/);
});

test('synthesis/2: event risk adds a first-close-after condition; base rates without a sample add nothing', () => {
  const bars = Object.fromEntries([60, 300, 900, 3600].map(frame => [frame, flat(120).map((b, i) => ({ ...b, start_ts: T0 + i * frame, close: 100 + i * 0.01 }))]));
  const nowMs = (T0 + 120 * 300) * 1000;
  const result = synthesizeInvestigation({ instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', nowMs, barsByFrame: bars,
    calendar: { events: [{ title: 'Consumer Price Index', scheduledAt: new Date(nowMs + 40 * 60_000).toISOString() }] } });
  assert.equal(result.model, 'genesis-synthesis/2');
  assert.equal(result.eventRisk.state, 'RELEASE_SCHEDULED_SOON');
  assert.equal(result.eventRisk.minutes, 40);
  assert.ok(result.conditions.confirmation.some(c => /first 5m close after Consumer Price Index/.test(c.text)));
  assert.ok(!result.evidence.some(e => e.category === 'BASE_RATE'), 'no base-rate evidence without a sufficient sample');
  assert.equal(result.baseRates.model, PATTERN_OUTCOMES.version);
  assert.ok(Array.isArray(result.reactions));
  const later = synthesizeInvestigation({ instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', nowMs, barsByFrame: bars,
    calendar: { events: [{ title: 'Consumer Price Index', scheduledAt: new Date(nowMs + 3 * 3_600_000).toISOString() }] } });
  assert.equal(later.eventRisk.state, 'NONE_WITHIN_WINDOW');
});

test('multiple testing: the verdict uses a Bonferroni-adjusted interval over every pattern tested (MASTER AUDIT critical finding 1)', () => {
  assert.ok(Math.abs(normalQuantile(0.975) - 1.959964) < 1e-5);
  assert.ok(Math.abs(normalQuantile(0.5)) < 1e-9);
  assert.ok(Math.abs(adjustedZ(1) - 1.959964) < 1e-5, 'one test is the plain 95% interval');
  assert.ok(Math.abs(adjustedZ(10) - 2.807034) < 1e-4);
  assert.ok(adjustedZ(40) > adjustedZ(10), 'more patterns tested, a stricter bar');
  // LUCKY follows through 14 of 20 times. Elsewhere 14 more down-spikes pull the any-bar baseline to about 41%.
  const bars = flat(1000), lucky = [];
  for (let i = 0; i < 20; i += 1) {
    const t = 20 + i * 10;
    if (i < 14) bars[t + 2] = { ...bars[t + 2], high: 102 }; else bars[t + 2] = { ...bars[t + 2], low: 98 };
    lucky.push({ key: 'LUCKY', name: 'LUCKY', direction: 'BULLISH', time: bars[t].start_ts });
  }
  for (let i = 0; i < 14; i += 1) bars[250 + i * 10] = { ...bars[250 + i * 10], low: 98 };
  const alone = patternOutcomes(bars, lucky);
  const rowAlone = alone.patterns.find(p => p.key === 'LUCKY');
  assert.equal(alone.testsRun, 1);
  assert.ok(alone.baseline.BULLISH.rate > 0.38 && alone.baseline.BULLISH.rate < 0.45, `baseline ${alone.baseline.BULLISH.rate}`);
  assert.equal(rowAlone.verdict, 'ABOVE_BASELINE', 'tested alone, 14 of 20 clears the baseline');
  // The same result among 30 patterns that were all looked at no longer clears it.
  const crowd = [...lucky];
  for (let k = 0; k < 29; k += 1) crowd.push({ key: `NOISE_${k}`, name: `NOISE_${k}`, direction: 'BULLISH', time: bars[600 + k * 5].start_ts });
  const among = patternOutcomes(bars, crowd);
  const rowAmong = among.patterns.find(p => p.key === 'LUCKY');
  assert.equal(among.testsRun, 30);
  assert.deepEqual(among.adjustment, { method: 'BONFERRONI', alpha: 0.05, tests: 30, z: Number(adjustedZ(30).toPrecision(4)) });
  assert.deepEqual(rowAmong.ci95, rowAlone.ci95, 'the raw interval is unchanged');
  assert.ok(rowAmong.ciAdjusted[0] < rowAmong.ci95[0] && rowAmong.ciAdjusted[1] > rowAmong.ci95[1], 'the adjusted interval is wider');
  assert.equal(rowAmong.verdict, 'NOT_DIFFERENT_FROM_BASELINE', 'among many patterns the same result is no longer evidence');
});
