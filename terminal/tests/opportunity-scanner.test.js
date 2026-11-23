import test from 'node:test';
import assert from 'node:assert/strict';
import { scanClosedMoves, collectFirstObservations } from '../opportunity-scanner.js';

const step = 300000;
const mk = (i, close, overrides={}) => ({
  t: i * step, received_ms:(i+1)*step, first_observed_ms:(i+1)*step,
  provider:'COINBASE_EXCHANGE', instrument:'BTC-USD', priceBasis:'TRADE_LAST',
  finalized:true, o:close, h:close+0.15, l:close-0.15, c:close, v:2.4,
  ...overrides
});
const bars=[mk(0,100), mk(1,99), mk(2,97), mk(3,100), mk(4,104)];
const scan=(cs=bars, overrides={})=>scanClosedMoves({
  provider:'COINBASE_EXCHANGE', instrument:'BTC-USD',assetClass:'CRYPTO',
  priceBasis:'TRADE_LAST',timeframeSeconds:300,asOfMs:bars.at(-1).received_ms,
  candles:cs, thresholdPct:2, ...overrides,
});
test('classifies only observed movement, preserves after-close detection evidence',()=>{
  const out=scan();
  assert.equal(out.sourceStatus,'CURRENT');
  assert.equal(out.tradingIntent,'NONE');
  assert.equal(out.prospectiveReturn,'NOT_ESTIMATED');
  const up=out.candidates.find(x=>x.direction==='UP');
  assert.ok(up);
  assert.equal(up.anchorTimeMs,2*step);
  assert.equal(up.firstEligibleObservationMs,5*step);
  assert.ok(up.observedPriceMovePct>7 && up.observedPriceMovePct<8);
  assert.equal(up.screenMoveIsTradableReturn,false);
});
test('does not pretend an intrabar low happened before its own close',()=>{
  const cs=[mk(0,100),mk(1,100),mk(2,100,{l:40,c:100})];
  const out=scan(cs,{asOfMs:cs.at(-1).received_ms});
  assert.equal(out.candidates.length,0);
});
test('stale candles produce no new watchlist observation',()=>{
  const out=scan(bars,{asOfMs:bars.at(-1).received_ms+step*10});
  assert.equal(out.sourceStatus,'STALE');
  assert.deepEqual(out.candidates,[]);
});
test('wrong provider, future arrival, open bar and bad OHLC are rejected',()=>{
  const corrupt=[
    mk(4,104,{provider:'UNKNOWN'}),
    mk(4,104,{received_ms:9999999999}),
    mk(4,104,{finalized:false}),
    mk(4,104,{h:99}),
  ];
  for(const c of corrupt)assert.throws(()=>scan([...bars.slice(0,-1),c]),/REJECTED_/);
});
test('duplicate, missing crypto candle and reordered timestamp fail closed',()=>{
  assert.throws(()=>scan([...bars.slice(0,-1),bars.at(-2)]),/REJECTED_/);
  assert.throws(()=>scan([bars[0],bars[1],bars[3],bars[4]]),/REJECTED_/);
  assert.throws(()=>scan([bars[0],bars[2],bars[1],bars[3],bars[4]]),/REJECTED_/);
});
test('equity overnight discontinuity requires a declared new trading session',()=>{
  const base={provider:'ALPACA_IEX',instrument:'NVDA',priceBasis:'IEX_TRADE_LAST'};
  const a=mk(0,100,{...base,sessionId:'2026-11-20'});
  const b=mk(3,105,{...base,sessionId:'2026-11-23',sessionBoundary:true});
  const input={provider:'ALPACA_IEX',instrument:'NVDA',assetClass:'EQUITY',priceBasis:'IEX_TRADE_LAST',
    timeframeSeconds:300,asOfMs:b.received_ms,candles:[a,b],thresholdPct:2};
  const observed=scanClosedMoves(input);
  assert.equal(observed.sessionGaps,1);
  assert.ok(observed.candidates.length>0);
  assert.throws(()=>scanClosedMoves({...input,candles:[a,{...b,sessionBoundary:false}]}),/REJECTED_/);
});
test('first-alert registry suppresses replay and records original detection time',()=>{
  const a=scan();
  const first=collectFirstObservations({},[a]);
  assert.equal(first.newObservations.length,a.candidates.length);
  const second=collectFirstObservations(first.registry,[a]);
  assert.equal(second.newObservations.length,0);
  assert.deepEqual(second.registry,first.registry);
});
test('different price basis cannot be silently substituted',()=>{
  assert.throws(()=>scan([...bars.slice(0,-1),mk(4,104,{priceBasis:'ETORO_EXECUTABLE_BID'})]),/REJECTED_/);
});
test('historical candle result identical when only future bars are unknown',()=>{
  const early=bars.slice(0,4);
  const initial=scan(early,{asOfMs:early.at(-1).received_ms});
  const latter=scan(bars);
  assert.notEqual(initial.sourceEndMs,latter.sourceEndMs);
  assert.equal(initial.sourceEndMs,early.at(-1).t+step);
});
