import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIO_MODEL, conditionalScenarios, dispersionEnvelope, hurdleAgainstDispersion, priceScenarios, quantile } from '../price-scenarios.js';
import { analyzeStructure } from '../market-structure.js';

const T0 = 1_764_000_000;
const series = (n, f) => Array.from({ length: n }, (_, i) => { const c = f(i); return { start_ts: T0 + i * 60, interval_seconds: 60, open: c, high: c * 1.001, low: c * 0.999, close: c, volume: 10 }; });

test('quantile interpolates order statistics like NumPy type 7', () => {
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  assert.equal(quantile([0, 10], 0.1), 1);
});

test('the envelope is built only from contiguous past returns and is labelled descriptive', () => {
  const bars = series(120, i => 100 * Math.exp(0.001 * Math.sin(i)));
  const envelope = dispersionEnvelope(bars);
  assert.equal(envelope.status, 'OK');
  assert.match(envelope.label, /not a forecast or probability/);
  assert.ok(envelope.points.every(p => p.projected === true && p.p10 <= p.p50 && p.p50 <= p.p90));
  assert.ok(envelope.points.every(p => p.time > bars.at(-1).start_ts), 'projected points lie strictly after the last real candle');
  assert.ok(envelope.points.every(p => !('open' in p) && !('close' in p)), 'a projection never has candle fields');
  const gapped = bars.map((bar, i) => (i >= 70 ? { ...bar, start_ts: bar.start_ts + 600 } : bar));
  const short = dispersionEnvelope(gapped);
  assert.equal(short.status, 'INSUFFICIENT_CONTIGUOUS_BARS', 'returns never bridge a coverage gap');
  assert.equal(short.contiguousReturns, 49);
});

test('conditional scenarios name their conditions and never carry a likelihood', () => {
  const bars = series(80, i => 100 + (i % 10 < 5 ? i % 10 : 10 - (i % 10)) * 0.2);
  const structure = analyzeStructure(bars, [{ key: 'CDLHAMMER', name: 'Hammer', time: bars.at(-1).start_ts, value: 100 }]);
  const result = priceScenarios(bars, structure);
  assert.ok(result.scenarios.length > 0);
  for (const scenario of result.scenarios) {
    assert.match(scenario.condition, /close (above|below|beyond)/);
    assert.ok(Number.isFinite(scenario.distanceAtr));
  }
  assert.ok(result.scenarios.some(s => s.kind === 'SETUP_FOLLOW_THROUGH'));
  assert.doesNotMatch(JSON.stringify(result), /"(probability|confidence|expectedReturn|winRate)"/);
  assert.deepEqual(conditionalScenarios({ status: 'INSUFFICIENT_BARS' }, 100), []);
});

test('a required gross move is compared with past dispersion without implying it will happen', () => {
  const envelope = dispersionEnvelope(series(120, i => 100 * (1 + 0.002 * Math.sin(i))));
  assert.equal(hurdleAgainstDispersion(envelope, 5.4, SCENARIO_MODEL.horizonBars).reading, 'BEYOND_PAST_90TH_PERCENTILE');
  assert.equal(hurdleAgainstDispersion({ status: 'INSUFFICIENT_CONTIGUOUS_BARS' }, 5.4, 12).status, 'UNAVAILABLE');
});
