"""Test-only process exits at actual commit boundaries; no production fault flag."""
import os,signal,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from research_store.store import EvidenceStore
path,n,h,point=sys.argv[1:];n=int(n)
with EvidenceStore(path) as s:
 def crash(stage):
  if stage==point+'_commit':os.kill(os.getpid(),signal.SIGKILL)
 s._fault=crash
 s.append_event('crash',f'crash-{n}',n,h,outbox_key=f'effect-{n}')
raise SystemExit('Expected crash did not occur')
