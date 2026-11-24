"""Verify every imported Genesys file against its recorded source hash."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'docs/source-manifest.json').read_text())
for item in manifest['genesys']['files']:
    data = (root / item['path']).read_bytes()
    assert hashlib.sha256(data).hexdigest() == item['sha256'], item['path']
fixture = manifest['portable_intake_fixture']
assert hashlib.sha256((root / fixture['path']).read_bytes()).hexdigest() == fixture['sha256']
print(f"Verified {len(manifest['genesys']['files'])} unchanged Genesys source/test files at {manifest['genesys']['commit']}")
