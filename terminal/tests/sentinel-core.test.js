import test from 'node:test';
import assert from 'node:assert/strict';
import { createSentinelState, ingestSentinelReceipt, sentinelSnapshot, SENTINEL_VERSION } from '../sentinel-core.js';

const rights = { observation:'ALLOW', profileId:'SYNTHETIC_TEST_ONLY' };
const trade = (id, price=100, overrides={}) => ({
  provider:'COINBASE_EXCHANGE', product:'BTC-USD', priceBasis:'TRADE_LAST',
  kind:'TRADE', tradeId:id, sequence:id, eventAtMs:id*15000,
  receivedAtMs:id*15000+100, price, size:1, rights, ...overrides
});
const beat = (id, overrides={}) => ({
  provider:'COINBASE_EXCHANGE', product:'BTC-USD', priceBasis:'TRADE_LAST',
  kind:'HEARTBEAT', lastTradeId:id, receivedAtMs:300000, rights, ...overrides
});
function seedBreak() {
  const s=createSentinelState();
  for(let i=1;i<=15;i++)ingestSentinelReceipt(s,trade(i,i===15?103:100));
  return s;
}
const btc=(s,now)=>sentinelSnapshot(s,now ?? Math.max(0,...[...s.feeds.values()].map(f=>f.lastReceivedAtMs ?? 0))).feeds[0];

test('15-second bars come from actual trades, not fabricated one-minute slices',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1,100));
  ingestSentinelReceipt(s,trade(2,105,{eventAtMs:15001,receivedAtMs:30100}));
  const b=btc(s).bars['15'][0];
  assert.equal(b.o,100);assert.equal(b.h,105);assert.equal(b.l,100);
  assert.equal(b.c,105);assert.equal(b.tradeCount,2);
  assert.equal(b.quality,'PROVISIONAL_NOT_RECONCILED');
  assert.equal(b.closedByLaterEvent,false);
});
test('early structural movement creates a provisional episode with no forecast or trade',()=>{
  const s=seedBreak(), f=btc(s);
  assert.equal(f.episodes.length,1);
  assert.equal(f.episodes[0].direction,'UP');
  assert.equal(f.episodes[0].firstDetectedAtMs,225100);
  assert.equal(f.episodes[0].confirmed,false);
  assert.equal(f.episodes[0].forecast,null);
  assert.equal(f.episodes[0].tradingAuthorized,false);
  assert.equal(f.sourceQuality,'LIVE_UNVERIFIED');
  assert.equal(f.episodeHistory.length,1);
});
test('same trade is idempotent and cannot multiply episodes',()=>{
  const s=seedBreak(), before=btc(s);
  assert.equal(ingestSentinelReceipt(s,trade(15,103)).result,'DUPLICATE');
  const after=btc(s);
  assert.equal(after.tradeCount,before.tradeCount);
  assert.equal(after.episodes.length,1);
  assert.equal(after.duplicates,1);
});
test('trade-ID gap and transport-sequence discontinuity are separate evidence',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1));
  ingestSentinelReceipt(s,trade(3,100,{sequence:50}));
  assert.deepEqual(btc(s).gaps,[{from:2,to:2}]);
  assert.equal(btc(s).transportDiscontinuities,1);
  assert.equal(btc(s).sourceQuality,'GAP_OPEN');
  ingestSentinelReceipt(s,trade(2,100,{sequence:49}));
  assert.deepEqual(btc(s).gaps,[]);
  assert.equal(btc(s).sourceQuality,'LIVE_UNVERIFIED'); // never "complete"
});
test('heartbeat cannot prove source health; missing trade IDs stay visible',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1));
  ingestSentinelReceipt(s,beat(4,{receivedAtMs:20000}));
  assert.deepEqual(btc(s).gaps,[{from:2,to:4}]);
  assert.equal(btc(s).sourceQuality,'GAP_OPEN');
});
test('conflicting duplicate trade ID is quarantined, not overwritten',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1));
  const result=ingestSentinelReceipt(s,trade(1,999));
  assert.equal(result.result,'CONFLICT_QUARANTINED');
  assert.equal(btc(s).sourceQuality,'QUARANTINED');
  assert.equal(btc(s).bars['15'][0].c,100);
});
test('late trade correction appends bar revision without inventing a historical live alert',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1,100));
  ingestSentinelReceipt(s,trade(3,100));
  const out=ingestSentinelReceipt(s,trade(2,90,{eventAtMs:15001,receivedAtMs:50000}));
  assert.equal(out.result,'LATE_CORRECTION');
  assert.equal(out.episode,null);
  const bar=btc(s).bars['15'][0];
  assert.equal(bar.revision,2);
  assert.equal(bar.history[0].reason,'LATER_EVENT_OBSERVED');
  assert.equal(bar.history[1].reason,'LATE_TRADE_CORRECTION');
  assert.equal(bar.l,90);
});
test('rights-denied or malformed source cannot enter state',()=>{
  const s=createSentinelState();
  assert.throws(()=>ingestSentinelReceipt(s,trade(1,100,{rights:{observation:'DENY',profileId:'x'}})),/REJECTED_SOURCE_OR_RIGHTS/);
  assert.throws(()=>ingestSentinelReceipt(s,trade(1,100,{provider:'UNKNOWN'})),/REJECTED_SOURCE_OR_RIGHTS/);
  assert.equal(btc(s).tradeCount,0);
});
test('future-dated trades are rejected',()=>{
  const s=createSentinelState();
  assert.throws(()=>ingestSentinelReceipt(s,trade(1,100,{eventAtMs:200000,receivedAtMs:15000})),/REJECTED_TRADE_FACT/);
});
test('old event newly received does not appear fresh',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1,100,{eventAtMs:1000,receivedAtMs:300000}));
  assert.equal(btc(s,300001).sourceQuality,'EVENT_LAGGED');
  assert.equal(btc(s,300001).marketActivityLagged,true);
});
test('point-in-time replay is deterministic and forbids backdated snapshots',()=>{
  const s1=createSentinelState(), s2=createSentinelState();
  for(let i=1;i<=14;i++){ingestSentinelReceipt(s1,trade(i));ingestSentinelReceipt(s2,trade(i));}
  const prefix=sentinelSnapshot(s1,220000);
  assert.deepEqual(prefix,sentinelSnapshot(s2,220000));
  ingestSentinelReceipt(s2,trade(15,103));
  assert.throws(()=>sentinelSnapshot(s2,220000),/REJECTED_ASOF_BEFORE_RECEIPT/);
  assert.equal(sentinelSnapshot(s2,300000).feeds[0].episodes.length,1);
});
test('later stronger movement retains one canonical episode and revision lineage',()=>{
  const s=seedBreak(), first=btc(s).episodes[0].id;
  ingestSentinelReceipt(s,trade(16,104));
  const f=btc(s);
  assert.equal(f.episodes.length,1);
  assert.equal(f.episodes[0].id,first);
  assert.ok(f.episodeHistory.length>=2);
  assert.equal(f.episodeHistory[0].reason,'FIRST_QUALIFYING_OBSERVATION');
});
test('opposing movement invalidates rather than silently merging directions',()=>{
  const s=seedBreak();
  ingestSentinelReceipt(s,trade(16,95));
  const f=btc(s);
  assert.equal(f.episodes.length,2);
  assert.equal(f.episodes[0].state,'INVALIDATED');
  assert.equal(f.episodes[1].direction,'DOWN');
  assert.equal(f.episodes[1].opposedEpisodeId,f.episodes[0].id);
});
test('source degradation propagates to existing episodes and preserves revision history',()=>{
  const s=seedBreak();
  ingestSentinelReceipt(s,beat(18,{receivedAtMs:300100}));
  const f=btc(s,300200);
  assert.equal(f.sourceQuality,'GAP_OPEN');
  assert.equal(f.episodes[0].sourceQuality,'GAP_OPEN');
  assert.equal(f.episodeHistory.at(-1).reason,'SOURCE_QUALITY_CHANGED');
});
test('explicit version and all products remain research-only',()=>{
  const s=createSentinelState(), snap=sentinelSnapshot(s,0);
  assert.equal(snap.version,SENTINEL_VERSION);
  assert.deepEqual(snap.feeds.map(x=>x.product),['BTC-USD','ETH-USD','SOL-USD']);
  assert.equal(snap.tradingAuthorized,false);
  assert.equal(snap.aiInferenceAuthorized,false);
});

test('quiet market with fresh matching heartbeat is not mislabeled a transport outage',()=>{
  const s=createSentinelState();
  ingestSentinelReceipt(s,trade(1,100,{eventAtMs:1000,receivedAtMs:1000}));
  ingestSentinelReceipt(s,beat(1,{receivedAtMs:300000}));
  const f=btc(s,300001);
  assert.equal(f.sourceQuality,'LIVE_UNVERIFIED');
  assert.equal(f.marketActivityLagged,true);
  assert.equal(f.quietExplainedByHeartbeat,true);
});
