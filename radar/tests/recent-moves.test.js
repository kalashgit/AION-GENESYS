import test from 'node:test';
import assert from 'node:assert/strict';
import { recentMoves } from '../opportunities.js';

const bar = (minute, close) => ({ start_ts: 1_800_000_000 + minute * 60, interval_seconds: 60, open: close, high: close, low: close, close });

test('the strip measures 15 and 60 minute changes only from the exact bars, and keeps gaps as gaps', () => {
  const bars = Array.from({ length: 61 }, (_, i) => bar(i, 100 + i));
  const moves = recentMoves(bars);
  assert.equal(moves.spark.length, 60, 'the last hour of closes');
  assert.deepEqual(moves.spark.at(-1), [bars.at(-1).start_ts, 160]);
  assert.equal(moves.change15m, 160 / 145 - 1);
  assert.equal(moves.change60m, 160 / 100 - 1);
  const gapped = bars.filter((_, i) => i !== 45 && i !== 0);
  const g = recentMoves(gapped);
  assert.equal(g.change15m, null, 'the bar 15 minutes back is missing: no estimate');
  assert.equal(g.change60m, null);
  assert.equal(g.spark.length, 59, 'minute 0 was already outside the last hour; only the missing minute 45 is absent');
  assert.deepEqual(recentMoves([]), { spark: [], change15m: null, change60m: null });
});

test('divergence compares the last hour with the same pair just before it and flags only separated intervals', async () => {
  const { crossAssetCorrelation } = await import('../opportunities.js');
  // Deterministic pseudo-random shocks; b follows a for 240 minutes, then moves against it for the last 60.
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
  const a = [], b = [], c = [];
  let pa = 100, pb = 50, pc = 20;
  for (let i = 0; i <= 300; i += 1) {
    const shock = rand() * 0.004, noise = rand() * 0.001;
    pa *= Math.exp(shock); pb *= Math.exp((i > 240 ? -shock : shock) + noise); pc *= Math.exp(shock + rand() * 0.001);
    a.push(bar(i, pa)); b.push(bar(i, pb)); c.push(bar(i, pc));
  }
  const result = crossAssetCorrelation({ A: a, B: b, C: c }, { window: 60, minimum: 30 });
  const ab = result.pairs.find(p => p.a === 'A' && p.b === 'B'), ac = result.pairs.find(p => p.a === 'A' && p.b === 'C');
  assert.ok(ab.rho < -0.5, `now moving against each other (${ab.rho})`);
  assert.ok(ab.baseline.rho > 0.5, `before: together (${ab.baseline.rho})`);
  assert.equal(ab.baseline.status, 'DIVERGING');
  assert.equal(ab.baseline.samples, 240);
  assert.equal(ac.baseline.status, 'IN_LINE', 'a steady relationship is not flagged');
  const short = crossAssetCorrelation({ A: a.slice(-80), B: b.slice(-80) }, { window: 60, minimum: 30 });
  assert.equal(short.pairs[0].baseline.status, 'BASELINE_UNAVAILABLE', 'fewer than 60 earlier returns: no baseline, no flag');
});

test('stop clusters use only days whose start is loaded, say "so far" for today, and add the nearest round numbers', async () => {
  const { stopClusters } = await import('../market-intelligence.js');
  const day0 = Date.UTC(2026, 10, 28) / 1000; // 28 Nov 00:00 UTC
  const bars = [];
  // 15-minute bars from 28 Nov 12:00 (partial day) through 30 Nov 06:00.
  for (let t = day0 + 12 * 3600; t <= day0 + 2 * 86_400 + 6 * 3600; t += 900) {
    const d = Math.floor((t - day0) / 86_400);
    const base = [46_100, 46_900, 47_300][d];
    bars.push({ start_ts: t, interval_seconds: 900, open: base, close: base, high: base + 50 + (t % 7), low: base - 60 });
  }
  const out = stopClusters(bars);
  const kinds = Object.fromEntries(out.levels.filter(l => l.kind !== 'ROUND_NUMBER').map(l => [l.kind, l.price]));
  assert.equal(out.daysLoaded, 3);
  assert.equal(kinds.PRIOR_DAY_LOW, 46_840, '29 Nov is fully inside the window');
  assert.ok(kinds.PRIOR_DAY_HIGH >= 46_950 && kinds.PRIOR_DAY_HIGH < 46_957);
  assert.equal(kinds.DAY_LOW, 47_240);
  assert.equal(out.levels.find(l => l.kind === 'DAY_HIGH').label, 'Day high so far');
  assert.deepEqual(out.levels.filter(l => l.kind === 'ROUND_NUMBER').map(l => l.price), [47_000, 48_000]);
  const twoDays = stopClusters(bars.filter(b => b.start_ts >= day0 + 86_400 + 6 * 3600));
  assert.equal(twoDays.levels.some(l => l.kind === 'PRIOR_DAY_HIGH'), false, 'the prior day starts before the loaded bars: a partial high is not shown');
  assert.equal(twoDays.levels.some(l => l.kind === 'DAY_HIGH'), true);
  assert.match(out.note, /Not observed orders/);
  assert.deepEqual(stopClusters([]).levels, []);
  const small = stopClusters([{ start_ts: day0, interval_seconds: 60, open: 0.5, high: 0.52, low: 0.49, close: 0.505 }]);
  assert.deepEqual(small.levels.map(l => l.price), [0.5, 0.51]);
});
