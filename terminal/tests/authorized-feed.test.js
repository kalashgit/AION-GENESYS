import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validatePaperFeed} from '../paper-panel.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
const raw=execFileSync('python3',['-c',`
import json,tempfile,time
from pathlib import Path
from genesis_knowledge.market_replay.authorized import demo
with tempfile.TemporaryDirectory() as tmp:
 print(json.dumps(demo(Path(tmp)/'demo')))
`],{cwd:root,encoding:'utf8'});
const fixture=()=>JSON.parse(raw);
test('v2 independently registered source is synthetic, stale, nonbroker and currency-specific',()=>{
 const f=validatePaperFeed(raw);
 assert.equal(f.schema,'GenesisPaperFeed/2');assert.equal(f.rights.status,'VERIFIED_SYNTHETIC_ONLY');
 assert.equal(f.source.venue,'SYNTHETIC_SPOT');assert.equal(f.source.quote,'USD');
 assert.equal(f.real_evaluation,'REAL_EVALUATION_NOT_EXECUTED');assert.equal(f.broker_enabled,false);
});
test('feed cannot approve rights, change reviewer identity or turn fixture into real evaluation',()=>{
 for(const change of[
  f=>f.rights.status='VERIFIED_INTERNAL_RESEARCH',f=>f.rights.profile_sha256='0'.repeat(64),
  f=>f.rights.reviewer='self-approved',f=>f.rights.profile_id='unreviewed',
  f=>f.real_evaluation='AUTHORIZED_HISTORICAL_EVALUATION',f=>f.data_class='HISTORICAL_RECONSTRUCTION',
  f=>f.rights.valid_until_utc='2098-01-01T00:00:00Z'
 ]){const f=fixture();change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));}
});
test('feed rejects laundering market, cost identity, broker, chronology and corrupt metrics',()=>{
 for(const change of[
  f=>f.source.venue='COINBASE_EXCHANGE',f=>f.source.symbol='BTC-USDT',f=>f.source.instrument_type='PERPETUAL',
  f=>f.source.price_basis='MARK',f=>f.source.quote='USDT',f=>f.broker_enabled=true,
  f=>f.feed_status='LIVE',f=>f.receipt_utc='2099-01-01T00:00:00Z',
  f=>f.strategies.genesis_wick.equity='NaN',f=>f.strategies.cash.market_identity.quote='USDT',
  f=>f.strategies.cash.cost_assumptions.quote_currency='USDT',f=>f.strategies.cash.net_return_pct='Infinity',f=>f.order_route='/api/orders',
  f=>f.protocol.evaluation_end_utc=f.protocol.start_utc,
 ]){const f=fixture();change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));}
});
