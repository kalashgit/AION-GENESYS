"""Content-addressed preregistration; no mutation or protected evaluation access."""
from hashlib import sha256
import json
from pathlib import Path

REGISTRY_BYTES = Path(__file__).with_name("registry.json").read_bytes()
REGISTRY_HASH = sha256(REGISTRY_BYTES).hexdigest()
if REGISTRY_HASH != "058dfa38f87fccb49e621ca12521609e0e9ddc03e0689570a2d9e13d9567768b":
    raise ValueError("REJECTED_PREREGISTRATION_CHANGED")
REGISTRY = json.loads(REGISTRY_BYTES)
VARIANTS = tuple(REGISTRY["variants"])


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
