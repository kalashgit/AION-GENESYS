import test from 'node:test';
import assert from 'node:assert/strict';
import { positionSize } from '../position-size.js';
import { tiltState } from '../tilt-guard.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('position size follows from the founder inputs only: risk amount over stop distance', () => {
  const r = positionSize({ equity: '10000', riskPct: '1', entry: '100', stop: '98', target: '106' });
  assert.equal(r.status, 'OK');
  assert.equal(r.side, 'LONG');
  near(r.riskAmount, 100);
  near(r.stopDistance, 0.02);
  near(r.exposure, 5000, 1e-6);
  near(r.units, 50, 1e-9);
  near(r.exposureToEquity, 0.5);
  near(r.rr, 3);
  near(r.rewardAtTarget, 300, 1e-6);
  assert.deepEqual(r.cashAtLeverage.map(c => Math.round(c.cash)), [5000, 2500, 1000, 500]);
  near(r.grossReturnOnCash.find(g => g.leverage === 5).value, 0.3);
  const short = positionSize({ equity: 2000, riskPct: 2, entry: 50, stop: 52, target: 44 });
  assert.equal(short.side, 'SHORT');
  near(short.exposure, 1000, 1e-9);
  near(short.rr, 3);
  const big = positionSize({ equity: 1000, riskPct: 5, entry: 100, stop: 99.5 });
  assert.equal(big.cashAtLeverage[0].exceedsEquity, true, 'a tight stop implies more exposure than equity at X1');
});

test('nothing is filled or defaulted: incomplete and inconsistent inputs are reported, not guessed', () => {
  assert.deepEqual(positionSize({ entry: 100, stop: 98 }), { status: 'INCOMPLETE', missing: ['equity', 'riskPct'] });
  assert.equal(positionSize({ equity: 1000, riskPct: 1, entry: 100, stop: 100 }).status, 'INVALID');
  assert.equal(positionSize({ equity: 1000, riskPct: 0, entry: 100, stop: 99 }).status, 'INVALID');
  assert.equal(positionSize({ equity: 1000, riskPct: 150, entry: 100, stop: 99 }).status, 'INVALID');
  assert.match(positionSize({ equity: 1000, riskPct: 1, entry: 100, stop: 99, target: 95 }).reason, /above the entry/);
  assert.equal(positionSize({ equity: 1000, riskPct: 1, entry: 100, stop: 99, target: '' }).rr, undefined);
});

test('tilt guard: amber at 75% of a limit, red at the limit, today only, losses in a row from the latest close', () => {
  const now = Date.parse('2026-12-01T15:00:00Z');
  const trade = (id, openedAt, closedAt, pnl, extra = {}) => ({ tradeId: id, status: closedAt ? 'CLOSED' : 'OPEN', currency: 'USD', openedAt, closedAt, pnl,
    rNet: pnl === null ? null : pnl / 1000, costsComplete: true, ...extra });
  const trades = [
    trade('a', '2026-12-01T09:00:00Z', '2026-12-01T09:30:00Z', -60),
    trade('b', '2026-12-01T10:00:00Z', '2026-12-01T10:40:00Z', -20, { costsComplete: false }),
    trade('c', '2026-12-01T11:00:00Z', null, null),
    trade('d', '2026-11-30T11:00:00Z', '2026-11-30T12:00:00Z', -500),
    trade('e', '2026-12-01T08:00:00Z', '2026-12-01T08:10:00Z', 30, { currency: 'EUR' }),
  ];
  const s = tiltState(trades, { dailyLoss: 100, currency: 'USD', maxTrades: 4, maxConsecutiveLosses: 3 }, now, 'UTC');
  assert.equal(s.pnlToday, -80, 'yesterday\'s loss and the EUR trade are not in today\'s USD loss');
  assert.equal(s.checks.dailyLoss.level, 'amber', '80 of 100');
  assert.equal(s.tradesToday, 4);
  assert.equal(s.checks.trades.level, 'red', '4 of 4 trades');
  assert.equal(s.consecutiveLosses, 2, 'b and a; d is older but c is still open, e was a gain before them');
  assert.equal(s.level, 'red');
  assert.equal(s.costIncompleteToday, 1);
  assert.deepEqual(s.otherCurrenciesToday, ['EUR']);
  assert.equal(tiltState(trades, {}, now, 'UTC').level, 'NO_LIMITS_SET', 'no limits of your own, no verdict');
});
