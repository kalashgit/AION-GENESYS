import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTENTION_MODEL, assessInstrument, rankAttention, swingPoints, correlation } from '../opportunity-attention.js';

const T0 = 1_764_000_000; // seconds, aligned to a minute
const asOfMs = (T0 + 120 * 60) * 1000;

function rng(seed) {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 2 ** 32 - 0.5; };
}

// Deterministic closed 1-minute bars from a list of per-bar log returns.
function barsFrom(returns, { price = 100, start = T0, quality = 'PROVISIONAL_CONTIGUOUS_IDS', wick = 0.0002 } = {}) {
  let close = price;
  return returns.map((r, index) => {
    const open = close;
    close = open * Math.exp(r);
    const up = close >= open; // the closing side carries the longer wick, so fractal extremes are strict
    return { start_ts: start + index * 60, interval_seconds: 60, open, close,
      high: up ? close * (1 + 2 * wick) : open * (1 + wick), low: up ? open * (1 - wick) : close * (1 - 2 * wick),
      volume: 1, quality, revision: 1 };
  });
}

function series(n, sigma, drift, seed, tail = []) {
  const noise = rng(seed);
  return [...Array.from({ length: n - tail.length }, () => drift + sigma * noise() * 3.4), ...tail];
}

const quiet = (seed, price = 100) => ({ instrument: `Q${seed}`, basis: 'TRADE_LAST', bars: barsFrom(series(120, 0.001, 0, seed), { price }) });

test('the frozen model discloses factors, normalizers, missingness and non-probability semantics', () => {
  assert.equal(ATTENTION_MODEL.version, 'sentinel-attention/1');
  assert.ok(Object.isFrozen(ATTENTION_MODEL) && Object.isFrozen(ATTENTION_MODEL.weights));
  assert.equal(Object.values(ATTENTION_MODEL.weights).reduce((a, b) => a + b, 0).toFixed(10), '1.0000000000');
  assert.deepEqual(Object.keys(ATTENTION_MODEL.normalizers).sort(), Object.keys(ATTENTION_MODEL.weights).sort());
  assert.equal(ATTENTION_MODEL.semantics, 'ATTENTION_PRIORITY_NOT_PROBABILITY');
});

test('cross-asset comparison is volatility-normalized rather than rewarding the larger raw percentage', () => {
  // Calm asset: +1.2% over 30 bars with 0.05% bar noise. Volatile asset: +3% over 30 bars with 1% bar noise.
  const calm = { instrument: 'CALM', bars: barsFrom(series(120, 0.0005, 0, 7, Array(30).fill(0.012 / 30)), { price: 50_000 }) };
  const wild = { instrument: 'WILD', bars: barsFrom(series(120, 0.01, 0, 9, Array(30).fill(0.03 / 30)), { price: 2 }) };
  const board = rankAttention([wild, calm], asOfMs);
  const [first, second] = board.ranked;
  assert.equal(first.instrument, 'CALM');
  assert.ok(second.features.movePct > first.features.movePct, 'the lower-ranked asset had the larger raw move');
  assert.ok(Math.abs(first.features.zLong) > Math.abs(second.features.zLong));
  assert.equal(board.semantics, 'ATTENTION_PRIORITY_NOT_PROBABILITY');
});

test('assessment is causal: bars closing after the cutoff never change the result', () => {
  const returns = series(150, 0.001, 0.0004, 11);
  const all = barsFrom(returns);
  const prefix = all.filter(bar => (bar.start_ts + 60) * 1000 <= asOfMs);
  assert.ok(prefix.length < all.length);
  const withFuture = assessInstrument({ instrument: 'X', bars: all }, asOfMs);
  const truncated = assessInstrument({ instrument: 'X', bars: prefix }, asOfMs);
  assert.deepEqual(withFuture, truncated);
  // A still-developing bar (closes after asOf) is excluded too.
  const developing = { ...all[120], start_ts: T0 + 119 * 60 + 30 };
  assert.deepEqual(assessInstrument({ instrument: 'X', bars: [...prefix, developing] }, asOfMs), truncated);
});

test('stale, gapped, rights-denied or source-stale instruments are ineligible and never ranked', () => {
  const fresh = quiet(1);
  const stale = { instrument: 'STALE', bars: barsFrom(series(100, 0.001, 0, 2)) }; // ends 20 bars before asOf
  const gapped = { instrument: 'GAP', bars: barsFrom(series(120, 0.001, 0, 3)).filter((_, i) => i % 5 !== 0) };
  const idGap = { instrument: 'IDGAP', bars: barsFrom(series(120, 0.001, 0, 4), { quality: 'PROVISIONAL_ID_GAP' }) };
  const unhealthy = { ...quiet(5), instrument: 'SRC', sourceStale: true };
  const denied = { ...quiet(6), instrument: 'DENY', rightsAllowed: false };
  const empty = { instrument: 'EMPTY', bars: [] };
  const board = rankAttention([fresh, stale, gapped, idGap, unhealthy, denied, empty], asOfMs);
  assert.deepEqual(board.ranked.map(item => item.instrument), ['Q1']);
  const reasons = Object.fromEntries(board.ineligible.map(item => [item.instrument, item.reasons]));
  assert.ok(reasons.STALE.includes('STALE_BARS'));
  assert.ok(reasons.GAP.includes('INSUFFICIENT_COVERAGE'));
  assert.ok(reasons.IDGAP.includes('INSUFFICIENT_COVERAGE'));
  assert.ok(reasons.SRC.includes('SOURCE_STALE'));
  assert.ok(reasons.DENY.includes('RIGHTS_NOT_ALLOWED'));
  assert.ok(reasons.EMPTY.includes('NO_CLOSED_BARS'));
  assert.ok(board.ineligible.every(item => item.score === undefined || item.score === null));
  assert.equal(board.coverage.requested, 7);
  assert.equal(board.coverage.eligible, 1);
});

test('a quiet market produces an explicit no-qualified-opportunities result', () => {
  const board = rankAttention([quiet(21), quiet(22), quiet(23)], asOfMs);
  assert.equal(board.qualified, 0);
  assert.match(board.message, /No qualified opportunities/);
  assert.deepEqual(board.urgentCandidates, []);
  assert.ok(board.ranked.every(item => item.tier === 'OBSERVE' && item.phase === 'QUIET'));
});

test('swing lows are tentative until the confirming bars have closed', () => {
  const descending = barsFrom([...Array(10).fill(-0.002), 0.003]);
  const early = swingPoints(descending, 2);
  assert.equal(early.tentative.low.state, 'TENTATIVE');
  assert.equal(early.tentative.low.confirmsAfterBars, 1);
  assert.equal(early.confirmed.low, null);
  const later = swingPoints(barsFrom([...Array(10).fill(-0.002), 0.003, 0.003]), 2);
  assert.equal(later.confirmed.low.state, 'CONFIRMED');
  assert.equal(later.confirmed.low.at, early.tentative.low.at);
  assert.equal(later.tentative.low, null);
});

test('phases distinguish initial momentum, continuation, pullback and potential reversal', () => {
  const phaseOf = tail => assessInstrument({ instrument: 'P', bars: barsFrom(series(120, 0.0008, 0, 31, tail)) }, asOfMs).phase;
  assert.equal(phaseOf(Array(5).fill(0.004)), 'INITIAL_MOMENTUM');
  assert.equal(phaseOf(Array(30).fill(0.0012)), 'CONTINUATION');
  // Strong advance, a confirmed higher low, then a measured counter-move that holds above it.
  const advance = [...Array(20).fill(0.0025), -0.003, -0.003, 0.002, 0.002, 0.002];
  assert.equal(phaseOf([...advance, -0.0012, -0.0012, -0.001, -0.001, -0.001]), 'PULLBACK');
  // Same advance, then a decline through the confirmed swing low.
  const reversal = assessInstrument({ instrument: 'R', bars: barsFrom(series(120, 0.0008, 0, 31, [...advance, ...Array(5).fill(-0.004)])) }, asOfMs);
  assert.equal(reversal.phase, 'POTENTIAL_REVERSAL');
  assert.equal(reversal.direction, 'DOWN');
});

test('urgent candidates respect the budget and deduplicate correlated same-direction moves with preserved reasons', () => {
  const shared = series(120, 0.0008, 0, 41, Array(30).fill(0.0012));
  const btc = { instrument: 'BTC-USD', bars: barsFrom(shared, { price: 90_000 }), episodes: [{ id: 'e1', status: 'active', revision: 1, observed_at: new Date(asOfMs - 60_000).toISOString() }] };
  const eth = { instrument: 'ETH-USD', bars: barsFrom(shared.map(r => r * 1.05), { price: 3_000 }), episodes: [{ id: 'e2', status: 'active', revision: 1, observed_at: new Date(asOfMs - 60_000).toISOString() }] };
  const sol = { instrument: 'SOL-USD', bars: barsFrom(series(120, 0.0008, 0, 43, Array(30).fill(-0.0012)), { price: 150 }),
    episodes: [{ id: 'e3', status: 'active', revision: 1, observed_at: new Date(asOfMs - 60_000).toISOString() }] };
  const board = rankAttention([sol, eth, btc], asOfMs);
  assert.equal(correlation([1, 2], [2, 1]), null, 'fewer than ten paired returns gives no correlation');
  const byId = Object.fromEntries(board.ranked.map(item => [item.instrument, item]));
  const leader = byId['BTC-USD'].urgentCandidate ? 'BTC-USD' : 'ETH-USD';
  const follower = leader === 'BTC-USD' ? 'ETH-USD' : 'BTC-USD';
  assert.equal(byId[leader].urgentCandidate, true);
  assert.equal(byId[follower].urgentCandidate, false);
  assert.match(byId[follower].suppressed[0], new RegExp(`^CORRELATED_WITH ${leader}`));
  assert.equal(byId['SOL-USD'].urgentCandidate, true, 'opposite-direction move is not a duplicate');
  assert.equal(board.urgentCandidates.length, 2);
  const tight = rankAttention([sol, eth, btc], asOfMs, { ...ATTENTION_MODEL, urgentBudget: 1 });
  assert.ok(tight.ranked.some(item => item.suppressed.includes('URGENT_BUDGET_EXHAUSTED')));
});

test('catalysts, episodes and broker feasibility are disclosed; missing inputs score zero and are listed', () => {
  const bars = barsFrom(series(120, 0.0008, 0, 51, Array(30).fill(0.001)));
  const plain = assessInstrument({ instrument: 'A', bars }, asOfMs);
  assert.ok(plain.missing.includes('broker feasibility'));
  assert.ok(plain.missing.some(item => item.startsWith('catalyst')));
  assert.equal(plain.factors.catalyst, 0);
  const rich = assessInstrument({ instrument: 'A', bars,
    catalysts: [{ id: 'c1', at: new Date(asOfMs - 600_000).toISOString(), title: 'FOMC statement' },
      { id: 'future', at: new Date(asOfMs + 60_000).toISOString(), title: 'not yet known' }],
    episodes: [{ id: 'e', status: 'active', revision: 2, observed_at: new Date(asOfMs - 120_000).toISOString() },
      { id: 'late', status: 'active', revision: 1, recorded_at: new Date(asOfMs + 1).toISOString(), observed_at: new Date(asOfMs).toISOString() }],
    brokerQuote: { bid: 99.9, ask: 100.1, stale: false } }, asOfMs);
  assert.deepEqual(rich.catalysts.map(item => item.id), ['c1']);
  assert.equal(rich.episode.id, 'e');
  assert.equal(rich.feasibility.status, 'QUOTED');
  assert.equal(rich.feasibility.spreadPct, 0.001998);
  assert.ok(rich.score > plain.score);
  assert.equal(assessInstrument({ instrument: 'A', bars, brokerQuote: { bid: 1, ask: 1.1, stale: true } }, asOfMs).feasibility.status, 'STALE_QUOTE');
});

test('ranking is deterministic with a stable instrument tie-break', () => {
  const bars = barsFrom(series(120, 0.001, 0, 61));
  const a = rankAttention([{ instrument: 'B', bars }, { instrument: 'A', bars }], asOfMs);
  const b = rankAttention([{ instrument: 'A', bars }, { instrument: 'B', bars }], asOfMs);
  assert.deepEqual(a, b);
  assert.deepEqual(a.ranked.map(item => item.instrument), ['A', 'B']);
});
