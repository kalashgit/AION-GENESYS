// Local artifact inspection only. No fetch, broker, model or write controls.
export function validateInspection(r){
 if(!r || r.schema!=='GenesisFEAT02Campaign/1' || !/^[0-9a-f]{40}$/.test(r.source_commit) || !/^[0-9a-f]{64}$/.test(r.registry_sha256) ||
    r.holdout_access!==false || r.can_promote!==false || r.live_orders!==0 || r.model_calls!==0 || r.training_runs!==0 ||
    !Array.isArray(r.summary) || r.summary.length!==21 || !Array.isArray(r.worlds) || r.worlds.length!==15)
  throw new Error('Invalid or unsafe research artifact');
 for(const x of r.summary){if(!['genesis_ema','rsi_filter','atr_cost_filter','donchian_retest','atr_exit','cash','capped_passive'].includes(x.strategy) ||
   ![1,2,5].includes(x.cost_multiplier) || typeof x.mean_net_pct!=='string' || !Number.isFinite(Number(x.mean_net_pct)))throw new Error('Invalid result');}
 return r;
}
export function renderInspection(report,container){
 const r=validateInspection(report); container.replaceChildren();
 const text=(tag,value,parent=container)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;};
 text('h2',`${r.trial_count} paired paper trials · ${r.experiment_id}`);
 text('p',`Source commit ${r.source_commit} · registry ${r.registry_sha256}. Local file content is not independent attestation.`);
 const section=text('section','');text('h2','After-cost portfolio outcomes',section);
 const scroll=text('div','',section);scroll.className='scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','Scrollable results');
 const table=text('table','',scroll);const head=text('tr','',text('thead','',table));
 for(const h of ['Costs','Strategy','Mean net %','Round trips','Positive worlds','≥5% worlds']){const th=text('th',h,head);th.scope='col';}
 const body=text('tbody','',table);
 for(const x of r.summary){const tr=text('tr','',body);for(const v of [x.cost_multiplier+'×',x.strategy,Number(x.mean_net_pct).toFixed(6)+'%',x.completed_round_trips,x.positive_worlds+'/15',x.target_5pct_worlds+'/15'])text('td',String(v),tr);}
 text('p','The ATR cost filter may abstain from every trade. Matching cash is not demonstrated profitable prediction. Differences versus PR84 worlds include different seeds; compare strategies on paired worlds above.');
 text('h2','Review and external evidence');
 text('p',`Backtrader MCP: ${r.backtrader_mcp} · Langfuse: ${r.langfuse}. Sharpe, Sortino and Calmar: N/A at this horizon. Forecast decision accuracy: not estimated.`);
 text('pre',JSON.stringify(r.system2_proposal,null,2));
 text('h2','Runner latency');text('pre',JSON.stringify(r.benchmark,null,2));
 text('p',(r.limitations||[]).join(' '));
}
if(typeof document!=='undefined'){
 const input=document.querySelector('#report');
 input?.addEventListener('change',async()=>{const status=document.querySelector('#status'),container=document.querySelector('#inspection');
  try{const file=input.files[0];if(!file || file.size>4_000_000)throw new Error('Choose an inspection JSON under 4 MB');
   renderInspection(JSON.parse(await file.text()),container);status.textContent='Local synthetic artifact loaded · no external upload';
  }catch(e){container.replaceChildren();status.textContent=e.message;}
 });
}
