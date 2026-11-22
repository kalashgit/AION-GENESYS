"""Offline profile for research/core contracts. No optional ML dependency required."""
import os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
env=dict(os.environ);env['PYTHONPATH']=str(ROOT/'scripts/offline')+os.pathsep+str(ROOT);env['PYTHONDONTWRITEBYTECODE']='1'
probe="import socket; assert getattr(socket,'_aion_offline_guard',False);\ntry:socket.create_connection(('203.0.113.1',443),timeout=.1)\nexcept RuntimeError as e:assert str(e)=='OFFLINE_NETWORK_DENIED'\nelse:raise AssertionError('Network guard bypassed')"
subprocess.run([sys.executable,'-c',probe],env=env,check=True,cwd=ROOT)
for args in (['scripts/check-contracts.py','--python-only'],['-m','unittest','discover','-s','genesis_knowledge/tests','-q'],['-m','unittest','discover','-s','tests/environment','-v']):
 subprocess.run([sys.executable,*args],env=env,check=True,cwd=ROOT)
print('OFFLINE_PROFILE_PASS; network denied before imports; no model inference')
