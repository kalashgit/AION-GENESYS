import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFINITIONS as STRUCTURE_DEFINITIONS, PATTERN_STRUCTURE_MODEL, detectStructurePatterns, rsiSeries } from '../pattern-structures.js';
import { SESSION_DEFINITIONS } from '../session-patterns.js';
import { CONVENTION_DEFINITIONS } from '../guide-conventions.js';
import { ALTERNATIVE_DEFINITIONS } from '../alternative-charts.js';
const DEFINITIONS = { ...STRUCTURE_DEFINITIONS, ...SESSION_DEFINITIONS, ...CONVENTION_DEFINITIONS, ...ALTERNATIVE_DEFINITIONS };
import { analyzeStructure } from '../market-structure.js';

// Owned synthetic fixtures (no provider data). A path visits each pivot price exactly; a pivot bar's wick is the
// unique extreme, so confirmed swings land exactly on the requested points.
const START = Math.floor(Date.parse('2026-11-02T00:00:00Z') / 1000);
const WICK = 0.02;
function path(points, { step = 0.5, interval = 60, start = START } = {}) {
  const closes = [typeof points[0] === 'number' ? points[0] : points[0][0]];
  for (let p = 1; p < points.length; p += 1) {
    const [from] = [closes.at(-1)];
    const [to, fixed] = typeof points[p] === 'number' ? [points[p]] : points[p];
    const count = fixed ?? Math.max(3, Math.ceil(Math.abs(to - from) / step));
    for (let i = 1; i <= count; i += 1) closes.push(from + (to - from) * i / count);
  }
  return closes.map((close, i) => {
    const prior = closes[Math.max(0, i - 1)];
    const open = prior + 0.3 * (close - prior);
    return { start_ts: start + i * interval, interval_seconds: interval, open, close, high: Math.max(open, close) + WICK, low: Math.min(open, close) - WICK, volume: 10 };
  });
}
const keys = bars => detectStructurePatterns(bars).detections.map(d => `${d.key}:${d.direction}`);
const has = (bars, key, direction) => assert.ok(keys(bars).includes(`${key}:${direction}`), `${key} ${direction} expected; got ${keys(bars).join(', ')}`);
const lacks = (bars, key) => assert.ok(!keys(bars).some(k => k.startsWith(`${key}:`)), `${key} not expected; got ${keys(bars).join(', ')}`);

// Harmonic point sets: [start, X, A, B, C, D, after].
const bullish = (X, A, b, c, dOfXa, after = 3) => {
  const B = A - b * (A - X), C = B + c * (A - B), D = A - dOfXa * (A - X);
  return [X + 8, X, A, B, C, D, D + after];
};
const mirror = points => points.map(p => 220 - p);

test('the guide map lists exactly these detector keys and maps each one to a guide entry', async () => {
  const { readFileSync } = await import('node:fs');
  const map = JSON.parse(readFileSync(new URL('../../docs/omega/PATTERN-GUIDE-MAP.json', import.meta.url), 'utf8'));
  assert.deepEqual(map.structureEngineKeys, Object.keys(DEFINITIONS).sort());
  for (const [key, definition] of Object.entries(DEFINITIONS)) {
    if (definition.classical) assert.ok(!map.entries.some(entry => entry.keys.includes(key)), `${key} is classical, not a guide entry`);
    else assert.ok(map.entries.some(entry => entry.keys.includes(key) && entry.name === definition.guide), key);
  }
});

test('every detector key has a definition naming its guide entry and source', () => {
  for (const [key, definition] of Object.entries(DEFINITIONS)) {
    assert.ok(definition.name && (definition.guide || definition.classical) && definition.source && definition.rule, key);
  }
  assert.equal(PATTERN_STRUCTURE_MODEL.version, 'genesis-pattern-structures/1');
});

test('harmonics: Gartley, Bat, Butterfly and Crab match their Carney ratio bands in both directions', () => {
  const cases = { GARTLEY: bullish(100, 110, 0.618, 0.618, 0.786), BAT: bullish(100, 110, 0.45, 0.618, 0.886),
    BUTTERFLY: bullish(100, 110, 0.786, 0.618, 1.27), CRAB: bullish(100, 110, 0.5, 0.886, 1.618) };
  for (const [key, points] of Object.entries(cases)) {
    has(path(points), key, 'BULLISH');
    has(path(mirror(points)), key, 'BEARISH');
  }
});

test('harmonics: boundary and near-miss ratios are rejected', () => {
  lacks(path(bullish(100, 110, 0.70, 0.618, 0.786)), 'GARTLEY'); // B outside 0.618 +/- 0.03
  has(path(bullish(100, 110, 0.640, 0.618, 0.786)), 'GARTLEY', 'BULLISH'); // inside the tolerance
  lacks(path(bullish(100, 110, 0.618, 0.618, 0.70)), 'GARTLEY'); // D short of 0.786
  lacks(path(bullish(100, 110, 0.45, 0.618, 0.70)), 'BAT');
});

test('Cypher, ABCD and Three Drives', () => {
  const X = 100, A = 110, B = 105, C = X + 1.272 * (A - X), D = C - 0.786 * (C - X);
  has(path([108, X, A, B, C, D, D + 3]), 'CYPHER', 'BULLISH');
  // ABCD: BC 0.617 of AB, CD = AB.
  has(path([104, 110, 104, 107.7, 101.7, 104]), 'ABCD', 'BULLISH');
  lacks(path([104, 110, 104, 107.7, 103.4, 106]), 'ABCD'); // CD only 0.72 of AB
  const P0 = 100, D1 = 110, C1 = D1 - 0.7 * (D1 - P0), D2 = C1 + 1.4 * (D1 - C1), C2 = D2 - 0.7 * (D2 - C1), D3 = C2 + 1.4 * (D2 - C2);
  has(path([106, P0, D1, C1, D2, C2, D3, D3 - 4]), 'THREE_DRIVES', 'BEARISH');
});

test('double top and bottom complete only on a close beyond the valley or peak between them', () => {
  const top = path([92, 100, 96, 100, 93]);
  has(top, 'DOUBLE_TOP', 'BEARISH');
  const d = detectStructurePatterns(top).detections.find(x => x.key === 'DOUBLE_TOP');
  assert.ok(top.find(b => b.start_ts === d.time).close < 96 - WICK, 'completion close is below the valley low');
  lacks(path([92, 100, 96, 100, 97]), 'DOUBLE_TOP'); // never closes below the valley
  lacks(path([92, 100, 96, 102, 93]), 'DOUBLE_TOP'); // peaks 2.0 apart > 15% of the valley depth
  has(path(mirror([92, 100, 96, 100, 93])), 'DOUBLE_BOTTOM', 'BULLISH');
});

test('head and shoulders and the inverse complete on a neckline close', () => {
  has(path([90, 100, 96, 104, 96, 100, 92]), 'HEAD_AND_SHOULDERS', 'BEARISH');
  has(path(mirror([90, 100, 96, 104, 96, 100, 92])), 'INVERSE_HEAD_AND_SHOULDERS', 'BULLISH');
  lacks(path([90, 100, 96, 100.2, 96, 100, 92]), 'HEAD_AND_SHOULDERS'); // head not 0.5 ATR above the shoulders
});

test('rising and falling wedges', () => {
  has(path([94, 90, 100, 96, 102, 90]), 'RISING_WEDGE', 'BEARISH');
  has(path(mirror([94, 90, 100, 96, 102, 90])), 'FALLING_WEDGE', 'BULLISH');
  lacks(path([94, 90, 100, 92, 110, 90]), 'RISING_WEDGE'); // highs steeper than lows: diverging
});

test('cup and handle completes above the right rim; a handle in the lower half does not qualify', () => {
  has(path([102, 110, 100, 109.5, 106, 112]), 'CUP_AND_HANDLE', 'BULLISH');
  lacks(path([102, 110, 100, 109.5, 103.5, 112]), 'CUP_AND_HANDLE');
});

test('Darvas box breakout and flag', () => {
  const darvas = path([[88, 1], [90, 10], [100, 20], [96.5, 7], [99, 5], [98, 3], [101.5, 7]]);
  has(darvas, 'DARVAS_BOX', 'BULLISH');
  const flag = path([[100, 1], [99.6, 2], [100.4, 4], [99.8, 3], [100.6, 4], [100.2, 2], [100.8, 3], [100.4, 2], [101, 3], [107, 4], [105.5, 6], [108, 2]]);
  has(flag, 'FLAG_PENNANT', 'BULLISH');
});

test('key reversal bar, 2B reversal, squeeze alert and new price lines', () => {
  const rise = path([[100, 1], [106, 30]]);
  const last = rise.at(-1);
  const key = [...rise, { start_ts: last.start_ts + 60, interval_seconds: 60, open: last.close, high: last.high + 1, low: last.close - 0.5, close: last.close - 0.3, volume: 10 }];
  has(key, 'KEY_REVERSAL_BAR', 'BEARISH');
  has(path([96, 100, 97, 103, 100, 103.4, 101]), 'TWO_B_REVERSAL', 'BEARISH');
  lacks(path([96, 100, 97, 103, 100, 104.5, 104, 106]), 'TWO_B_REVERSAL'); // the break holds
  const base = path([[100, 1], [101, 20]]);
  const t = base.at(-1).start_ts;
  const nested = [...base, { start_ts: t + 60, interval_seconds: 60, open: 101, high: 103, low: 99, close: 101.5, volume: 10 },
    { start_ts: t + 120, interval_seconds: 60, open: 101.5, high: 102.5, low: 99.5, close: 101, volume: 10 },
    { start_ts: t + 180, interval_seconds: 60, open: 101, high: 102, low: 100, close: 101.2, volume: 10 }];
  has(nested, 'SQUEEZE_ALERT', 'NEUTRAL');
  const lines = detectStructurePatterns(path([[100, 1], [100.5, 3], [100.2, 2], [104, 12], [103, 3]])).detections.filter(d => d.key === 'NEW_PRICE_LINES');
  assert.deepEqual(lines.map(d => d.measures.count), [8, 10]);
});

test('Bollinger squeeze then a Marubozu closing outside the band', () => {
  const bars = [];
  let close = 100;
  for (let i = 0; i < 110; i += 1) {
    const amplitude = Math.max(0.05, 2 - i * 0.018);
    const next = 100 + amplitude * Math.sin(i * 1.3);
    bars.push({ start_ts: START + i * 60, interval_seconds: 60, open: close, close: next, high: Math.max(close, next) + 0.02, low: Math.min(close, next) - 0.02, volume: 10 });
    close = next;
  }
  bars.push({ start_ts: START + 110 * 60, interval_seconds: 60, open: close, close: close + 3, high: close + 3.05, low: close - 0.05, volume: 30 });
  has(bars, 'BB_SQUEEZE_EXPANSION', 'BULLISH');
});

test('RSI divergence capped by a guide hammer', () => {
  // Sharp fall to L1, rebound, then a choppy grind to a marginally lower L2 shaped as a guide hammer.
  const pts = [[112, 1], [114, 6], [100, 10], [104, 8]];
  let level = 104;
  for (let i = 0; i < 6; i += 1) { level -= 1.0; pts.push([level, 2]); level += 0.4; pts.push([level, 2]); }
  pts.push([99.6, 3]);
  const bars = path(pts);
  const i = bars.length - 1;
  bars[i] = { ...bars[i], open: 99.6, close: 99.8, high: 99.8, low: 98.6 };
  for (let k = 1; k <= 4; k += 1) bars.push({ start_ts: bars[i].start_ts + k * 60, interval_seconds: 60, open: 99.8 + 0.3 * k, close: 100 + 0.3 * k, high: 100.05 + 0.3 * k, low: 99.75 + 0.3 * k, volume: 10 });
  const rsi = rsiSeries(bars.map(b => b.close));
  const lows = bars.map((b, k) => [b.low, k]).filter(([, k]) => k > 20);
  const l1 = bars.findIndex(b => b.low === Math.min(...bars.slice(0, 40).map(x => x.low)));
  assert.ok(rsi[i] > rsi[l1], `fixture premise: RSI at the second low (${rsi[i]}) above the first (${rsi[l1]})`);
  assert.ok(lows.length > 0);
  has(bars, 'RSI_DIVERGENCE_REVERSAL', 'BULLISH');
});

test('causal prefix invariance: every prefix yields exactly the detections whose bar it contains', () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const walk = [];
  let close = 100;
  for (let i = 0; i < 900; i += 1) {
    const next = close + (random() - 0.5) * 1.6 + Math.sin(i / 37) * 0.25;
    const open = close + (random() - 0.5) * 0.3;
    walk.push({ start_ts: START + i * 60, interval_seconds: 60, open, close: next, high: Math.max(open, next) + random() * 0.6, low: Math.min(open, next) - random() * 0.6, volume: 5 + random() * 10 });
    close = next;
  }
  const fixtures = [walk, path(bullish(100, 110, 0.618, 0.618, 0.786)), path([90, 100, 96, 104, 96, 100, 92]), path([102, 110, 100, 109.5, 106, 112])];
  for (const bars of fixtures) {
    const full = detectStructurePatterns(bars).detections;
    for (const cut of [20, 57, 133, 301, 512, bars.length - 1].filter(c => c < bars.length)) {
      const prefix = detectStructurePatterns(bars.slice(0, cut + 1)).detections;
      assert.deepEqual(prefix, full.filter(d => d.time <= bars[cut].start_ts), `prefix to bar ${cut}`);
    }
  }
  assert.ok(detectStructurePatterns(walk).detections.length > 0, 'the random walk exercises the detectors');
});

test('a coverage gap restarts detection on the contiguous tail; no structure bridges it', () => {
  const left = path([92, 100, 96]);
  const right = path([96, 100, 93], { start: left.at(-1).start_ts + 3600 });
  const result = detectStructurePatterns([...left, ...right]);
  assert.equal(result.excludedBeforeGap, left.length);
  assert.ok(!result.detections.some(d => d.key === 'DOUBLE_TOP'));
});

test('analyzeStructure lifecycles a structure detection against its pattern extreme, not the signal bar', () => {
  const bars = path([92, 100, 96, 100, 93, 92.5]);
  const detection = detectStructurePatterns(bars).detections.find(d => d.key === 'DOUBLE_TOP');
  const setup = analyzeStructure(bars, [detection]).setups[0];
  assert.equal(setup.extremeBasis, 'PATTERN_EXTREME');
  assert.ok(setup.invalidationLevel > 100, 'invalidation sits above the higher top plus the ATR buffer');
  assert.equal(setup.direction, 'BEARISH');
});

test('classical triangles: ascending and descending complete in their implied direction; symmetrical by the break', () => {
  has(path([96, 100, 95, 100, 97, 103]), 'ASCENDING_TRIANGLE', 'BULLISH');
  has(path(mirror([96, 100, 95, 100, 97, 103])), 'DESCENDING_TRIANGLE', 'BEARISH');
  has(path([96, 100, 94, 98.5, 96, 97.5, 92]), 'SYMMETRICAL_TRIANGLE', 'BEARISH');
  has(path(mirror([96, 100, 94, 98.5, 96, 97.5, 92])), 'SYMMETRICAL_TRIANGLE', 'BULLISH');
  lacks(path([96, 100, 95, 100, 97, 99, 94]), 'ASCENDING_TRIANGLE'); // closes below the rising lower line before any completion
  // A flat top over rising lows is a triangle, never also a rising wedge.
  lacks(path([96, 100, 95, 100, 97, 103]), 'RISING_WEDGE');
});

test('emerging formations: precondition met, no completion close yet; levels evaluated at the last bar', () => {
  const result = detectStructurePatterns(path([96, 100, 95, 100, 97, 99]));
  const triangle = result.emerging.find(e => e.key === 'ASCENDING_TRIANGLE');
  assert.ok(triangle, `emerging: ${result.emerging.map(e => e.key).join(', ')}`);
  assert.equal(triangle.state, 'EMERGING');
  assert.equal(triangle.direction, 'BULLISH');
  assert.ok(Math.abs(triangle.completionLevel - (100 + WICK)) < 1e-9, 'completion at the flat upper line');
  assert.ok(triangle.invalidationLevel > 97 && triangle.invalidationLevel < 100, 'invalidation on the rising lower line');
  assert.deepEqual(triangle.lines.map(line => line.label), ['UPPER', 'LOWER']);
  assert.ok(!result.detections.some(d => d.key === 'ASCENDING_TRIANGLE'), 'not yet a completed detection');
  // Once completed it leaves the emerging list and becomes a detection carrying the same geometry.
  const done = detectStructurePatterns(path([96, 100, 95, 100, 97, 103]));
  assert.ok(!done.emerging.some(e => e.key === 'ASCENDING_TRIANGLE'));
  const detection = done.detections.find(d => d.key === 'ASCENDING_TRIANGLE');
  assert.deepEqual(detection.lines.map(line => line.label), ['UPPER', 'LOWER']);
  assert.equal(detection.lines[0].to.time, detection.time);
  const symmetric = detectStructurePatterns(path([96, 100, 94, 98.5, 96, 97])).emerging.find(e => e.key === 'SYMMETRICAL_TRIANGLE');
  assert.equal(symmetric.direction, 'EITHER');
  assert.ok(symmetric.completionLevel.upper > symmetric.completionLevel.lower);
});

test('a Darvas box in force is reported as emerging with both edges', () => {
  const box = path([[88, 1], [90, 10], [100, 20], [96.5, 7], [99, 5], [98, 3]]);
  const darvas = detectStructurePatterns(box).emerging.find(e => e.key === 'DARVAS_BOX');
  assert.ok(darvas);
  assert.ok(darvas.completionLevel.upper > darvas.completionLevel.lower);
});
