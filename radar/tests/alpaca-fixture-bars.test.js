import test from 'node:test';
import assert from 'node:assert/strict';
import { replayAlpacaFixtures } from '../alpaca-fixture-bars.js';

function fixtureCases(run, equal, throws) {
  const t = '2026-01-05T15:00:';
  const base = {S:'NVDA',x:'V',z:'C'};
  const wrap = (message,receivedMs) => ({source:'OWNED_SYNTHETIC',message:{...base,...message},receivedMs});
  const now = Date.parse(t+'00Z');
  const trade = (i,p,s,ts,received,c=['@']) => wrap({T:'t',i,p,s,t:t+ts,c},now+received);
  const a=trade(1,100,2,'00.000000009Z',1000), b=trade(2,105,3,'14.999999999Z',15000),
    c=trade(3,99,4,'15.000000000Z',16000), d=trade(4,101,5,'00.000000001Z',17000);
  const corr=wrap({T:'c',oi:2,ci:5,op:105,os:3,oc:['@'],cp:98,cs:6,cc:['@'],t:t+'18Z'},now+18000);
  const cancel=wrap({T:'x',i:4,p:101,s:5,a:'C',t:t+'19Z'},now+19000);
  const opts = {cutoffMs:now+30000,frames:[15]};
  run('15-second boundaries, nanosecond ordering, missing buckets',()=>{
    const r=replayAlpacaFixtures([a,b,c,d],opts);
    equal(r.map(x=>[x.startMs-now,x.open,x.high,x.low,x.close,x.volume]),[[0,101,105,100,105,10],[15000,99,99,99,99,4]]);
    equal(r.every(x=>!x.coverageComplete),true);
  });
  run('correction and cancellation affect original bucket, duplicate correction is idempotent',()=>{
    const r=replayAlpacaFixtures([a,b,c,d,corr,corr,cancel],opts);
    equal(r.map(x=>[x.open,x.high,x.low,x.close,x.volume,x.count]),[[100,100,98,98,8,2],[99,99,99,99,4,1]]);
  });
  run('as-of cutoff does not include later corrections',()=>{
    equal(replayAlpacaFixtures([a,b,c,d,corr],{...opts,cutoffMs:now+17000}),
      replayAlpacaFixtures([a,b,c,d],opts));
  });
  run('duplicate trades and excluded condition',()=>{
    const odd=trade(7,500,1,'20Z',21000,['I']);
    equal(replayAlpacaFixtures([a,a,b,c,d,odd],opts),replayAlpacaFixtures([a,b,c,d],opts));
  });
  run('unknown correction, nonfixture source, and conflicting trade fail closed',()=>{
    throws(()=>replayAlpacaFixtures([a,corr],opts),/UNRESOLVED_CORRECTION/);
    throws(()=>replayAlpacaFixtures([{...a,source:'LIVE'}],opts),/INVALID_FIXTURE_RECEIPT/);
    throws(()=>replayAlpacaFixtures([a,{...a,message:{...a.message,p:102}}],opts),/CONFLICTING_TRADE_ID/);
  });
  run('one minute aggregation and no invented empty bars',()=>{
    const r=replayAlpacaFixtures([a,b,c,d],{...opts,frames:[15,60]});
    equal(r.filter(x=>x.frame===60).map(x=>[x.open,x.high,x.low,x.close,x.volume]),[[101,105,99,99,14]]);
    equal(replayAlpacaFixtures([],opts),[]);
  });
}

fixtureCases(test, assert.deepEqual, assert.throws);
