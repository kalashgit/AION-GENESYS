"""Locked strategy iteration, rights-aware local historical evaluation only."""
import csv,io,json,time
from dataclasses import replace
from decimal import Decimal as D
from pathlib import Path
from ..market_replay import vision
from ..market_replay.observations import Error,canonical,sha,utc,write_new
from ..evaluation_lab import archives as prior_archives
from ..evaluation_lab.engine import validate_protocol as prior_validate,PROTOCOL_HASH as PRIOR_HASH,audit_strategy,risk_match,bootstrap,daily
from . import archives
from .signals import IDS,CANDIDATES
from .replay import replay
from .profiling import profile
from .metrics import founder,efficiency

ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).parent
PROTOCOL=json.loads((HERE/'protocol.json').read_bytes());PROTOCOL_HASH=sha(canonical(PROTOCOL))

def validate_protocol():
 prior_validate()
 for filename,key in [('run3_registration.json','registration_sha256'),('run3_simple_baselines_amendment.json','amendment_sha256')]:
  if sha((HERE/filename).read_bytes())!=PROTOCOL[key]:raise Error('REGISTRATION_CHANGED')
 if PROTOCOL['candidates']!=list(CANDIDATES) or PROTOCOL['candidate_budget']!=3 or PROTOCOL['independent_control_budget']!=2:raise Error('TRIAL_BUDGET_CHANGED')
 lock=json.loads((HERE/'implementation.lock.json').read_bytes())
 if lock['protocol_sha256']!=PROTOCOL_HASH:raise Error('PROTOCOL_CHANGED')
 for p,h in lock['source_hashes'].items():
  if sha((ROOT/p).read_bytes())!=h:raise Error('REGISTERED_IMPLEMENTATION_CHANGED:'+p)
 return lock

def classification(month):
 if month not in PROTOCOL['calendar']:raise Error('UNREGISTERED_OR_RESERVED_PERIOD')
 return PROTOCOL['calendar'][month]

def deterministic(obs,names=IDS,*,prefix=(),repeats=20):
 first=None;hashes=[]
 for _ in range(repeats):
  result={n:{str(m):replay(obs,n,stress=m,warmup_bars=prefix) for m in (1,2,5)} for n in names}
  hashes.append(sha(canonical(result)))
  if first is None:first=result
 if len(set(hashes))!=1:raise Error('NONDETERMINISTIC_REPLAY')
 return first,{'runs':repeats,'unique_hashes':len(set(hashes)),'output_sha256':hashes[0],'scope':'all decisions, journal events, equity curves, 1x/2x/5x; excludes telemetry'}

def scenario(obs):
 # Shared 50 closed UTC-aligned 4h bars for all strategies before scoring; no fitting.
 start=obs.start+50*14400
 prefix=tuple(b for b in obs.bars if b.time<start);bars=tuple(b for b in obs.bars if start<=b.time<obs.end)
 if len(prefix)!=2400 or len(bars)<1000 or any(b.time-a.time!=300 for a,b in zip(obs.bars,obs.bars[1:])):raise Error('COMMON_WARMUP_OR_COMPLETE_SCENARIO_REQUIRED')
 return replace(obs,bars=bars,start=start),prefix

def evaluate(obs,directory,month,*,with_profile=True):
 dest=Path(directory);dest.mkdir(mode=0o700,parents=True,exist_ok=False);started=time.perf_counter();cpu=time.process_time()
 evaluation,prefix=scenario(obs);results,det=deterministic(evaluation,prefix=prefix)
 replay_wall=time.perf_counter()-started;replay_cpu=time.process_time()-cpu
 telemetry=profile(evaluation,prefix,results,dest) if with_profile else None
 matched=risk_match(evaluation,{n:r['1'] for n,r in results.items()});strategies={}
 for n,r in results.items():
  audit=audit_strategy(evaluation,r['1']);old_name='sma_10_30' if n=='sma_hysteresis_v1' else 'genesis_wick';old=results[old_name]['1']
  metrics=founder(r['1'],old);metrics.update(comparable=n in CANDIDATES,comparison_strategy=old_name)
  eff=efficiency(old['net_return_pct'],r['1']['net_return_pct'],old['entries'],r['1']['entries'],telemetry['strategies'][old_name] if telemetry else {},telemetry['strategies'][n] if telemetry else {}) if n in CANDIDATES else {'composite_pct':None,'status':'INELIGIBLE_CONTROL_NOT_STRATEGY_REVISION'}
  if n not in CANDIDATES:metrics.update(learning_option_A_pp_per_iteration=None,learning_option_B_fraction=None)
  status='FAILED_AFTER_COSTS' if D(r['1']['net_return_pct'])<=0 else 'INSUFFICIENT_EVIDENCE'
  if n=='cash' or r['1']['entries']==0:status='DIAGNOSTIC_ONLY'
  costs={k:audit[k] for k in ('net_profit','gross_counterfactual','cost_components','charged_costs','hypothetical_liquidation_costs','reconciliation_residual','realized_pnl','unrealized_pnl')}
  costs['gross_counterfactual']={k:v for k,v in costs['gross_counterfactual'].items() if k!='curve'}
  paired={b:bootstrap({day:str(D(value)-D(daily(matched[b]['curve']).get(day,'0'))) for day,value in daily(matched[n]['curve']).items()}) for b in ('cash','buy_hold','sma_10_30')}
  strategies[n]={'candidate_version':n,'role':'GENESIS_CANDIDATE' if n in CANDIDATES else 'INDEPENDENT_CONTROL','status':status,'promotion':'NONE; RETROSPECTIVE_NONPRODUCTION_ONLY',
   'founder':metrics,'efficiency':eff,'after_costs':{m:{k:x[k] for k in ('net_return_pct','equity','entries','exits','max_drawdown_pct','time_in_market_pct','total_costs','liquidation_costs_assumed','suppressed_signals')} for m,x in r.items()},
   'cost_attribution':costs,'statistics':audit['statistics'],'capital_matched':{k:v for k,v in matched[n].items() if k!='curve'},'paired_bootstrap':paired,
   'profiling':telemetry['strategies'][n] if telemetry else None}
  write_new(dest/(n+'-ledger.json'),canonical(r));write_new(dest/(n+'-audit.json'),canonical(audit))
 report={'schema':'GenesisEffectivenessFeed/1','run_id':PROTOCOL['experiment_id'],'protocol_sha256':PROTOCOL_HASH,'implementation_sha256':sha(canonical(validate_protocol())),
  'source':vision.IDENTITY,'rights_scope':vision.SCOPE,'rights_profile_sha256':vision.PROFILE_HASH,'simulated':True,'broker_enabled':False,'live_signals':False,'ml_training':False,
  'evidence_class':'REAL_HISTORICAL_RESEARCH','classification':classification(month),'exposure_after_read':'EXPOSED_RETROSPECTIVE / KNOWN_OUTCOME','month':month,
  'period_start_utc':utc(evaluation.start),'period_end_utc':utc(evaluation.end),'receipt_utc':utc(obs.received),'raw_sha256':obs.raw_sha256,
  'sample_bars':len(evaluation.bars),'prewarm_bars':len(prefix),'initial_cash':'1000','entry_budget':'100','costs':PROTOCOL['costs'],'strategies':strategies,'determinism':det,
  'telemetry_method':{k:v for k,v in telemetry.items() if k!='strategies'} if telemetry else None,
  'research_job':{'replay_20x_wall_seconds':replay_wall,'replay_20x_cpu_seconds':replay_cpu,'end_to_end_wall_seconds':time.perf_counter()-started},
  'trial_budget':{'genesis_candidates':3,'independent_controls':2,'frozen_controls':4,'parameter_search':False},
  'limitations':['All six months retrospective; July-October previously exposed; May/June become exposed on read. No sealed or forward evidence.','Shared post-200h scenario differs from PR10 windows. Recomputed same-input frozen baseline is the comparator.','RSS is whole process; timing is host dependent; operation counters are declared work events, not hardware instructions.','Capital matching is ex-post downscale, not volatility parity. No control copied into Genesis.','Model calls/tokens zero; assistant engineering tokens and wall effort NOT_MEASURED. No Sharpe, annualization or guaranteed return.'],
  'attribution':'Binance Vision / binance-public-data; validation and aggregate personal historical simulation. CC BY-NC-SA 4.0 subject to Dataset Terms v1.0 and Binance Terms of Use; no endorsement.'}
 write_new(dest/'feed.json',canonical(report));return report

def run(directory,*,prior_root,october,challenge_root,accept=False,fetch_challenges=False):
 vision.require_acceptance(accept);lock=validate_protocol();dest=Path(directory);dest.mkdir(mode=0o700,parents=True,exist_ok=False)
 events=[];out=[];start=time.perf_counter()
 def log(kind,**kwargs):
  e={'kind':kind,'utc':utc(int(time.time())),'previous_sha256':sha(canonical(events[-1])) if events else PROTOCOL_HASH,**kwargs};events.append(e)
  with (dest/'events.jsonl').open('ab') as file:file.write(canonical(e)+b'\n')
 log('REGISTERED',protocol_sha256=PROTOCOL_HASH,implementation=lock)
 for n in IDS:log('HYPOTHESIS_TRIAL',strategy=n,role='CANDIDATE' if n in CANDIDATES else 'CONTROL')
 for month in PROTOCOL['execution_order']:
  log('DATA_READ_ATTEMPT',month=month,classification=classification(month))
  try:
   if month=='2026-10':obs,_,receipt=vision.frozen_input(october,accept=accept,as_of=int(time.time()))
   elif month in ('2026-07','2026-08','2026-09'):obs,receipt=prior_archives.load(month,Path(prior_root)/month,accept=accept,protocol_hash=PRIOR_HASH)
   else:
    path=Path(challenge_root)/month
    if not path.exists() and fetch_challenges:obs,receipt=archives.collect(month,path,accept=accept,protocol_hash=PROTOCOL_HASH)
    else:obs,receipt=archives.load(month,path,accept=accept,protocol_hash=PROTOCOL_HASH)
   if obs.quality['missing_intervals'] or obs.quality['quarantine']:raise Error('DATA_QUALITY_NOT_VALID')
   log('DATA_READ',month=month,raw_sha256=obs.raw_sha256,receipt_sha256=sha(canonical(receipt)),now_exposed=True)
   f=evaluate(obs,dest/month,month);out.append({'month':month,'status':'EXECUTED','feed_sha256':sha(canonical(f)),'zip_sha256':receipt['zip_sha256'],'raw_sha256':obs.raw_sha256,'receipt_utc':utc(obs.received)})
   log('OUTCOME_READ',month=month,strategies=list(f['strategies']))
  except (Error,OSError) as exc:
   log('BLOCKED',month=month,reason=str(exc));out.append({'month':month,'status':'BLOCKED','reason':str(exc)})
 summary={'schema':'StrategyIterationRun/1','protocol_sha256':PROTOCOL_HASH,'results':out,'end_to_end_wall_seconds':time.perf_counter()-start,'new_archive_fetch_limit':2,'forward_period_read':False}
 write_new(dest/'summary.json',canonical(summary));export_rows(dest,out);return summary

def export_rows(dest,out):
 rows=[]
 for x in out:
  if x['status']!='EXECUTED':continue
  report=json.loads((dest/x['month']/'feed.json').read_bytes())
  for n,s in report['strategies'].items():
   if n not in CANDIDATES:continue
   m=s['founder'];rows.append({'schema':'FounderMetricSummary/1','run_id':'Run 3','candidate_version':n,'comparison_run_id':'Run 2 frozen strategy recomputed in shared Run3 scenario','comparable':True,'provider':'BINANCE_VISION','rights_scope':vision.SCOPE,'instrument':'BTCUSDT','quote_currency':'USDT','period_start_utc':report['period_start_utc'],'period_end_utc':report['period_end_utc'],'simulated':True,'starting_equity':'1000','ending_equity':s['after_costs']['1']['equity'],**{k:m[k] for k in ('net_return_pct','net_return_change_pp','completed_round_trips','trade_count_change','learning_option_A_pp_per_iteration','learning_option_B_fraction')},'efficiency_composite_pct_or_null':s['efficiency']['composite_pct'],'efficiency_evidence':s['efficiency']['status'],'source_report_sha256':x['feed_sha256']})
 write_new(dest/'scorecard-row.json',canonical(rows));stream=io.StringIO()
 if rows:
  w=csv.DictWriter(stream,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
 write_new(dest/'scorecard-row.csv',stream.getvalue().encode())
