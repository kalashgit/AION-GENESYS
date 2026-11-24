"""I01 CI-only structured evidence bundle for a genuine pinned synthetic vertical slice.

This records tests that reached this step, not profit, model training, source
custody independence or a deployed application. It signs NOTHING.
"""
from __future__ import annotations
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys
import subprocess

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "artifacts" / "i01-lab-report.json"
LOCK = ROOT / "campaign" / "integration-lock.json"
DEST = ROOT / "artifacts" / "i01-evidence.json"

def sha_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    locked = json.loads(LOCK.read_text(encoding="utf-8"))
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    if (report.get("schema") != "CampaignResearchCycle/1"
        or report.get("origin") != "DETERMINISTIC_SYNTHETIC_ONLY"
        or report.get("actual_live_return") != "NOT_MEASURED"
        or report.get("actual_real_market_return") != "NOT_MEASURED"
        or report.get("model_calls") != 0 or report.get("broker_orders") != 0
        or report.get("execution_authority") is not False
        or report.get("independent_review", {}).get("can_promote") is not False
        or report.get("memory_proposal", {}).get("memory_write_approved") is not False
        or len(report.get("trials", [])) != 3):
        raise ValueError("INVALID_OR_FALSELY_PROMOTED_SYNTHETIC_EVIDENCE")
    shots = [ROOT / "terminal" / "artifacts" / f"i01-oracle-{size}.png"
             for size in (390, 1920)]
    for path in shots:
        if not path.is_file() or path.stat().st_size < 1000:
            raise ValueError("MISSING_REAL_BROWSER_SCREENSHOT:" + str(path))
    skill_probe = ROOT / "artifacts" / "i01-static-skills.json"
    vendor_receipts = [
        ROOT / "verification" / "genesys" / "oracle.json",
        ROOT / "verification" / "genesys" / "core.json",
    ]
    if not skill_probe.is_file() or not all(p.is_file() for p in vendor_receipts):
        raise ValueError("MISSING_STATIC_SKILL_OR_VENDOR_REGRESSION_RECEIPT")
    skill_info = json.loads(skill_probe.read_text(encoding="utf-8"))
    if (skill_info.get("selected_skill_count") != 4 or
        skill_info.get("codex_model_actually_followed_skills") is not False):
        raise ValueError("INVALID_SKILL_DISCOVERY_SCOPE")
    vendor_info = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in vendor_receipts}
    if (not all(x.get("passed") is True for x in vendor_info.values()) or
        vendor_info["oracle"].get("tests") != 11 or
        vendor_info["core"].get("tests") != 393 or
        vendor_info["core"].get("skipped") != 3):
        raise ValueError("INCOMPLETE_ORIGINAL_VENDOR_OR_ORACLE_TESTS")

    evidence = {
        "schema": "I01VerticalSlice/1",
        "utc_completed": datetime.now(timezone.utc).isoformat(),
        "application_candidate_sha": subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),
        "application_source_lock_sha": locked["head_sha"],
        "lab_source_sha": locked["lab_source_pin"],
        "skill_source_sha": locked["skill_source_pin"],
        "app_source_tree": locked["tree_sha"],
        "skill_discovery_sha256": sha_file(skill_probe),
        "skill_discovery_scope": "STATIC_ONLY_NOT_CODEX_MODEL_TRACE",
        "original_regressions": {k: {"tests": v["tests"], "skipped": v["skipped"],
                                   "receipt_sha256": sha_file(ROOT / "verification" / "genesys" / (k+".json"))}
                                 for k,v in vendor_info.items()},
        "report_file_sha256": sha_file(REPORT),
        "report_experiment_id": report["experiment_id"],
        "report_event_log_head_sha256": report["event_log_head_sha256"],
        "source_class": "SYNTHETIC_NO_EXTERNAL_MARKET_DATA",
        "replay_status": "LAB_PYTHON_VALIDATED_NODE_JS_VALIDATED_BROWSER_IMPORTED",
        "screenshot_sha256": {p.name: sha_file(p) for p in shots},
        "checks_reached": [
            "app private PR1-13 ancestry lock",
            "skill pin/dependency checks",
            "vendor extraction identity",
            "11 original Oracle Python adapter tests",
            "393 original Genesis core tests with three declared skips",
            "4 pinned skill discovery static read and adversarial checks",
            "app Python research tests",
            "lab 43 stdlib tests and report replay",
            "JS report structural/event-chain validation",
            "Node terminal unit tests and Vite build",
            "real Chromium iPhone/TV viewport tests and tamper test",
        ],
        "model_calls": 0,
        "broker_orders": 0,
        "live_order_authorized": False,
        "actual_real_market_return": "NOT_MEASURED",
        "actual_live_return": "NOT_MEASURED",
        "model_learning": "NOT_MEASURED",
        "evaluator_independence": "NOT_ESTABLISHED_SAME_ACCOUNT_SYNTHETIC",
        "content_hash_claim": "SELF_HASH_NO_SIGNATURE_NO_SEALED_HOLDOUT",
        "financial_goal_5_pct": "NOT_MEASURED",
        "economic_conclusions": "NONE",
        "source_rights": "SYNTHETIC_FIXTURE_ONLY",
    }
    content = json.dumps(evidence, sort_keys=True, separators=(",", ":")).encode()
    evidence["receipt_sha256"] = hashlib.sha256(content).hexdigest()
    DEST.parent.mkdir(parents=True, exist_ok=True)
    DEST.write_text(json.dumps(evidence, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print("I01_E2E_CROSS_RUNTIME_PROOF_SYNTHETIC_ONLY", DEST,
          "REPORT_SHA256", evidence["report_file_sha256"])
if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        print("I01_EVIDENCE_ERROR:", exc, file=sys.stderr)
        sys.exit(1)
