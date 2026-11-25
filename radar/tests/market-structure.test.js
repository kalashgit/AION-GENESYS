import test from 'node:test';
import assert from 'node:assert/strict';
import { STRUCTURE_MODEL, analyzeStructure, atrSeries, confirmedSwings, setupLifecycle, supplyDemandZones, supportResistance, volumeProfile } from '../market-structure.js';

const T0 = 1_764_000_000;
const bar = (i, open, high, low, close, volume = 10) => ({ start_ts: T0 + i * 60, interval_seconds: 60, open, high, low, close, volume });
// 25 quiet bars (range 1.0, volume 10), then the bars under test.
const quiet = (n = 25) => Array.from({ length: n }, (_, i) => bar(i, 100, 100.5, 99.5, 100));

test('ATR uses the Wilder recursion with the TA-Lib seed (mean of the first n true ranges)', () => {
  const bars = [bar(0, 10, 11, 9, 10), bar(1, 10, 12, 10, 11), bar(2, 11, 11.5, 8, 9), bar(3, 9, 10, 9, 9.5), bar(4, 9.5, 13, 9.5, 12)];
  const atr = atrSeries(bars, 3);
  // TR[1]=max(2,2,0)=2, TR[2]=max(3.5,0.5,3)=3.5, TR[3]=max(1,1,0)=1, TR[4]=max(3.5,3.5,0.5)=3.5
  assert.deepEqual(atr.slice(0, 3), [null, null, null]);
  assert.ok(Math.abs(atr[3] - (2 + 3.5 + 1) / 3) < 1e-12);
  assert.ok(Math.abs(atr[4] - (atr[3] * 2 + 3.5) / 3) < 1e-12);
});

test('volume profile finds the POC, a 70% value area and declares its OHLC approximation', () => {
  const bars = [bar(0, 100, 101, 100, 101, 10), bar(1, 101, 102, 101, 102, 30), bar(2, 102, 103, 102, 102.5, 5), bar(3, 102.5, 104, 103, 103.5, 5)];
  bars[3].open = 103.2; bars[3].low = 103;
  const profile = volumeProfile(bars, 4);
  assert.equal(profile.status, 'OK');
  assert.equal(profile.method, 'OHLC_UNIFORM_RANGE_ALLOCATION');
  assert.equal(profile.poc, 101.5);
  assert.ok(profile.valueAreaShare >= 0.7);
  assert.ok(profile.valueAreaLow <= profile.poc && profile.poc <= profile.valueAreaHigh);
  assert.ok(Math.abs(profile.bins.reduce((sum, b) => sum + b.share, 0) - 1) < 1e-9);
  assert.equal(volumeProfile(bars.map(b => ({ ...b, volume: null }))).status, 'VOLUME_UNAVAILABLE', 'broker quotes without volume never get a profile');
});

test('support forms only from at least two confirmed swing lows within the ATR tolerance', () => {
  const zig = [0, 1, 2, 1, 0, 1, 2, 3, 2, 1, 0.1, 1, 2, 3].map((d, i) => bar(30 + i, 100 + d, 100.4 + d, 99.6 + d, 100 + d));
  const bars = [...quiet(30), ...zig];
  const swings = confirmedSwings(bars);
  assert.ok(swings.every(s => s.confirmedAt >= s.time + STRUCTURE_MODEL.swingWing * 60), 'a swing is known only after its wing closes');
  const sr = supportResistance(bars, atrSeries(bars).at(-1));
  const support = sr.levels.find(level => level.role === 'SUPPORT' && level.lows >= 2);
  assert.ok(support, JSON.stringify(sr.levels));
  assert.ok(Math.abs(support.price - 99.65) < 0.1);
  assert.equal(supportResistance(bars.slice(0, 10), null).status, 'INSUFFICIENT_WARMUP');
});

test('a base followed by an ATR-scale impulse makes a demand zone that is tested and then broken', () => {
  const bars = [...quiet(), bar(25, 100, 100.2, 99.9, 100.1), bar(26, 100.1, 100.25, 99.95, 100.05), bar(27, 100.05, 102.6, 100, 102.5, 40),
    bar(28, 102.5, 102.7, 101.8, 102), bar(29, 102, 102.1, 100.2, 100.6)];
  let zones = supplyDemandZones(bars, atrSeries(bars));
  const demand = zones.find(zone => zone.kind === 'DEMAND' && zone.impulseAt === T0 + 27 * 60);
  assert.ok(demand, JSON.stringify(zones));
  assert.equal(demand.status, 'TESTED');
  assert.equal(demand.tests, 1);
  bars.push(bar(30, 100.6, 100.7, 98, 98.5));
  zones = supplyDemandZones(bars, atrSeries(bars));
  assert.equal(zones.find(zone => zone.impulseAt === T0 + 27 * 60).status, 'BROKEN');
});

const signal = { key: 'CDLENGULFING', time: T0 + 25 * 60, value: 100, engine: 'TA-Lib' };
const withSignal = (...after) => [...quiet(), bar(25, 99.6, 100.6, 99.4, 100.5), ...after.map((b, i) => bar(26 + i, ...b))];

test('next-candle follow-through with relative volume >= 1.5 confirms; without volume it invalidates', () => {
  const confirmed = withSignal([100.5, 101, 100.4, 100.9, 20]);
  assert.equal(setupLifecycle(confirmed, atrSeries(confirmed), signal).state, 'CONFIRMED');
  const weak = withSignal([100.5, 101, 100.4, 100.9, 12]);
  const result = setupLifecycle(weak, atrSeries(weak), signal);
  assert.equal(result.state, 'INVALIDATED');
  assert.equal(result.reason, 'BREAKOUT_VOLUME_NOT_CONFIRMED');
  const noVolume = withSignal([100.5, 101, 100.4, 100.9, null]);
  assert.equal(setupLifecycle(noVolume, atrSeries(noVolume), signal).state, 'TRIGGERED_VOLUME_UNAVAILABLE');
});

test('hard invalidation needs a close beyond the extreme plus the ATR buffer; a wick alone is not enough', () => {
  const bars = withSignal([100.4, 100.5, 99.0, 99.4]);
  const atr = atrSeries(bars)[25];
  assert.equal(setupLifecycle(bars, atrSeries(bars), signal).state, 'PENDING', 'a wick below the low with a close above the buffered level is kept');
  const edge = withSignal([100.4, 100.5, 99.0, 99.4 - STRUCTURE_MODEL.invalidationAtrBuffer * atr]);
  assert.equal(setupLifecycle(edge, atrSeries(edge), signal).state, 'PENDING', 'a close exactly on the buffered level is not beyond it');
  const broken = withSignal([100.4, 100.5, 99.0, 99.4 - STRUCTURE_MODEL.invalidationAtrBuffer * atr - 0.01]);
  const result = setupLifecycle(broken, atrSeries(broken), signal);
  assert.equal(result.state, 'INVALIDATED');
  assert.equal(result.reason, 'CLOSE_BEYOND_EXTREME_PLUS_ATR_BUFFER');
});

test('an untriggered setup expires after the decay window and a coverage gap stops evaluation', () => {
  const stalled = withSignal([100.5, 100.6, 100, 100.3], [100.3, 100.6, 100, 100.4], [100.4, 100.6, 100.1, 100.2]);
  const expired = setupLifecycle(stalled, atrSeries(stalled), signal);
  assert.equal(expired.state, 'EXPIRED');
  assert.equal(expired.barsElapsed, STRUCTURE_MODEL.decayBars);
  const gap = withSignal([100.5, 100.6, 100, 100.3]);
  gap.push({ ...bar(28, 100.3, 101.5, 100.2, 101.4, 40) });
  const result = setupLifecycle(gap, atrSeries(gap), signal);
  assert.equal(result.state, 'COVERAGE_GAP');
  const pending = setupLifecycle(withSignal([100.5, 100.6, 100, 100.3]), atrSeries(withSignal([100.5, 100.6, 100, 100.3])), signal);
  assert.equal(pending.state, 'PENDING');
  assert.equal(pending.barsRemaining, STRUCTURE_MODEL.decayBars - 1);
});

test('lifecycle decisions are causal: once decided on a bar, later bars never change the outcome', () => {
  const bars = withSignal([100.5, 100.6, 100, 100.3], [100.3, 101.2, 100.2, 101.1, 25], [101.1, 101.3, 99, 99.1], [99.1, 99.5, 98, 98.2]);
  const outcomes = [];
  for (let end = 26; end <= bars.length; end += 1) {
    const prefix = bars.slice(0, end);
    outcomes.push(setupLifecycle(prefix, atrSeries(prefix), signal));
  }
  assert.deepEqual(outcomes.map(o => o.state), ['PENDING', 'PENDING', 'CONFIRMED', 'CONFIRMED_THEN_INVALIDATED', 'CONFIRMED_THEN_INVALIDATED']);
  assert.ok(outcomes.slice(2).every(o => o.confirmedAt === T0 + 27 * 60), 'the confirmation time never moves');
  assert.equal(outcomes[3].invalidatedAt, outcomes[4].invalidatedAt);
});

test('analyzeStructure reports confluence, rejects malformed bars and never emits probabilities', () => {
  const bars = withSignal([100.5, 101, 100.4, 100.9, 20]);
  const result = analyzeStructure(bars, [signal, { key: 'X', time: T0, value: 0 }]);
  assert.equal(result.status, 'OK');
  assert.equal(result.setups[0].state, 'CONFIRMED');
  assert.equal(result.setups[1].state, 'NOT_DIRECTIONAL');
  assert.ok(Array.isArray(result.setups[0].confluence));
  assert.doesNotMatch(JSON.stringify(result), /"(probability|confidence|winRate|expectedReturn)"/i);
  assert.equal(analyzeStructure([{ ...bars[0], high: 1 }, ...bars.slice(1)]).status, 'INVALID_BARS');
});

test('structure never bridges a coverage gap: bars before the last gap are excluded', () => {
  const before = quiet(30).map(b => ({ ...b, start_ts: b.start_ts - 86_400, open: 50, high: 50.5, low: 49.5, close: 50 }));
  const after = withSignal([100.5, 101, 100.4, 100.9, 20]);
  const result = analyzeStructure([...before, ...after], [signal]);
  assert.equal(result.excludedBeforeGap, 30);
  assert.equal(result.contiguousFrom, after[0].start_ts);
  assert.ok(result.profile.low >= 99, 'pre-gap prices never enter the profile');
  const short = analyzeStructure([...before, ...after.slice(-5)]);
  assert.equal(short.status, 'INSUFFICIENT_CONTIGUOUS_BARS');
  assert.equal(short.bars, 5);
});

test('the traded-at-price profile puts each trade at its own price and is preferred over the OHLC approximation', async () => {
  const { tradeVolumeProfile } = await import('../market-structure.js');
  const bars = [...quiet(), bar(25, 100, 101, 99, 100.8)];
  const trades = [{ price: 99.2, size: 1 }, { price: 100.9, size: 8 }, { price: 100.95, size: 2 }, { price: 250, size: 5 }];
  const profile = tradeVolumeProfile(trades, bars, 20);
  assert.equal(profile.method, 'TRADED_AT_PRICE');
  assert.equal(profile.outsideBarRange, 1, 'a trade outside the bars is counted, not binned');
  assert.ok(profile.poc > 100.8 && profile.poc < 101, `POC at the heavy trades, got ${profile.poc}`);
  const withTrades = analyzeStructure(bars, [], { trades: (from, to) => (from === bars[0].start_ts && to === bars.at(-1).start_ts + 60 ? trades : []) });
  assert.equal(withTrades.profile.method, 'TRADED_AT_PRICE', 'the exact window of the analysed bars is requested');
  const capped = analyzeStructure(bars, [], { trades: () => 'CAPPED' });
  assert.equal(capped.profile.method, 'OHLC_UNIFORM_RANGE_ALLOCATION');
  assert.equal(capped.profile.tradeProfileStatus, 'TRADE_CAP_EXCEEDED');
});
