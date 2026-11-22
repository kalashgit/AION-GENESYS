import json,statistics,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from contracts.codec import canonical
from contracts.research import adapt_legacy,envelope,read_envelope
raw=json.dumps({'schema':'FounderMetricSummary/1','opaque_unverified_transport_example':'"'*65000})
e=envelope(adapt_legacy(raw),tenant='owner',created_ms=200,as_of_ms=100,producer_sha='a'*40);body=canonical(e);times=[]
for _ in range(30):
 s=time.perf_counter();read_envelope(body);times.append((time.perf_counter()-s)*1000)
print(json.dumps({'schema':'ContractPerformance/1','bytes':len(body),'limit_bytes':256*1024,'repetitions':30,'p50_ms':statistics.median(times),'p95_ms':sorted(times)[int(.95*(len(times)-1))],'scope':'near-limit opaque transport, not owning legacy semantics or model inference','target_p95_ms':100}))
