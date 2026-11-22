import {validateResearchEnvelope} from './research-contract.js';
import {renderResearchEnvelope} from './research-view.js';
import { validateCampaignFeed, renderCampaignFeed } from './campaign-feed.js';
import { validateEffectivenessFeed, renderEffectivenessFeed } from './effectiveness-feed.js';
import { validateEvaluationFeed, renderEvaluationFeed } from './evaluation-feed.js';
import { validateAuthorizedFeed, renderAuthorizedFeed } from './authorized-feed.js';
import { emptyPaper, loadPaper, paperFill, paperSummary } from './paper-ledger.js';
export const MAX_FEED_BYTES=512*1024;
const identity={provider:'COINBASE_EXCHANGE',venue:'COINBASE_EXCHANGE',product:'BTC-USD',price_basis:'SPOT_TRADE_OHLC',quote_currency:'USD',volume_basis:'BTC_BASE_UNITS',broker:null,executable_quote:false,spread_supplied:false};
export function validatePaperFeed(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_FEED_BYTES)throw new Error('Snapshot too large');
 const f=JSON.parse(raw);
 if(f?.schema==='GenesisEffectivenessFeed/1')return validateEffectivenessFeed(f);
 if(f?.schema==='GenesisEvaluationFeed/1')return validateEvaluationFeed(f);
 if(f?.schema==='GenesisPaperFeed/2')return validateAuthorizedFeed(f);
 const fields='schema,mode,broker_enabled,data_class,source,receipt_utc,source_cutoff_utc,feed_status,timeframe_seconds,raw_sha256,quality,protocol,strategy_state,strategies,paper,equity_curve,sensitivity,determinism'.split(',');
 if(!f||typeof f!=='object'||Object.keys(f).length!==fields.length||fields.some(k=>!Object.hasOwn(f,k)))throw new Error('Invalid snapshot schema fields');
 if(f.schema!=='GenesisPaperFeed/1'||f.mode!=='REPLAY'||f.broker_enabled!==false||!['HISTORICAL_RECONSTRUCTION','SYNTHETIC_FIXTURE'].includes(f.data_class)||
 f.feed_status!=='HISTORICAL / STALE'||!f.source||Object.keys(identity).some(k=>f.source[k]!==identity[k])||Object.keys(f.source).length!==Object.keys(identity).length||
 !/^\d{4}-\d\d-\d\dT.*Z$/.test(f.receipt_utc)||!Number.isFinite(Date.parse(f.receipt_utc))||![60,300,900,3600,21600,86400].includes(f.timeframe_seconds)||
 !f.quality||!Number.isInteger(f.quality.missing_intervals)||f.quality.missing_intervals<0||!/^[a-f0-9]{64}$/.test(f.raw_sha256)||!f.protocol||f.protocol.trust!=='EXPLORATORY_NOT_SEALED'||
 !f.strategies||!f.paper||!Array.isArray(f.equity_curve)||f.equity_curve.length>300||!f.determinism||f.determinism.runs!==20||f.determinism.unique_hashes!==1)throw new Error('Invalid source or paper feed contract');
 const numeric=v=>typeof v==='string'&&/^-?\d{1,18}(\.\d{1,50})?$/.test(v)&&Number.isFinite(Number(v));
 for(const name of ['genesis_wick','buy_hold','cash','sma_10_30']){
  const r=f.strategies[name];
  if(!r||r.strategy!==name||r.broker_enabled!==false||r.mode!=='REPLAY'||!['EXPLORATORY_HISTORICAL_RESEARCH','BLOCKED_PROVIDER_AI_TERMS','INSUFFICIENT_MARKET_DATA','INSUFFICIENT_EXECUTION_DATA'].includes(r.status)||
  (r.net_return_pct!==null&&!numeric(r.net_return_pct))||(r.status!=='EXPLORATORY_HISTORICAL_RESEARCH'&&r.net_return_pct!==null))throw new Error('Invalid performance contract');
  if(f.data_class==='HISTORICAL_RECONSTRUCTION'&&['genesis_wick','sma_10_30'].includes(name)&&r.status!=='BLOCKED_PROVIDER_AI_TERMS')throw new Error('Provider rights violation');
  if(r.status==='EXPLORATORY_HISTORICAL_RESEARCH'&&(['cash','equity','units','max_drawdown_pct','realized_pnl','unrealized_pnl'].some(k=>!numeric(r[k]))||!Number.isInteger(r.entries)||r.entries<0||r.entries>300||!Number.isInteger(r.exits)||r.exits<0||r.exits>300))throw new Error('Invalid portfolio accounting fields');
 }
 if(f.source_cutoff_utc!==null&&(!Number.isFinite(Date.parse(f.source_cutoff_utc))||!f.source_cutoff_utc.endsWith('Z')||Date.parse(f.source_cutoff_utc)>Date.parse(f.receipt_utc)))throw new Error('Invalid source cutoff');
 for(const row of f.equity_curve)if(!row||!numeric(row.equity)||!numeric(row.drawdown_pct)||!Number.isFinite(Date.parse(row.utc)))throw new Error('Invalid equity curve');
 for(const m of ['2','5'])if(!f.sensitivity?.[m]||!f.sensitivity[m].buy_hold||!(f.sensitivity[m].buy_hold.net_return_pct===null||numeric(f.sensitivity[m].buy_hold.net_return_pct)))throw new Error('Invalid cost sensitivity');
 if(JSON.stringify(f.paper)!==JSON.stringify(f.strategies.buy_hold))throw new Error('Mismatched portfolio');return f;
}
export function attachPaperPanel(getContext){
 const $=id=>document.getElementById(id),key='aion.manual.paper.v1';
 let paper=emptyPaper(),pending=null,quote=null,storageValid=true;
 try{const raw=localStorage.getItem(key);if(raw!==null)paper=loadPaper(raw);}catch{storageValid=false;$('paperNotice').textContent='Stored journal rejected. Confirm Reset before practicing.';}
 const money=v=>v===null?'unknown':'$'+v.toFixed(2);
 function persist(){try{localStorage.setItem(key,JSON.stringify(paper));}catch{$('paperNotice').textContent='Storage unavailable: session only. Export before closing.';}}
 function fresh(){const c=getContext(),now=Date.now();return quote&&c.market==='BTC-USD'&&c.live&&now>=quote.receivedMs&&now-quote.receivedMs<=15000&&now>=quote.sourceMs&&now-quote.sourceMs<=15000;}
 function observe(){
  const c=getContext(),ok=fresh();
  $('paperLive').textContent=`BTC-USD paper · ${c.market} ${c.seconds}s chart · ${ok?'LIVE':quote?'STALE':'OFFLINE'} · receipt ${quote?new Date(quote.receivedMs).toISOString():'none'} UTC`;
  if(pending&&(c.market!=='BTC-USD'||Date.now()>(Math.floor(pending.decisionMs/60000)+1)*60000+15000)){pending=null;$('paperNotice').textContent='Paper intent skipped: market changed or no timely next-minute observation.';}
  const s=paperSummary(paper,ok?quote.price:null);
  $('paperBalance').textContent=`Cash ${money(s.cash)} · Equity ${money(s.equity)} · BTC ${s.units.toFixed(8)} · P&L ${money(s.pnl)} · Fill-sampled DD ${s.drawdownPct===null?'unknown':s.drawdownPct.toFixed(3)+'%'} · ${s.events} fills`;
  $('paperBuy').disabled=!storageValid||!ok||!!pending||s.units>0;$('paperClose').disabled=!storageValid||!ok||!!pending||s.units===0;
 }
 function onTick(tick){
  if(tick.product!=='BTC-USD')return;
  try{paperSummary(emptyPaper(),tick.price);}catch{return;}
  quote=tick;
  if(pending&&tick.sourceMs>=(Math.floor(pending.decisionMs/60000)+1)*60000){
   try{paper=paperFill(paper,{...tick,...pending});persist();$('paperNotice').textContent='SIMULATED / NOT BROKER FILLED. First observed next-minute trade plus assumed costs.';}catch{$('paperNotice').textContent='Paper intent rejected: stale, gapped or invalid next-minute observation.';}
   pending=null;
  }observe();
 }
 for(const[id,action]of[['paperBuy','BUY'],['paperClose','CLOSE']])$(id).addEventListener('click',()=>{
  if(!storageValid||!fresh()||pending)return;pending={action,decisionMs:Date.now()};$('paperNotice').textContent=`${action} pending: first fresh next UTC minute observation. Skips after 15s; reload cancels intent.`;observe();
 });
 $('paperReset').addEventListener('click',()=>{if(!window.confirm('Reset local simulated portfolio to 1000 USD PAPER and erase its journal?'))return;paper=emptyPaper();pending=null;storageValid=true;persist();$('paperNotice').textContent='Reset: 1000 USD PAPER. No real account balance.';observe();});
 $('paperExport').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(paper)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='manual-paper-local-only.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 $('paperLoad').addEventListener('click',()=>$('paperFile').click());
 $('paperFile').addEventListener('change',async event=>{
  try{
   const file=event.target.files?.[0];if(!file||file.size>MAX_FEED_BYTES)throw new Error('Snapshot too large');const raw=await file.text();const parsed=JSON.parse(raw);
   if(parsed?.schema==='ResearchEnvelope/1'){const e=await validateResearchEnvelope(raw);if(e.tenant!=='owner')throw new Error('Cross-tenant local research');renderResearchEnvelope(e,$('paperSnapshot'),$('paperComparison'));return;}
   if(parsed?.schema==='CampaignResearchCycle/1'){renderCampaignFeed(await validateCampaignFeed(parsed),$('paperSnapshot'),$('paperComparison'));return;}
   const f=validatePaperFeed(raw);
   if(f.schema==='GenesisEffectivenessFeed/1'){renderEffectivenessFeed(f,$('paperSnapshot'),$('paperComparison'));return;}
   if(f.schema==='GenesisEvaluationFeed/1'){renderEvaluationFeed(f,$('paperSnapshot'),$('paperComparison'));return;}
   if(f.schema==='GenesisPaperFeed/2'){renderAuthorizedFeed(f,$('paperSnapshot'),$('paperComparison'));return;}
   $('paperSnapshot').textContent=`${f.data_class} · HISTORICAL / STALE · ${f.timeframe_seconds}s · receipt ${f.receipt_utc} · cutoff ${f.source_cutoff_utc} · ${f.quality.missing_intervals} missing intervals · ${f.protocol.development_bars} development / ${f.protocol.evaluation_bars} evaluation bars. Not sealed.`;
   $('paperComparison').replaceChildren();
   for(const name of ['genesis_wick','buy_hold','cash','sma_10_30']){const r=f.strategies[name],row=document.createElement('p');row.textContent=`${name}: ${r.net_return_pct===null?r.status:Number(r.net_return_pct).toFixed(4)+'% net hypothetical · '+r.entries+' entries'} · ${r.last_reason||r.reason||r.status}`;$('paperComparison').append(row);}
   const r=f.paper,detail=document.createElement('p');
   detail.textContent=r.equity===undefined?'No numerical portfolio: '+r.status:`Historical paper: cash $${Number(r.cash).toFixed(2)} · equity $${Number(r.equity).toFixed(2)} · BTC ${Number(r.units).toFixed(8)} · max DD ${Number(r.max_drawdown_pct).toFixed(4)}%. Capped buy/hold allocation; ${f.equity_curve.length} equity marks.`;
   $('paperComparison').append(detail);
   const stress=document.createElement('p');stress.textContent='Assumed costs · buy/hold net at 2× / 5×: '+['2','5'].map(m=>f.sensitivity[m].buy_hold.net_return_pct===null?'unavailable':Number(f.sensitivity[m].buy_hold.net_return_pct).toFixed(4)+'%').join(' / ');$('paperComparison').append(stress);
  }catch(err){$('paperComparison').replaceChildren();$('paperSnapshot').textContent=`Snapshot rejected: ${err.message}`;}
 });
 observe();setInterval(observe,1000);return{onTick,observe};
}
