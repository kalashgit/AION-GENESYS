// T13 QuantConnect LEAN and T17 NautilusTrader: architectural and accounting invariants Genesis adopts,
// traced to exact upstream source (reference only; neither project is imported or redistributed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { solveNetHurdle, parseDecimal, formatDecimal, _exact } from '../net-hurdle.js';
import { normalizeCoinbaseTrade } from '../sentinel-live.js';
import { HOST_CLOCK_TOLERANCE_MS } from '../clock-tolerance.js';

const LEAN = { commit: 'adac927f6c94a85b828dff79657bdfe5160c4ad3', fill: 'Common/Orders/Fills/FillModel.cs#L1199 (sha256 b610740c…)', fee: 'Common/Orders/Fees/FeeModel.cs#L33-L37 (sha256 fd271a86…)' };
const NAUTILUS = { commit: '6702552d2e0653ced9581b0d86701594b165cbc0', trade: 'crates/model/src/data/trade.rs#L55-L58 (sha256 9d468677…)' };
const { cmp, div, sub, rat } = _exact;

test(`LEAN ${LEAN.fill}: buys fill at the ask and sells at the bid, so the spread is paid exactly once`, () => {
  const result = solveNetHurdle({ capital: '1000', entryAsk: '101', exitBid: '99', entryFeeRate: '0', exitFeeRate: '0', targetNet: '0' });
  // With zero fees an immediate round trip loses exactly bid/ask - 1, the spread paid once at the executable sides.
  const expected = sub(div(parseDecimal('99'), parseDecimal('101')), rat(1n));
  assert.equal(result.immediateExitNet, formatDecimal(expected, 8, 'floor'));
  assert.equal(result.breakEvenExitBid, '101', 'break-even exit bid equals the entry ask when no fees apply');
});

test(`LEAN ${LEAN.fee}: fees are a separate cash amount and never alter the executable prices`, () => {
  const withoutFees = solveNetHurdle({ capital: '1000', entryAsk: '100', exitBid: '100', entryFeeRate: '0', exitFeeRate: '0' });
  const withFees = solveNetHurdle({ capital: '1000', entryAsk: '100', exitBid: '100', entryFeeRate: '0.01', exitFeeRate: '0.01' });
  assert.equal(withoutFees.entryFees, '0');
  assert.ok(Number(withFees.entryFees) > 0, 'the fee is reported on its own line');
  assert.equal(withFees.roundTripSpread, withoutFees.roundTripSpread, 'fees do not change the quoted spread');
  assert.ok(cmp(parseDecimal(withFees.requiredExitBid), parseDecimal(withoutFees.requiredExitBid)) > 0, 'fees raise the hurdle instead of the fill price');
});

test(`NautilusTrader ${NAUTILUS.trade}: provider event time and local receipt time stay separate`, () => {
  const event = Date.parse('2026-11-24T12:00:00.000Z');
  const trade = normalizeCoinbaseTrade({ trade_id: 7, time: '2026-11-24T12:00:00.000123Z', price: '100.00', size: '0.1', sequence: 9, product_id: 'BTC-USD' },
    'BTC-USD', event + 250, 'WS_MATCHES');
  assert.equal(trade.eventMs, event, 'event time comes from the provider');
  assert.equal(trade.receivedMs, event + 250, 'receipt time comes from the local clock');
  const ahead = normalizeCoinbaseTrade({ trade_id: 8, time: '2026-11-24T12:00:01.000Z', price: '100.00', size: '0.1', sequence: 10, product_id: 'BTC-USD' },
    'BTC-USD', event, 'WS_MATCHES');
  assert.deepEqual([ahead.eventMs, ahead.receivedMs], [event + 1000, event], 'within the host-clock tolerance both times are kept as observed, never clamped');
  const beyond = new Date(event + HOST_CLOCK_TOLERANCE_MS + 1000).toISOString();
  assert.equal(normalizeCoinbaseTrade({ trade_id: 9, time: beyond, price: '100.00', size: '0.1', sequence: 11, product_id: 'BTC-USD' },
    'BTC-USD', event, 'WS_MATCHES'), null, 'an event stamped beyond the tolerance after its receipt is rejected rather than backdated');
});

test('reference citations name exact upstream commits', () => {
  for (const commit of [LEAN.commit, NAUTILUS.commit]) assert.match(commit, /^[a-f0-9]{40}$/);
});
