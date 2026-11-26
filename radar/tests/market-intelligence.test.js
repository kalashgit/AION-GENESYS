import test from 'node:test';
import assert from 'node:assert/strict';
import { INTELLIGENCE_MODEL, VWAP_ANCHORS, analyzeIntelligence, liquidityPools, marketStructure, multiTimeframe, trendState, vwapSeries } from '../market-intelligence.js';

// Owned synthetic fixtures (no provider data): a path through exact pivot prices, the pivot bar's wick the unique extreme.
const START = Math.floor(Date.parse('2026-11-02T00:00:00Z') / 1000);
function path(points, { step = 0.5, interval = 60, start = START, volume = 10 } = {}) {
  const closes = [points[0]];
  for (let p = 1; p < points.length; p += 1) {
    const from = closes.at(-1), to = points[p], count = Math.max(3, Math.ceil(Math.abs(to - from) / step));
    for (let i = 1; i <= count; i += 1) closes.push(from + (to - from) * i / count);
  }
  return closes.map((close, i) => {
    const prior = closes[Math.max(0, i - 1)], open = prior + 0.3 * (close - prior);
    return { start_ts: start + i * interval, interval_seconds: interval, open, close, high: Math.max(open, close) + 0.02, low: Math.min(open, close) - 0.02, volume };
  });
}

test('trend state: direction from EMA20/EMA50 and close, strength from Wilder ADX; abstains before EMA50 warm-up', () => {
  const up = trendState(path([100, 130], { step: 0.25 }));
  assert.equal(up.status, 'OK');
  assert.equal(up.direction, 'UP');
  assert.ok(['TRENDING', 'STRONG'].includes(up.strength), up.strength);
  assert.ok(up.plusDI > up.minusDI && up.ema20 > up.ema50 && up.ema20SlopeAtrPerBar > 0);
  assert.equal(trendState(path([130, 100], { step: 0.25 })).direction, 'DOWN');
  assert.equal(trendState(path([100, 105])).status, 'INSUFFICIENT_WARMUP');
});

test('market structure labels confirmed swings and classifies breaks as BOS or CHoCH', () => {
  const rising = marketStructure(path([96, 100, 97, 103, 100, 106, 103, 108]));
  assert.equal(rising.trend, 'UPTREND');
  assert.deepEqual(rising.swings.map(s => s.label).filter(Boolean).slice(0, 4), ['HH', 'HL', 'HH', 'HL']);
  assert.ok(rising.events.some(e => e.kind === 'BOS_UP'), JSON.stringify(rising.events));
  // An uptrend whose last confirmed low is broken by a close: change of character.
  const turn = marketStructure(path([96, 100, 97, 103, 100, 106, 103, 105, 98]));
  assert.ok(turn.events.some(e => e.kind === 'CHOCH_DOWN' && e.biasBefore === 'UP'), JSON.stringify(turn.events));
  assert.equal(turn.bias, 'DOWN');
  assert.equal(marketStructure(path([100, 101])).status, 'INSUFFICIENT_CONTIGUOUS_BARS');
});

test('liquidity: equal highs rest, then a wick through and close back is a sweep; a close through is a break', () => {
  const base = path([95, 100, 97, 100.01, 97.5, 99]);
  const t = base.at(-1).start_ts;
  const wick = [...base, { start_ts: t + 60, interval_seconds: 60, open: 99, high: 100.6, low: 98.9, close: 99.3, volume: 10 },
    { start_ts: t + 120, interval_seconds: 60, open: 99.3, high: 99.4, low: 98.5, close: 98.6, volume: 10 }];
  const swept = liquidityPools(wick);
  const pool = swept.pools.find(p => p.side === 'EQUAL_HIGHS');
  assert.ok(pool, JSON.stringify(swept.pools));
  assert.equal(pool.touches, 2);
  assert.equal(pool.status, 'SWEPT');
  assert.equal(pool.implication, 'BEARISH_REJECTION');
  const broken = liquidityPools(path([95, 100, 97, 100.01, 97.5, 104]));
  assert.equal(broken.pools.find(p => p.side === 'EQUAL_HIGHS').status, 'BROKEN');
  const resting = liquidityPools(path([95, 100, 97, 100.01, 97.5, 99]));
  assert.equal(resting.pools.find(p => p.side === 'EQUAL_HIGHS').status, 'RESTING');
});

test('VWAP: volume-weighted typical price, reset at each anchor, none without volume or outside the NYSE session', () => {
  const bars = [
    { start_ts: START, high: 11, low: 9, close: 10, volume: 1 }, { start_ts: START + 60, high: 21, low: 19, close: 20, volume: 3 },
    { start_ts: START + 86_400, high: 31, low: 29, close: 30, volume: 2 }];
  const v = vwapSeries(bars, VWAP_ANCHORS.UTC_DAY);
  assert.equal(v[0].vwap, 10);
  assert.equal(v[1].vwap, 17.5); // (10*1 + 20*3) / 4
  assert.equal(v[2].vwap, 30, 'a new UTC day resets the anchor');
  assert.equal(vwapSeries([{ ...bars[0], volume: null }])[0], null);
  // 2026-11-25 14:00 UTC is 09:00 ET (pre-market): no regular-session anchor; 15:00 UTC is inside the session.
  const pre = Math.floor(Date.parse('2026-11-25T14:00:00Z') / 1000), inside = Math.floor(Date.parse('2026-11-25T15:00:00Z') / 1000);
  const nyse = vwapSeries([{ start_ts: pre, high: 11, low: 9, close: 10, volume: 5 }, { start_ts: inside, high: 11, low: 9, close: 10, volume: 5 }], VWAP_ANCHORS.NYSE_REGULAR);
  assert.equal(nyse[0], null);
  assert.equal(nyse[1].anchor, '2026-11-25');
  assert.equal(analyzeIntelligence(path([100, 110]), { volumeEligible: false }).vwap.status, 'VOLUME_NOT_ELIGIBLE');
});

test('multi-timeframe alignment counts agreeing trend states and needs two usable frames', () => {
  const up = path([100, 130], { step: 0.25 }), down = path([130, 100], { step: 0.25 });
  assert.equal(multiTimeframe({ 60: up, 300: up }).alignment, 'ALIGNED_UP');
  const mixed = multiTimeframe({ 60: up, 300: down, 900: up });
  assert.equal(mixed.alignment, 'LEANING_UP');
  assert.equal(mixed.agreement, Number(((2 - 1) / 3).toPrecision(10)));
  assert.equal(multiTimeframe({ 60: up, 300: path([100, 101]) }).alignment, 'INSUFFICIENT');
  assert.equal(INTELLIGENCE_MODEL.minAlignedFrames, 2);
});

test('analysis is causal: values at a bar do not change when later bars arrive', () => {
  const bars = path([96, 100, 97, 103, 100, 106, 103, 105, 98, 104]);
  const cut = 60;
  const early = analyzeIntelligence(bars.slice(0, cut + 1));
  const late = analyzeIntelligence(bars);
  assert.deepEqual(late.structure.events.filter(e => e.time <= bars[cut].start_ts), early.structure.events);
  assert.deepEqual(late.vwap.series.filter(p => p.time <= bars[cut].start_ts), early.vwap.series);
});
