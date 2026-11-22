import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {validatePaperFeed} from '../paper-panel.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
const raw=execFileSync('python3',['-c',`
import json,tempfile
from pathlib import Path
from genesis_knowledge.tests.test_binance_vision import mock_fetch,NOW
from genesis_knowledge.evaluation_lab.engine import diagnose
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp);mock_fetch(p/'capture');print(json.dumps(diagnose(p/'capture',p/'out',accept=True,as_of=NOW,contract_fixture=True)))
`],{cwd:root,encoding:'utf8'});
test('registered lab fixture has exposed status, diagnostic zero and no promotion',()=>{const f=validatePaperFeed(raw);assert.equal(f.evidence_class,'SYNTHETIC_CONTRACT_FIXTURE');assert.equal(f.classification,'EXPOSED_DIAGNOSTIC');assert.equal(f.strategies.genesis_wick.audit.gross_counterfactual.executable,false);});
test('lab feed cannot regain unseen status or grant execution/training rights',()=>{
 for(const change of[f=>f.classification='RESERVED_HOLDOUT',f=>f.live_execution=true,f=>f.ml_training=true,f=>f.scope='LIVE',f=>f.protocol_sha256='0'.repeat(64),f=>f.source.quote='USD',f=>f.strategies.genesis_wick.promotion.status='PAPER_SHADOW_ELIGIBLE',f=>f.strategies.genesis_wick.audit.gross_counterfactual.executable=true,f=>f.order_route='/api/order',f=>f.strategies.genesis_wick.risk_matched.scale='20']){
  const f=JSON.parse(raw);change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));
 }
});
test('corrupt costs or histogram cannot be accepted as a valid diagnosis',()=>{for(const change of[f=>f.strategies.genesis_wick.audit.charged_costs='NaN',f=>f.strategies.genesis_wick.audit.histogram.counts=[-1],f=>f.strategies.genesis_wick.after_costs['1'].equity='Infinity']){const f=JSON.parse(raw);change(f);assert.throws(()=>validatePaperFeed(JSON.stringify(f)));}});
