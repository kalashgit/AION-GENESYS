import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendTick, aggregateCandles, parseCandles, gapCount, historyWindows, rangeDuration, mergeHistory, closedCandles } from '../market-data.js';
test('UTC 15s boundaries, late events and no fabricated empty buckets', () => {
 const s = []; appendTick(s,15,100,14999,5000,2); appendTick(s,15,103,15000,5000,3); appendTick(s,15,95,1000,5000,1); appendTick(s,15,101,14998,5000,4); appendTick(s,15,99,60000,5000,1);
 assert.deepEqual(s.map(c=>[c.t,c.o,c.h,c.l,c.c,c.v]),[[0,95,101,95,100,7],[15000,103,103,103,103,3],[60000,99,99,99,99,1]]); assert.equal(gapCount(s,15),1);
});
test('day/week boundary and retention remain sorted', () => { const s=[]; const end=Date.UTC(2026,10,23); for(const t of [end+1,end-1,end+15000,end-20000])appendTick(s,15,20,t,3); assert.deepEqual(s.map(c=>c.t),[end-15000,end,end+15000]); });
test('aggregation sums verified volume and respects event order',()=>{const result=aggregateCandles([{t:15000,o:3,h:5,l:3,c:4,v:2},{t:0,o:1,h:3,l:1,c:2,v:1}],30);assert.deepEqual(result.map(c=>[c.o,c.h,c.l,c.c,c.v]),[[1,5,1,4,3]]);});
test('unknown volume remains unknown',()=>{const s=[{t:0,o:1,h:1,l:1,c:1}];appendTick(s,15,2,1000,5000,4);assert.equal(s[0].v,undefined);});
test('REST parse validates data, sorts and deduplicates',()=>{assert.deepEqual(parseCandles([[60,1,3,1,2,5],[60,1,4,1,3,8],[0,1,2,1,2],[120,4,1,3,2]],1,60).map(c=>[c.t,c.h,c.v]),[[60000,4,8]]);});
test('paged history covers every bucket with shared boundaries',()=>{const w=historyWindows(17,rangeDuration('week'),60);assert.ok(w.length>30);for(let i=1;i<w.length;i++)assert.equal(w[i-1][1],w[i][0]);assert.equal(w.at(-1)[1],rangeDuration('week'));});

test('closed exchange history wins over partial local OHLCV and ignores replay', () => {
 const rest = closedCandles([{t:0,o:10,h:20,l:9,c:15,v:100},{t:60000,o:15,h:15,l:15,c:15,v:1}],60,90000);
 const local = [{t:0,o:12,h:12,l:12,c:12,v:2},{t:60000,o:15,h:15,l:15,c:15,v:1}];
 const merged=mergeHistory(rest,local);
 appendTick(merged,60,12,30000,5000,2);
 assert.equal(merged[0].v,100); assert.equal(merged[0].h,20); assert.equal(merged[0].c,15);
 assert.equal(merged[1].finalized,undefined); assert.equal(local[0].v,2);
});
test('REST rejects off-grid timestamps and invalid intervals', () => {
 assert.deepEqual(parseCandles([[61,1,3,1,2,5]],0,60),[]);
 const s=[];appendTick(s,0,1,0);assert.deepEqual(s,[]);
});
test('full-week minute detail retains all bars after a live event', () => {
 const count=7*24*60, s=Array.from({length:count},(_,i)=>({t:i*60000,o:1,h:1,l:1,c:1}));
 appendTick(s,60,2,count*60000,count+2,1);
 assert.equal(s.length,count+1);assert.equal(s[0].t,0);
});
