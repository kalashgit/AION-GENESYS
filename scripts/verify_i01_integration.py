#!/usr/bin/env python3
"""I01: validate pinned source ancestry and skill discovery without broker/model effects."""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
LOCK_FILE = ROOT / "campaign/integration-lock.json"
SHA = re.compile(r"^[a-f0-9]{40}$")
TASK_I01_SKILLS = (
    "harness-engineering",
    "agent-architecture",
    "ml4t-agent-tool-contracts",
    "ml4t-registry-system",
)

def fail(msg: str) -> None:
    raise ValueError(msg)

def validate_lock(lock: dict) -> None:
    if lock.get("schema") != "IntegrationLock/1":
        fail("Unexpected integration-lock schema")
    for field in ("repo", "base_sha", "head_sha", "tree_sha", "parent_edges", "refs", "checks", "exceptions"):
        if field not in lock:
            fail(f"Missing lock field {field}")
    for field in ("base_sha", "head_sha", "tree_sha"):
        if not isinstance(lock[field], str) or not SHA.fullmatch(lock[field]):
            fail(f"Invalid lock SHA in {field}")
    edges = lock["parent_edges"]
    if not isinstance(edges, list) or len(edges) < 14:
        fail("Source ancestry incomplete")
    seen = set()
    for edge in edges:
        key = (edge["from"], edge["to"])
        if key in seen:
            fail(f"Duplicate ancestry edge {key}")
        seen.add(key)
        if edge["from"] == edge["to"] or not edge.get("confirmed_ancestor"):
            fail("Invalid/unverified edge")
        if edge.get("github_behind_count") != 0:
            fail("Divergent application ancestry is not accepted")
        for k in ("base_sha", "head_sha"):
            if not SHA.fullmatch(edge[k]):
                fail("Ancestry edge SHA missing or malformed")
    if edges[-1]["head_sha"] != lock["head_sha"] or edges[-2]["head_sha"] != lock["base_sha"]:
        fail("Final source boundary does not match lineage")
    if not lock["checks"]:
        fail("No evidence checks recorded")
    for check in lock["checks"]:
        if not isinstance(check.get("sha"), str) or not SHA.fullmatch(check["sha"]):
            fail(f"Missing check source SHA: {check.get('name')}")
        if check.get("result") == "PASS" and (not check.get("url") or not check.get("command")):
            fail("Successful check lacks exact command and evidence URL")
    if lock["lab_divergence"]["reconciliation"] is None:
        fail("Lab divergence must remain explicit")
    if lock["skill_import"]["skill_count"] != 16 or lock["skill_import"]["source_file_count"] != 55:
        fail("Imported skills inventory mismatch")
    if lock["source_files"]["count"] != 168:
        fail("Vendor source manifest count mismatch")
    for repo, refs in lock["refs"].items():
        if not refs or len(set(refs)) != len(refs):
            fail(f"Empty/duplicate refs in {repo}")
        for ref, sha in refs.items():
            if not SHA.fullmatch(sha):
                fail(f"Missing branch SHA {repo}:{ref}")

def compare_expected_ref(lock: dict, repo: str, ref: str, actual_sha: str) -> None:
    expected = lock["refs"][repo][ref]
    if actual_sha != expected:
        fail(f"STALE_SOURCE_REF: {repo}:{ref} expected {expected}, observed {actual_sha}")

def shell(*cmd: str) -> str:
    return subprocess.check_output(cmd, cwd=ROOT, text=True, stderr=subprocess.STDOUT).strip()

def check_local_ancestry(lock: dict) -> dict:
    observed = shell("git", "rev-parse", "HEAD")
    pinned = lock["head_sha"]
    if not SHA.fullmatch(observed):
        fail("Invalid checkout SHA")
    if subprocess.run(["git","merge-base","--is-ancestor",pinned,observed],cwd=ROOT,check=False).returncode:
        fail("Candidate is not descendant of pinned PR65 skill-complete source")
    for edge in lock["parent_edges"]:
        a, b = edge["base_sha"], edge["head_sha"]
        if subprocess.run(["git","merge-base","--is-ancestor",a,b],cwd=ROOT,check=False).returncode:
            fail(f"Non-linear lineage: {edge['from']} -> {edge['to']}")
    existing_tree = shell("git", "rev-parse", pinned + "^{tree}")
    if existing_tree != lock["tree_sha"]:
        fail("Locked skill-base tree changed")
    if subprocess.run(["git","diff","--quiet",pinned,observed,"--","vendor/genesys"],cwd=ROOT,check=False).returncode:
        fail("Original Genesys vendor source modified during I01 candidate")
    if subprocess.run(["git","diff","--quiet",pinned,observed,"--","terminal","oracle","genesis_knowledge"],cwd=ROOT,check=False).returncode:
        fail("I01 candidate changed application runtime unexpectedly")
    return {"candidate_sha":observed,"source_sha":pinned,"source_tree_sha":existing_tree,"vendor_untouched":True,"app_runtime_untouched":True,"ancestry_edges_checked":len(lock["parent_edges"])}

def check_remote_refs(lock: dict) -> dict:
    token=os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not token:
        fail("REMOTE_CHECK_BLOCKED: no read-only GitHub token available; never assume unchanged refs")
    checked=[]
    for repo, refs in lock["refs"].items():
        for ref, expected in refs.items():
            url=f"https://api.github.com/repos/{repo}/git/ref/heads/{quote(ref,safe='/')}"
            request=Request(url,headers={"Authorization":f"Bearer {token}","Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"i01-integrity-check"})
            try:
                with urlopen(request, timeout=20) as response:
                    data=json.load(response)
            except (HTTPError,URLError,TimeoutError) as exc:
                fail(f"REMOTE_CHECK_BLOCKED: cannot verify {repo}:{ref} ({type(exc).__name__})")
            sha=data["object"]["sha"]
            compare_expected_ref(lock,repo,ref,sha)
            checked.append({"repo":repo,"ref":ref,"sha":sha,"unchanged":True})
    return {"checked_count":len(checked),"refs":checked}

def probe_codex_skill_inputs() -> dict:
    rows=[]
    for name in TASK_I01_SKILLS:
        path=ROOT / ".agents" / "skills" / name / "SKILL.md"
        if path.is_symlink() or not path.is_file():
            fail(f"Skill missing/not a normal file: {name}")
        data=path.read_bytes()
        if not data.startswith(b"---\n") or not data.startswith(b"---\nname: "):
            fail(f"Skill frontmatter invalid: {name}")
        rows.append({"skill":name,"path":str(path.relative_to(ROOT)),"sha256":hashlib.sha256(data).hexdigest(),"bytes_read":len(data),"purpose":"I01 source audit/harness/typed contracts/registry"})
    root_agent=ROOT / "AGENTS.md"
    contents=root_agent.read_text(encoding="utf-8")
    if "Oracle Lab Codex skills" not in contents:
        fail("Root agent does not direct Codex to pinned Oracle Lab skills")
    return {"kind":"STATIC_SKILL_ACCESS_PROBE_ONLY","codex_model_actually_read_skills":False,"skill_reads":rows,"root_agents_sha256":hashlib.sha256(root_agent.read_bytes()).hexdigest(),"limitations":"This verifies an engineering task can discover/read relevant pinned skills in the actual repository. Only real Codex task traces prove Codex followed them."}

def main() -> None:
    parser=argparse.ArgumentParser()
    parser.add_argument("--remote",action="store_true",help="Verify current GitHub branch refs against frozen source lock")
    args=parser.parse_args()
    lock=json.loads(LOCK_FILE.read_text(encoding="utf-8"))
    validate_lock(lock)
    local=check_local_ancestry(lock)
    skill=probe_codex_skill_inputs()
    remote=check_remote_refs(lock) if args.remote else {"status":"NOT_RUN"}
    result={"schema":"I01CandidateVerification/1","status":"SOURCE_AND_SKILL_STATIC_VERIFIED","recorded_utc":datetime.now(timezone.utc).isoformat(),"local":local,"remote":remote,"skill_discovery":skill,"contract_versions":lock["contract_versions"],"full_regression":"SEPARATELY_VERIFIED_IN_GITHUB_ACTIONS","codex_behavior":"NOT_MEASURED","merge_authorized":False,"live_broker_authorized":False}
    output=ROOT / "verification/i01"
    output.mkdir(parents=True,exist_ok=True)
    (output/"candidate-verification.json").write_text(json.dumps(result,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    print(f"I01 static candidate source VERIFIED: {local['candidate_sha']}; {len(skill['skill_reads'])} skill files read; remote={remote.get('checked_count','NOT_RUN')}; no merge/broker authority")

if __name__=="__main__":
    try:
        main()
    except (OSError,KeyError,ValueError,subprocess.CalledProcessError) as e:
        print(f"I01_SOURCE_REJECTED: {e}",file=sys.stderr)
        sys.exit(1)
