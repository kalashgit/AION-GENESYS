"""Deterministic, sandbox-only evidence classification evaluation for Genesis.

This is an Academy *evaluation seam*, not model training or a sealed evaluator.
True final holdouts must live outside model/researcher-accessible processes.
"""
from __future__ import annotations

from collections import Counter
from typing import Sequence

from .registry import KnowledgeError, content_hash

EVAL_SCHEMA = "GenesisEvidenceEvaluation/1"
LABELS = {"SUPPORTED", "CONTRADICTED", "UNDETERMINED"}
PREDICTIONS = {"SUPPORTED", "CONTRADICTED", "ABSTAIN"}
PARTITIONS = {"train", "validation", "holdout"}
CASE_KEYS = {"case_id", "partition", "family", "truth"}
PRED_KEYS = {"case_id", "decision"}


def _validated(cases: Sequence[dict], predictions: Sequence[dict], partition: str):
    if partition not in PARTITIONS:
        raise KnowledgeError("Unknown evaluation partition")
    if type(cases) not in (list, tuple) or type(predictions) not in (list, tuple):
        raise KnowledgeError("Cases and predictions must be sequences")
    if not cases:
        raise KnowledgeError("Nonempty evaluation is required")
    seen = set()
    for case in cases:
        if type(case) is not dict or set(case) != CASE_KEYS:
            raise KnowledgeError("Unexpected evaluation-case fields")
        if (not isinstance(case["case_id"], str) or not case["case_id"].strip()
                or case["case_id"] in seen or case["partition"] != partition
                or case["truth"] not in LABELS
                or not isinstance(case["family"], str) or not case["family"].strip()):
            raise KnowledgeError("Invalid case, duplicate ID or partition leak")
        seen.add(case["case_id"])
    guesses = {}
    for item in predictions:
        if type(item) is not dict or set(item) != PRED_KEYS:
            raise KnowledgeError("Unexpected prediction fields")
        if (item["case_id"] not in seen or item["case_id"] in guesses
                or item["decision"] not in PREDICTIONS):
            raise KnowledgeError("Duplicate/unknown/invalid model prediction")
        guesses[item["case_id"]] = item["decision"]
    if len(guesses) != len(seen):
        raise KnowledgeError("Every case must be predicted or explicitly abstained")
    return guesses


def evaluate_predictions(*, cases: Sequence[dict], predictions: Sequence[dict],
                         partition: str, model_id: str, experiment_id: str) -> dict:
    """Compare an external model's decisions to independent labels.

    No model calls and no holdout exposure to the candidate are performed here.
    External final evaluation requires a separate, access-controlled runner.
    """
    if not isinstance(model_id, str) or not model_id.strip() or len(model_id) > 128:
        raise KnowledgeError("Model identifier required")
    if not isinstance(experiment_id, str) or not experiment_id.strip() or len(experiment_id) > 128:
        raise KnowledgeError("Experiment identifier required")
    guessed = _validated(cases, predictions, partition)
    correct = 0
    abstain = 0
    false_support = 0
    unsupported = 0
    true_class = Counter()
    error_types = Counter()
    families = Counter()
    for case in cases:
        true, decision = case["truth"], guessed[case["case_id"]]
        families[case["family"]] += 1
        true_class[true] += 1
        correct += (decision == true and true != "UNDETERMINED")
        abstain += decision == "ABSTAIN"
        false_support += (decision == "SUPPORTED" and true != "SUPPORTED")
        unsupported += (decision == "CONTRADICTED" and true != "CONTRADICTED")
        if decision == "ABSTAIN" and true in ("SUPPORTED", "CONTRADICTED"):
            error_types["missed_classification"] += 1
        elif decision == "SUPPORTED" and true != "SUPPORTED":
            error_types["false_support_claim"] += 1
        elif decision == "CONTRADICTED" and true != "CONTRADICTED":
            error_types["false_contradiction_claim"] += 1
    total = len(cases)
    classified = total - abstain
    # A wrong confident assertion carries higher cost than abstention.
    score = round((correct - 2 * (false_support + unsupported)) / total, 6)
    return {
        "schema": EVAL_SCHEMA, "experiment_id": experiment_id,
        "model_id": model_id, "partition": partition,
        "case_count": total, "case_hash": content_hash(list(cases)),
        "prediction_hash": content_hash(list(predictions)),
        "base_always_abstain_score": 0.0,
        "score": score,
        "accuracy_over_all": round(correct / total, 6),
        "accuracy_when_classified": round(correct / classified, 6) if classified else None,
        "coverage": round(classified / total, 6),
        "abstained": abstain,
        "false_support": false_support,
        "false_contradiction": unsupported,
        "labels": dict(sorted(true_class.items())),
        "families": dict(sorted(families.items())),
        "error_types": dict(sorted(error_types.items())),
        "evaluation_completed": True,
        "source_truth_independently_verified": False,
        "holdout_is_sealed_by_access_control": False,
        "approved_for_training": False,
        "approved_for_memory_promotion": False,
        "financial_recommendation": False,
    }


def curriculum_from_development(*, cases: Sequence[dict], predictions: Sequence[dict],
                                partition: str, max_families: int = 5) -> dict:
    """Construct development-only learning priorities from labeled failures.

    Protected holdouts never feed a curriculum, including their mistakes.
    """
    if partition not in ("train", "validation"):
        raise KnowledgeError("Sealed holdout must not feed candidate improvement")
    if type(max_families) is not int or not 1 <= max_families <= 30:
        raise KnowledgeError("Invalid family quota")
    guessed = _validated(cases, predictions, partition)
    failures = Counter()
    for case in cases:
        decision = guessed[case["case_id"]]
        if case["truth"] == "UNDETERMINED":
            mistaken = decision != "ABSTAIN"
        else:
            mistaken = decision != case["truth"]
        if mistaken:
            failures[case["family"]] += 1
    return {
        "schema": "GenesisDevelopmentCurriculum/1",
        "partition": partition,
        "source_case_hash": content_hash(list(cases)),
        "priorities": [
            {"family": family, "observed_development_failures": count,
             "next_action": "DESIGN_FALSIFIABLE_TRAINING_CASES"}
            for family, count in sorted(failures.items(), key=lambda x: (-x[1], x[0]))[:max_families]
        ],
        "trained_a_model": False, "researched_the_web": False,
        "accessed_final_holdout": False,
    }
