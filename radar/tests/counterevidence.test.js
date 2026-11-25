import test from 'node:test';
import assert from 'node:assert/strict';
import { counterevidence } from '../counterevidence.js';

const T0 = 1_764_000_000;
// Repeated highs near 101 form overhead resistance; the last close sits just below it.
const bars = Array.from({ length: 60 }, (_, i) => {
  const c = 100 + 0.8 * Math.sin(i / 3);
  return { start_ts: T0 + i * 60, interval_seconds: 60, open: c - 0.05, high: c + 0.2, low: c - 0.2, close: c, volume: 10 };
});
const pressure = { cells: [{ frame: 60, state: 'UP' }, { frame: 900, state: 'DOWN' }, { frame: 3600, state: 'STRONG_DOWN' }] };
const item = (direction, extra = {}) => ({ instrument: 'BTC-USD', eligible: true, direction, phase: 'CONTINUATION', coverage: 1,
  invalidation: { price: 99, state: 'CONFIRMED' }, ...extra });

test('opposing higher-frame pressure and structure ahead are listed against an upward opportunity', () => {
  const result = counterevidence(item('UP'), bars, pressure);
  const codes = result.items.map(entry => entry.code);
  assert.ok(codes.includes('HIGHER_FRAME_OPPOSES'));
  assert.match(result.items.find(e => e.code === 'HIGHER_FRAME_OPPOSES').detail, /15m, 1h pressure down/);
  assert.deepEqual(result.notAssessed, []);
  assert.doesNotMatch(JSON.stringify(result), /probab|confidence/i);
});

test('direction matters, missing inputs are not assessed, and weak invalidation is itself counterevidence', () => {
  const down = counterevidence(item('DOWN'), bars, pressure);
  assert.ok(!down.items.some(entry => entry.code === 'HIGHER_FRAME_OPPOSES'), 'down pressure does not oppose a downward opportunity');
  const blind = counterevidence(item('UP', { invalidation: { price: 99, state: 'TENTATIVE' }, coverage: 0.9 }), bars.slice(0, 5), undefined);
  assert.deepEqual(blind.notAssessed, ['PRESSURE_MATRIX', 'STRUCTURE_INSUFFICIENT_CONTIGUOUS_BARS']);
  assert.ok(blind.items.some(entry => entry.code === 'INVALIDATION_UNCONFIRMED'));
  assert.ok(blind.items.some(entry => entry.code === 'PARTIAL_COVERAGE'));
  assert.deepEqual(counterevidence(item('NONE'), bars, pressure).items, []);
});
