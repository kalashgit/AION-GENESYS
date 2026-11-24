"""Two fresh stdlib-only Python environments and integrity-locked offline npm installs.

Only approved cached dependencies are consumed; no dependency/model downloads.
"""
import argparse,hashlib,importlib.metadata,json,os,platform,shutil,subprocess,sys,time,venv
from pathlib import Path
from check_environment import ROOT,verify

def command(argv,*,cwd=ROOT,env=None):
 result=subprocess.run(argv,cwd=cwd,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=600)
 if result.returncode:
  print(result.stdout,file=sys.stderr)
  raise subprocess.CalledProcessError(result.returncode,argv,output=result.stdout)
 return result.stdout
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',required=True);args=p.parse_args();lock=verify();dest=Path(args.out).resolve();dest.mkdir(mode=0o700,parents=True,exist_ok=False);start=time.monotonic();receipts=[]
 for i in (1,2):
  prefix=dest/f'install-{i}';prefix.mkdir();venv.EnvBuilder(with_pip=False).create(prefix/'python');py=str(prefix/'python/bin/python')
  env=dict(os.environ);env['PATH']=str(prefix/'python/bin')+os.pathsep+env['PATH']
  packages=json.loads(command([py,'-c','import importlib.metadata as m,json; print(json.dumps(sorted((d.metadata["Name"],d.version) for d in m.distributions())))'],env=env))
  if packages:raise ValueError('UNEXPECTED_CORE_PACKAGES')
  vector=json.loads(command([py,'scripts/check-contracts.py','--python-only'],env=env))
  npm=prefix/'terminal';npm.mkdir()
  for name in ('package.json','package-lock.json'):shutil.copyfile(ROOT/'terminal'/name,npm/name)
  install=command(['npm','ci','--offline','--no-audit','--no-fund'],cwd=npm);(prefix/'npm-install.log').write_text(install)
  actual=json.loads((npm/'node_modules/.package-lock.json').read_bytes())['packages']
  normalized={name:{k:v[k] for k in ('version','integrity') if k in v} for name,v in sorted(actual.items())}
  manifest={'python':platform.python_version(),'node':command(['node','--version']).strip(),'python_packages':packages,'node_packages':normalized,'input_hashes':lock['package_hashes'],'vectors':vector}
  raw=json.dumps(manifest,sort_keys=True,separators=(',',':')).encode();(prefix/'manifest.json').write_bytes(raw);receipts.append({'install':i,'manifest_sha256':hashlib.sha256(raw).hexdigest()})
 if receipts[0]['manifest_sha256']!=receipts[1]['manifest_sha256']:raise ValueError('CLEAN_INSTALL_DIVERGENCE')
 try:offline=command([str(dest/'install-1/python/bin/python'),'scripts/offline_tests.py'],env={**os.environ,'PATH':str(dest/'install-1/python/bin')+os.pathsep+os.environ['PATH']})
 except subprocess.CalledProcessError as exc:
  (dest/'offline-tests.log').write_text(exc.output);raise
 (dest/'offline-tests.log').write_text(offline)
 result={'schema':'EnvironmentAcceptance/1','source_sha':command(['git','rev-parse','HEAD']).strip(),'working_tree_dirty':bool(command(['git','status','--porcelain']).strip()),'installs':receipts,'offline_profile':'PASS','runtime':{'python':sys.version,'node':command(['node','--version']).strip(),'platform':platform.platform(),'cpu_count':os.cpu_count(),'accelerator_or_null':None,'accelerator_evidence':'NOT_PROVISIONED'},'model_inference':'BLOCKED_NO_APPROVED_RUNTIME','training':'NOT_PROVISIONED','third_party_python_core_packages':0,'duration_seconds':time.monotonic()-start}
 (dest/'receipt.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,sort_keys=True))
if __name__=='__main__':main()
