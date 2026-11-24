"""Single-writer WAL/CAS evidence store for owned synthetic development.

No signing key, broker, model, scheduler or evaluator-label service is exposed.
Application permissions are not a substitute for independently reviewed OS custody.
"""
import fcntl,hashlib,os,re,sqlite3,stat,time,uuid
from pathlib import Path
from contracts.codec import canonical,loads
from contracts.research import validate,adapt_legacy
from .custody import verify_anchor
MAX_BLOB=100*1024*1024
HASH=re.compile(r'^[a-f0-9]{64}$');ID=re.compile(r'^[A-Za-z0-9_.:-]{1,100}$')
class StoreError(ValueError):pass

def ident(v):
 if type(v) is not str or not ID.fullmatch(v):raise StoreError('IDENTIFIER_REQUIRED')
 return v

def hashed(v):
 if type(v) is not str or not HASH.fullmatch(v):raise StoreError('CONTENT_HASH_REQUIRED')
 return v

def private_directory(fd):
 info=os.fstat(fd)
 if not stat.S_ISDIR(info.st_mode) or info.st_uid!=os.getuid() or stat.S_IMODE(info.st_mode)&0o077:raise StoreError('PRIVATE_OWNER_DIRECTORY_REQUIRED')

class EvidenceStore:
 def __init__(self,path,*,tenant='owner',clock=None):
  self.tenant=ident(tenant);self.clock=clock or (lambda:int(time.time()*1000));self.root=Path(path).absolute();self.db=None;self.lock_fd=None;self.root_fd=None;self.admission_stopped=False
  if self.root.is_symlink():raise StoreError('SYMLINK_STORE_ROOT')
  self.root.mkdir(parents=True,exist_ok=True,mode=0o700)
  info=self.root.stat()
  if info.st_uid!=os.getuid() or stat.S_IMODE(info.st_mode)&0o077:raise StoreError('PRIVATE_OWNER_DIRECTORY_REQUIRED')
  try:
   self.root_fd=os.open(self.root,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
   self.lock_fd=os.open('writer.lock',os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600,dir_fd=self.root_fd)
   lock_info=os.fstat(self.lock_fd)
   if not stat.S_ISREG(lock_info.st_mode) or lock_info.st_uid!=os.getuid() or lock_info.st_nlink!=1 or stat.S_IMODE(lock_info.st_mode)&0o077:raise StoreError('PRIVATE_REGULAR_LOCK_REQUIRED')
   fcntl.flock(self.lock_fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
   for name in ('cas','staging'):
    try:os.mkdir(name,0o700,dir_fd=self.root_fd)
    except FileExistsError:pass
    fd=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=self.root_fd)
    try:private_directory(fd)
    finally:os.close(fd)
   dbfd=os.open('store.sqlite3',os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW|os.O_NONBLOCK,0o600,dir_fd=self.root_fd)
   info=os.fstat(dbfd);os.close(dbfd)
   if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or stat.S_IMODE(info.st_mode)&0o077:raise StoreError('PRIVATE_REGULAR_DB_REQUIRED')
   self.db=sqlite3.connect(self.root/'store.sqlite3',timeout=5,isolation_level=None);self.db.row_factory=sqlite3.Row
   self.db.execute('PRAGMA foreign_keys=ON');self.db.execute('PRAGMA synchronous=FULL');self.db.execute('PRAGMA busy_timeout=5000');self.db.execute('PRAGMA journal_mode=WAL')
   version=self.db.execute('PRAGMA user_version').fetchone()[0];migration=Path(__file__).with_name('migrations')/'001.sql';migration_hash=hashlib.sha256(migration.read_bytes()).hexdigest()
   if version==0:
    if self.db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0]:raise StoreError('LEGACY_DATABASE_REQUIRES_EXPLICIT_IMPORT')
    self.db.executescript('BEGIN IMMEDIATE;\n'+migration.read_text()+f"\nINSERT INTO metadata VALUES ('migration_sha256','{migration_hash}');\nCOMMIT;")
   elif version!=1:raise StoreError('STORE_SCHEMA_VERSION')
   if self.db.execute("SELECT value FROM metadata WHERE key='migration_sha256'").fetchone()[0]!=migration_hash:raise StoreError('MIGRATION_BYTES_CHANGED')
   stored_tenant=self.db.execute("SELECT value FROM metadata WHERE key='tenant'").fetchone()
   if stored_tenant is None:self.db.execute("INSERT INTO metadata VALUES ('tenant',?)",(self.tenant,))
   elif stored_tenant[0]!=self.tenant:raise StoreError('STORE_TENANT_MISMATCH')
   if self.db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise StoreError('DATABASE_INTEGRITY_FAILED')
   # Preserve interrupted staging bytes for explicit operator reconciliation.
   self.admission_stopped=bool(list((self.root/'staging').iterdir()))
   os.fsync(self.root_fd)
  except (OSError,sqlite3.DatabaseError,StoreError) as e:
   self.close();raise StoreError(str(e) if isinstance(e,StoreError) else 'STORE_OPEN_OR_WRITER_LOCK_DENIED') from e
 def __enter__(self):return self
 def __exit__(self,*args):self.close()
 def close(self):
  if self.db is not None:self.db.close();self.db=None
  if self.lock_fd is not None:os.close(self.lock_fd);self.lock_fd=None
  if self.root_fd is not None:os.close(self.root_fd);self.root_fd=None
 def _fault(self,stage):pass # overridden only by owned crash-test process, never JSON/config
 def _tick(self):
  value=self.clock()
  if type(value) is not int or not 0<=value<=253402300799999:raise StoreError('LOCAL_CLOCK_INVALID')
  return value
 def _cas_dir(self,h,create=False):
  hashed(h);parent=os.open('cas',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=self.root_fd)
  try:
   private_directory(parent)
   if create:
    try:os.mkdir(h[:2],0o700,dir_fd=parent);os.fsync(parent)
    except FileExistsError:pass
   fd=os.open(h[:2],os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=parent)
   try:private_directory(fd)
   except StoreError:os.close(fd);raise
   return fd
  finally:os.close(parent)
 def _read_cas(self,h,size):
  if type(size) is not int or not 0<=size<=MAX_BLOB:raise StoreError('ARTIFACT_SIZE_LIMIT')
  shard=None;fd=None
  try:
   shard=self._cas_dir(h);fd=os.open(h[2:],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=shard);info=os.fstat(fd)
   if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or info.st_size!=size or info.st_uid!=os.getuid() or stat.S_IMODE(info.st_mode)&0o077:raise StoreError('ARTIFACT_FILE_IDENTITY')
   parts=[];remaining=size
   while remaining:
    chunk=os.read(fd,min(65536,remaining))
    if not chunk:raise StoreError('TRUNCATED_ARTIFACT')
    parts.append(chunk);remaining-=len(chunk)
   raw=b''.join(parts)
   if hashlib.sha256(raw).hexdigest()!=h:raise StoreError('CORRUPT_ARTIFACT')
   return raw
  except OSError as e:raise StoreError('ARTIFACT_PATH_OR_READ_DENIED') from e
  finally:
   if fd is not None:os.close(fd)
   if shard is not None:os.close(shard)
 def _publish(self,h,raw):
  stage=os.open('staging',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=self.root_fd);name=uuid.uuid4().hex;fd=None;shard=None
  try:
   fd=os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=stage);view=memoryview(raw)
   while view:
    n=os.write(fd,view)
    if not n:raise StoreError('ARTIFACT_WRITE_FAILED')
    view=view[n:]
   os.fchmod(fd,0o400);os.fsync(fd);os.fsync(stage);self._fault('before_artifact_publish');shard=self._cas_dir(h,True)
   try:os.link(name,h[2:],src_dir_fd=stage,dst_dir_fd=shard,follow_symlinks=False)
   except FileExistsError:self._read_cas(h,len(raw))
   os.fsync(shard);os.unlink(name,dir_fd=stage);os.fsync(stage)
  except (OSError,StoreError) as e:
   self.admission_stopped=True;raise StoreError('ARTIFACT_STORAGE_FAILED; admission stopped; staging retained') from e
  finally:
   if fd is not None:os.close(fd)
   if shard is not None:os.close(shard)
   os.close(stage)
 def put_artifact(self,raw,*,purpose='SYNTHETIC_RESEARCH',visibility='RESEARCH'):
  if self.admission_stopped:raise StoreError('STORAGE_RECONCILE_REQUIRED')
  if type(raw) is not bytes or len(raw)>MAX_BLOB:raise StoreError('ARTIFACT_SIZE_OR_TYPE')
  if purpose!='SYNTHETIC_RESEARCH' or visibility not in ('RESEARCH','EVALUATOR_ONLY'):raise StoreError('UNAPPROVED_DATA_PURPOSE')
  h=hashlib.sha256(raw).hexdigest();old=self.db.execute('SELECT * FROM artifacts WHERE tenant=? AND sha256=?',(self.tenant,h)).fetchone()
  if old:
   if old['purpose']!=purpose or old['visibility']!=visibility:raise StoreError('ARTIFACT_PERMISSION_CONFLICT')
   self._read_cas(h,old['size']);return h
  self._publish(h,raw)
  try:self.db.execute('INSERT INTO artifacts VALUES (?,?,?,?,?,?)',(self.tenant,h,len(raw),purpose,visibility,self._tick()))
  except sqlite3.DatabaseError as e:
   self.admission_stopped=True;raise StoreError('ARTIFACT_METADATA_COMMIT_FAILED') from e
  return h
 def _audit(self,principal,h,purpose,result):
  self.db.execute('INSERT INTO accesses(tenant,principal,artifact_hash,purpose,result,created_ms) VALUES (?,?,?,?,?,?)',(self.tenant,str(principal)[:100],h,str(purpose)[:100],result,self._tick()))
 def get_artifact(self,h,*,principal='proposer',purpose='SYNTHETIC_RESEARCH',tenant=None):
  hashed(h)
  if tenant is not None and tenant!=self.tenant:self._audit(principal,h,purpose,'CROSS_TENANT_DENIED');raise StoreError('CROSS_TENANT_DENIED')
  row=self.db.execute('SELECT * FROM artifacts WHERE tenant=? AND sha256=?',(self.tenant,h)).fetchone()
  if (principal not in ('proposer','runner','evaluator','operator') or purpose!='SYNTHETIC_RESEARCH' or not row or row['purpose']!=purpose or (row['visibility']=='EVALUATOR_ONLY' and principal not in ('evaluator','operator'))):
   self._audit(principal,h,purpose,'PURPOSE_OR_ROLE_DENIED');raise StoreError('PURPOSE_OR_ROLE_DENIED')
  data=self._read_cas(h,row['size']);self._audit(principal,h,purpose,'READ');return data
 def _head(self,run):
  row=self.db.execute('SELECT sequence,event_hash FROM events WHERE tenant=? AND run_id=? ORDER BY sequence DESC LIMIT 1',(self.tenant,run)).fetchone()
  return (row['sequence'],row['event_hash']) if row else (0,'0'*64)
 def _ack(self,row):return {'sequence':row['sequence'],'event_hash':row['event_hash'],'event_id':row['event_id'],'payload_hash':row['payload_hash'],'custody':'SAME_HOST'}
 def append_event(self,run_id,event_id,expected_sequence,payload_hash,*,kind='EVIDENCE',outbox_key=None):
  return self._append(run_id,event_id,expected_sequence,payload_hash,kind=kind,outbox_key=outbox_key)
 def _append(self,run_id,event_id,expected_sequence,payload_hash,*,kind,outbox_key=None,manifest=None,checkpoint=None):
  if self.admission_stopped:raise StoreError('STORAGE_RECONCILE_REQUIRED')
  for v in (run_id,event_id,kind):ident(v)
  hashed(payload_hash)
  if outbox_key is not None:ident(outbox_key)
  if type(expected_sequence) is not int or expected_sequence<0:raise StoreError('SEQUENCE_REQUIRED')
  meta=self.db.execute('SELECT size FROM artifacts WHERE tenant=? AND sha256=?',(self.tenant,payload_hash)).fetchone()
  if meta is None:raise StoreError('MISSING_REFERENCED_ARTIFACT')
  self._read_cas(payload_hash,meta['size']);self.verify_chain(run_id)
  try:
   self.db.execute('BEGIN IMMEDIATE')
   old=self.db.execute('SELECT * FROM events WHERE tenant=? AND event_id=?',(self.tenant,event_id)).fetchone()
   if old:
    if (old['run_id'],old['kind'],old['payload_hash'],old['outbox_key'])!=(run_id,kind,payload_hash,outbox_key):raise StoreError('IDEMPOTENCY_CONFLICT')
    self.db.execute('ROLLBACK');return self._ack(old)
   sequence,previous=self._head(run_id)
   if expected_sequence!=sequence:raise StoreError('SEQUENCE_CONFLICT')
   if outbox_key and self.db.execute("SELECT count(*) FROM outbox WHERE tenant=? AND status='QUEUED'",(self.tenant,)).fetchone()[0]>=1000:raise StoreError('OUTBOX_CAPACITY')
   event={'tenant':self.tenant,'run_id':run_id,'sequence':sequence+1,'event_id':event_id,'kind':kind,'payload_hash':payload_hash,'previous_hash':previous,'created_ms':self._tick(),'outbox_key':outbox_key};event_hash=hashlib.sha256(canonical(event)).hexdigest()
   self.db.execute('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?)',(self.tenant,run_id,sequence+1,event_id,kind,payload_hash,previous,event_hash,event['created_ms'],outbox_key))
   if outbox_key:self.db.execute('INSERT INTO outbox VALUES (?,?,?,?,?,?)',(self.tenant,outbox_key,run_id,event_id,payload_hash,'QUEUED'))
   if manifest:
    self.db.execute('INSERT INTO manifests VALUES (?,?,?,?,?)',(self.tenant,manifest['id'],manifest['schema'],payload_hash,event_id))
    schema=manifest['schema'];name=manifest['id']
    refs=set()
    if schema=='Hypothesis/1':refs.update((r['artifact_sha256'],'PRIOR_EVIDENCE') for r in manifest['prior_evidence'])
    if schema=='ExperimentSpec/1':refs.update((h,'EXPERIMENT_INPUT') for h in manifest['artifacts'])
    for ref,role in refs:self.db.execute('INSERT INTO manifest_refs VALUES (?,?,?,?)',(self.tenant,name,ref,role))
    if schema=='Hypothesis/1':self.db.execute('INSERT INTO hypotheses VALUES (?,?,?)',(self.tenant,name,payload_hash))
    elif schema=='ExperimentSpec/1':self.db.execute('INSERT INTO experiments VALUES (?,?,?,?,?,?)',(self.tenant,name,payload_hash,manifest['hypothesis_sha256'],manifest['parent_spec_sha256'],'LOCAL_UNANCHORED_NOT_RUNNABLE'))
    elif schema=='EvaluationReceipt/1':self.db.execute('INSERT INTO evaluations VALUES (?,?,?,?,?)',(self.tenant,name,payload_hash,manifest['spec_sha256'],'SAME_HOST'))
    elif schema=='EvidenceLearningRecord/1':self.db.execute('INSERT INTO memory_events VALUES (?,?,?,?,?)',(self.tenant,name,payload_hash,manifest['receipt_sha256'],'NOT_APPROVED'))
   if checkpoint:
    task,version=checkpoint;old_version=self.db.execute('SELECT max(version) FROM checkpoints WHERE tenant=? AND task_id=?',(self.tenant,task)).fetchone()[0] or 0
    if old_version!=version:raise StoreError('CHECKPOINT_VERSION_CONFLICT')
    self.db.execute('INSERT INTO checkpoints VALUES (?,?,?,?,?)',(self.tenant,task,version+1,payload_hash,event_id))
   self._fault('before_commit');self.db.execute('COMMIT');self._fault('after_commit')
   return {'sequence':sequence+1,'event_hash':event_hash,'event_id':event_id,'payload_hash':payload_hash,'custody':'SAME_HOST'}
  except (sqlite3.DatabaseError,StoreError) as error:
   if getattr(error,'sqlite_errorcode',None) in (sqlite3.SQLITE_FULL,sqlite3.SQLITE_IOERR,sqlite3.SQLITE_CORRUPT):self.admission_stopped=True
   if self.db.in_transaction:self.db.execute('ROLLBACK')
   raise StoreError('TRANSACTION_OR_SEQUENCE_CONFLICT; reconcile event_id before retry')
 def read_as_of(self,run_id,sequence=None,*,after_sequence=0,limit=128):
  ident(run_id)
  if type(limit) is not int or not 1<=limit<=128 or type(after_sequence) is not int or after_sequence<0:raise StoreError('READ_PAGE_LIMIT')
  if sequence is not None and (type(sequence) is not int or sequence<0):raise StoreError('AS_OF_SEQUENCE_REQUIRED')
  self.verify_chain(run_id);head,_=self._head(run_id);end=head if sequence is None else sequence
  return [dict(row) for row in self.db.execute('SELECT * FROM events WHERE tenant=? AND run_id=? AND sequence>? AND sequence<=? ORDER BY sequence LIMIT ?',(self.tenant,run_id,after_sequence,end,limit))]
 def verify_chain(self,run_id):
  previous='0'*64;n=0
  for row in self.db.execute('SELECT * FROM events WHERE tenant=? AND run_id=? ORDER BY sequence',(self.tenant,ident(run_id))):
   e=dict(row);h=e.pop('event_hash');n+=1
   if e['sequence']!=n or e['previous_hash']!=previous or hashlib.sha256(canonical(e)).hexdigest()!=h:raise StoreError('EVENT_CHAIN_CORRUPT')
   meta=self.db.execute('SELECT size FROM artifacts WHERE tenant=? AND sha256=?',(self.tenant,e['payload_hash'])).fetchone()
   if meta is None:raise StoreError('MISSING_REFERENCED_ARTIFACT')
   self._read_cas(e['payload_hash'],meta['size']);previous=h
  return True
 def write_manifest(self,document,*,event_id):
  doc=validate(document)
  if doc['schema'] not in ('ResearchEnvelope/1','Hypothesis/1','ExperimentSpec/1','EvaluationReceipt/1','EvidenceLearningRecord/1','LegacyProjection/1','ModelCall/1'):raise StoreError('CONTROL_PLANE_MANIFEST_NOT_ADMITTED')
  if 'tenant' in doc and doc['tenant']!=self.tenant:raise StoreError('CROSS_TENANT_DENIED')
  h=self.put_artifact(canonical(doc));name=ident(doc.get('id','legacy:'+h[:40]));old=self.db.execute('SELECT * FROM manifests WHERE tenant=? AND id=?',(self.tenant,name)).fetchone()
  if old:
   if old['artifact_hash']!=h:raise StoreError('IMMUTABLE_MANIFEST_CONFLICT')
   self.verify_chain('manifests')
   row=self.db.execute('SELECT * FROM events WHERE tenant=? AND event_id=?',(self.tenant,old['event_id'])).fetchone();ack=self._ack(row)
  else:
   current,_=self._head('manifests');ack=self._append('manifests',event_id,current,h,kind='MANIFEST_STORED',manifest={**doc,'id':name})
  return {**ack,'id':name,'sha256':h,'state':'LOCAL_UNANCHORED_NOT_RUNNABLE'}
 def checkpoint(self,task_id,expected_version,state):
  if type(expected_version) is not int or expected_version<0:raise StoreError('CHECKPOINT_VERSION_REQUIRED')
  ident(task_id);h=self.put_artifact(canonical(state));current,_=self._head('checkpoint:'+task_id)
  self._append('checkpoint:'+task_id,'checkpoint:'+task_id+':'+str(expected_version+1),current,h,kind='CHECKPOINT',checkpoint=(task_id,expected_version))
  return {'version':expected_version+1,'sha256':h,'state':loads(canonical(state))}
 def load_checkpoint(self,task_id):
  row=self.db.execute('SELECT version,state_hash FROM checkpoints WHERE tenant=? AND task_id=? ORDER BY version DESC LIMIT 1',(self.tenant,ident(task_id))).fetchone()
  return None if row is None else {'version':row['version'],'sha256':row['state_hash'],'state':loads(self.get_artifact(row['state_hash'],principal='runner'))}
 def import_legacy(self,raw,*,event_id):
  source=self.put_artifact(raw);projection=adapt_legacy(raw);result=self.write_manifest(projection,event_id=event_id);return {**result,'original_sha256':source}
 def verify_receipt(self,anchor,trust):
  result=verify_anchor(anchor,trust)
  if anchor['store_id']!=self.tenant:raise StoreError('ANCHOR_STORE_MISMATCH')
  self.verify_chain(anchor['run_id']);seq=anchor['sequence']
  row=self.db.execute('SELECT event_hash FROM events WHERE tenant=? AND run_id=? AND sequence=?',(self.tenant,anchor['run_id'],seq)).fetchone()
  expected=row[0] if row else ('0'*64 if seq==0 else None)
  if expected!=anchor['head_sha256']:raise StoreError('EXTERNAL_ANCHOR_MISMATCH')
  return {**result,'anchored_sequence':seq,'unanchored_suffix':self._head(anchor['run_id'])[0]-seq}
 def export_bundle(self,run_id,*,after_sequence=0):
  events=self.read_as_of(run_id,after_sequence=after_sequence)
  return {'schema':'EvidenceExport/1','custody':'SAME_HOST','independent':False,'tenant':self.tenant,'run_id':run_id,'events':events,'next_sequence':events[-1]['sequence'] if events else after_sequence,'head':self._head(run_id)[1]}
