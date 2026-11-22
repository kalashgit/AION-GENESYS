"""Offline operator snapshot/restore into a NEW private directory only.

Acquiring the same exclusive writer lock is mandatory. This preserves the source,
all CAS bytes and all audit history; it never truncates/repairs corrupted evidence.
No evaluator keys or arbitrary paths from model input are accepted by this module.
An encrypted backup destination is a deployment prerequisite, not established here.
"""
import argparse,json,os
from pathlib import Path
from .store import EvidenceStore,StoreError

def verify_all(store):
 if store.db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or store.db.execute('PRAGMA foreign_key_check').fetchall():raise StoreError('SNAPSHOT_DATABASE_INTEGRITY')
 for row in store.db.execute('SELECT sha256,size FROM artifacts WHERE tenant=?',(store.tenant,)):
  store._read_cas(row['sha256'],row['size'])
 runs=[row[0] for row in store.db.execute('SELECT DISTINCT run_id FROM events WHERE tenant=?',(store.tenant,))]
 for run in runs:store.verify_chain(run)
 return {run:store._head(run)[1] for run in runs}

def snapshot(source,destination,*,tenant='owner'):
 source=Path(source).absolute();destination=Path(destination).absolute()
 if not source.is_dir() or source.is_symlink() or not (source/'store.sqlite3').is_file() or (source/'store.sqlite3').is_symlink():raise StoreError('EXISTING_SOURCE_REQUIRED')
 if destination.exists() or destination.is_symlink():raise StoreError('NEW_DESTINATION_REQUIRED')
 if destination.resolve().is_relative_to(source.resolve()):raise StoreError('DESTINATION_OUTSIDE_SOURCE_REQUIRED')
 with EvidenceStore(source,tenant=tenant) as original:
  heads=verify_all(original)
  destination.mkdir(mode=0o700,parents=False,exist_ok=False)
  with EvidenceStore(destination,tenant=tenant) as copied:
   # No other writer can change source metadata while CAS is copied.
   for row in original.db.execute('SELECT * FROM artifacts WHERE tenant=?',(tenant,)):
    raw=original._read_cas(row['sha256'],row['size']);copied.put_artifact(raw,purpose=row['purpose'],visibility=row['visibility'])
   original.db.backup(copied.db)
   if verify_all(copied)!=heads:raise StoreError('SNAPSHOT_HEAD_MISMATCH')
   os.fsync(copied.root_fd)
  receipt={'schema':'StoreRecovery/1','state':'VERIFIED_SAME_HOST_COPY','tenant':tenant,'heads':heads,'custody':'SAME_HOST','encrypted_backup':'NOT_ATTESTED','source_preserved':True}
  path=destination/'recovery-receipt.json'
  with path.open('x',encoding='utf-8') as stream:
   os.chmod(path,0o600);stream.write(json.dumps(receipt,sort_keys=True)+'\n');stream.flush();os.fsync(stream.fileno())
  fd=os.open(destination,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
  try:os.fsync(fd)
  finally:os.close(fd)
  return receipt

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('operation',choices=['snapshot','restore']);parser.add_argument('--source',required=True);parser.add_argument('--destination',required=True);parser.add_argument('--tenant',default='owner');args=parser.parse_args()
 print(json.dumps(snapshot(args.source,args.destination,tenant=args.tenant),sort_keys=True))
