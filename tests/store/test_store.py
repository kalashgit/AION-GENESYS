"""Owned synthetic evidence only; test keys never establish independent custody."""
import base64,errno,hashlib,json,os,shutil,sqlite3,stat,subprocess,sys,tempfile,time,unittest
from unittest.mock import patch
from pathlib import Path
from contracts.fixtures import fixtures
from contracts.codec import canonical
from research_store.store import EvidenceStore,StoreError
from research_store.custody import TrustRegistry,verify_anchor,CustodyError,anchor_message

class StoreTests(unittest.TestCase):
 def setUp(self):self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)/'private';self.s=EvidenceStore(self.root)
 def tearDown(self):self.s.close();self.tmp.cleanup()
 def hypothesis(self):
  f=fixtures();f['hypothesis']['prior_evidence'][0]['artifact_sha256']=self.s.put_artifact(canonical(f['evidence']));return f['hypothesis']
 def test_private_modes_and_durable_pragmas(self):
  self.assertEqual(stat.S_IMODE(self.root.stat().st_mode),0o700)
  self.assertEqual(self.s.db.execute('PRAGMA synchronous').fetchone()[0],2)
  self.assertEqual(self.s.db.execute('PRAGMA foreign_keys').fetchone()[0],1)
  self.assertEqual(self.s.db.execute('PRAGMA journal_mode').fetchone()[0],'wal')
 def test_cas_roundtrip_and_idempotence(self):
  h=self.s.put_artifact(b'owned evidence');self.assertEqual(h,self.s.put_artifact(b'owned evidence'));self.assertEqual(self.s.get_artifact(h),b'owned evidence')
 def test_symlink_and_path_escape_denied(self):
  with self.assertRaises(StoreError):self.s.get_artifact('../secret')
  h=self.s.put_artifact(b'path canary');target=self.root/'cas'/h[:2];outside=Path(self.tmp.name)/'outside';target.rename(outside);target.symlink_to(outside)
  # The valid blob is present behind the link: denial must occur in the path check.
  with self.assertRaises(StoreError):self.s.get_artifact(h)
 def test_artifact_tamper_not_repaired(self):
  h=self.s.put_artifact(b'evidence');p=self.root/'cas'/h[:2]/h[2:];p.chmod(0o600);p.write_bytes(b'tamper')
  with self.assertRaises(StoreError):self.s.get_artifact(h)
  with self.assertRaises(StoreError):self.s.put_artifact(b'evidence')
 def test_corrupt_referenced_history_blocks_new_or_replayed_ack(self):
  h=self.s.put_artifact(b'original');self.s.append_event('run','one',0,h);other=self.s.put_artifact(b'other')
  path=self.root/'cas'/h[:2]/h[2:];path.chmod(0o600);path.write_bytes(b'modified')
  with self.assertRaises(StoreError):self.s.append_event('run','one',0,h)
  with self.assertRaises(StoreError):self.s.append_event('run','two',1,other)
 def test_fifo_and_hardlinked_blobs_are_denied_without_blocking(self):
  h=self.s.put_artifact(b'owned fixture');path=self.root/'cas'/h[:2]/h[2:];os.link(path,Path(self.tmp.name)/'outside-link')
  with self.assertRaises(StoreError):self.s.get_artifact(h)
  path.unlink();os.mkfifo(path,0o600)
  with self.assertRaises(StoreError):self.s.get_artifact(h)
 def test_100_mib_artifact_limit_precedes_any_write(self):
  with self.assertRaises(StoreError):self.s.put_artifact(bytes(100*1024*1024+1))
  self.assertEqual(self.s.db.execute('SELECT count(*) FROM artifacts').fetchone()[0],0)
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
  h=self.hypothesis();a=self.s.write_manifest(h,event_id='registration');self.s.close();self.s=EvidenceStore(self.root);self.assertEqual(a,self.s.write_manifest(h,event_id='registration'))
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
  self.assertEqual(self.s.checkpoint('task',0,{'node':'OBSERVE'}),a)
 def test_disk_full_preserves_staging_and_acknowledges_nothing(self):
  with patch('research_store.store.os.write',side_effect=OSError(errno.ENOSPC,'owned disk-full fault')):
   with self.assertRaises(StoreError):self.s.put_artifact(b'not durable')
  self.assertEqual(self.s.db.execute('SELECT count(*) FROM artifacts').fetchone()[0],0)
  self.assertEqual(len(list((self.root/'staging').iterdir())),1)
  with self.assertRaises(StoreError):self.s.put_artifact(b'new admission')
  self.s.close();self.s=EvidenceStore(self.root)
  with self.assertRaises(StoreError):self.s.put_artifact(b'new admission after restart')
 def test_outbox_conflict_rolls_back_event(self):
  h=self.s.put_artifact(b'a');self.s.append_event('run','a',0,h,outbox_key='effect')
  with self.assertRaises(StoreError):self.s.append_event('run','b',1,h,outbox_key='effect')
  self.assertEqual(len(self.s.read_as_of('run')),1)
 def test_private_directory_and_existing_sqlite_corruption_denied(self):
  unsafe=Path(self.tmp.name)/'unsafe';unsafe.mkdir(mode=0o755);unsafe.chmod(0o755)
  with self.assertRaises(StoreError):EvidenceStore(unsafe)
  self.s.close();(self.root/'store.sqlite3').write_bytes(b'not sqlite')
  with self.assertRaises(StoreError):EvidenceStore(self.root)
 def test_foreign_key_lineage_and_immutable_typed_projections(self):
  f=fixtures();experiment=f['experiment']
  with self.assertRaises(StoreError):self.s.write_manifest(experiment,event_id='orphan-spec')
  proposal=self.hypothesis();hyp=self.s.write_manifest(proposal,event_id='hyp');experiment['artifacts']=[proposal['prior_evidence'][0]['artifact_sha256']]
  experiment['hypothesis_sha256']=hyp['sha256'];spec=self.s.write_manifest(experiment,event_id='spec')
  receipt=f['evaluation'];receipt['spec_sha256']=spec['sha256'];saved=self.s.write_manifest(receipt,event_id='receipt')
  memory=f['learning'];memory['receipt_sha256']=saved['sha256'];self.s.write_manifest(memory,event_id='memory')
  self.assertEqual(self.s.db.execute('SELECT count(*) FROM experiments').fetchone()[0],1)
  for table in ('hypotheses','experiments','evaluations','memory_events'):
   with self.assertRaises(sqlite3.DatabaseError):self.s.db.execute('DELETE FROM '+table)
  self.assertEqual(self.s.db.execute('PRAGMA foreign_key_check').fetchall(),[])
 def test_restore_into_new_directory_preserves_source_and_chain(self):
  from research_store.recovery import snapshot
  h=self.s.put_artifact(b'owned snapshot');a=self.s.append_event('run','one',0,h,outbox_key='effect');self.s.close()
  destination=Path(self.tmp.name)/'restored';started=time.monotonic();snapshot(self.root,destination);type(self).recovery_elapsed_ms=(time.monotonic()-started)*1000
  with EvidenceStore(destination) as restored:
   self.assertEqual(restored.append_event('run','one',0,h,outbox_key='effect'),a)
   restored.append_event('run','two',1,h)
  self.s=EvidenceStore(self.root);self.assertEqual(len(self.s.read_as_of('run')),1)
  with self.assertRaises(StoreError):snapshot(self.root,destination)
 def test_recovery_rejects_empty_source_without_initializing_it(self):
  from research_store.recovery import snapshot
  empty=Path(self.tmp.name)/'empty';empty.mkdir(mode=0o700)
  with self.assertRaises(StoreError):snapshot(empty,Path(self.tmp.name)/'wrong-restore')
  self.assertEqual(list(empty.iterdir()),[])
 def test_other_uid_cannot_read_owned_canary(self):
  if shutil.which('sudo') is None:
   if os.environ.get('GITHUB_ACTIONS')=='true':self.fail('CI requires separate-UID denial fixture')
   self.skipTest('sudo unavailable: separate-UID fixture not executed locally')
  probe=subprocess.run(['sudo','-n','-u','nobody','--','id','-u'],capture_output=True,text=True)
  if probe.returncode:
   if os.environ.get('GITHUB_ACTIONS')=='true':self.fail('CI requires separate-UID denial fixture')
   self.skipTest('separate-UID fixture unavailable; no isolation attestation')
  # Show that the switched UID can traverse the fixture parent and read a public
  # control. The private directory/file permissions must cause the denial.
  Path(self.tmp.name).chmod(0o755);public=Path(self.tmp.name)/'public-control';public.write_bytes(b'P');public.chmod(0o644)
  control=subprocess.run(['sudo','-n','-u','nobody','--','head','-c','1',str(public)],capture_output=True);self.assertEqual((control.returncode,control.stdout),(0,b'P'))
  for name in ('owned-label-canary','owned-key-canary'):
   canary=self.root/name;canary.write_bytes(b'owned-canary');canary.chmod(0o600)
   denied=subprocess.run(['sudo','-n','-u','nobody','--','head','-c','1',str(canary)],capture_output=True)
   self.assertNotEqual(denied.returncode,0);self.assertEqual(denied.stdout,b'')
 def test_legacy_import_preserves_bytes(self):
  raw=b'{"schema":"FounderMetricSummary/1","preserved":1.25}'
  a=self.s.import_legacy(raw,event_id='legacy');self.assertEqual(self.s.get_artifact(a['original_sha256']),raw)
 def test_export_is_same_host_not_signed(self):
  h=self.s.put_artifact(b'a');self.s.append_event('run','event',0,h);bundle=self.s.export_bundle('run');self.assertEqual(bundle['custody'],'SAME_HOST');self.assertFalse(bundle['independent'])
 def test_100_crash_redelivery_trials(self):
  h=self.s.put_artifact(b'owned crash payload');self.s.close()
  worker=Path(__file__).with_name('crash_worker.py')
  acknowledged=set();counts={'before':0,'after':0}
  for n in range(100):
   counts['before' if n%2==0 else 'after']+=1
   r=subprocess.run([sys.executable,str(worker),str(self.root),str(n),h,'before' if n%2==0 else 'after'],capture_output=True,text=True)
   self.assertEqual(r.returncode,-9,r.stderr)
   with EvidenceStore(self.root) as s:
    ack=s.append_event('crash',f'crash-{n}',n,h,outbox_key=f'effect-{n}');self.assertEqual(ack['sequence'],n+1);acknowledged.add(ack['event_id'])
  self.s=EvidenceStore(self.root);self.assertEqual(len(self.s.read_as_of('crash')),100);self.assertEqual(self.s.db.execute('SELECT count(*) FROM outbox').fetchone()[0],100)
  self.assertTrue(self.s.verify_chain('crash'))
  present={e['event_id'] for e in self.s.read_as_of('crash')};lost=len(acknowledged-present);duplicate=self.s.db.execute('SELECT count(*) FROM outbox').fetchone()[0]-len(acknowledged)
  self.assertEqual((lost,duplicate),(0,0))
  type(self).restart_receipt={'count':sum(counts.values()),'actual_signal':'SIGKILL','before_commit':counts['before'],'after_commit_before_ack':counts['after'],'acknowledged_events_lost':lost,'duplicate_logical_outbox_effects':duplicate}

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
 def test_complete_chain_replacement_fails_pinned_anchor(self):
  from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
  from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
  private=Ed25519PrivateKey.generate();public=private.public_key().public_bytes(Encoding.Raw,PublicFormat.Raw);trust=TrustRegistry({'test-only':public})
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)/'private'
   with EvidenceStore(root) as s:
    h=s.put_artifact(b'original');ack=s.append_event('run','one',0,h)
    a={'schema':'StoreAnchor/1','store_id':'owner','run_id':'run','sequence':1,'head_sha256':ack['event_hash'],'issued_ms':1,'key_id':'test-only','algorithm':'Ed25519','signature':''};a['signature']=base64.b64encode(private.sign(anchor_message(a))).decode()
    self.assertTrue(s.verify_receipt(a,trust)['signature_valid'])
    # Simulate a host administrator replacing an internally consistent full chain.
    forged=s.put_artifact(b'forged');s.db.execute('DROP TRIGGER immutable_event_update')
    e=dict(s.db.execute('SELECT * FROM events').fetchone());e.pop('event_hash');e['payload_hash']=forged
    s.db.execute('UPDATE events SET payload_hash=?,event_hash=?',(forged,hashlib.sha256(canonical(e)).hexdigest()))
    self.assertTrue(s.verify_chain('run'))
    with self.assertRaises(StoreError):s.verify_receipt(a,trust)
 def test_anchor_shape_and_forged_key_rejected(self):
  for bad in ({'schema':'StoreAnchor/2'}, {'schema':'StoreAnchor/1','public_key':'model-supplied'}):
   with self.assertRaises(CustodyError):verify_anchor(bad,TrustRegistry({}))
  with self.assertRaises(CustodyError):TrustRegistry({'invalid':b'short'})
