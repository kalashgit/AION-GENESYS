"""Fresh process peak RSS; alternating same-input, signal-only benchmarks.

Timing is deliberately excluded from deterministic replay hashes.
"""
import json,platform,resource,statistics,subprocess,sys,time
from decimal import localcontext,Decimal as D
from pathlib import Path
from ..market_replay.authorized import ResearchBar
from ..market_replay.observations import canonical,write_new,Error
from .signals import Signal

def encode(bars):return [[b.time,*[str(v) for v in (b.low,b.high,b.open,b.close,b.volume)],b.bar_id,b.source_identity_sha256] for b in bars]
def decode(rows):return tuple(ResearchBar(r[0],*(D(x) for x in r[1:6]),r[6],r[7]) for r in rows)
def percentile(xs,q):return sorted(xs)[min(len(xs)-1,int((len(xs)-1)*q))]

def process_peak_rss_mb():
 # Linux ru_maxrss can retain the parent's pre-exec peak after vfork/exec.
 # VmHWM belongs to this post-exec address space; never substitute inherited RSS.
 for line in Path('/proc/self/status').read_text().splitlines():
  if line.startswith('VmHWM:'):return int(line.split()[1])/1024
 raise Error('PROCESS_LOCAL_RSS_NOT_MEASURED')

def measure(name,payload):
 bars=decode(payload['bars']);prefix=decode(payload['prefix']);events={e['time']:e['event'] for e in payload['events'][name]}
 def one(timed):
  a=Signal(name)
  for b in prefix:a.step(b,False,0)
  before=a.ops;holding=False;held=0;latencies=[];cpu=time.process_time();wall=time.perf_counter()
  for b in bars:
   event=events.get(b.time)
   if event=='BUY':holding=True;held=0
   elif event=='SELL':holding=False;held=0;a.exited(b.time)
   if holding:held+=1
   if timed:
    start=time.perf_counter_ns();a.step(b,holding,held);latencies.append((time.perf_counter_ns()-start)/1e6)
   else:a.step(b,holding,held)
  return a,latencies,time.process_time()-cpu,time.perf_counter()-wall,a.ops-before
 with localcontext() as ctx:
  ctx.prec=40;one(False);a,latencies,cpu,wall,ops=one(True)
 overhead=[]
 for _ in range(1000):s=time.perf_counter_ns();overhead.append(time.perf_counter_ns()-s)
 n=len(bars)
 return {'p50_signal_ms':percentile(latencies,.50),'p95_signal_ms':percentile(latencies,.95),'max_signal_ms':max(latencies),
         'cpu_seconds_per_10000_bars':cpu/n*10000,'peak_rss_mb':process_peak_rss_mb(),'inherited_rusage_peak_mb_not_eligible':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,
         'model_calls_per_10000_bars':a.model_calls/n*10000,'model_tokens_per_10000_bars':a.model_tokens/n*10000,
         'hotpath_ops_per_10000_bars':ops/n*10000,'decision_evaluations':n,'processed_bars':n,'signal_pass_wall_seconds':wall,
         'observation_to_first_decision_ms':latencies[0],'timer_pair_median_ms':statistics.median(overhead)/1e6}

def profile(obs,prefix,results,directory):
 path=Path(directory)/'profile-input.json'
 payload={'bars':encode(obs.bars),'prefix':encode(prefix),'events':{n:[{'event':e['event'],'time':int(__import__('datetime').datetime.fromisoformat(e['execution_utc'].replace('Z','+00:00')).timestamp())} for e in r['1']['journal'] if e['event'] in ('BUY','SELL')] for n,r in results.items()}}
 write_new(path,canonical(payload));names=list(results);raw={n:[] for n in names};start=time.perf_counter()
 for i in range(5):
  for name in (names if i%2==0 else names[::-1]):
   p=subprocess.run([sys.executable,'-m','genesis_knowledge.strategy_iterations.profiling',str(path),name],check=True,capture_output=True,text=True)
   raw[name].append(json.loads(p.stdout))
 numeric=next(iter(raw.values()))[0].keys()
 return {'schema':'SignalTelemetry/1','runtime':{'python':sys.version,'platform':platform.platform(),'processor':platform.processor(),'clock':str(time.get_clock_info('perf_counter'))},
         'repeats':5,'warmup_passes_per_process':1,'order':'alternating forward/reverse','units':'ms; process CPU seconds/10k bars; whole-process peak MiB; declared operation events/10k bars; no model work',
         'rss_cause':'Linux post-exec VmHWM whole peak including identical input and imports; inherited ru_maxrss retained separately and INELIGIBLE. No incremental strategy-memory attribution. OS/allocator noise retained.',
         'instrumentation':'CPU includes loop/timer overhead; timer-pair floor recorded, never subtracted or clipped. Local simulation, not chart/broker latency.',
         'profiling_wall_seconds':time.perf_counter()-start,'strategies':{n:{**{k:statistics.median(r[k] for r in rs) for k in numeric},'max_signal_ms':max(r['max_signal_ms'] for r in rs),'raw_repetitions':rs} for n,rs in raw.items()}}

if __name__=='__main__':print(json.dumps(measure(sys.argv[2],json.loads(Path(sys.argv[1]).read_text()))))
