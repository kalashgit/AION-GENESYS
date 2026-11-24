import test from 'node:test';
import assert from 'node:assert/strict';
import { solveNetHurdle, parseDecimal, formatDecimal, _exact } from '../net-hurdle.js';

const { rat, cmp, sub, mul, div, add } = _exact;
const base = { capital: '1000', entryAsk: '100', exitBid: '99.9', entryFeeRate: '0.01', exitFeeRate: '0.01' };

// Independent recomputation of R_net with exact rationals, written from the U04 definition only.
function netAllIn({ capital, entryAsk, entryFeeRate, exitFeeRate, entryFeeFixed = '0', exitFeeFixed = '0', otherCosts = '0' }, exit) {
  const A = parseDecimal(capital), a = parseDecimal(entryAsk), fe = parseDecimal(entryFeeRate), fx = parseDecimal(exitFeeRate);
  const q = div(sub(A, parseDecimal(entryFeeFixed)), mul(a, add(rat(1n), fe)));
  const notionalPlusFees = add(add(mul(q, a), mul(mul(q, a), fe)), parseDecimal(entryFeeFixed));
  assert.equal(cmp(notionalPlusFees, A), 0, 'all-in budget must equal notional plus entry fees exactly');
  const E = sub(sub(mul(mul(q, exit), sub(rat(1n), fx)), parseDecimal(exitFeeFixed)), parseDecimal(otherCosts));
  return div(sub(E, A), A);
}

test('all-in budget hurdle matches the closed form and reconciles exactly at the solved and tick-rounded exit', () => {
  const result = solveNetHurdle({ ...base, priceTick: '0.01' });
  assert.equal(result.status, 'SOLVED');
  // b* = A(1+r)(1+fe) ask / ((A)(1-fx)) = 1050 * 1.01 * 100 / (1000 * 0.99) = 107.1212...
  assert.equal(result.requiredExitBid, '107.12121213');
  assert.equal(result.requiredExitBidAtTick, '107.13');
  assert.equal(result.roundTripSpread, '0.001');
  const solved = netAllIn(base, parseDecimal('107.121212121212121213'));
  assert.ok(cmp(solved, rat(5n, 100n)) >= 0);
  assert.ok(cmp(netAllIn(base, parseDecimal('107.13')), rat(5n, 100n)) >= 0, 'tick-rounded exit meets the target');
  assert.ok(cmp(netAllIn(base, parseDecimal('107.12')), rat(5n, 100n)) < 0, 'one tick lower misses the target');
  // Immediate round trip loses both fees and the spread exactly once.
  assert.equal(result.immediateExitNet, formatDecimal(netAllIn(base, parseDecimal('99.9')), 8, 'floor'));
  assert.ok(Number(result.immediateExitNet) < -0.02 && Number(result.immediateExitNet) > -0.0216);
});

test('pre-fee notional convention is labeled separately and charges the entry fee once', () => {
  const allIn = solveNetHurdle(base);
  const notional = solveNetHurdle({ ...base, convention: 'PRE_FEE_NOTIONAL', entryFeeFixed: '1', exitFeeFixed: '1', otherCosts: '2.5' });
  assert.equal(notional.convention, 'PRE_FEE_NOTIONAL');
  assert.match(notional.definition, /pre-fee entry notional/);
  // q = 10 units; b* = (1050 + 10 + 1 + 1 + 2.5) / (10 * 0.99)
  const expected = div(parseDecimal('1064.5'), parseDecimal('9.9'));
  assert.equal(notional.requiredExitBid, formatDecimal(expected, 8, 'ceil'));
  assert.equal(notional.entryFees, '11');
  assert.notEqual(allIn.requiredExitBid, notional.requiredExitBid);
});

test('zero fees reduce the hurdle to the target over the ask and preserve exact zero components', () => {
  const result = solveNetHurdle({ ...base, entryFeeRate: '0', exitFeeRate: '0', exitBid: '100' });
  assert.equal(result.requiredExitBid, '105');
  assert.equal(result.breakEvenExitBid, '100');
  assert.equal(result.entryFees, '0');
  assert.equal(result.immediateExitNet, '0');
});

test('unknown prices, fees or cost components abstain rather than defaulting to zero', () => {
  for (const key of ['capital', 'entryAsk', 'exitBid', 'entryFeeRate', 'exitFeeRate']) {
    const input = { ...base, [key]: null };
    const result = solveNetHurdle(input);
    assert.equal(result.status, 'ABSTAIN');
    assert.deepEqual(result.missing, [key]);
    assert.equal(result.requiredExitBid, undefined);
  }
  const financing = solveNetHurdle({ ...base, unknownCosts: ['overnight financing'] });
  assert.equal(financing.status, 'ABSTAIN');
  assert.equal(financing.reason, 'COST_COMPONENT_UNKNOWN');
});

test('crossed quotes, impossible fees and uncovered fixed fees are rejected as invalid input', () => {
  assert.equal(solveNetHurdle({ ...base, entryAsk: '99', exitBid: '100' }).reason, 'INVALID_INPUT');
  assert.equal(solveNetHurdle({ ...base, exitFeeRate: '1' }).reason, 'INVALID_INPUT');
  assert.equal(solveNetHurdle({ ...base, entryFeeFixed: '1000' }).reason, 'INVALID_INPUT');
  assert.equal(solveNetHurdle({ ...base, capital: '0' }).reason, 'INVALID_INPUT');
  assert.throws(() => solveNetHurdle({ ...base, capital: '1e3' }), TypeError);
  assert.throws(() => solveNetHurdle({ ...base, convention: 'GROSS' }), TypeError);
});

test('invalidation downside is reported as an estimate, never a guaranteed fill', () => {
  const result = solveNetHurdle({ ...base, invalidationBid: '95' });
  assert.equal(result.invalidation.netAtInvalidation, formatDecimal(netAllIn(base, parseDecimal('95')), 8, 'floor'));
  assert.match(result.invalidation.note, /larger/);
  assert.match(result.fillPolicy, /not a guaranteed fill/);
});

test('directed decimal formatting rounds required prices up and returns down', () => {
  assert.equal(formatDecimal(rat(1n, 3n), 4, 'ceil'), '0.3334');
  assert.equal(formatDecimal(rat(1n, 3n), 4, 'floor'), '0.3333');
  assert.equal(formatDecimal(rat(-1n, 3n), 4, 'floor'), '-0.3334');
  assert.equal(formatDecimal(rat(-1n, 3n), 4, 'ceil'), '-0.3333');
  assert.equal(formatDecimal(rat(5n, 1n), 4, 'ceil'), '5');
});
