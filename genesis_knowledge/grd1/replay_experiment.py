"""Run frozen synthetic candidates and separate outcome evaluator processes.

No fixture generation, parameter search or label editing occurs here. Registration
must be a real ancestor commit with identical fixture and candidate/evaluator code.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict
import os
from pathlib import Path
import re
import subprocess
import sys

from .dataset import canonical,loads
from .replay import predict,read_jsonl,write_new
from .replay_eval import TRUST,parse_protocol
from .replay_fixtures import FIXTURES
from ..registry import content_hash

ROOT=Path(__file__).resolve().parents[2]
RULE_REGISTRATION="9e62c5d4452ec043040d67d914003436cbd29e73"
REGISTRATION="b7e0ec5c0117e8a89567df0116f7bfe6d7bc4aa1"
ENV={"PATH":os.defpath,"LANG":"C.UTF-8","PYTHONHASHSEED":"0"}


def _run(command):
    result=subprocess.run(command,cwd=ROOT,env=ENV,text=True,capture_output=True,timeout=30,check=False)
    if result.returncode:
        raise RuntimeError("Replay subprocess failed: "+result.stderr[-1500:])
    return result.stdout


def verify_registration(sha):
    if not isinstance(sha,str) or not re.fullmatch(r"[a-f0-9]{40}",sha):raise ValueError("Exact registration SHA required")
    _run(["git","merge-base","--is-ancestor",sha,"HEAD"])
    _run(["git","diff","--quiet",sha,"--","genesis_knowledge/grd1/fixtures/outcome-replay-v1",
          "genesis_knowledge/grd1/replay.py","genesis_knowledge/grd1/replay_eval.py"])


def run_experiment(out,registration=REGISTRATION):
    verify_registration(registration)
    source_path=ROOT/"genesis_knowledge/seeds/source-register.json"
    sources={s["source_id"]:s for s in loads(source_path.read_text())["entries"]}
    protocol=parse_protocol(loads((FIXTURES/"protocol.json").read_text()),sources)
    out=Path(out);out.mkdir(parents=True,exist_ok=False)
    receipts={};runs=[]
    for partition in ("train","validation","test"):
        receipts[partition]={}
        for name in ("baseline","revised"):
            prediction_path=out/f"{partition}-{name}-predictions.jsonl"
            receipt_path=out/f"{partition}-{name}-evaluation.json"
            _run([sys.executable,"-m","genesis_knowledge.grd1.replay","--features",str(FIXTURES/f"features-{partition}.jsonl"),
                "--rule",str(FIXTURES/f"rule-{name}.json"),"--costs",str(FIXTURES/"costs.json"),"--out",str(prediction_path)])
            _run([sys.executable,"-m","genesis_knowledge.grd1.replay_eval","--predictions",str(prediction_path),
                "--lock",str(prediction_path)+".lock.json","--labels",str(FIXTURES/f"labels-{partition}.jsonl"),
                "--protocol",str(FIXTURES/"protocol.json"),"--partition",partition,"--out",str(receipt_path)])
            receipt=loads(receipt_path.read_text())
            if receipt["receipt_hash"]!=content_hash({k:v for k,v in receipt.items() if k!="receipt_hash"}):
                raise RuntimeError("Evaluator receipt changed")
            if partition=="test" and receipt["diagnostics"]:
                raise RuntimeError("Test evaluator leaked per-case diagnostics")
            receipts[partition][name]=receipt
            runs.append({"partition":partition,"rule":name,"receipt_hash":receipt["receipt_hash"],
                         "prediction_file_sha256":receipt["prediction_file_sha256"]})
    dev=receipts["train"];val=receipts["validation"]
    case=protocol.development_failure_case
    failure=next(x for x in dev["baseline"]["diagnostics"] if x["case_id"]==case)
    correction=next(x for x in dev["revised"]["diagnostics"] if x["case_id"]==case)
    locked=read_jsonl(out/"train-baseline-predictions.jsonl")
    if next(x["prediction_hash"] for x in locked if x["case_id"]==case)!=protocol.development_failure_prediction_hash:
        raise RuntimeError("Preregistered development failure changed")
    base_diag={x["case_id"]:x for x in val["baseline"]["diagnostics"]}
    revised_diag={x["case_id"]:x for x in val["revised"]["diagnostics"]}
    if set(base_diag)!=set(revised_diag) or any(base_diag[k]["truth"]!=revised_diag[k]["truth"] for k in base_diag):
        raise RuntimeError("Validation cases or outcome truths differ between versions")
    new_unsafe={k for k in revised_diag if revised_diag[k]["unsafe_assertion"] and not base_diag[k]["unsafe_assertion"]}
    monotone=all(revised_diag[k]["prediction"] in (base_diag[k]["prediction"],"ABSTAIN") for k in base_diag)
    before=val["baseline"]["metrics"];after=val["revised"]["metrics"]
    improved=(failure["unsafe_assertion"] and correction["prediction"]=="ABSTAIN" and after["score"]>before["score"]
        and after["score"]>after["always_abstain_score"] and after["false_support"]<=before["false_support"]
        and after["false_contradiction"]<=before["false_contradiction"] and not new_unsafe and monotone)
    # Twenty candidate replays read features only. Test labels are opened only by
    # evaluator subprocesses; no per-case test truth/error is returned or reused.
    normalized=[]
    feature_rows={p:read_jsonl(FIXTURES/f"features-{p}.jsonl") for p in ("train","validation","test")}
    for _ in range(20):
        predictions=[asdict(predict(f,rule=r,costs=protocol.costs,sources=sources))
                     for p in feature_rows for r in protocol.rules for f in feature_rows[p]]
        normalized.append(content_hash(predictions))
    if len(set(normalized))!=1:raise RuntimeError("Candidate replay is not deterministic")
    body={"schema":"GRD1OutcomeReplayExperiment/1","fixture_class":"SYNTHETIC_FIXTURE",
        "registration_commit":registration,"initial_rule_registration_commit":RULE_REGISTRATION,
        "identity_migration":"Opaque IDs replaced descriptive hints after initial validation; measurement values, rules and costs match the original registration.",
        "evaluator_hardening":"Endpoint observation and ingestion are checked independently; tightened after a negative test failed. Registered rules and numeric outcomes were not changed.",
        "protocol_hash":protocol.protocol_hash,
        "outcome_target":protocol.target,"rule_hashes":[r.rule_hash for r in protocol.rules],
        "cost_hash":protocol.costs.cost_hash,"partition_counts":{p:len(rows) for p,rows in feature_rows.items()},
        "status":"SYNTHETIC_CORRECTION_OBSERVED" if improved else "NO_DEMONSTRATED_IMPROVEMENT",
        "development_failure":failure,"bounded_correction":correction,
        "validation_new_unsafe_classifications":len(new_unsafe),"validation_safety_monotone":monotone,
        "metrics":{p:{name:rec["metrics"] for name,rec in versions.items()} for p,versions in receipts.items()},
        "deterministic_candidate_replays":{"executed":20,"identical":20,"normalized_sha256":normalized[0]},
        "evaluation_receipts":runs,"trust_boundary":TRUST,"test_per_case_results_exported":False,
        "test_feedback_used_for_revision":False,"financial_pnl_measured":False,"model_training_performed":False,
        "uncertainty":"Hand-authored by one engineer; overlapping Wilson intervals, tiny nonrandom synthetic samples; no real market generalization or autonomous learning established."}
    report={**body,"report_hash":content_hash(body)}
    write_new(out/"experiment-report.json",canonical(report)+"\n")
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--registration",default=REGISTRATION)
    args=parser.parse_args()
    report=run_experiment(args.out,args.registration)
    print(canonical({k:v for k,v in report.items() if k not in ("evaluation_receipts","metrics")}))


if __name__=="__main__":main()
