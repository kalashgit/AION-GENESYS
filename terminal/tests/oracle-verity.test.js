import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateSpotCostWindow, scanSpotCostWindows} from '../oracle-verity.js';

const nowMs = 1795435200000;
const make = (instrument='BTC-USD') => ({
  nowMs,
  observation: {
    instrument, assetClass:'CRYPTO', provider:'COINBASE_EXCHANGE',
    venue:'COINBASE', priceBasis:'TRADE_LAST',
    sourceRights:'REVIEWED_SCANNING_ALLOWED', sourceQuality:'RECONCILED',
    sourceAtMs:nowMs-4000, firstObservedAtMs:nowMs-3900,
    receivedAtMs:nowMs-3800, receiptId:'SYNTHETIC_OBS_001',
    observedMoveBps:1100,
  },
  brokerQuote: {
    instrument, broker:'BROKER_TEST', quoteCurrency:'USD',
    quoteBasis:'EXECUTABLE_BID_ASK', accountQuoteStatus:'ACCOUNT_VERIFIED',
    sourceAtMs:nowMs-1000, receivedAtMs:nowMs-900,
    bid:'100.00000000', ask:'100.00000000', tradable:true,
    receiptId:'SYNTHETIC_QUOTE_001',
  },
  feeProfile: {
    instrument, broker:'BROKER_TEST', currency:'USD',
    status:'ACCOUNT_VERIFIED', verifiedAtMs:nowMs-10000,
    buyFeeBps:100, sellFeeBps:100, buySlippageBps:0,
    sellSlippageBps:0, minNotionalUsd:'10', maxNotionalUsd:'1000',
  },
});

test('1% buy + 1% sell fee implies 203 bps ceiling, not 100 bps',()=>{
  const r=evaluateSpotCostWindow(make());
  assert.equal(r.status,'RESEARCH_ONLY_COST_MEASURED');
  assert.equal(r.roundTripBreakEvenBpsCeil,203);
  assert.equal(r.quoteSpreadBpsCeil,0);
  assert.equal(r.brokerOrdersAllowed,false);
  assert.equal(r.forwardReturnEstimate,'NOT_ESTIMATED');
});
test('a large historical move never becomes an investment signal',()=>{
  const input=make(); input.observation.observedMoveBps=10000;
  const r=evaluateSpotCostWindow(input);
  assert.equal(r.status,'RESEARCH_ONLY_COST_MEASURED');
  assert.equal(r.observedMoveIsTradableReturn,false);
});
test('spread adds to the all-in break-even barrier',()=>{
  const input=make(); input.brokerQuote.ask='100.00'; input.brokerQuote.bid='99.00';
  const r=evaluateSpotCostWindow(input);
  assert.ok(r.roundTripBreakEvenBpsCeil>300);
});
test('quote source time, not recent receipt alone, determines staleness',()=>{
  const input=make(); input.brokerQuote.sourceAtMs=nowMs-20000;
  input.brokerQuote.receivedAtMs=nowMs-1;
  assert.ok(evaluateSpotCostWindow(input).reasons.includes('STALE_BROKER_SOURCE_QUOTE'));
});
test('stale observation and backfilled records cannot pass',()=>{
  const input=make(); input.observation.sourceAtMs=nowMs-300000;
  input.observation.backfilled=true;
  const r=evaluateSpotCostWindow(input);
  assert.equal(r.status,'BLOCKED');
  assert.ok(r.reasons.includes('STALE_OBSERVATION_SOURCE_TIME'));
  assert.ok(r.reasons.includes('BACKFILLED_NOT_LIVE'));
});
test('cross-instrument or broker reference price is not an executable quote',()=>{
  const input=make(); input.brokerQuote.instrument='ETH-USD';
  input.brokerQuote.quoteBasis='TRADE_LAST';
  assert.ok(evaluateSpotCostWindow(input).reasons.includes('BROKER_QUOTE_IDENTITY_OR_BASIS_MISMATCH'));
});
test('missing broker quote or fee profile fails closed',()=>{
  const input=make(); input.brokerQuote=null; input.feeProfile=null;
  const r=evaluateSpotCostWindow(input);
  assert.equal(r.status,'BLOCKED');
  assert.ok(r.reasons.includes('MISSING_EXECUTABLE_BROKER_QUOTE'));
  assert.ok(r.reasons.includes('MISSING_ACCOUNT_FEE_PROFILE'));
});
test('founder-asserted data rights do not become independently reviewed rights',()=>{
  const input=make(); input.observation.sourceRights='FOUNDER_ASSERTED';
  assert.ok(evaluateSpotCostWindow(input).reasons.includes('SOURCE_RIGHTS_NOT_REVIEWED'));
});
test('missing or old account-specific fee schedule fails closed',()=>{
  const input=make(); input.feeProfile.verifiedAtMs=nowMs-90000000;
  assert.ok(evaluateSpotCostWindow(input).reasons.includes('STALE_FEE_PROFILE'));
});
test('invalid quote, scientific notation, and crossed market cannot pass',()=>{
  const a=make(); a.brokerQuote.bid='1e2';
  assert.ok(evaluateSpotCostWindow(a).reasons.includes('INVALID_FIXED_POINT_QUOTE_OR_LIMIT'));
  const b=make(); b.brokerQuote.bid='101.00';
  assert.ok(evaluateSpotCostWindow(b).reasons.includes('CROSSED_BROKER_QUOTE'));
});
test('broker minimums, maximums and capital cap block unsafe notional',()=>{
  const a=make(); a.feeProfile.minNotionalUsd='101';
  assert.ok(evaluateSpotCostWindow(a).reasons.includes('NOTIONAL_OUTSIDE_VERIFIED_BROKER_LIMITS'));
  const b=make();
  assert.ok(evaluateSpotCostWindow({...b,policy:{notionalUsd:'101'}}).reasons.includes('EXCEEDS_FOUNDERS_100_USD_CAP'));
});
test('budget cap blocks even verified but costly markets',()=>{
  const input=make(); input.feeProfile.buyFeeBps=300;
  const r=evaluateSpotCostWindow(input);
  assert.equal(r.status,'BLOCKED');
  assert.ok(r.reasons.includes('COST_ABOVE_PREDECLARED_BUDGET'));
  assert.ok(r.roundTripBreakEvenBpsCeil>350);
});
test('future receipts and inverted source/receive timestamps are rejected',()=>{
  const a=make(); a.brokerQuote.receivedAtMs=nowMs+1;
  assert.ok(evaluateSpotCostWindow(a).reasons.includes('INVALID_BROKER_QUOTE_CLOCKS'));
  const b=make(); b.observation.sourceAtMs=nowMs-1;
  assert.ok(evaluateSpotCostWindow(b).reasons.includes('INVALID_OBSERVATION_CLOCKS'));
});
test('deterministic batch ranks only measurable friction, never historical gains',()=>{
  const a=make('BTC-USD'); a.observation.observedMoveBps=5000;
  const b=make('ETH-USD'); b.observation.observedMoveBps=10;
  b.feeProfile.buyFeeBps=50; b.feeProfile.sellFeeBps=50;
  const c=make('SOL-USD'); c.brokerQuote=null;
  const records=[a,b,c].map(({observation,brokerQuote,feeProfile})=>({observation,brokerQuote,feeProfile}));
  const first=scanSpotCostWindows({nowMs,records});
  const second=scanSpotCostWindows({nowMs,records});
  assert.deepEqual(first,second);
  assert.deepEqual(first.records.map(x=>x.instrument),['ETH-USD','BTC-USD','SOL-USD']);
  assert.equal(first.tradingAuthority,'NONE');
  assert.equal(first.liveFeedConnected,false);
});
