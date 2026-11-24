"""Offline Python/JS codec vectors; no model or provider calls."""
import json,hashlib,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from contracts.codec import loads,digest,ContractError
rows=json.loads((ROOT/'contracts/vectors.json').read_bytes());hashes=[]
for row in rows:
 try:result=digest(loads(row['raw']))
 except ContractError:
  if not row.get('reject'):raise
  hashes.append('REJECT');continue
 if row.get('reject') or result!=row['sha256']:raise ValueError('Vector mismatch: '+row['id'])
 hashes.append(result)
result={'schema':'ContractVectorReceipt/1','count':len(rows),'normalized_sha256':hashlib.sha256(json.dumps(hashes,separators=(',',':')).encode()).hexdigest()}
if '--python-only' not in sys.argv:
 node=json.loads(subprocess.check_output(['node',str(ROOT/'scripts/check-contracts.mjs')],text=True))
 if node!=result:raise ValueError('CROSS_LANGUAGE_MISMATCH')
print(json.dumps(result,sort_keys=True))
