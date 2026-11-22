"""Owned synthetic evidence only; test keys never establish independent custody."""
import hashlib,json,os,sqlite3,stat,subprocess,sys,tempfile,unittest
from pathlib import Path
from contracts.fixtures import fixtures
from contracts.codec import canonical
from research_store.store import EvidenceStore,StoreError
from research_store.custody import TrustRegistry,verify_anchor,CustodyError,anchor_message

class StoreTests(unittest.TestCase):
 def setUp(self):self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)/'private';self.s=EvidenceStore(self.root)
 def tearDown(self):self.s.close();self.tmp.cleanup()
 def test_private_modes_and_durable_pragmas(self):
  self.assertEqual(stat.S_IMODE(self.root.stat().st_mode),0o700)
  self.assertEqual(self.s.db.execute('PRAGMA synchronous').fetchone()[0],2)
  self.assertEqual(self.s.db.execute('PRAGMA foreign_keys').fetchone()[0],1)
  self.assertEqual(self.s.db.execute('PRAGMA journal_mode').fetchone()[0],'wal')
 def test_cas_roundtrip_and_idempotence(self):
  h=self.s.put_artifact(b'owned evidence');self.assertEqual(h,self.s.put_artifact(b'owned evidence'));self.assertEqual(self.s.get_artifact(h),b'owned evidence')
 def test_symlink_and_path_escape_denied(self):
  with self.assertRaises(StoreError):self.s.get_artifact('../secret')
  target=self.root/'cas'/'ab';target.symlink_to(Path(self.tmp.name))
  # Any existing symlink shard is rejected, even if no blob is read.
  with self.assertRaises(StoreError):self.s.get_artifact('ab'+'0'*62)
 def test_artifact_tamper_not_repaired(self):
  h=self.s.put_artifact(b'evidence');p=self.root/'cas'/h[:2]/h[2:];p.chmod(0o600);p.write_bytes(b'tamper')
  with self.assertRaises(StoreError):self.s.get_artifact(h)
  with self.assertRaises(StoreError):self.s.put_artifact(b'evidence')
 def test_evaluator_only_purpose_and_cross_tenant_deny(self):
  h=self.s.put_artifact(b'owned label canary',visibility='EVALUATOR_ONLY')
  with self.assertRaises(StoreError):self.s.get_artifact(h,principal='proposer')
  with self.assertRaises(StoreError):self.s.get_artifact(h,tenant='other')
  self.assertEqual(self.s.get_artifact(h,principal='evaluator'),b'owned label canary')
 def test_append_idempotency_and_outbox_atomicity(self):
  h=self.s.put_artifact(b'payload');a=self.s.append_event('run','event-1',0,h,outbox_key='effect-1');b=self.s.append_event('run','event-1',0,h,outbox_key='effect-1');self.assertEqual(a,b)
  self.assertEqual(len(self.s.read_as_of('run')),1);self.assertEqual(self.s.db.execute('SELECT count(*) FROM outbox').fetchone()[0],1)
 def test_conflicting_id_and_sequence_cas(self):
  a=self.s.put_artifact(b'a');b=self.s.put_artifact(b'b');self.s.append_event('run','event-1',0,a)
  with self.assertRaises(StoreError):self.s.append_event('run','event-1',0,b)
  with self.assertRaises(StoreError):self.s.append_event('run','event-2',0,b)
 def test_missing_artifact_rolls_back_every_effect(self):
  with self.assertRaises(StoreError):self.s.append_event('run','event',0,'f'*64,outbox_key='effect')
  self.assertEqual(self.s.db.execute('SELECT count(*) FROM events').fetchone()[0],0);self.assertEqual(self.s.db.execute('SELECT count(*) FROM outbox').fetchone()[0],0)
 def test_manifest_immutable_and_restart_safe(self):
  h=fixtures()['hypothesis'];a=self.s.write_manifest(h,event_id='registration');self.s.close();self.s=EvidenceStore(self.root);self.assertEqual(a,self.s.write_manifest(h,event_id='registration'))
  h['claim']='Changed after observation'
  with self.assertRaises(StoreError):self.s.write_manifest(h,event_id='registration2')
 def test_single_writer_guard(self):
  with self.assertRaises(StoreError):EvidenceStore(self.root)
 def test_event_update_and_delete_forbidden(self):
  h=self.s.put_artifact(b'a');self.s.append_event('run','event',0,h)
  for sql in ['DELETE FROM events','UPDATE events SET event_hash=\'bad\'']:
   with self.assertRaises(sqlite3.DatabaseError):self.s.db.execute(sql)
 def test_checkpoint_cas_is_atomic_with_event(self):
  a=self.s.checkpoint('task',0,{'node':'OBSERVE'});self.assertEqual(a['version'],1)
  with self.assertRaises(StoreError):self.s.checkpoint('task',0,{'node':'PLAN'})
  self.assertEqual(self.s.load_checkpoint('task')['state'],{'node':'OBSERVE'})
 def test_legacy_import_preserves_bytes(self):
  raw=b'{"schema":"FounderMetricSummary/1","preserved":1.25}'
  a=self.s.import_legacy(raw,event_id='legacy');self.assertEqual(self.s.get_artifact(a['original_sha256']),raw)
 def test_export_is_same_host_not_signed(self):
  h=self.s.put_artifact(b'a');self.s.append_event('run','event',0,h);bundle=self.s.export_bundle('run');self.assertEqual(bundle['custody'],'SAME_HOST');self.assertFalse(bundle['independent'])
 def test_100_crash_redelivery_trials(self):
  h=self.s.put_artifact(b'owned crash payload');self.s.close()
  worker=Path(__file__).with_name('crash_worker.py')
  for n in range(100):
   r=subprocess.run([sys.executable,str(worker),str(self.root),str(n),h,'before' if n%2==0 else 'after'],capture_output=True,text=True)
   self.assertEqual(r.returncode,87,r.stderr)
   with EvidenceStore(self.root) as s:
    ack=s.append_event('crash',f'crash-{n}',n,h,outbox_key=f'effect-{n}');self.assertEqual(ack['sequence'],n+1)
  self.s=EvidenceStore(self.root);self.assertEqual(len(self.s.read_as_of('crash')),100);self.assertEqual(self.s.db.execute('SELECT count(*) FROM outbox').fetchone()[0],100)
  self.assertTrue(self.s.verify_chain('crash'))

class CustodyTests(unittest.TestCase):
 def test_unknown_or_absent_key_never_self_approves(self):
  with self.assertRaises(CustodyError):verify_anchor({'schema':'StoreAnchor/1'},TrustRegistry({}))
 def test_crypto_signature_mechanics_are_not_independence(self):
  from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
  from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
  import base64
  private=Ed25519PrivateKey.generate();public=private.public_key().public_bytes(Encoding.Raw,PublicFormat.Raw)
  a={'schema':'StoreAnchor/1','store_id':'fixture','run_id':'run','sequence':0,'head_sha256':'0'*64,'issued_ms':1,'key_id':'ephemeral-test-key','algorithm':'Ed25519','signature':''};a['signature']=base64.b64encode(private.sign(anchor_message(a))).decode()
  result=verify_anchor(a,TrustRegistry({'ephemeral-test-key':public}));self.assertTrue(result['signature_valid']);self.assertFalse(result['independent']);self.assertEqual(result['custody'],'SAME_HOST')
  a['head_sha256']='a'*64
  with self.assertRaises(CustodyError):verify_anchor(a,TrustRegistry({'ephemeral-test-key':public}))
