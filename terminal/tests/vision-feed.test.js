import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validatePaperFeed} from '../paper-panel.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
// Explicit synthetic HTTP archive fixture. No Binance requests or provider bytes.
const raw=execFileSync('python3',['-c',`
import json,tempfile
from pathlib import Path
from genesis_knowledge.tests.test_binance_vision import mock_fetch,NOW
from genesis_knowledge.market_replay.vision import evaluate
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'capture';mock_fetch(p)
 print(json.dumps(evaluate(p,accept=True,as_of=NOW)))
`],{cwd:root,encoding:'utf8'});
// Move receipt only to current time for browser-contract testing, preserving source history.
function fixture(){const f=JSON.parse(raw),now=new Date().toISOString().replace(/\.\d{3}Z$/,'Z');f.receipt_utc=now;f.protocol.receipt_utc=now;return f;}
test('Vision feed binds BTCUSDT, USDT, opt-in and restricted research scope',()=>{
 const f=validatePaperFeed(JSON.stringify(fixture()));
 assert.equal(f.source.product,'BTCUSDT');assert.equal(f.source.quote,'USDT');
 assert.equal(f.rights.status,'PERSONAL_NONPRODUCTION_BACKTEST_ONLY');assert.equal(f.protocol.live_execution,false);
});
test('Vision feed cannot broaden permissions or disable acceptance/checksum requirements',()=>{
 for(const change of[
  f=>f.rights.status='VERIFIED_INTERNAL_RESEARCH',f=>f.protocol.live_execution=true,f=>f.protocol.live_signals=true,
  f=>f.protocol.ml_training=true,f=>f.protocol.owner_terms_opt_in=false,f=>f.protocol.official_checksum_verified=false,
  f=>f.rights.acceptance_receipt_sha256='0'.repeat(64),f=>f.protocol.terms_version='other',
  f=>f.source.quote='USD',f=>f.source.venue='COINBASE_EXCHANGE',f=>f.strategies.cash.live_execution=true,
 ]){const f=fixture();change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));}
});
test('month-sized source limits require the exact restricted profile',()=>{
 const f=fixture();f.protocol.development_bars=5356;f.protocol.evaluation_bars=3572;f.quality.sample_bars=8928;
 assert.equal(validatePaperFeed(JSON.stringify(f)).quality.sample_bars,8928);
 f.protocol.evaluation_bars=10001;assert.throws(()=>validatePaperFeed(JSON.stringify(f)));
});
