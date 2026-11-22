// Independent repository review catalog, never authority supplied by a feed file.
import visionProfile from '../genesis_knowledge/market_replay/vision-profile.json' with { type: 'json' };
import catalog from '../genesis_knowledge/market_replay/rights-reviewed.json' with { type: 'json' };
const names=['genesis_wick','buy_hold','cash','sma_10_30'];
const fields=['schema','mode','broker_enabled','data_class','real_evaluation','source','rights','receipt_utc','source_cutoff_utc','feed_status','quality','protocol','equity_curve','determinism','strategies','sensitivity'];
const fail=()=>{throw new Error('Unverified rights, identity or research feed contract');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const same=(a,b)=>JSON.stringify(sort(a))===JSON.stringify(sort(b));
function sort(v){if(Array.isArray(v))return v.map(sort);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])]));return v;}
const number=v=>typeof v==='string'&&/^-?\d{1,18}(\.\d{1,50})?$/.test(v)&&Number.isFinite(Number(v));
const utc=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v));
export function validateAuthorizedFeed(f){
 if(!exact(f,fields)||f.schema!=='GenesisPaperFeed/2'||f.mode!=='REPLAY'||f.broker_enabled!==false||f.feed_status!=='HISTORICAL / STALE')fail();
 const rights=f.rights,review=catalog.reviewed_profiles[rights?.profile_id];
 const vision=rights?.profile_id===visionProfile.profile_id&&review?.status==='PERSONAL_NONPRODUCTION_BACKTEST_ONLY';
 const maxBars=vision?10000:300;
 if(!review||!exact(rights,[...Object.keys(review),'profile_id',...(vision?['acceptance_receipt_sha256']:[])])||Object.keys(review).some(k=>!same(review[k],rights[k]))||!same(f.source,review.identity))fail();
 if(['provider','venue'].some(k=>/COINBASE|ETORO/.test(f.source[k])))fail();
 if(!utc(review.verified_utc)||Date.parse(review.verified_utc)>Date.now()||!utc(review.valid_until_utc)||Date.parse(review.valid_until_utc)<=Date.now())fail();
 const synthetic=review.status==='VERIFIED_SYNTHETIC_ONLY';
 if(review.status!==(synthetic?'VERIFIED_SYNTHETIC_ONLY':vision?'PERSONAL_NONPRODUCTION_BACKTEST_ONLY':'VERIFIED_INTERNAL_RESEARCH')||
 f.data_class!==(synthetic?'SYNTHETIC_FIXTURE':'HISTORICAL_RECONSTRUCTION')||
 f.real_evaluation!==(synthetic?'REAL_EVALUATION_NOT_EXECUTED':vision?'PERSONAL_NONPRODUCTION_HISTORICAL_EVALUATION':'AUTHORIZED_HISTORICAL_EVALUATION'))fail();
 if(!utc(f.receipt_utc)||Date.parse(f.receipt_utc)>Date.now()||
 (f.source_cutoff_utc!==null&&(!utc(f.source_cutoff_utc)||Date.parse(f.source_cutoff_utc)>Date.parse(f.receipt_utc))))fail();
 const p=f.protocol;
 if(vision&&(!same(f.source,visionProfile.identity)||p?.rights_scope!=='PERSONAL_NONPRODUCTION_BACKTEST_ONLY'||p?.owner_terms_opt_in!==true||p?.official_checksum_verified!==true||p?.live_execution!==false||p?.live_signals!==false||p?.ml_training!==false||p?.terms_url!==visionProfile.dataset_terms_url||p?.terms_version!==visionProfile.dataset_terms_version||p?.license!==visionProfile.license||p?.attribution!==visionProfile.attribution||! /^[a-f0-9]{64}$/.test(rights.acceptance_receipt_sha256)||rights.acceptance_receipt_sha256!==p?.acceptance_receipt_sha256))fail();
 if(!p||p.schema!==(vision?'VisionReplayProtocol/1':'AuthorizedReplayProtocol/1')||p.trust!=='EXPLORATORY_NOT_SEALED'||p.profile_sha256!==review.profile_sha256||
 !same(p.identity,f.source)||p.scope!==f.data_class||p.receipt_utc!==f.receipt_utc||!utc(p.start_utc)||!utc(p.development_end_utc)||!utc(p.evaluation_end_utc)||
 !(Date.parse(p.start_utc)<Date.parse(p.development_end_utc)&&Date.parse(p.development_end_utc)<Date.parse(p.evaluation_end_utc))||
 !Number.isInteger(p.development_bars)||!Number.isInteger(p.evaluation_bars)||p.development_bars<0||p.evaluation_bars<0||p.development_bars+p.evaluation_bars>maxBars)fail();
 if(!f.quality||!Number.isInteger(f.quality.sample_bars)||f.quality.sample_bars!==p.development_bars+p.evaluation_bars||
 !Number.isInteger(f.quality.missing_intervals)||f.quality.missing_intervals<0||f.quality.executable_broker_quote!==false)fail();
 if(!f.determinism||f.determinism.runs!==20||f.determinism.unique_hashes!==1||!/^[a-f0-9]{64}$/.test(f.determinism.output_sha256))fail();
 function results(group,stress){
  if(!exact(group,names))fail();
  for(const name of names){
   const r=group[name];
   if(!r||r.schema!=='AuthorizedPaperLedger/1'||r.strategy!==name||r.mode!=='REPLAY'||r.broker_enabled!==false||
   !same(r.market_identity,f.source)||r.stress!==stress||!same(r.cost_assumptions,{...p.costs,market_identity:f.source,quote_currency:f.source.quote})||!r.outcomes||typeof r.outcomes.confidence!=='string'||!['EXPLORATORY_HISTORICAL_RESEARCH','INSUFFICIENT_MARKET_DATA','INSUFFICIENT_EXECUTION_DATA'].includes(r.status))fail();
   if(vision&&(r.usage_scope!=='PERSONAL_NONPRODUCTION_BACKTEST_ONLY'||r.live_execution!==false||r.ml_training!==false))fail();
   if(r.status==='EXPLORATORY_HISTORICAL_RESEARCH'){
    if(['net_return_pct','cash','equity','units','max_drawdown_pct'].some(k=>!number(r[k]))||!Number.isInteger(r.entries)||r.entries<0||r.entries>maxBars)fail();
   }else if(r.net_return_pct!==null)fail();
  }
 }
 results(f.strategies,1);if(!exact(f.sensitivity,['2','5']))fail();results(f.sensitivity['2'],2);results(f.sensitivity['5'],5);
 if(!Array.isArray(f.equity_curve)||f.equity_curve.length>300||f.equity_curve.some(r=>!utc(r.utc)||!number(r.equity)||!number(r.drawdown_pct)))fail();
 return f;
}
export function renderAuthorizedFeed(f,summary,comparison){
 const i=f.source,q=i.quote;
 const vision=f.rights.status==='PERSONAL_NONPRODUCTION_BACKTEST_ONLY';
 summary.textContent=(vision?`BINANCE BTC/USDT SPOT — HISTORICAL PERSONAL BACKTEST — NOT LIVE — NOT ETORO QUOTE. Period ${f.protocol.start_utc} to ${f.protocol.evaluation_end_utc}; later evaluation ${f.protocol.development_end_utc} to ${f.protocol.evaluation_end_utc}. `:'')+`RESEARCH MARKET: ${i.provider} / ${i.venue} / ${i.symbol} ${i.instrument_type} ${i.price_basis} · ${i.interval_seconds}s · currency ${q} · ${f.data_class} · rights ${f.rights.status} · ${f.quality.sample_bars} sample bars · ${f.quality.missing_intervals} missing · HISTORICAL / STALE · receipt ${f.receipt_utc} · cutoff ${f.source_cutoff_utc}. Separate from Coinbase live chart and eToro brokerage. NOT A BROKER QUOTE. ${f.real_evaluation}`;
 comparison.replaceChildren();
 if(vision){const note=document.createElement('p');note.textContent='Personal non-production historical research only. Dataset-derived results must not power live signals, execution or model training. Next: separate authorized eToro read-only shadow, then confirmed demo rehearsal; real money needs separate approval. '+f.protocol.attribution+' '+f.protocol.license;comparison.append(note);}
 for(const name of names){const r=f.strategies[name],row=document.createElement('p');row.textContent=`${name}: ${r.net_return_pct===null?r.status:Number(r.net_return_pct).toFixed(4)+'% net hypothetical · equity '+Number(r.equity).toFixed(2)+' '+q+' · max DD '+Number(r.max_drawdown_pct).toFixed(4)+'% · '+r.entries+' entries'} · ${r.outcomes.confidence}`;comparison.append(row);}
 const row=document.createElement('p');row.textContent=`${f.protocol.development_bars} development / ${f.protocol.evaluation_bars} evaluation bars · exploratory, not sealed · assumed fee ${f.protocol.costs.fee_bps}, slippage ${f.protocol.costs.slippage_bps}, full spread ${f.protocol.costs.spread_bps??'unknown'} bps. 2× / 5× Genesis net: `+['2','5'].map(m=>{const r=f.sensitivity[m].genesis_wick;return r.net_return_pct===null?r.status:Number(r.net_return_pct).toFixed(4)+'%';}).join(' / ');comparison.append(row);
}
