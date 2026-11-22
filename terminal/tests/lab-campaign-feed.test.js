import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCampaignFeed } from '../campaign-feed.js';
const H='a'.repeat(64);
const norm=x=>Array.isArray(x)?x.map(norm):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,norm(x[k])])):x;
async function hash(x){
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(norm(x))));
 return [...new Uint8Array(b)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
async function fixture(){
 const events=[],kinds=['REGISTERED','TRIAL_STARTED','TRIAL_RECORDED','TRIAL_STARTED','TRIAL_RECORDED','TRIAL_STARTED','TRIAL_RECORDED','INDEPENDENT_REVIEW','FUTURE_WORK_PROPOSED'];
 for(const [i,kind] of kinds.entries()){
  const payload=i===0?{registration_sha256:H,fixture_sha256:H,experiment_id:'synthetic-fixture'}:
    i===7?{can_promote:false}:i===8?{memory_write_approved:false}:{};
  const e={sequence:i,kind,previous_event_sha256:events.at(-1)?.event_sha256??null,payload};
  e.event_sha256=await hash(e);events.push(e);
 }
 return {
  schema:'CampaignResearchCycle/1',origin:'DETERMINISTIC_SYNTHETIC_ONLY',
  experiment_id:'synthetic-fixture',registration_sha256:H,source_files_sha256:{'controller.py':H,'evaluator.py':H},
  fixture_sha256:H,bars:864,
  trials:[1,2,5].map(factor=>({trial_id:'cost_factor_'+factor+'x',
   varied_factor:'EXECUTION_COST_MULTIPLIER',factor,fixture_sha256:H,real_market_net_return:'NOT_MEASURED',
   measurement:{initial_usdt:1000,position_budget_usdt:100,completed_round_trips:0,open_holdings:1,
    cash_usdt:900,entry_mid_notional_usdt:99.8,net_return_pct_if_liquidated:-factor/10,max_drawdown_pct:factor/10,
    costs:{fee_bps:10*factor,slippage_bps:5*factor,full_spread_bps:10*factor}}})),
  control_no_trade:{net_return_pct:0,completed_round_trips:0},
  independent_review:{schema:'IndependentCampaignReview/1',verdict:'TECHNICAL_SYNTHETIC_DIAGNOSTIC_ONLY',
   valid_trial_count:3,can_promote:false,live_trading_approved:false,historical_profitability_established:false,
   forward_profitability_established:false,causal_model_learning_established:false,
   source_provenance_reverified_independently:false},
  memory_proposal:{type:'RESEARCH_QUESTION_ONLY',memory_write_approved:false,model_weights_updated:false,
   new_strategy_tested:false,confidence:'SYNTHETIC_DIAGNOSTIC_ONLY'},
  event_log:events,event_log_head_sha256:events.at(-1).event_sha256,
  actual_real_market_return:'NOT_MEASURED',actual_live_return:'NOT_MEASURED',
  learning_effectiveness:'NOT_MEASURED',model_calls:0,market_data_requests:0,
  broker_orders:0,compute_spend:'NOT_MEASURED',execution_authority:false
 };
}
test('accepts synthetic-only structure with consistent self-reported event hashes',async()=>{
 const x=await fixture();assert.equal((await validateCampaignFeed(x)).bars,864);
});
test('rejects forged permissions, live claims, or executable policy',async()=>{
 const good=await fixture();
 for(const mutate of [x=>x.broker_orders=1,x=>x.execution_authority=true,x=>x.actual_live_return='5%',
 x=>x.independent_review.can_promote=true,x=>x.memory_proposal.memory_write_approved=true,
 x=>x.model_calls=1,x=>x.market_data_requests=1,x=>x.trials[0].real_market_net_return='5%']){
  const v=structuredClone(good);mutate(v);await assert.rejects(validateCampaignFeed(v));
 }
});
test('rejects tampered links, costs, data identity, and extra fields',async()=>{
 const good=await fixture();
 for(const mutate of [x=>x.event_log[2].payload.factor=2,x=>x.event_log[3].previous_event_sha256=H,
 x=>x.event_log_head_sha256=H,x=>x.trials[0].measurement.costs.fee_bps=0,
 x=>x.trials[2].factor=9,x=>x.fixture_sha256='b'.repeat(64),x=>x.extra_field='injection']){
  const v=structuredClone(good);mutate(v);await assert.rejects(validateCampaignFeed(v));
 }
});
