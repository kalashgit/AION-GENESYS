"""Run one allowlisted CI check, preserving complete output and measured results."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

root = Path(__file__).resolve().parents[1]
# Historical PR1 had 23 Node and 23 browser cases; at I01 PR66 exact source SHA
# 1da962daa4fb18a80611218798c022e17e22d06a, all 43 Node and all
# 35 Chromium cases passed with zero skips and zero failures. Keep new
# counts strict; do not erase the original failed count-gate receipt.
checks = {
    "source": ("genesys", root, [sys.executable, "scripts/verify-extraction.py"], None),
    "oracle": ("genesys", root, [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"], (11, 0)),
    "core": ("genesys", root / "vendor/genesys", [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-q"], (393, 3)),
    "install": ("terminal", root / "terminal", ["npm", "ci"], None),
    "build": ("terminal", root / "terminal", ["npm", "run", "build"], None),
    "node": ("terminal", root / "terminal", ["npm", "test"], (43, 0)),
    "browser": ("terminal", root / "terminal", ["node", "node_modules/@playwright/test/cli.js", "test", "--reporter=json"], (35, 0)),
}
name = sys.argv[1]
group, cwd, command, expected = checks[name]
out = root / "verification" / group
out.mkdir(parents=True, exist_ok=True)
sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
expected_sha = os.environ.get("I01_CHECKOUT_SHA") or os.environ.get("GITHUB_SHA")
if expected_sha and sha != expected_sha:
    raise SystemExit(f"Checkout does not match exact workflow SHA: observed {sha}, expected {expected_sha}")
lock = root / "terminal/package-lock.json"
lock_hash = hashlib.sha256(lock.read_bytes()).hexdigest()
started = time.monotonic()
result = subprocess.run(command, cwd=cwd, capture_output=True, text=True, timeout=600)
text = result.stdout + result.stderr
(out / (name + ".log")).write_text(text)
record = {"check": name, "source_sha": sha, "execution": "GITHUB_ACTIONS" if os.environ.get("GITHUB_ACTIONS") else "LOCAL_WORKTREE",
          "command": command, "cwd": str(cwd.relative_to(root)) or ".", "exit_code": result.returncode,
          "duration_seconds": round(time.monotonic() - started, 3), "lockfile_sha256": lock_hash,
          "passed": result.returncode == 0, "tests": None, "skipped": 0}
if name in ("oracle", "core"):
    match = re.search(r"Ran (\d+) tests?", text)
    record["tests"] = int(match[1]) if match else None
    skips = re.search(r"skipped=(\d+)", text)
    record["skipped"] = int(skips[1]) if skips else 0
elif name == "node":
    match = re.search(r"(?:ℹ|#) tests (\d+)", text)
    record["tests"] = int(match[1]) if match else None
    skips = re.search(r"(?:ℹ|#) skipped (\d+)", text)
    record["skipped"] = int(skips[1]) if skips else 0
elif name == "browser":
    try:
        stats = json.loads(result.stdout)["stats"]
        record["tests"] = stats["expected"] + stats["unexpected"] + stats["flaky"] + stats["skipped"]
        record["skipped"] = stats["skipped"]
        record["passed"] &= stats["unexpected"] == 0 and stats["flaky"] == 0
    except (KeyError, ValueError): record["passed"] = False
if expected and (record["tests"], record["skipped"]) != expected:
    record["passed"] = False
    record["acceptance_error"] = "Unexpected test or optional-ML skip count"
if name == "source" and "Verified 168 unchanged Genesys" not in text:
    record["passed"] = False
if hashlib.sha256(lock.read_bytes()).hexdigest() != lock_hash:
    record["passed"] = False
    record["acceptance_error"] = "Lockfile changed during check"
(out / (name + ".json")).write_text(json.dumps(record, indent=2) + "\n")
print(text if name != "browser" else "Complete Chromium JSON report saved in browser.log")
print(json.dumps(record, sort_keys=True))
raise SystemExit(0 if record["passed"] else 1)
