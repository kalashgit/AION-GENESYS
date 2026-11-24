"""Correct instrumentation without changing registered strategies or market outcomes.

Validates original deterministic ledgers before a complete, non-selected reprofile.
No provider fetch; archives/receipts must already exist and are reverified.
"""
import argparse,json,time
from pathlib import Path
from ..market_replay import vision
from ..market_replay.observations import Error,canonical,sha,write_new,utc
from ..evaluation_lab import archives as prior_archives
from ..evaluation_lab.engine import PROTOCOL_HASH as PRIOR_HASH
from . import archives
from .engine import validate_protocol,PROTOCOL_HASH,PROTOCOL,scenario,export_rows
from .signals import IDS,CANDIDATES
from .profiling import profile
from .metrics import efficiency

def run(source,directory,*,accept,prior_root,october,challenge_root):
 vision.require_acceptance(accept);lock=validate_protocol();source=Path(source);dest=Path(directory);dest.mkdir(parents=True,exist_ok=False,mode=0o700)
 summary=json.loads((source/'summary.json').read_bytes());start=time.perf_counter();out=[]
 if summary['protocol_sha256']!=PROTOCOL_HASH or len(summary['results'])!=6 or any(x['status']!='EXECUTED' for x in summary['results']):raise Error('COMPLETE_ORIGINAL_RUN_REQUIRED')
 events=[]
 def log(kind,**kwargs):
  e={'kind':kind,'utc':utc(int(time.time())),'previous_sha256':sha(canonical(events[-1])) if events else PROTOCOL_HASH,**kwargs};events.append(e)
  with (dest/'events.jsonl').open('ab') as f:f.write(canonical(e)+b'\n')
 log('INSTRUMENTATION_CORRECTION',source_summary_sha256=sha((source/'summary.json').read_bytes()),implementation_sha256=sha(canonical(lock)),reason='Linux rusage peak inherited across exec; use post-exec process-local VmHWM. All rules/windows reprofiled; no outcome selection or parameter change.')
 for item in summary['results']:
  month=item['month'];log('EXPOSED_DATA_REREAD_ATTEMPT',month=month)
  if month=='2026-10':obs,_,_=vision.frozen_input(october,accept=accept,as_of=int(time.time()))
  elif month in ('2026-07','2026-08','2026-09'):obs,_=prior_archives.load(month,Path(prior_root)/month,accept=accept,protocol_hash=PRIOR_HASH)
  else:obs,_=archives.load(month,Path(challenge_root)/month,accept=accept,protocol_hash=PROTOCOL_HASH)
  original=source/month;report=json.loads((original/'feed.json').read_bytes())
  if obs.raw_sha256!=item['raw_sha256'] or sha((original/'feed.json').read_bytes())!=item['feed_sha256']:raise Error('ORIGINAL_REPORT_OR_DATA_CHANGED')
  results={n:json.loads((original/(n+'-ledger.json')).read_bytes()) for n in IDS}
  if sha(canonical(results))!=report['determinism']['output_sha256']:raise Error('ORIGINAL_20X_LEDGER_OUTPUT_CHANGED')
  evaluation,prefix=scenario(obs);period=dest/month;period.mkdir(mode=0o700);telemetry=profile(evaluation,prefix,results,period)
  old_impl=report['implementation_sha256'];report['implementation_sha256']=sha(canonical(lock))
  report['telemetry_method']={k:v for k,v in telemetry.items() if k!='strategies'}
  report['telemetry_method'].update(correction='Post-exec VmHWM; supersedes inherited ru_maxrss memory and previous composite. Full five-repeat batch for every rule, no cherry-picking.',previous_implementation_sha256=old_impl,previous_feed_sha256=item['feed_sha256'],replay_outputs_unchanged_verified=True)
  for n,s in report['strategies'].items():
   s['profiling']=telemetry['strategies'][n]
   if n in CANDIDATES:
    old_name=s['founder']['comparison_strategy'];old=results[old_name]['1'];new=results[n]['1']
    s['efficiency']=efficiency(old['net_return_pct'],new['net_return_pct'],old['entries'],new['entries'],telemetry['strategies'][old_name],telemetry['strategies'][n])
  report['research_job']['profiling_correction_wall_seconds']=telemetry['profiling_wall_seconds']
  write_new(period/'feed.json',canonical(report));out.append({**item,'feed_sha256':sha(canonical(report))});log('PROFILE_CORRECTED',month=month,feed_sha256=sha(canonical(report)))
 result={**summary,'results':out,'original_research_wall_seconds':summary['end_to_end_wall_seconds'],'profiling_correction_wall_seconds':time.perf_counter()-start,'original_summary_sha256':sha((source/'summary.json').read_bytes()),'replay_outputs_unchanged_verified':True,'new_provider_requests':0}
 result['end_to_end_wall_seconds']=result['original_research_wall_seconds']+result['profiling_correction_wall_seconds']
 write_new(dest/'summary.json',canonical(result));export_rows(dest,out);return result

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--source',required=True);p.add_argument('--out',required=True);p.add_argument('--accept-vision-terms',action='store_true');p.add_argument('--prior-archives',default='.market-replay/pr10-archives');p.add_argument('--october',default='.market-replay/pr9-binance-oct2026');p.add_argument('--challenge-archives',default='.market-replay/pr11-challenges');a=p.parse_args()
 try:r=run(a.source,a.out,accept=a.accept_vision_terms,prior_root=a.prior_archives,october=a.october,challenge_root=a.challenge_archives);print(json.dumps(r));return 0
 except (Error,OSError,ValueError) as e:print('BLOCKED: '+str(e));return 2
if __name__=='__main__':raise SystemExit(main())
