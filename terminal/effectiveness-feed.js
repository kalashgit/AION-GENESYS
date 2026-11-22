import pin from './iteration-protocol-pin.json' with {type:'json'};
import protocol from '../genesis_knowledge/strategy_iterations/protocol.json' with {type:'json'};
import profile from '../genesis_knowledge/market_replay/vision-profile.json' with {type:'json'};
import catalog from '../genesis_knowledge/market_replay/rights-reviewed.json' with {type:'json'};
const names=[...protocol.controls,...protocol.candidates].sort();
const rootKeys='schema,run_id,protocol_sha256,implementation_sha256,source,rights_scope,rights_profile_sha256,simulated,broker_enabled,live_signals,ml_training,evidence_class,classification,exposure_after_read,month,period_start_utc,period_end_utc,receipt_utc,raw_sha256,sample_bars,prewarm_bars,initial_cash,entry_budget,costs,strategies,determinism,telemetry_method,research_job,trial_budget,limitations,attribution'.split(',');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw new Error('Invalid effectiveness feed, rights or research authority');};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const num=v=>typeof v==='string'&&/^-?\d{1,18}(\.\d{1,110})?([eE][+-]?\d{1,3})?$/.test(v)&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=1e18;
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const utc=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v));
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function permissions(o){if(o&&typeof o==='object')for(const[k,v]of Object.entries(o)){if(['broker_enabled','live_signals','live_execution','ml_training','real_money','broker_orders'].includes(k)&&v!==false)fail();permissions(v);}}
export function validateEffectivenessFeed(f){
 if(!exact(f,rootKeys)||f.schema!=='GenesisEffectivenessFeed/1'||f.run_id!==protocol.experiment_id||f.protocol_sha256!==pin.protocol_sha256||f.implementation_sha256!==pin.implementation_sha256||!hash(f.raw_sha256)||f.rights_scope!==profile.scope||f.rights_profile_sha256!==catalog.reviewed_profiles[profile.profile_id].profile_sha256||!exact(f.source,Object.keys(profile.identity))||Object.keys(profile.identity).some(k=>f.source[k]!==profile.identity[k]))fail();
 permissions(f);
 if(f.simulated!==true||f.broker_enabled!==false||f.live_signals!==false||f.ml_training!==false||!['REAL_HISTORICAL_RESEARCH','SYNTHETIC_CONTRACT_FIXTURE'].includes(f.evidence_class)||f.classification!==protocol.calendar[f.month]||f.exposure_after_read!=='EXPOSED_RETROSPECTIVE / KNOWN_OUTCOME'||f.initial_cash!=='1000'||f.entry_budget!=='100'||!same(f.costs,protocol.costs))fail();
 if(![f.period_start_utc,f.period_end_utc,f.receipt_utc].every(utc)||Date.parse(f.period_start_utc)>=Date.parse(f.period_end_utc)||f.period_start_utc.slice(0,7)!==f.month||Date.parse(f.period_end_utc)>Date.parse(f.receipt_utc))fail();
 if(f.evidence_class==='REAL_HISTORICAL_RESEARCH'&&Date.parse(f.receipt_utc)>Date.now())fail();
 if(!same(f.trial_budget,{frozen_controls:4,genesis_candidates:3,independent_controls:2,parameter_search:false})&&!same(f.trial_budget,{genesis_candidates:3,independent_controls:2,frozen_controls:4,parameter_search:false}))fail();
 if(!Number.isInteger(f.sample_bars)||f.sample_bars<1||f.sample_bars>10000||f.prewarm_bars!==2400||f.determinism?.runs!==20||f.determinism.unique_hashes!==1||!hash(f.determinism.output_sha256)||!same(Object.keys(f.strategies).sort(),names))fail();
 for(const n of names){
  const s=f.strategies[n],m=s?.founder;
  if(!exact(s,'candidate_version,role,status,promotion,founder,efficiency,after_costs,cost_attribution,statistics,capital_matched,paired_bootstrap,profiling'.split(','))||s.candidate_version!==n||!['FAILED_AFTER_COSTS','INSUFFICIENT_EVIDENCE','DIAGNOSTIC_ONLY'].includes(s.status)||s.promotion!=='NONE; RETROSPECTIVE_NONPRODUCTION_ONLY'||!m||!num(m.net_return_pct)||!num(m.net_return_change_pp)||!Number.isInteger(m.completed_round_trips)||m.completed_round_trips<0||m.completed_round_trips>10000)fail();
  for(const stress of ['1','2','5']){const x=s.after_costs?.[stress];if(!x||!['net_return_pct','equity','max_drawdown_pct','total_costs','liquidation_costs_assumed'].every(k=>num(x[k]))||!Number.isInteger(x.entries)||!Number.isInteger(x.exits)||x.entries<0||x.exits<0||x.exits>x.entries||x.entries-x.exits>1||x.entries>10000)fail();}
  if(m.completed_round_trips!==s.after_costs['1'].exits||m.net_return_pct!==s.after_costs['1'].net_return_pct)fail();
  if(![m.learning_option_A_pp_per_iteration,m.learning_option_B_fraction].every(x=>x===null||num(x)))fail();
  const a=s.cost_attribution;if(!a||!num(a.net_profit)||!num(a.charged_costs)||!num(a.hypothetical_liquidation_costs)||!num(a.reconciliation_residual)||!num(a.gross_counterfactual?.profit)||a.gross_counterfactual?.mode!=='DIAGNOSTIC_FIXED_SIGNALS_FIXED_QUANTITIES'||a.gross_counterfactual.executable!==false||!num(s.capital_matched?.net_return_pct))fail();
  if(Object.values(a.cost_components??{}).some(v=>!num(v)||Number(v)<0)||Math.abs(Number(a.net_profit)-(Number(a.gross_counterfactual.profit)-Number(a.charged_costs)-Number(a.hypothetical_liquidation_costs)))>1e-7)fail();
  if(s.efficiency.composite_pct!==null&&(!Number.isFinite(s.efficiency.composite_pct)||!protocol.candidates.includes(n)||s.after_costs['1'].entries===0))fail();
  if(f.evidence_class==='REAL_HISTORICAL_RESEARCH'&&!s.profiling)fail();
  if(s.profiling&&!['p50_signal_ms','p95_signal_ms','max_signal_ms','cpu_seconds_per_10000_bars','peak_rss_mb','hotpath_ops_per_10000_bars','model_calls_per_10000_bars','model_tokens_per_10000_bars','processed_bars'].every(k=>finite(s.profiling[k])))fail();
 }
 return f;
}
export function renderEffectivenessFeed(f,summary,container){
 summary.textContent=`RUN 3 · ${f.evidence_class} · ${f.classification} → ${f.exposure_after_read} · BINANCE BTC/USDT SPOT · ${f.rights_scope} · ${f.period_start_utc} to ${f.period_end_utc}. HISTORICAL / STALE / PAPER · NOT LIVE OR ETORO QUOTE.`;
 container.replaceChildren();const p=text=>{const el=document.createElement('p');el.textContent=text;container.append(el);};const fmt=x=>x===null||x===undefined?'N/A':Number(x).toFixed(4);
 p('Same 1000 USDT capital, max 100 USDT entry, 1 position, long/flat. Common 200h indicator warmup. Same-data frozen controls recomputed; original PR10 October result is a different scenario.');
 for(const n of protocol.candidates){const s=f.strategies[n],m=s.founder,t=s.profiling,e=s.efficiency;
  p(`${n}: Return ${fmt(m.net_return_pct)}% (Δ ${fmt(m.net_return_change_pp)} pp vs ${m.comparison_strategy}); completed trades ${m.completed_round_trips} (Δ ${m.trade_count_change}); Learning A ${fmt(m.learning_option_A_pp_per_iteration)} pp/iteration; Learning B ${m.learning_option_B_fraction===null?'N/A':fmt(Number(m.learning_option_B_fraction)*100)+'%'} loss reduction. Separate efficiency ${fmt(e.composite_pct)}% · ${e.status}. ${s.status}.`);
  p(`Assumed cost stresses 1× / 2× / 5×: ${['1','2','5'].map(x=>fmt(s.after_costs[x].net_return_pct)+'%').join(' / ')}. DD ${fmt(s.after_costs['1'].max_drawdown_pct)}%. Gross diagnostic ${fmt(s.cost_attribution.gross_counterfactual.profit)} USDT; charged costs ${fmt(s.cost_attribution.charged_costs)} USDT; open liquidation costs ${fmt(s.cost_attribution.hypothetical_liquidation_costs)} USDT.`);
  p(t?`Measured signal p95 ${fmt(t.p95_signal_ms)} ms; CPU ${fmt(t.cpu_seconds_per_10000_bars)} s/10k bars; whole-process peak RSS ${fmt(t.peak_rss_mb)} MiB; operations ${fmt(t.hotpath_ops_per_10000_bars)}/10k; model calls/tokens ${t.model_calls_per_10000_bars}/${t.model_tokens_per_10000_bars}. Host-dependent timing, RSS includes input/imports.`:'Signal profiling NOT MEASURED in synthetic contract fixture.');
 }
 for(const n of protocol.controls){const s=f.strategies[n];p(`CONTROL ${n}: net ${fmt(s.after_costs['1'].net_return_pct)}%; completed trades ${s.after_costs['1'].exits}; capital-matched ${fmt(s.capital_matched.net_return_pct)}%. ${s.status}.`);}
 p(`No promotion. Evidence is retrospective and insufficient for validated trading learning. Cash and inactive rules cannot earn learning success. +67% return horizon undefined; +95% efficiency is an aspiration. ${f.attribution}`);
}
