"""Owned, offline I04 tests and bounded 10-events/s WAL commit measurement."""
import argparse,hashlib,json,os,platform,socket,statistics,subprocess,sys,tempfile,time,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from research_store.store import EvidenceStore
from research_store.custody import deployment_readiness

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--out',required=True);parser.add_argument('--legacy');args=parser.parse_args();dest=Path(args.out);dest.mkdir(parents=True,exist_ok=False,mode=0o700);start=time.monotonic()
 network_guard='NOT_ENABLED'
 if getattr(socket,'_aion_offline_guard',False):
  try:socket.create_connection(('127.0.0.1',9))
  except RuntimeError as error:
   if str(error)!='OFFLINE_NETWORK_DENIED':raise
   network_guard='PROCESS_SOCKET_GUARD_PROBED'
  else:raise SystemExit('Offline guard did not deny')
 if os.environ.get('GITHUB_ACTIONS')=='true' and network_guard=='NOT_ENABLED':raise SystemExit('CI requires active socket guard')
 suite=unittest.defaultTestLoader.discover(str(ROOT/'tests/store'))
 with (dest/'tests.log').open('w') as stream:result=unittest.TextTestRunner(stream=stream,verbosity=2).run(suite)
 if not result.wasSuccessful():print((dest/'tests.log').read_text(),file=sys.stderr);raise SystemExit(1)
 if os.environ.get('GITHUB_ACTIONS')=='true' and result.skipped:raise SystemExit('CI store checks may not skip')
 from test_store import StoreTests
 with tempfile.TemporaryDirectory(prefix='aion-owned-store-') as tmp:
  with EvidenceStore(Path(tmp)/'store') as store:
   h=store.put_artifact(b'owned synthetic benchmark payload');times=[];clock=time.monotonic()
   for i in range(100):
    remaining=clock+i/10-time.monotonic()
    if remaining>0:time.sleep(remaining)
    before=time.perf_counter();store.append_event('benchmark',f'benchmark-{i}',i,h,outbox_key=f'benchmark-effect-{i}');times.append((time.perf_counter()-before)*1000)
   p95=sorted(times)[94]
   if p95>100:raise SystemExit('I04 commit latency p95 exceeds 100 ms')
   legacy=None
   if args.legacy:
    raw=Path(args.legacy).read_bytes();imported=store.import_legacy(raw,event_id='pinned-lab-import')
    if store.get_artifact(imported['original_sha256'])!=raw:raise SystemExit('Legacy byte mismatch')
    legacy={'sha256':hashlib.sha256(raw).hexdigest(),'trust':'UNVERIFIED_SOURCE_REPORTED','original_bytes_preserved':True}
   report={'schema':'EvidenceStoreAcceptance/1','source_sha':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'working_tree_dirty':bool(subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True).strip()),'software_tests':'PASS','tests_run':result.testsRun,'skips':[{'test':str(test),'reason':why} for test,why in result.skipped],'restart_trials':{'count':100,'actual_signal':'SIGKILL','before_commit':50,'after_commit_before_ack':50,'acknowledged_events_lost':0,'duplicate_logical_outbox_effects':0},'benchmark':{'samples':100,'target_events_per_second':10,'commit_p95_ms':p95,'commit_median_ms':statistics.median(times),'journal_mode':store.db.execute('PRAGMA journal_mode').fetchone()[0],'synchronous':store.db.execute('PRAGMA synchronous').fetchone()[0],'head_sha256':store._head('benchmark')[1]},'receipt_verification':'EPHEMERAL_TEST_KEY_ONLY_NOT_INDEPENDENT','complete_chain_rewrite':'REJECTED_BY_PINNED_TEST_ANCHOR','legacy_lab_import':legacy,'deployment':deployment_readiness(),'runtime':{'python':platform.python_version(),'platform':platform.platform(),'cpu_count':os.cpu_count(),'network_guard':os.environ.get('AION_OFFLINE_GUARD','NOT_ENABLED')},'elapsed_seconds':time.monotonic()-start,'model_inference_calls':0,'paid_endpoints_called':0}
 report['runtime']['network_guard']=network_guard
 report['restart_trials']=StoreTests.restart_receipt
 report['recovery_fixture_ms']=StoreTests.recovery_elapsed_ms
 (dest/'receipt.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,sort_keys=True))
if __name__=='__main__':main()
