"""Produce an exact-SHA verification document plus complete per-check evidence."""
import json
import os
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sha = os.environ["GITHUB_SHA"]
run = os.environ["GITHUB_RUN_ID"]
attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "1")
url = f"https://github.com/kalashgit/AION-GENESYS/actions/runs/{run}/attempts/{attempt}"
expected = {"source", "oracle", "core", "install", "build", "node", "browser"}
records = [json.loads(p.read_text()) for p in (root / "verification").glob("*/*.json")]
complete = {r["check"] for r in records} == expected
passed = complete and all(r["passed"] and r["source_sha"] == sha and r["execution"] == "GITHUB_ACTIONS" for r in records)
lines = ["# PR #1 exact-commit remote verification", "", f"Source commit: `{sha}`.",
         f"Workflow: [{run}, attempt {attempt}]({url}).", "", "Result: **" + ("PASS" if passed else "FAILED / INCOMPLETE") + "**.", "",
         "This report is generated after the checks by GitHub Actions. It is an artifact named for the exact source SHA; it does not claim that a commit can contain its own resulting hash.", "",
         "| Check | Tests | Skips | Exit | Seconds | Result |", "|---|---:|---:|---:|---:|---|"]
for r in sorted(records, key=lambda r: r["check"]):
    lines.append(f"| {r['check']} | {r['tests']} | {r['skipped']} | {r['exit_code']} | {r['duration_seconds']} | {'PASS' if r['passed'] else 'FAIL'} |")
lines += ["", "Complete commands, lockfile hashes, stdout/stderr, test JSON and counts accompany this report under `verification/` in the same artifact.",
          "", "168 imported-source hashes are required. Core tests must run 393 with exactly 3 optional ML skips; Oracle 11, Node 23 and Chromium 23 with no skips or flaky results. Dependencies are installed from the unchanged npm lockfile.",
          "", "No inference, training, broker credentials, broker requests, paid model services, merge or deployment. CI token permissions are contents:read; checkout credentials are not persisted.",
          "", "Limits: single-user local development only; no authenticated LAN mode, physical TV/iPhone acceptance, verified live market capture, durable market replay, strategy/cost evaluation, sealed market evaluation or learning claim. NO_TRADE is a scope guard, not a strategy result.",
          "", "## Complete check output", ""]
for r in sorted(records, key=lambda r: r["check"]):
    log = root / "verification" / ("genesys" if r["check"] in ("source", "oracle", "core") else "terminal") / (r["check"] + ".log")
    lines += [f"### {r['check']}", "", "Command: `" + " ".join(r["command"]) + "`", "", "```text", log.read_text(), "```", ""]
target = root / "docs/verification.md"
target.write_text("\n".join(lines))
print("\n".join(lines[:22]))
if not passed: raise SystemExit(1)
