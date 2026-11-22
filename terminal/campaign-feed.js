// Local synthetic-only research bridge; untrusted files never grant broker actions.
const fields='schema,origin,experiment_id,registration_sha256,source_files_sha256,fixture_sha256,bars,trials,control_no_trade,independent_review,memory_proposal,event_log,event_log_head_sha256,actual_real_market_return,actual_live_return,learning_effectiveness,model_calls,market_data_requests,broker_orders,compute_spend,execution_authority'.split(',');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(o,n)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===n.length&&n.every(k=>Object.hasOwn(o,k));
const fail=()=>{throw new Error('Untrusted or executable Genesis Lab report');};
const order=x=>Array.isArray(x)?x.map(order):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,order(x[k])])):x;
async function hash(x){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(order(x))));
 return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function validateCampaignFeed(f){
 if(!exact(f,fields)||f.schema!=='CampaignResearchCycle/1'||f.origin!=='DETERMINISTIC_SYNTHETIC_ONLY'||
 f.actual_real_market_return!=='NOT_MEASURED'||f.actual_live_return!=='NOT_MEASURED'||
 f.learning_effectiveness!=='NOT_MEASURED'||f.model_calls!==0||f.market_data_requests!==0||
 f.broker_orders!==0||f.execution_authority!==false||f.bars!==864||
 !hex(f.fixture_sha256)||!hex(f.registration_sha256)||!hex(f.event_log_head_sha256)||
 typeof f.experiment_id!=='string'||f.experiment_id.length>100||
 !exact(f.source_files_sha256,['controller.py','evaluator.py'])||
 !Object.values(f.source_files_sha256).every(hex))fail();
 if(!exact(f.control_no_trade,['net_return_pct','completed_round_trips'])||
 f.control_no_trade.net_return_pct!==0||f.control_no_trade.completed_round_trips!==0)fail();
 const r=f.independent_review;
 if(r?.schema!=='IndependentCampaignReview/1'||r?.verdict!=='TECHNICAL_SYNTHETIC_DIAGNOSTIC_ONLY'||
 r?.valid_trial_count!==3||r?.can_promote!==false||r?.live_trading_approved!==false||
 r?.historical_profitability_established!==false||r?.forward_profitability_established!==false||
 r?.causal_model_learning_established!==false||r?.source_provenance_reverified_independently!==false)fail();
 const m=f.memory_proposal;
 if(m?.type!=='RESEARCH_QUESTION_ONLY'||m?.memory_write_approved!==false||
 m?.model_weights_updated!==false||m?.new_strategy_tested!==false||
 m?.confidence!=='SYNTHETIC_DIAGNOSTIC_ONLY')fail();
 if(!Array.isArray(f.trials)||f.trials.length!==3)fail();
 for(const [i,factor] of [1,2,5].entries()){
  const t=f.trials[i],x=t?.measurement,c=x?.costs;
  if(t?.trial_id!=='cost_factor_'+factor+'x'||t.varied_factor!=='EXECUTION_COST_MULTIPLIER'||
  t.factor!==factor||t.fixture_sha256!==f.fixture_sha256||t.real_market_net_return!=='NOT_MEASURED'||
  x?.initial_usdt!==1000||x.position_budget_usdt!==100||x.completed_round_trips!==0||
  x.open_holdings!==1||!Number.isFinite(x.net_return_pct_if_liquidated)||
  !Number.isFinite(x.max_drawdown_pct)||x.max_drawdown_pct<0||
  !Number.isFinite(x.entry_mid_notional_usdt)||x.entry_mid_notional_usdt>100||
  !Number.isFinite(x.cash_usdt)||x.cash_usdt<0||
  !exact(c,['fee_bps','slippage_bps','full_spread_bps'])||
  c.fee_bps!==10*factor||c.slippage_bps!==5*factor||c.full_spread_bps!==10*factor)fail();
 }
 const events=f.event_log;
 const sequence=['REGISTERED','TRIAL_STARTED','TRIAL_RECORDED','TRIAL_STARTED',
 'TRIAL_RECORDED','TRIAL_STARTED','TRIAL_RECORDED','INDEPENDENT_REVIEW','FUTURE_WORK_PROPOSED'];
 if(!Array.isArray(events)||events.length!==sequence.length)fail();
 let prev=null;
 for(const [i,e] of events.entries()){
  if(!exact(e,['sequence','kind','previous_event_sha256','payload','event_sha256'])||
  e.sequence!==i||e.kind!==sequence[i]||e.previous_event_sha256!==prev||!hex(e.event_sha256)||
  await hash(Object.fromEntries(Object.entries(e).filter(([k])=>k!=='event_sha256')))!==e.event_sha256)fail();
  prev=e.event_sha256;
 }
 if(prev!==f.event_log_head_sha256||events[0].payload.registration_sha256!==f.registration_sha256||
 events[0].payload.fixture_sha256!==f.fixture_sha256||events[0].payload.experiment_id!==f.experiment_id||
 events[7].payload.can_promote!==false||events[8].payload.memory_write_approved!==false)fail();
 // Checks file consistency, not who generated it. No external signature/custody validation here.
 return f;
}
export function renderCampaignFeed(f,summary,container){
 summary.textContent='GENESIS LAB / SYNTHETIC ONLY / UNVERIFIED LOCAL FILE / NOT COINBASE OR BINANCE PRICES / NOT LIVE';
 container.replaceChildren();
 const put=s=>{const p=document.createElement('p');p.textContent=s;container.append(p);};
 put('Lab ID '+f.experiment_id+' · 864 fictional 5m bars · model calls 0 · broker orders 0.');
 put('Not an authenticated or independently reproduced experiment. Data here is unrelated to Coinbase live quotes.');
 for(const t of f.trials)put(t.trial_id+': hypothetical liquidation '+t.measurement.net_return_pct_if_liquidated.toFixed(6)+'% (fictional cost test; no completed trades).');
 put('Independent promotion DENIED. Real market returns: NOT MEASURED. Live trading: DISABLED.');
}
