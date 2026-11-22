import protocol from '../genesis_knowledge/evaluation_lab/protocol.json' with {type:'json'};
import pin from './lab-protocol-pin.json' with {type:'json'};
import profile from '../genesis_knowledge/market_replay/vision-profile.json' with {type:'json'};
import catalog from '../genesis_knowledge/market_replay/rights-reviewed.json' with {type:'json'};
const strategies=['genesis_wick','sma_10_30','buy_hold','cash'];
const keys=['schema','mode','broker_enabled','live_execution','ml_training','scope','source','rights_profile_sha256','classification','protocol_sha256','analysis_engine_sha256','period_start_utc','period_end_utc','receipt_utc','feed_status','quality','determinism','hypotheses','strategies','attribution','license','limitations','evidence_class'];
const fail=()=>{throw new Error('Invalid, unregistered or executable evaluation feed');};
const norm=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(norm):Object.fromEntries(Object.keys(v).sort().map(k=>[k,norm(v[k])])):v;
const same=(a,b)=>JSON.stringify(norm(a))===JSON.stringify(norm(b));
const num=v=>typeof v==='string'&&/^-?\d{1,18}(\.\d{1,110})?$/.test(v)&&Number.isFinite(Number(v));
const utc=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v));
export function validateEvaluationFeed(f){
 if(!f||Object.keys(f).length!==keys.length||keys.some(k=>!Object.hasOwn(f,k))||f.schema!=='GenesisEvaluationFeed/1'||f.mode!=='RESEARCH_DIAGNOSTIC'||f.broker_enabled!==false||f.live_execution!==false||f.ml_training!==false||f.scope!==profile.scope||!same(f.source,profile.identity)||f.rights_profile_sha256!==catalog.reviewed_profiles[profile.profile_id].profile_sha256||f.protocol_sha256!==pin.protocol_sha256)fail();
 if(!['EXPOSED_DIAGNOSTIC','DEVELOPMENT','VALIDATION'].includes(f.classification)||!['SYNTHETIC_CONTRACT_FIXTURE','REAL_HISTORICAL_RESEARCH'].includes(f.evidence_class)||f.feed_status!=='HISTORICAL / STALE'||!utc(f.period_start_utc)||!utc(f.period_end_utc)||!utc(f.receipt_utc)||Date.parse(f.period_start_utc)>=Date.parse(f.period_end_utc))fail();
 if(f.evidence_class==='REAL_HISTORICAL_RESEARCH'&&Date.parse(f.receipt_utc)>Date.now())fail();
 const month=f.period_start_utc.slice(0,7);if(protocol.calendar[month]!==f.classification)fail();
 if(!f.quality||!Number.isInteger(f.quality.sample_bars)||f.quality.sample_bars<1||f.quality.sample_bars>10000||f.quality.executable_broker_quote!==false||f.determinism?.runs!==20||f.determinism?.unique_hashes!==1||!/^[a-f0-9]{64}$/.test(f.determinism.output_sha256)||!/^[a-f0-9]{64}$/.test(f.analysis_engine_sha256))fail();
 if(!same(f.hypotheses.registered,protocol.registered_hypotheses)||f.hypotheses.executed!==4||f.hypotheses.budget!==4||f.hypotheses.parameter_search!==false||!same(Object.keys(f.strategies).sort(),strategies.toSorted()))fail();
 for(const name of strategies){
  const r=f.strategies[name],a=r?.audit;
  if(!r||r.schema!=='GenesisStrategyEvaluation/2'||r.strategy!==name||r.classification!==f.classification||!a||a.gross_counterfactual?.mode!=='DIAGNOSTIC_FIXED_SIGNALS_FIXED_QUANTITIES'||a.gross_counterfactual.executable!==false||!num(a.gross_counterfactual.return_pct)||!num(a.net_profit)||!num(a.charged_costs)||!num(a.reconciliation_residual))fail();
  if(!['FAILED_AFTER_COSTS','DIAGNOSTIC_ONLY','INSUFFICIENT_EVIDENCE','RESEARCH_CANDIDATE'].includes(r.promotion?.status)||r.promotion.scope!==profile.scope||r.promotion.live_execution!==false||r.promotion.live_signals!==false||r.promotion.ml_training!==false)fail();
  for(const stress of ['1','2','5']){const x=r.after_costs?.[stress];if(!x||!num(x.net_return_pct)||!num(x.equity)||!num(x.max_drawdown_pct)||!Number.isInteger(x.entries)||x.entries<0||x.entries>10000)fail();}
  if(!num(r.risk_matched?.scale)||Number(r.risk_matched.scale)>1||Number(r.risk_matched.scale)<0||!num(r.risk_matched.net_return_pct)||!Array.isArray(r.equity_curve)||r.equity_curve.length>100||r.equity_curve.some(p=>!utc(p.utc)||!num(p.equity)))fail();
  for(const ci of Object.values(r.paired_block_bootstrap??{}))if(ci.method!==protocol.bootstrap.method||ci.seed!==protocol.bootstrap.seed||ci.resamples!==1000||(!Array.isArray(ci.interval)&&ci.interval!==null)||(Array.isArray(ci.interval)&&(!num(ci.interval[0])||!num(ci.interval[1]))))fail();
  if(!Array.isArray(a.histogram?.counts)||a.histogram.counts.length!==6||a.histogram.counts.some(n=>!Number.isInteger(n)||n<0)||a.histogram.counts.reduce((n,x)=>n+x,0)!==a.statistics.closed_trades)fail();
 }
 return f;
}
export function renderEvaluationFeed(f,summary,container){
 const g=f.strategies.genesis_wick,a=g.audit,net=g.after_costs['1'];
 summary.textContent=`GENESIS EVALUATION LAB · ${f.evidence_class} · ${f.classification} / KNOWN AFTER READ · BINANCE BTC/USDT SPOT · ${f.scope} · ${f.period_start_utc} to ${f.period_end_utc} · HISTORICAL / STALE · NOT LIVE / NOT ETORO QUOTE. Promotion: ${g.promotion.status}.`;
 container.replaceChildren();
 const paragraph=text=>{const p=document.createElement('p');p.textContent=text;container.append(p);};
 const number=v=>v===null?'unavailable':Number(v).toFixed(6);
 paragraph(`After assumed costs: Genesis ${number(net.net_return_pct)}% · cash ${number(f.strategies.cash.after_costs['1'].net_return_pct)}% · downscaled capital-matched buy/hold ${number(f.strategies.buy_hold.risk_matched.net_return_pct)}%. This matches time-weighted capital, not volatility risk.`);
 paragraph(`Identical-signal/quantity gross: ${number(a.gross_counterfactual.profit)} USDT (0× diagnostic only). Fees ${number(a.cost_components.fee??'0')} · modeled half-spread ${number(a.cost_components.half_spread??'0')} · slippage ${number(a.cost_components.slippage??'0')}. Net ${number(a.net_profit)} USDT. Accounting residual ${Number(a.reconciliation_residual).toExponential(2)} USDT.`);
 paragraph(`${a.statistics.closed_trades} closed trades · equity ${number(net.equity)} USDT · drawdown ${number(net.max_drawdown_pct)}% · median hold ${a.statistics.median_hold_seconds??'unavailable'}s · expectancy ${number(a.statistics.expectancy_usdt)} USDT/trade. Intrabar MFE/MAE and stop-fill order unavailable.`);
 const histogram=document.createElement('figure');histogram.style.margin='12px 0';const caption=document.createElement('figcaption');caption.textContent='Net closed-trade P&L (USDT) · count';histogram.append(caption);
 const peak=Math.max(1,...a.histogram.counts);
 const labels=['≤ −1','(−1, −0.5]','(−0.5, 0]','(0, 0.5]','(0.5, 1]','> 1'];
 a.histogram.counts.forEach((n,i)=>{
  const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:6.5em minmax(0,1fr) 3ch;gap:6px;align-items:center;margin:4px 0';
  const label=document.createElement('span');label.textContent=labels[i];label.style.whiteSpace='nowrap';
  const track=document.createElement('div');track.style.cssText='background:#11272c;height:12px';track.setAttribute('aria-hidden','true');
  const bar=document.createElement('div');bar.style.cssText=`background:#347a86;height:100%;width:${n/peak*100}%`;track.append(bar);
  const count=document.createElement('span');count.textContent=String(n);count.style.textAlign='right';row.append(label,track,count);histogram.append(row);
 });container.append(histogram);
 const eligible=Object.entries(a.segments.trend??{}).filter(([,b])=>!b.small_sample).sort(([,a],[,b])=>Number(a.mean_net_pnl)-Number(b.mean_net_pnl));
 paragraph(`Past-only trend bins: weakest ${eligible[0]?.[0]??'insufficient sample'}; strongest ${eligible.at(-1)?.[0]??'insufficient sample'}. Ex-post diagnosis, no tuned filter or promotion.`);
 const ci=g.paired_block_bootstrap.buy_hold;paragraph(`Paired UTC-day block bootstrap vs capital-matched buy/hold: ${ci.blocks} blocks, seed ${ci.seed}, ${ci.resamples} resamples; ${ci.interval?ci.interval.map(number).join(' to ')+' percentage points':'insufficient blocks'}. Descriptive exposed-history interval; cross-day dependence and power unresolved. No Sharpe or probability-of-profit claim.`);
 for(const s of strategies){const r=f.strategies[s];paragraph(`${s}: 1× / 2× / 5× net ${['1','2','5'].map(m=>number(r.after_costs[m].net_return_pct)+'%').join(' / ')} · ${r.promotion.status}`);}
 paragraph(`Four registered hypotheses, no parameter search. October is exposed; historical validation is not a sealed forward holdout. ${f.attribution} ${f.license}. No live execution, live signals or training authority.`);
}
