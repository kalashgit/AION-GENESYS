import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPaper,loadPaper,paperFill,paperSummary} from '../paper-ledger.js';
import {validatePaperFeed} from '../paper-panel.js';
const minute=1795305600000;
const input=(action='BUY',overrides={})=>({action,decisionMs:minute+1000,sourceMs:minute+60000,receivedMs:minute+60001,product:'BTC-USD',price:'100.00',tradeId:'1',...overrides});
test('manual cash conservation, entry cap, close after costs and storage roundtrip',()=>{
 const paper=paperFill(emptyPaper(),input()),r=paper.journal[0];
 assert.ok(BigInt(r.debitMicros)<=100000000n);assert.equal(BigInt(r.cashMicros)+BigInt(r.debitMicros),1000000000n);assert.ok(paperSummary(paper,'100').equity<1000);
 const closed=paperFill(paper,input('CLOSE',{decisionMs:minute+61000,sourceMs:minute+120000,receivedMs:minute+120001,tradeId:'2'}));
 assert.equal(paperSummary(closed).units,0);assert.ok(paperSummary(closed).pnl<0);assert.deepEqual(loadPaper(JSON.stringify(closed)),closed);
});
test('manual rejects same-minute, late, stale, broker, negative and duplicate positions',()=>{
 for(const o of[{sourceMs:minute+1001},{sourceMs:minute+120000,receivedMs:minute+120001},{receivedMs:minute+80001},{product:'ETORO-BTC'},{price:'NaN'},{price:'-1'},{price:'0'},{price:100}])assert.throws(()=>paperFill(emptyPaper(),input('BUY',o)));
 const p=paperFill(emptyPaper(),input());assert.throws(()=>paperFill(p,input('BUY',{decisionMs:minute+61000,sourceMs:minute+120000,receivedMs:minute+120001})));
 assert.throws(()=>paperFill(emptyPaper(),input('CLOSE')));assert.equal(paperSummary(p).equity,null);
});
test('journal rejects balance edits, unknown fields, versions and oversized input',()=>{
 const p=paperFill(emptyPaper(),input());p.journal[0].cashMicros='999999999999';assert.throws(()=>loadPaper(JSON.stringify(p)));
 assert.throws(()=>loadPaper('{"schema":"other","journal":[]}'));assert.throws(()=>loadPaper(JSON.stringify({...emptyPaper(),broker:true})));assert.throws(()=>loadPaper(' '.repeat(1024*1024+1)));
});
test('feed rejects unversioned, broker, live and oversized snapshots',()=>{
 for(const v of[{},{schema:'GenesisPaperFeed/1',broker_enabled:true},{schema:'GenesisPaperFeed/1',feed_status:'LIVE'}])assert.throws(()=>validatePaperFeed(JSON.stringify(v)));
 assert.throws(()=>validatePaperFeed(' '.repeat(512*1024+1)));
});

test('actual Python feed contract roundtrips; source, profit, future and broker mutations reject',async()=>{
 const {execFileSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const cwd=fileURLToPath(new URL('../../',import.meta.url));
 const raw=execFileSync('python3',['-c',`
import json
from genesis_knowledge.market_replay.observations import parse_response
from genesis_knowledge.market_replay.portfolio import make_feed
s=1795305600
obs=parse_response(json.dumps([[s+i*300,90,110,100,102,7] for i in range(60)]).encode(),start=s,end=s+18000,seconds=300,received=s+30000,requested=s+29999)
print(json.dumps(make_feed(obs)))
 `],{cwd,encoding:'utf8'});
 assert.equal(validatePaperFeed(raw).feed_status,'HISTORICAL / STALE');
 for(const change of[
  f=>{f.source.venue='ETORO';},f=>{f.broker_enabled=true;},f=>{f.feed_status='LIVE';},
  f=>{f.source_cutoff_utc='2099-01-01T00:00:00Z';},f=>{f.strategies.genesis_wick.net_return_pct='99';},
  f=>{f.strategies.buy_hold.cash='NaN';},f=>{f.order_route='/api/order';},
 ]){const f=JSON.parse(raw);change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));}
});
