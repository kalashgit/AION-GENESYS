import test from 'node:test';
import assert from 'node:assert/strict';
import { pretradeGate } from '../pretrade-gate.js';

const rules = { netTargetPct: 5, leverage: 2, costsPct: 0.5, maxSpreadShare: 0.2, minRR: 2, releaseWindowMin: 30, maxLossStreak: 3, minRvol: 1.5 };
const ctx = { plan: { entry: 100, stop: 98, target: 106 }, spread: { bps: 10, source: 'Coinbase' }, market: { state: 'LIVE' },
  nextRelease: { title: 'CPI', inMinutes: 120 }, tilt: { consecutiveLosses: 1 }, positions: [], symbol: 'BTC', rvol: 2 };
const state = (g, id) => g.rows.find(r => r.id === id).state;

test('a complete plan inside every rule passes all checks it can know; overnight stays unknown', () => {
  const g = pretradeGate(ctx, rules);
  for (const id of ['plan', 'hurdle', 'spread', 'session', 'volume', 'events', 'streak', 'overlap']) assert.equal(state(g, id), 'PASS', id);
  assert.equal(state(g, 'overnight'), 'UNKNOWN');
  assert.equal(g.summary, '1 open');
  assert.match(g.rows.find(r => r.id === 'hurdle').detail, /6\.00% − costs 0\.5% at X2 = 11\.00% net/);
});

test('each rule fails on its own evidence', () => {
  assert.equal(state(pretradeGate({ ...ctx, plan: { entry: 100, stop: 98, target: 103 } }, rules), 'plan'), 'FAIL', 'R:R 1.5 below 2');
  assert.equal(state(pretradeGate({ ...ctx, plan: { entry: 100, stop: 98, target: 102 } }, { ...rules, leverage: 1, minRR: 1 }), 'hurdle'), 'FAIL', '2% - 0.5% = 1.5% < 5%');
  assert.equal(state(pretradeGate({ ...ctx, spread: { bps: 60 } }, rules), 'spread'), 'FAIL', '0.6% of a 2% stop is 30%');
  assert.equal(state(pretradeGate({ ...ctx, market: { state: 'STALE' } }, rules), 'session'), 'FAIL');
  assert.equal(state(pretradeGate({ ...ctx, nextRelease: { title: 'CPI', inMinutes: 12 } }, rules), 'events'), 'FAIL');
  assert.equal(state(pretradeGate({ ...ctx, eventRisk: { state: 'RELEASE_JUST_PUBLISHED', title: 'CPI', minutes: 3 } }, rules), 'events'), 'FAIL');
  assert.equal(state(pretradeGate({ ...ctx, tilt: { consecutiveLosses: 3 } }, rules), 'streak'), 'FAIL');
  assert.equal(state(pretradeGate({ ...ctx, positions: [{ symbol: 'btc', side: 'LONG' }] }, rules), 'overlap'), 'FAIL');
  assert.equal(state(pretradeGate({ ...ctx, plan: { entry: 100, stop: 102, target: 105 } }, rules), 'plan'), 'FAIL', 'target on the wrong side of a short');
  assert.match(pretradeGate({ ...ctx, spread: { bps: 60 } }, rules).summary, /^1 check failed$/);
});

test('missing thresholds or inputs are unknown, never a pass', () => {
  const g = pretradeGate({ plan: {} }, {});
  assert.equal(g.pass, 0);
  assert.equal(state(g, 'plan'), 'FAIL');
  for (const id of ['hurdle', 'spread', 'session', 'events', 'streak', 'overlap', 'overnight']) assert.equal(state(g, id), 'UNKNOWN', id);
  assert.equal(state(pretradeGate(ctx, { ...rules, minRR: '' }), 'plan'), 'UNKNOWN');
  assert.equal(state(pretradeGate({ ...ctx, market: { state: 'SIMULATED' } }, rules), 'session'), 'UNKNOWN', 'synthetic is never live');
  assert.equal(state(pretradeGate({ ...ctx, positions: null }, rules), 'overlap'), 'UNKNOWN');
  assert.match(pretradeGate(ctx, rules).note, /not advice/);
});

test('relative volume row: your floor, unknown without RVOL or a floor', () => {
  const g = (rvol, minRvol) => pretradeGate({ ...ctx, rvol }, { ...rules, minRvol }).rows.find(r => r.id === 'volume').state;
  assert.equal(g(2.4, 1.5), 'PASS'); assert.equal(g(0.8, 1.5), 'FAIL'); assert.equal(g(null, 1.5), 'UNKNOWN'); assert.equal(g(2.4, ''), 'UNKNOWN');
});
