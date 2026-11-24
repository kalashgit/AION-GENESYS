"""Preserve source bytes in an explicitly unverified I03 envelope; never approve use."""
import argparse,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from contracts.research import adapt_legacy,envelope
from contracts.codec import canonical,MAX_BYTES
p=argparse.ArgumentParser();p.add_argument('--input',required=True);p.add_argument('--output',required=True);a=p.parse_args()
source=Path(a.input)
if source.is_symlink() or source.stat().st_size>180000:raise SystemExit('LEGACY_SIZE_OR_PATH')
raw=source.read_bytes();now=int(time.time()*1000);sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
e=envelope(adapt_legacy(raw),tenant='owner',created_ms=now,as_of_ms=now,producer_sha=sha)
with Path(a.output).open('xb') as f:f.write(canonical(e))
from oracle.contracts import inspect_research
assert inspect_research(canonical(e),tenant='owner')['orders_authorized'] is False
print('LEGACY_BYTES_PRESERVED_UNVERIFIED; Python read-only projection checked; no rights/promotion/inference approval')
