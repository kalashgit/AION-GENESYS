import test from 'node:test';
import assert from 'node:assert/strict';
import { pretradeGate } from '../pretrade-gate.js';

const rules = { netTargetPct: 5, leverage: 2, costsPct: 0.5, maxSpreadShare: 0.2, minRR: 2, releaseWindowMin: 30, maxLossStreak: 3, minRvol: 1.5, maxRelated: 1, earningsDays: 3 };
const ctx = { plan: { entry: 100, stop: 98, target: 106 }, spread: { bps: 10, source: 'Coinbase' }, market: { state: 'LIVE' },
  nextRelease: { title: 'CPI', inMinutes: 120 }, tilt: { consecutiveLosses: 1 }, positions: [], symbol: 'BTC', rvol: 2,
  quote: { bid: 99.95, ask: 100.05, source: 'Coinbase' }, journalOpen: [], coMovement: [], assetClass: 'crypto' };
const state = (g, id) => g.rows.find(r => r.id === id).state;

test('a complete plan inside every rule passes all checks it can know; overnight stays unknown', () => {
  const g = pretradeGate(ctx, rules);
  for (const id of ['plan', 'hurdle', 'spread', 'session', 'volume', 'events', 'streak', 'overlap', 'stopside', 'related', 'gap']) assert.equal(state(g, id), 'PASS', id);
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
  assert.equal(state(pretradeGate({ ...ctx, positions: null, journalOpen: null }, rules), 'overlap'), 'UNKNOWN');
  assert.match(pretradeGate(ctx, rules).note, /not advice/);
});

test('relative volume row: your floor, unknown without RVOL or a floor', () => {
  const g = (rvol, minRvol) => pretradeGate({ ...ctx, rvol }, { ...rules, minRvol }).rows.find(r => r.id === 'volume').state;
  assert.equal(g(2.4, 1.5), 'PASS'); assert.equal(g(0.8, 1.5), 'FAIL'); assert.equal(g(null, 1.5), 'UNKNOWN'); assert.equal(g(2.4, ''), 'UNKNOWN');
});

// Guardian v2 rows (Critical Review of Original Guardian Concept), folded into the gate.
test('Guardian: the invalidation must sit outside the bid/ask; no quote is unknown', () => {
  const row = (c, id = 'stopside') => pretradeGate({ ...ctx, ...c }, rules).rows.find(r => r.id === id);
  assert.equal(row({ quote: { bid: 97.9, ask: 98.1, source: 'eToro' } }).state, 'FAIL', 'long stop 98 above the bid 97.9 triggers at once');
  assert.match(row({ quote: { bid: 97.9, ask: 98.1, source: 'eToro' } }).detail, /at or above the eToro bid 97\.9/);
  assert.equal(row({ plan: { entry: 100, stop: 102, target: 95 }, quote: { bid: 101.9, ask: 102.1 } }).state, 'FAIL', 'short stop at or below the ask');
  assert.equal(row({ plan: { entry: 100, stop: 102, target: 95 } }).state, 'PASS');
  assert.match(row({}).detail, /1\.95% beyond the Coinbase bid 99\.95 \(19\.5 spreads\)/);
  assert.equal(row({ quote: null }).state, 'UNKNOWN');
  assert.equal(row({ quote: { bid: 101, ask: 100 } }).state, 'UNKNOWN', 'a crossed quote is not a quote');
  assert.equal(row({ plan: {} }).state, 'UNKNOWN');
});

test('Guardian: related exposure counts same-direction open positions with measured |rho| >= 0.5', () => {
  const row = (c, r = rules) => pretradeGate({ ...ctx, ...c }, r).rows.find(x => x.id === 'related');
  const coMovement = [{ symbol: 'ETH', rho: 0.82 }, { symbol: 'SOL', rho: 0.74 }, { symbol: 'NVDA', rho: 0.12 }, { symbol: 'GLD', rho: -0.6 }];
  // Long BTC planned: ETH long moves with it; GLD short with negative rho also adds to the same direction; NVDA is unrelated.
  const both = row({ coMovement, journalOpen: [{ instrument: 'ETH', side: 'LONG' }], positions: [{ symbol: 'GLD', side: 'SELL' }, { symbol: 'NVDA', side: 'BUY' }] });
  assert.equal(both.state, 'FAIL'); assert.match(both.detail, /GLD short ρ -0\.60, ETH long ρ \+0\.82 vs your limit 1/);
  // An ETH short against a long BTC plan is a hedge, not the same direction.
  assert.equal(row({ coMovement, journalOpen: [{ instrument: 'ETH', side: 'SHORT' }] }).state, 'PASS');
  assert.equal(row({ coMovement, journalOpen: [{ instrument: 'ETH', side: 'LONG' }] }).state, 'PASS', 'one related is within a limit of 1');
  assert.equal(row({ coMovement, journalOpen: [{ instrument: 'ETH', side: 'LONG' }] }, { ...rules, maxRelated: 0 }).state, 'FAIL');
  const unmeasured = row({ coMovement, positions: [{ symbol: 'XOM', side: 'LONG' }] });
  assert.equal(unmeasured.state, 'UNKNOWN', 'no measured co-movement is not "unrelated"'); assert.match(unmeasured.detail, /no measured co-movement for XOM/);
  assert.equal(row({ positions: null, journalOpen: null }).state, 'UNKNOWN');
  assert.equal(row({}, { ...rules, maxRelated: '' }).state, 'UNKNOWN');
  // The same position on eToro and in the journal is counted once.
  const once = row({ coMovement, journalOpen: [{ instrument: 'ETH', side: 'LONG' }], positions: [{ symbol: 'ETH', side: 'BUY' }] });
  assert.equal(once.state, 'PASS'); assert.doesNotMatch(once.detail, /ETH.*ETH/);
});

test('Guardian: overlap also reads the journal when eToro is not connected', () => {
  const row = c => pretradeGate({ ...ctx, ...c }, rules).rows.find(x => x.id === 'overlap');
  const fromJournal = row({ positions: null, journalOpen: [{ instrument: 'BTC', side: 'LONG' }] });
  assert.equal(fromJournal.state, 'FAIL'); assert.match(fromJournal.detail, /1 open \(journal\)/);
  assert.match(row({ positions: null, journalOpen: [] }).detail, /eToro not connected, journal/);
});

test('Guardian: gap risk — crypto has no session gap; shares fail inside the earnings window and stay unknown without one', () => {
  const equity = { ...ctx, symbol: 'NVDA', assetClass: 'equity', equityClock: { closesInMin: 95, gapHours: 65.5 } };
  const row = (c, r = rules) => pretradeGate({ ...equity, ...c }, r).rows.find(x => x.id === 'gap');
  const upcoming = d => ({ state: 'UPCOMING', daysToEarliest: d, daysToLatest: d + 9, window: { earliestAt: '2027-02-20T00:00:00.000Z', latestAt: '2027-03-01T00:00:00.000Z' } });
  assert.equal(row({ earnings: upcoming(2) }).state, 'FAIL');
  const pass = row({ earnings: upcoming(30) });
  assert.equal(pass.state, 'PASS');
  assert.match(pass.detail, /close in 95 min, then 66 h shut \(weekend or holiday\); earnings estimated in 30–39 days \(estimate from SEC filings, not a calendar\)/);
  assert.equal(row({ earnings: { state: 'IN_WINDOW', daysToEarliest: -1, daysToLatest: 4, window: { latestAt: '2027-03-01T00:00:00.000Z' } } }).state, 'FAIL');
  assert.match(row({ earnings: { state: 'OVERDUE', daysToEarliest: -20, daysToLatest: -6 } }).detail, /passed 6 days ago with no filing/);
  assert.equal(row({ earnings: { state: 'NOT_KNOWN' } }).state, 'UNKNOWN');
  assert.equal(row({ earnings: upcoming(30) }, { ...rules, earningsDays: '' }).state, 'UNKNOWN');
  assert.match(row({ earnings: upcoming(30), equityClock: null }).detail, /market shut now/);
  assert.equal(pretradeGate({ ...ctx, assetClass: 'crypto' }, rules).rows.find(x => x.id === 'gap').state, 'PASS');
  assert.equal(pretradeGate({ ...ctx, assetClass: null }, rules).rows.find(x => x.id === 'gap').state, 'UNKNOWN');
});
