"""Executable offline GRD-1 vertical slice; no training, inference or execution."""
import argparse
from collections import Counter
from dataclasses import asdict
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from .contracts import timestamp
from .dataset import import_jsonl, canonical, verify_export
from .fixture_builder import FIXTURE, BOUNDARIES
from .strategy import Costs, evaluate_partition
from ..academy_bridge import academy_evidence_view
from ..registry import KnowledgeLedger, content_hash


def source_catalog():
    catalog = Path(__file__).resolve().parents[1] / "seeds" / "source-register.json"
    return {s["source_id"]: s for s in json.loads(catalog.read_text())["entries"]}


def run_demo(input_path=FIXTURE, out_dir=None, repeats=20):
    if type(repeats) is not int or not 1 <= repeats <= 20:
        raise ValueError("Repeats must be 1..20")
    sources = source_catalog()
    result = import_jsonl(input_path, sources, boundaries=BOUNDARIES, embargo_seconds=30, out_dir=out_dir)
    if out_dir is not None:
        verify_export(out_dir)
    costs = Costs("GRD1Costs/1", "4", "2")
    def evaluate(data):
        return {p: evaluate_partition(features=s["features"], labels=s["labels"],
            hypothesis=data["hypotheses"][0], costs=costs, sources=sources, partition=p)
            for p,s in data["splits"].items() if s["features"]}
    evaluation = evaluate(result)
    expected = content_hash({"manifest": asdict(result["manifest"]), "evaluation": evaluation})
    hashes = [expected]
    for _ in range(repeats-1):
        replay = import_jsonl(input_path, sources, boundaries=BOUNDARIES, embargo_seconds=30)
        hashes.append(content_hash({"manifest": asdict(replay["manifest"]), "evaluation": evaluate(replay)}))
    if len(set(hashes)) != 1:
        raise RuntimeError("NONDETERMINISTIC_REPLAY")
    hypothesis = result["hypotheses"][0]
    with TemporaryDirectory() as tmp:
        # Reuse existing catalog authorization; do not approve any new source.
        ledger = KnowledgeLedger(Path(tmp)/"research.jsonl", clock=lambda: timestamp(hypothesis.first_observed_utc))
        ledger.register_source(sources[hypothesis.source_id])
        ledger.record_note(note_id=hypothesis.record_id, source_id=hypothesis.source_id, domain="oracle",
            note_type="HYPOTHESIS", statement="UNVERIFIED SYNTHETIC wick-sweep research proposal; no profitability evidence.",
            locator=hypothesis.source_locator, published_at=hypothesis.published_utc)
        bridge = academy_evidence_view(ledger, domain="oracle", as_of=BOUNDARIES[-1])
    counts = Counter(d["decision"] for p in evaluation.values() for d in p["decisions"])
    return {"schema": "GRD1Demonstration/1", "fixture_class": "SYNTHETIC_ONLY_NOT_HISTORICAL",
            "actual_gemini_archive_imported": False, "input_sha256": result["manifest"].input_sha256,
            "manifest_hash": result["manifest"].manifest_hash, "accepted_records": len(result["records"]),
            "bars": len(result["bars"]), "outcomes": len(result["outcomes"]), "hypotheses": len(result["hypotheses"]),
            "quarantined_records": len(result["quarantine"]), "quarantine_reasons": dict(Counter(q["reason"] for q in result["quarantine"])),
            "duplicate_count": result["duplicate_count"], "purged_cases": list(result["manifest"].exclusions),
            "split_case_counts": {p:len(s["features"]) for p,s in result["splits"].items()},
            "advisory_counts": dict(counts), "evaluation": evaluation, "academy_bridge": bridge,
            "deterministic_replays": {"identical": len(hashes), "executed": repeats, "normalized_sha256": expected},
            "financial_backtest_performed": False, "model_training_performed": False,
            "holdout_custody": "EXPERIMENTAL_SAME_PROCESS_NOT_SEALED"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=FIXTURE)
    parser.add_argument("--out", type=Path, required=True, help="New export directory (refuses overwrite)")
    args = parser.parse_args()
    report = run_demo(args.input, args.out)
    (args.out / "demo-report.json").write_text(canonical(report)+"\n", encoding="utf-8")
    print(canonical({k:v for k,v in report.items() if k not in ("evaluation","academy_bridge")}))


if __name__ == "__main__":
    main()
