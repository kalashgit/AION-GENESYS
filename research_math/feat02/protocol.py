"""Content-addressed preregistration; no mutation or protected evaluation access."""
from hashlib import sha256
import json
from pathlib import Path

REGISTRY_BYTES = Path(__file__).with_name("registry.json").read_bytes()
REGISTRY_HASH = sha256(REGISTRY_BYTES).hexdigest()
REGISTRY = json.loads(REGISTRY_BYTES)
VARIANTS = tuple(REGISTRY["variants"])


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
