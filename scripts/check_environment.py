"""Fail before installation/tests if pinned runtime or dependency inputs drift."""
import hashlib,json,platform,re,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class EnvironmentError(ValueError):pass

def verify_history(root,commits):
 for commit in commits:
  result=subprocess.run(['git','merge-base','--is-ancestor',commit,'HEAD'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  if result.returncode:raise EnvironmentError('REQUIRED_SOURCE_HISTORY_UNAVAILABLE')

def verify(root=ROOT,*,runtime=True):
 lock=json.loads((root/'campaign/environment.json').read_bytes())
 if lock['schema']!='EnvironmentLock/1':raise EnvironmentError('ENVIRONMENT_VERSION')
 for name,expected in lock['package_hashes'].items():
  path=root/name
  if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:raise EnvironmentError('DEPENDENCY_HASH:'+name)
 for name,group in lock['dependency_groups'].items():
  directives=[line.strip() for line in (root/group['lock']).read_text().splitlines() if line.strip() and not line.startswith('#')]
  if name=='custody':
   review=json.loads((root/'campaign/custody-dependencies.json').read_bytes())
   expected=sorted([{'name':r['name'],'version':r['version'],'sha256':r['sha256']} for r in review],key=lambda r:r['name'])
   if group['packages']!=expected or {r['name'] for r in expected}!={'cryptography','cffi','pycparser'}:raise EnvironmentError('UNREVIEWED_CUSTODY_DEPENDENCY')
   wanted={r['name']+'=='+r['version']+' --hash=sha256:'+r['sha256'] for r in expected}
   if set(directives)!=wanted or len(directives)!=len(wanted) or any(not re.fullmatch(r'[a-z]+==[0-9.]+ --hash=sha256:[a-f0-9]{64}',v) for v in directives):raise EnvironmentError('UNREVIEWED_CUSTODY_INSTALL_DIRECTIVE')
  else:
   if group['packages']:raise EnvironmentError('UNREVIEWED_PYTHON_DEPENDENCY')
   if directives:raise EnvironmentError('UNREVIEWED_INSTALL_DIRECTIVE')
 if runtime:
  node=subprocess.check_output(['node','--version'],text=True).strip().removeprefix('v')
  if platform.python_version()!=lock['runtime_versions']['python'] or node!=lock['runtime_versions']['node']:raise EnvironmentError('RUNTIME_PATCH_MISMATCH')
  verify_history(root,lock['required_git_ancestors'])
 return lock
if __name__=='__main__':
 try:verify();print('ENVIRONMENT_INPUTS_VERIFIED; optional model/training NOT_PROVISIONED')
 except (EnvironmentError,OSError,ValueError) as e:print(str(e),file=sys.stderr);raise SystemExit(2)
