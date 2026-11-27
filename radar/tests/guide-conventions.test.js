// S05.01 remaining guide entries: positive, negative and boundary cases per rule on owned synthetic bars, causal prefix
// invariance, the alternative-chart transforms and guide Part VIII routing, scoring and tagging.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONVENTION_DEFINITIONS, detectGuideConventions } from '../guide-conventions.js';
import { kagi, pointAndFigure, rangeBars, renko } from '../alternative-charts.js';
import { classifyRegime, guideScore, instrumentProfile, routeAndScore, routeDetection } from '../regime-routing.js';

const T0 = 1_764_000_000;
// 20 quiet background bars: white bodies of 0.5 on a 1.5 range around 100 (ATR14 = 1.5, average body 0.5).
const background = (count = 20) => Array.from({ length: count }, () => [100, 101, 99.5, 100.5]);
const build = rows => rows.map(([o, h, l, c, v = 10], i) => ({ start_ts: T0 + i * 60, open: o, high: h, low: l, close: c, volume: v }));
const keysAt = (bars, options) => detectGuideConventions(bars, options).detections.filter(d => d.time === bars.at(-1).start_ts).map(d => d.key);

test('every definition names its guide entry and its source', () => {
  for (const [key, definition] of Object.entries(CONVENTION_DEFINITIONS)) {
    assert.ok(definition.name && definition.guide && definition.source && definition.rule, key);
  }
});

test('TA-Lib mirrors: bullish in-neck, on-neck and thrusting, and nothing when the black does not open above the high', () => {
  const longWhite = [100, 103.2, 99.8, 103];
  assert.deepEqual(keysAt(build([...background(), longWhite, [104, 104.1, 102.9, 102.95]])), ['BULLISH_IN_NECK']);
  assert.deepEqual(keysAt(build([...background(), longWhite, [104, 104.1, 103.1, 103.2]])), ['BULLISH_ON_NECK']);
  assert.deepEqual(keysAt(build([...background(), longWhite, [104, 104.1, 101.9, 102]])), ['BULLISH_THRUSTING']);
  assert.deepEqual(keysAt(build([...background(), longWhite, [104, 104.1, 101.4, 101.45]])), [], 'below the midpoint is not a thrusting line');
  assert.deepEqual(keysAt(build([...background(), longWhite, [103.1, 103.15, 102.9, 102.95]])), [], 'must open above the prior high');
  assert.deepEqual(keysAt(build([...background(), [100, 100.6, 99.9, 100.5], [101, 101.1, 100.4, 100.45]])), [], 'the first candle must be long');
});

test('bearish concealing baby swallow (mirror) and the start stage reported only as emerging', () => {
  const swallow = [[100, 103.05, 99.98, 103], [103, 106.05, 102.98, 106], [106.5, 107.2, 105.5, 107], [105.6, 107.6, 105.3, 107.5]];
  assert.deepEqual(keysAt(build([...background(), ...swallow])), ['BEARISH_CONCEALING_BABY_SWALLOW']);
  const notEngulfing = swallow.slice(0, 3).concat([[105.8, 107.1, 105.6, 107]]);
  assert.deepEqual(keysAt(build([...background(), ...notEngulfing])), []);
  const start = detectGuideConventions(build([...background(), [103, 103.05, 99.98, 100], [100, 100.02, 96.97, 97]]));
  assert.deepEqual(start.detections.filter(d => d.time === T0 + 21 * 60), [], 'never a signal');
  assert.equal(start.emerging[0].key, 'CONCEALING_BABY_SWALLOW_START');
  assert.equal(start.emerging[0].direction, 'UNDETERMINED');
});

test('three-candle conventions: breakaway 3-core, morning pin bar, collapsing doji star', () => {
  assert.deepEqual(keysAt(build([...background(), [103, 103.1, 99.9, 100], [99.5, 99.6, 98.4, 98.5], [98.6, 99.9, 98.5, 99.8]])), ['BREAKAWAY_THREE_CORE']);
  assert.deepEqual(keysAt(build([...background(), [103, 103.1, 99.9, 100], [99.5, 99.6, 98.4, 98.5], [98.6, 100.3, 98.5, 100.2]])), [], 'closing above the gap fills it');
  assert.deepEqual(keysAt(build([...background(), [103, 103.1, 99.9, 100], [99.5, 99.72, 98.8, 99.7], [99.8, 101.9, 99.7, 101.8]])), ['MORNING_PIN_BAR']);
  assert.deepEqual(keysAt(build([...background(), [103, 103.1, 99.9, 100], [99.5, 99.72, 98.8, 99.7], [99.8, 101.2, 99.7, 101.1]])), [], 'must close above the first midpoint');
  assert.deepEqual(keysAt(build([...background(), [101, 103.2, 100.9, 103], [100.3, 100.6, 100, 100.35], [99.8, 99.9, 98.9, 99]])), ['COLLAPSING_DOJI_STAR']);
  assert.deepEqual(keysAt(build([...background(), [101, 103.2, 100.9, 103], [100.3, 101, 100, 100.35], [99.8, 99.9, 98.9, 99]])), [], 'the doji must gap below the white low');
});

test('towers, dumpling top / fry pan bottom and slow trends', () => {
  const tower = [[100, 100.1, 95.9, 96], [96.1, 96.5, 95.8, 96.3], [96.3, 96.4, 95.9, 96.1], [96.5, 99.6, 96.4, 99.5]];
  assert.deepEqual(keysAt(build([...background(), ...tower])), ['TOWER_BOTTOM']);
  const top = tower.map(([o, h, l, c]) => [200 - o, 200 - l, 200 - h, 200 - c]);
  assert.deepEqual(keysAt(build([...background().map(([o, h, l, c]) => [200 - o, 200 - l, 200 - h, 200 - c]), ...top])), ['TOWER_TOP']);
  const dome = [101, 101.6, 102, 102.1, 101.9, 101.5, 101].map(c => [c - 0.3, c + 0.2, c - 0.5, c]);
  assert.ok(keysAt(build([...background(), ...dome, [100.2, 100.3, 99.6, 99.8]])).includes('DUMPLING_TOP'));
  assert.ok(!keysAt(build([...background(), ...dome, [100.6, 100.9, 100.2, 100.4]])).includes('DUMPLING_TOP'), 'no falling window, no dumpling top');
  const bowl = dome.map(([o, h, l, c]) => [200 - o, 200 - l, 200 - h, 200 - c]);
  assert.ok(keysAt(build([...background().map(([o, h, l, c]) => [200 - o, 200 - l, 200 - h, 200 - c]), ...bowl, [99.8, 100.4, 99.7, 100.2]])).includes('FRY_PAN_BOTTOM'));
  const steps = [101, 101.5, 102, 102.5].map(c => [c - 0.4, c + 0.1, c - 0.5, c]);
  assert.ok(keysAt(build([...background(), ...steps])).includes('SLOW_UPTREND'));
  const fast = [102, 104, 106, 108].map(c => [c - 0.4, c + 0.1, c - 0.5, c]);
  assert.ok(!keysAt(build([...background(), ...fast])).includes('SLOW_UPTREND'), 'a 5-ATR run is not slow');
});

test('VWAP rejection pin bar needs the prior side, a spike through and a close back with pin geometry', () => {
  const bars = build([...background(), [100.6, 100.8, 100.4, 100.7], [100.5, 100.72, 99.3, 100.7]]);
  const vwap = new Map(bars.map(bar => [bar.start_ts, 100.0]));
  assert.deepEqual(keysAt(bars, { vwapByTime: vwap }), ['VWAP_PIN_REJECTION']);
  assert.deepEqual(keysAt(bars, { vwapByTime: new Map(bars.map(bar => [bar.start_ts, 99.0])) }), [], 'no spike through VWAP');
  assert.deepEqual(keysAt(bars), [], 'without a VWAP series nothing is claimed');
});

test('causal: detections on every prefix equal the full-series detections up to that bar', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let price = 100;
  const rows = Array.from({ length: 260 }, () => {
    const open = price, close = open + (random() - 0.5) * 3, high = Math.max(open, close) + random(), low = Math.min(open, close) - random();
    price = close + (random() < 0.05 ? (random() - 0.5) * 4 : 0);
    return [open, high, low, close];
  });
  const bars = build(rows);
  const full = detectGuideConventions(bars).detections.map(d => `${d.time}|${d.key}|${d.direction}`).sort();
  assert.ok(full.length > 0, 'the random walk produces some matches');
  for (const k of [40, 90, 150, 220]) {
    const prefix = detectGuideConventions(bars.slice(0, k)).detections.map(d => `${d.time}|${d.key}|${d.direction}`).sort();
    assert.deepEqual(prefix, full.filter(id => Number(id.split('|')[0]) <= bars[k - 1].start_ts), `prefix ${k}`);
  }
});

test('alternative charts: renko 2-box reversal, kagi yin/yang shift, P&F double top break, range-bar acceleration', () => {
  const closes = values => build(values.map(c => [c, c, c, c]));
  const r = renko(closes([100, 101, 102, 103, 102.2, 100.9]), 1);
  assert.equal(r.bricks.filter(b => b.direction === 1).length, 3);
  assert.deepEqual(r.signals.map(s => s.direction), ['BEARISH']);
  assert.deepEqual(renko(closes([100, 101, 102, 103, 101.5]), 1).signals, [], 'one box back is not a reversal');
  const k = kagi(closes([100, 102, 104, 102.5, 101, 103, 105, 103.5, 102, 100.5]), 1);
  assert.deepEqual(k.signals.map(s => s.direction), ['BEARISH']);
  assert.equal(k.state, 'YIN');
  const p = pointAndFigure(closes([100, 103, 99, 104]), 1);
  assert.deepEqual(p.signals.map(s => s.direction), ['BULLISH']);
  const trades = [];
  let ms = 0;
  for (let i = 0; i < 23; i += 1) { trades.push({ price: 100, ms }, { price: 101, ms: ms + (i < 20 ? 60_000 : 5_000) }); ms += i < 20 ? 60_001 : 5_001; }
  const range = rangeBars(trades, 1);
  assert.equal(range.bars.length, 23);
  assert.equal(range.signals.length, 1);
});

test('guide VIII: instrument tagging fails closed, regimes, routing annotations and a score only on the last bar', () => {
  assert.equal(instrumentProfile('BTC-USD').gapRules, false);
  assert.equal(instrumentProfile('SPY.IEX').assetClass, 'US_ETF');
  assert.equal(instrumentProfile('NVDA.IEX').gapRules, true);
  assert.equal(instrumentProfile('1001').verified, false, 'an unverified broker instrument keeps gap rules off');
  const bars = build(background(120));
  const trendUp = { status: 'OK', direction: 'UP', adx: 31, plusDI: 30, minusDI: 12 };
  assert.equal(classifyRegime(bars, trendUp).regime, 'BULL_TREND');
  assert.equal(classifyRegime(bars, { ...trendUp, adx: 15, direction: 'MIXED' }).regime, 'CONSOLIDATION');
  assert.equal(classifyRegime(bars, { status: 'INSUFFICIENT_WARMUP' }).regime, 'UNMEASURED');
  const regime = classifyRegime(bars, trendUp);
  const last = bars.at(-1).start_ts;
  assert.equal(routeDetection({ key: 'CDLENGULFING', direction: 'BEARISH', time: last }, regime, bars).route, 'SUPPRESSED');
  assert.equal(routeDetection({ key: 'CDLENGULFING', direction: 'BULLISH', time: last }, regime, bars).route, 'PRIORITIZED');
  assert.equal(routeDetection({ key: 'FLAG_PENNANT', direction: 'BULLISH', time: last }, regime, bars).kind, 'CONTINUATION');
  const routed = routeAndScore([{ key: 'GUIDE_HAMMER_PIN', direction: 'BULLISH', time: last }, { key: 'GUIDE_HAMMER_PIN', direction: 'BULLISH', time: bars[50].start_ts }],
    { bars, trend: trendUp, references: [100.4] });
  assert.ok(routed.detections[0].guideScore, 'the last-bar detection is scored');
  assert.equal(routed.detections[1].guideScore, undefined, 'an older detection is never scored with later levels');
  assert.ok(routed.detections.every(d => d.routing), 'every detection keeps its routing and reason');
  const score = guideScore({ key: 'CDLENGULFING', direction: 'BULLISH', time: last }, { bars, regimeRoute: { route: 'NEUTRAL' } });
  assert.equal(score.components.quality, null, 'no defined ratio: quality not invented');
  assert.equal(score.components.timeframe, null);
  assert.equal(score.max, 20 + 15, 'the reported maximum counts only measured components (volume and regime)');
  assert.match(score.note, /not a probability/);
});

test('routing is causal: an old detection is routed under the regime of its own bar, not a later one', () => {
  // 80 flat bars, then a strong rise: a bearish pattern at bar 60 must not be judged by the trend that formed afterwards.
  const rows = [...background(80), ...Array.from({ length: 60 }, (_, i) => { const c = 101 + i * 0.8; return [c - 0.6, c + 0.2, c - 0.7, c]; })];
  const bars = build(rows);
  const lastTrend = { status: 'OK', direction: 'UP', adx: 45, plusDI: 40, minusDI: 8 };
  const old = { key: 'CDLENGULFING', direction: 'BEARISH', time: bars[60].start_ts };
  const routed = routeAndScore([old], { bars, trend: lastTrend });
  assert.equal(routed.regime.regime, 'BULL_TREND', 'the current regime is a bull trend');
  assert.notEqual(routed.detections[0].routing.regime, 'BULL_TREND', 'the old detection keeps the regime of its time');
  assert.notEqual(routed.detections[0].routing.route, 'SUPPRESSED');
});
