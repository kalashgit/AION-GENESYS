import importlib.util,json,shutil,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from contracts.codec import canonical,loads,digest,decimal,ContractError
spec=importlib.util.spec_from_file_location('check_environment',ROOT/'scripts/check_environment.py');environment=importlib.util.module_from_spec(spec);spec.loader.exec_module(environment)
class EnvironmentTests(unittest.TestCase):
 def test_vectors(self):
  for row in json.loads((ROOT/'contracts/vectors.json').read_bytes()):
   if row['reject']:
    with self.assertRaises(ContractError):loads(row['raw'])
   else:self.assertEqual(digest(loads(row['raw'])),row['sha256'])
 def test_runtime_and_lock(self):environment.verify()
 def test_poisoned_dependency_denied_before_effect(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for name in environment.verify(runtime=False)['package_hashes']:
    target=root/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/name,target)
   (root/'campaign').mkdir(exist_ok=True);shutil.copyfile(ROOT/'campaign/environment.json',root/'campaign/environment.json')
   (root/'requirements/core.lock').write_text('malicious==1.0\n')
   with self.assertRaises(environment.EnvironmentError):environment.verify(root,runtime=False)
 def test_decimal_strings_no_float_conversion(self):
  self.assertEqual(decimal('1000.00'),'1000.00')
  for v in (1.2,'1e3','NaN','01.1'):
   with self.assertRaises(ContractError):decimal(v)
 def test_nonfinite_and_surrogate(self):
  for v in (float('nan'),float('inf'),'\ud800'):
   with self.assertRaises(ContractError):canonical(v)
 def test_size_and_depth_caps(self):
  with self.assertRaises(ContractError):loads(' '*300000)
  v=0
  for _ in range(34):v=[v]
  with self.assertRaises(ContractError):canonical(v)

class HistoryTests(unittest.TestCase):
 def test_missing_registration_history_denies_preflight(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaises(environment.EnvironmentError):environment.verify_history(Path(tmp),["b7e0ec5c0117e8a89567df0116f7bfe6d7bc4aa1"])
