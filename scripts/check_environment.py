"""Fail before installation/tests if pinned runtime or dependency inputs drift."""
import hashlib,json,platform,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class EnvironmentError(ValueError):pass

def verify(root=ROOT,*,runtime=True):
 lock=json.loads((root/'campaign/environment.json').read_bytes())
 if lock['schema']!='EnvironmentLock/1':raise EnvironmentError('ENVIRONMENT_VERSION')
 for name,expected in lock['package_hashes'].items():
  path=root/name
  if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:raise EnvironmentError('DEPENDENCY_HASH:'+name)
 for group in lock['dependency_groups'].values():
  if group['packages']:raise EnvironmentError('UNREVIEWED_PYTHON_DEPENDENCY')
  if any(line.strip() and not line.startswith('#') for line in (root/group['lock']).read_text().splitlines()):raise EnvironmentError('UNREVIEWED_INSTALL_DIRECTIVE')
 if runtime:
  node=subprocess.check_output(['node','--version'],text=True).strip().removeprefix('v')
  if platform.python_version()!=lock['runtime_versions']['python'] or node!=lock['runtime_versions']['node']:raise EnvironmentError('RUNTIME_PATCH_MISMATCH')
 return lock
if __name__=='__main__':
 try:verify();print('ENVIRONMENT_INPUTS_VERIFIED; optional model/training NOT_PROVISIONED')
 except (EnvironmentError,OSError,ValueError) as e:print(str(e),file=sys.stderr);raise SystemExit(2)
