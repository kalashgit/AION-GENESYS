"""Shared Python/JS v1 research vectors and latency receipt, no inference claims."""
import json,subprocess,sys,time,statistics
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from contracts.research import read_envelope,content_digest
from contracts.codec import ContractError,digest
rows=json.loads((ROOT/'contracts/v1/vectors.json').read_bytes());hashes=[];timings=[]
for row in rows:
 start=time.perf_counter()
 try:v=read_envelope(row['raw'])
 except ContractError:
  if row['accepted']:raise
  hashes.append('REJECT');continue
 if not row['accepted'] or content_digest(v)!=row['content_sha256']:raise ValueError('Invalid vector: '+row['id'])
 hashes.append(content_digest(v));timings.append((time.perf_counter()-start)*1000)
expected={'count':len(rows),'sha256':content_digest(hashes)}
node=json.loads(subprocess.check_output(['node',str(ROOT/'scripts/check-research-contracts.mjs')],text=True))
if node!=expected:raise ValueError('PYTHON_JS_RESEARCH_DIVERGENCE')
print(json.dumps({**expected,'validation_ms_p95':sorted(timings)[int((len(timings)-1)*.95)],'timing_scope':'small registered synthetic vectors; maximum-size 256KiB benchmark separate'},sort_keys=True))
