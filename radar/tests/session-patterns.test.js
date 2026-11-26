import test from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_DEFINITIONS, detectSessionPatterns } from '../session-patterns.js';

// Owned synthetic sessions. Each day: [open, high, low, close]; session 'DAY' as the equity engines label day bars.
const D0 = Math.floor(Date.parse('2026-09-01T00:00:00Z') / 1000);
const days = rows => rows.map(([open, high, low, close], i) => ({ start_ts: D0 + i * 86_400, interval_seconds: 86_400, open, high, low, close, volume: 1000, session: 'DAY' }));
const flat = n => Array.from({ length: n }, (_, i) => [100, 101 + (i % 2) * 0.2, 99 - (i % 3) * 0.1, 100.2]);
const rising = (n, from = 100, step = 1.2) => Array.from({ length: n }, (_, i) => { const o = from + i * step; return [o, o + 1, o - 0.2, o + 0.8]; });
const keys = (rows, options = { frame: 86_400 }) => detectSessionPatterns(days(rows), options).detections.map(d => `${d.key}:${d.direction}`);

test('every session rule names its guide entry and source', () => {
  for (const [key, d] of Object.entries(SESSION_DEFINITIONS)) assert.ok(d.name && d.guide && d.source && d.rule, key);
});

test('breakaway gap: a true gap clearing a congestion range', () => {
  assert.ok(keys([...flat(16), [103, 104, 102.5, 103.6]]).includes('BREAKAWAY_GAP:BULLISH'));
  assert.ok(keys([...flat(16), [97, 97.5, 96, 96.4]]).includes('BREAKAWAY_GAP:BEARISH'));
  assert.ok(!keys([...flat(16), [101.2, 102, 100.5, 101.5]]).some(k => k.startsWith('BREAKAWAY')), 'overlapping the prior session is not a gap');
});

test('runaway gap inside an established move, exhaustion gap confirmed only by a later fill', () => {
  const trend = rising(18);
  const last = trend.at(-1);
  const gapUp = [last[1] + 1, last[1] + 2, last[1] + 0.5, last[1] + 1.8];
  assert.ok(keys([...trend, gapUp]).includes('RUNAWAY_GAP:BULLISH'));
  assert.ok(!keys([...trend, gapUp]).some(k => k.startsWith('EXHAUSTION')), 'no exhaustion before a fill');
  const fill = [gapUp[3], gapUp[3] + 0.2, last[1] - 1, last[1] - 0.8];
  assert.ok(keys([...trend, gapUp, fill]).includes('EXHAUSTION_GAP:BEARISH'));
});

test('island reversal and three gaps', () => {
  const base = flat(16);
  const up = [103, 104, 102.5, 103.6], hold = [103.6, 104.2, 103, 103.4], down = [101.5, 101.9, 100.5, 100.8];
  assert.ok(keys([...base, up, hold, down]).includes('ISLAND_REVERSAL:BEARISH'));
  const threeDown = [...base, [97, 97.5, 96, 96.4], [95, 95.5, 94, 94.4], [93, 93.5, 92, 92.4]];
  assert.ok(keys(threeDown).includes('THREE_GAP_DOWNSIDE:BEARISH'), 'continuation, as the guide types it');
  const threeUp = [...base, [103, 104, 102.5, 103.6], [105, 106, 104.5, 105.5], [107, 108, 106.5, 107.6]];
  assert.ok(!keys(threeUp).some(k => k.startsWith('THREE_GAP')), 'the guide defines no upside form');
});

test('opening range breakout: first close beyond the first 15 minutes of the NYSE session, once per day', () => {
  const open = Math.floor(Date.parse('2026-11-24T14:30:00Z') / 1000);
  const bars = Array.from({ length: 40 }, (_, i) => {
    const inRange = i < 15, price = inRange ? 100 + (i % 3) * 0.1 : 100.25 + (i - 15) * 0.05;
    return { start_ts: open + i * 60, interval_seconds: 60, open: price, high: price + 0.05, low: price - 0.05, close: price + 0.02, volume: 10, session: 'REGULAR' };
  });
  const result = detectSessionPatterns(bars, { frame: 60 });
  const orb = result.detections.filter(d => d.key === 'OPENING_RANGE_BREAKOUT');
  assert.equal(orb.length, 1);
  assert.equal(orb[0].direction, 'BULLISH');
  assert.equal(orb[0].measures.tradingDate, '2026-11-24');
  assert.ok(orb[0].time >= open + 15 * 60, 'never inside the opening range');
});

test('continuous markets: not applicable, never imputed', () => {
  assert.equal(detectSessionPatterns(days(flat(20)), { frame: 86_400, continuous: true }).status, 'NOT_APPLICABLE_CONTINUOUS');
});

test('causal: a prefix yields exactly the detections up to its last session', () => {
  const rows = [...flat(16), [103, 104, 102.5, 103.6], [103.6, 104.2, 103, 103.4], [101.5, 101.9, 100.5, 100.8], ...rising(6, 101)];
  const full = detectSessionPatterns(days(rows), { frame: 86_400 }).detections;
  for (let cut = 17; cut <= rows.length; cut += 1) {
    const prefix = detectSessionPatterns(days(rows.slice(0, cut)), { frame: 86_400 }).detections;
    assert.deepEqual(prefix, full.filter(d => d.time <= D0 + (cut - 1) * 86_400));
  }
});
