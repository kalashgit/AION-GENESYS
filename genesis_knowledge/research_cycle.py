"""One-command, offline Genesis research cycle using existing provenance and evaluation.

This implements a bounded *execution pipeline*. It does not run in the
background, fetch Google Drive, call Gemini/Qwen, fine-tune, or trade.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from .academy_bridge import academy_evidence_view
from .academy_eval import curriculum_from_development, evaluate_predictions
from .gemini_intake import MAX_BYTES, import_bundle
from .registry import KnowledgeError, KnowledgeLedger, content_hash, validate_source


def run_research_cycle(*, bundle: dict, ledger: KnowledgeLedger,
                       source_catalog: dict[str, dict], commit: bool = False,
                       cases: list[dict] | None = None,
                       predictions: list[dict] | None = None,
                       partition: str = "train",
                       model_id: str = "UNSPECIFIED_EXTERNAL_MODEL",
                       experiment_id: str = "research-smoke") -> dict:
    """Intake -> actual Genesis EvidenceGate -> independent *fixture* scoring
    -> development feedback. No promotion or tool execution.
    """
    if (cases is None) != (predictions is None):
        raise KnowledgeError("Evaluation requires both cases and predictions")
    if cases is not None and partition not in ("train", "validation", "holdout"):
        raise KnowledgeError("Invalid partition")
    # Validate evaluation before committing the research bundle, so errors in
    # the evaluation input cannot leave partial knowledge state.
    evaluated = None
    curriculum = None
    if cases is not None:
        evaluated = evaluate_predictions(
            cases=cases, predictions=predictions, partition=partition,
            model_id=model_id, experiment_id=experiment_id)
        if partition in ("train", "validation"):
            curriculum = curriculum_from_development(
                cases=cases, predictions=predictions, partition=partition)
    receipt = import_bundle(bundle, ledger, source_catalog, commit=commit)
    as_of = ledger.clock().astimezone(timezone.utc).isoformat()
    evidence = academy_evidence_view(ledger, domain=bundle["domain"], as_of=as_of) if commit else None
    record = {
        "schema": "GenesisOfflineResearchCycle/1",
        "mode": "WRITE_UNVERIFIED_LEDGER" if commit else "DRY_RUN",
        "bundle_id": bundle["bundle_id"],
        "domain": bundle["domain"],
        "intake": receipt,
        "advisory_research": evidence,
        "evaluation": evaluated,
        "development_curriculum": curriculum,
        "model_inference": False,
        "actual_model_training": False,
        "automatic_source_fetch": False,
        "live_broker_actions": False,
        "learning_promotion_authorized": False,
        "sealed_holdout_access_controls": False,
    }
    record["report_hash"] = content_hash(record)
    return record


def _read_json(path: Path) -> dict:
    if path.stat().st_size > MAX_BYTES:
        raise KnowledgeError("Input file is too large")
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Offline, human-triggered Genesis research and evaluation loop")
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--ledger", type=Path, required=True)
    parser.add_argument("--sources", type=Path, default=Path(__file__).parent/"seeds/source-register.json")
    parser.add_argument("--cases", type=Path, help="Independently labeled sandbox evaluation cases")
    parser.add_argument("--predictions", type=Path, help="Model predictions with no truth labels")
    parser.add_argument("--partition", choices=("train","validation","holdout"), default="train")
    parser.add_argument("--model-id", default="UNSPECIFIED_EXTERNAL_MODEL")
    parser.add_argument("--experiment-id", default="research-smoke")
    parser.add_argument("--commit", action="store_true", help="Write unverified notes; default dry-run")
    parser.add_argument("--report", type=Path, help="Write JSON report to a local file")
    args = parser.parse_args()
    sources = _read_json(args.sources)["entries"]
    catalog = {x["source_id"]: validate_source(x) for x in sources}
    report = run_research_cycle(
        bundle=_read_json(args.bundle),
        ledger=KnowledgeLedger(args.ledger),
        source_catalog=catalog, commit=args.commit,
        cases=_read_json(args.cases)["cases"] if args.cases else None,
        predictions=_read_json(args.predictions)["predictions"] if args.predictions else None,
        partition=args.partition, model_id=args.model_id, experiment_id=args.experiment_id)
    output=json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True) + "\n"
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(output, encoding="utf-8")
    print(output, end="")


if __name__ == "__main__":
    main()
