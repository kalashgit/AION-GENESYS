import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLiquidityField } from '../oracle-lattice.js';

// Synthetic fixtures only. No provider requests, model inference or trading.
const priorAt = 100000, currentAt = 130000, asOfMs = 130100;
const book = (at, bid = '10', ask = '10', bp = '99.99', ap = '100.01') => ({
  eventAtMs: at, receivedAtMs: at, integrity: 'RECONCILED_BY_ADAPTER',
  bids: [[bp, bid]], asks: [[ap, ask]]
});
const venue = (name, bid = '10', ask = '10') => ({
  venue: name, instrument: 'BTC-USD', quoteCurrency: 'USD',
  marketType: 'SPOT_L2', observationRights: 'ALLOW_VERIFIED',
  retentionRights: 'ALLOW_VERIFIED', prior: book(priorAt),
  current: book(currentAt, bid, ask)
});
const input = (a = venue('A'), b = venue('B')) => ({
  asOfMs, instrument: 'BTC-USD', venues: [a, b]
});
test('no shift is not called a price signal', () => {
  const r = analyzeLiquidityField(input());
  assert.equal(r.status, 'OBSERVATION_ONLY');
  assert.equal(r.classification, 'NO_VERIFIED_SHIFT');
  assert.equal(r.tradingIntent, 'NONE');
  assert.equal(r.genesisEligible, false);
  assert.equal(r.projections, null);
});
test('two venues losing near-side bid depth is withdrawal, not a buy/sell forecast', () => {
  const r = analyzeLiquidityField(input(venue('A', '3'), venue('B', '4')));
  assert.equal(r.classification, 'SYNCHRONIZED_WITHDRAWAL');
  assert.equal(r.primarySide, 'BID');
  assert.equal(r.findings.find(s => s.side === 'BID').withdrawingVenues.length, 2);
});
test('balanced venue-to-venue shift is an offsetting depth change, not global evaporation', () => {
  const r = analyzeLiquidityField(input(venue('A', '3'), venue('B', '17')));
  assert.equal(r.classification, 'OFFSETTING_CROSS_VENUE_CHANGE');
  assert.equal(r.primarySide, 'BID');
  assert.equal(r.findings.find(s => s.side === 'BID').totalDepthNowUsd > 0, true);
});
test('one venue losing depth alone is not global withdrawal', () => {
  assert.equal(analyzeLiquidityField(input(venue('A', '3'), venue('B'))).classification, 'NO_VERIFIED_SHIFT');
});
test('refuse rights ambiguity', () => {
  const a = venue('A'); a.observationRights = 'FOUNDER_ASSERTED';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'RIGHTS_NOT_VERIFIED');
});
test('refuse unreconciled book', () => {
  const a = venue('A'); a.current.integrity = 'UNKNOWN';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'UNVERIFIED_BOOK_INTEGRITY');
});
test('refuse stale books rather than fabricate real-time state', () => {
  const a = venue('A'); a.current.eventAtMs = 120000; a.current.receivedAtMs = 120000;
  assert.equal(analyzeLiquidityField(input(a)).reason, 'STALE_OR_DELAYED_BOOK');
});
test('refuse crossed books', () => {
  const a = venue('A'); a.current.asks[0][0] = '99.00';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'CROSSED_OR_LOCKED_BOOK');
});
test('refuse unauthorised mixed quote bases', () => {
  const a = venue('A'); a.quoteCurrency = 'USDT';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'MIXED_MARKET_BASIS');
});
test('refuse price movement masquerading as liquidity withdrawal', () => {
  const a = venue('A'); a.current.bids[0][0] = '100.99'; a.current.asks[0][0] = '101.01';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'PRICE_CHANGE_CONFOUNDS_DEPTH');
});
test('refuse cross-venue clock skew', () => {
  const b = venue('B'); b.current.eventAtMs = 128900; b.current.receivedAtMs = 128900;
  assert.equal(analyzeLiquidityField(input(venue('A'), b)).reason, 'CROSS_VENUE_CLOCK_SKEW');
});
test('refuse future receipt and duplicate venues', () => {
  assert.equal(analyzeLiquidityField({ ...input(), asOfMs: 129999 }).reason, 'LOOKAHEAD_RECEIPT');
  assert.equal(analyzeLiquidityField(input(venue('A'), venue('A'))).reason, 'DUPLICATE_VENUE');
});
test('refuse invalid decimal and null/zero reference liquidity', () => {
  const a = venue('A'); a.current.bids[0][1] = 'NaN';
  assert.equal(analyzeLiquidityField(input(a)).reason, 'INVALID_SIZE');
  const b = venue('B'); b.prior.bids[0][1] = '0';
  assert.equal(analyzeLiquidityField(input(venue('A'), b)).reason, 'NONPOSITIVE_LEVEL');
});
test('repeated read-only evaluation is deterministic', () => {
  const payload = input(venue('A', '3'), venue('B', '4'));
  assert.deepEqual(analyzeLiquidityField(payload), analyzeLiquidityField(structuredClone(payload)));
});
