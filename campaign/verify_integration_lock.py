"""I01 source/contract lock validation. Offline by default; GitHub head check opt-in.

A pinned review lock describes PR65's reviewed input, not the self-referential
commit SHA of its consuming branch. Real checks belong in CI artifacts.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT / "campaign" / "integration-lock.json"
SHA = re.compile(r"^[0-9a-f]{40}$")
VALID_RESULT = {"PENDING_EXACT_HEAD_CI", "VERIFIED_PREVIOUS_HEAD_CI", "PASS", "FAIL", "BLOCKED"}


class LockError(ValueError):
    pass


def _sha(value, name):
    if not isinstance(value, str) or not SHA.fullmatch(value):
        raise LockError("INVALID_SHA:" + name)


def validate_lock(lock):
    if not isinstance(lock, dict) or lock.get("schema") != "IntegrationLock/1":
        raise LockError("INVALID_SCHEMA")
    if lock.get("repo") != "kalashgit/AION-GENESYS":
        raise LockError("WRONG_APPLICATION_REPO")
    for k in ("base_sha", "head_sha", "tree_sha", "lab_source_pin",
              "lab_source_tree", "skill_source_pin"):
        _sha(lock.get(k), k)
    if lock.get("mode") != "DEVELOPMENT_REVIEW_NO_MERGE":
        raise LockError("UNAUTHORIZED_MODE")
    sources = lock.get("observed_sources")
    if not isinstance(sources, list) or len(sources) < 20:
        raise LockError("INCOMPLETE_SOURCE_MANIFEST")
    seen = set()
    app = {}
    lab = {}
    for row in sources:
        if not isinstance(row, dict) or set(row) != {
            "repo", "ref", "pr", "sha", "base_ref", "base_sha", "relation"
        }:
            raise LockError("INVALID_SOURCE_ROW")
        _sha(row["sha"], "observed source")
        _sha(row["base_sha"], "observed base")
        if type(row["pr"]) is not int or row["pr"] < 1:
            raise LockError("INVALID_PR_NUMBER")
        key = (row["repo"], row["pr"])
        if key in seen:
            raise LockError("DUPLICATE_SOURCE_PR")
        seen.add(key)
        if row["repo"] == lock["repo"]:
            app[row["pr"]] = row
        elif row["repo"] == "kalashgit/AION-ORACLE-LAB":
            lab[row["pr"]] = row
        else:
            raise LockError("UNKNOWN_SOURCE_REPO")
    if set(range(1, 14)) - set(app) or 65 not in app:
        raise LockError("MISSING_APPLICATION_PR")
    if set((2, 7, 9, 10, 18, 19)) - set(lab):
        raise LockError("MISSING_LAB_PR")
    if app[13]["sha"] != lock["base_sha"] or app[65]["sha"] != lock["head_sha"]:
        raise LockError("APPLICATION_SOURCE_MISMATCH")
    if lab[19]["sha"] != lock["lab_source_pin"] or lab[18]["sha"] != lock["skill_source_pin"]:
        raise LockError("LAB_SOURCE_MISMATCH")
    edges = lock.get("parent_edges")
    if not isinstance(edges, list) or len(edges) != 14:
        raise LockError("MISSING_ANCESTRY_EDGES")
    parent_map = {}
    for e in edges:
        if e.get("repo") != lock["repo"] or e.get("relation") != "ANCESTOR_CONFIRMED":
            raise LockError("INVALID_ANCESTRY")
        _sha(e.get("parent_sha"), "edge parent")
        _sha(e.get("child_sha"), "edge child")
        if e["child_sha"] in parent_map:
            raise LockError("DUPLICATE_ANCESTRY")
        parent_map[e["child_sha"]] = e["parent_sha"]
    previous = sources[0]["base_sha"]
    for pr in range(1, 14):
        cur = app[pr]["sha"]
        if app[pr]["base_sha"] != previous or parent_map.get(cur) != previous:
            raise LockError("BROKEN_APPLICATION_CHAIN")
        previous = cur
    if parent_map.get(app[65]["sha"]) != previous:
        raise LockError("BROKEN_SKILLS_CHAIN")
    if lab[19]["relation"] != "BRANCH_DIVERGED_FROM_LATEST_PR10":
        raise LockError("LAB_DIVERGENCE_HIDDEN")
    if not any(x.get("code") == "LAB_PR10_PR19_DIVERGED" for x in lock.get("exceptions", [])):
        raise LockError("LAB_DIVERGENCE_NOT_DECLARED")
    checks = lock.get("checks")
    if not isinstance(checks, list) or len(checks) < 6:
        raise LockError("INCOMPLETE_CHECKS")
    for check in checks:
        if not check.get("command") or not isinstance(check.get("command"), str):
            raise LockError("MISSING_CHECK_COMMAND")
        _sha(check.get("sha"), "check source")
        if check.get("result") not in VALID_RESULT:
            raise LockError("INVALID_CHECK_RESULT")
        if check.get("result") == "PASS" and not check.get("artifact_hash"):
            raise LockError("UNSUPPORTED_PASS_WITHOUT_ARTIFACT")
        if check.get("artifact_hash") is not None:
            if not isinstance(check["artifact_hash"], str) or not re.fullmatch("[a-f0-9]{64}", check["artifact_hash"]):
                raise LockError("INVALID_ARTIFACT_HASH")
    risk = lock.get("risk_and_data_rights", {})
    if risk != {"market_data": "SYNTHETIC_ONLY", "broker_orders": False,
                "model_training": False, "paid_services": False,
                "source_rights": "NO_EXTERNAL_MARKET_DATA"}:
        raise LockError("AUTHORITY_ESCALATION")
    return True


def validate_live_sources(lock, observed):
    """Fail closed if any pinned PR moved or the target branch was re-based."""
    expected = {(row["repo"], row["pr"]): row for row in lock["observed_sources"]}
    if set(observed) != set(expected):
        raise LockError("LIVE_SOURCE_SET_CHANGED")
    for key, row in expected.items():
        actual = observed[key]
        if actual.get("head_sha") != row["sha"] or actual.get("base_ref") != row["base_ref"]:
            raise LockError("STALE_HEAD_OR_BASE:" + row["repo"] + "#" + str(row["pr"]))
    return True


def read_live_sources(lock):
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        raise LockError("GITHUB_TOKEN_UNAVAILABLE")
    observed = {}
    for row in lock["observed_sources"]:
        path = "https://api.github.com/repos/" + row["repo"] + "/pulls/" + str(row["pr"])
        request = Request(path, headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/vnd.github+json",
            "User-Agent": "aion-i01-provenance-only",
        })
        try:
            with urlopen(request, timeout=12) as response:
                item = json.load(response)
        except Exception as exc:
            raise LockError("GITHUB_SOURCE_VERIFICATION_BLOCKED:" + row["repo"] +
                            "#" + str(row["pr"]) + ":" + type(exc).__name__) from exc
        observed[(row["repo"], row["pr"])] = {
            "head_sha": item["head"]["sha"], "base_ref": item["base"]["ref"]
        }
    validate_live_sources(lock, observed)
    reconciliation=json.loads((ROOT/'campaign/i01-reconciliation.json').read_text())
    for pr,key in ((63,'campaign_sha'),(64,'founder_directive_sha'),(66,'sibling_sha'),(67,'canonical_input_sha')):
        request=Request(f'https://api.github.com/repos/{lock["repo"]}/pulls/{pr}',headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json'})
        with urlopen(request,timeout=12) as response:item=json.load(response)
        if item['head']['sha']!=reconciliation[key]:raise LockError('STALE_RECONCILIATION_SOURCE:'+str(pr))
    return True


def check_local_checkout(lock):
    def run(*argv):
        return subprocess.run(argv, cwd=ROOT, check=True,
                              capture_output=True, text=True).stdout.strip()
    try:
        run("git", "cat-file", "-e", lock["head_sha"] + "^{commit}")
        run("git", "merge-base", "--is-ancestor", lock["head_sha"], "HEAD")
        tree = run("git", "rev-parse", lock["head_sha"] + "^{tree}")
    except (subprocess.CalledProcessError, OSError) as exc:
        raise LockError("APPLICATION_SOURCE_NOT_ANCESTOR") from exc
    if tree != lock["tree_sha"]:
        raise LockError("SOURCE_TREE_MISMATCH")
    reconciliation=json.loads((ROOT/'campaign/i01-reconciliation.json').read_text())
    try:run('git','merge-base','--is-ancestor',reconciliation['canonical_input_sha'],'HEAD')
    except subprocess.CalledProcessError as exc:raise LockError('CANONICAL_PR67_NOT_ANCESTOR') from exc
    for edge in lock['parent_edges']:
        try:
            run('git','merge-base','--is-ancestor',edge['parent_sha'],edge['child_sha'])
        except subprocess.CalledProcessError as exc:
            raise LockError('UNPROVEN_LOCAL_PARENT_EDGE') from exc
    # Port PR66's vendor protection without denying PR67's intentional read-only UI.
    try:
        run('git','diff','--exit-code',lock['head_sha'],'HEAD','--','vendor/genesys')
    except subprocess.CalledProcessError as exc:
        raise LockError('FROZEN_VENDOR_CHANGED') from exc
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-checkout", action="store_true")
    parser.add_argument("--check-live", action="store_true")
    args = parser.parse_args()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    validate_lock(lock)
    if args.check_checkout:
        check_local_checkout(lock)
    if args.check_live:
        read_live_sources(lock)
    print("I01_SOURCE_LOCK_VALIDATED",
          len(lock["observed_sources"]), "source PRs",
          len(lock["parent_edges"]), "ancestry edges",
          "source_branch=" + lock["head_sha"], "market=NO_EXTERNAL_DATA")


if __name__ == "__main__":
    try:
        main()
    except (LockError, OSError, ValueError) as exc:
        print("I01_INVALID:", exc, file=sys.stderr)
        sys.exit(1)
