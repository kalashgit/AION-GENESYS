"""Bounded completed-bar wick sweep; advisory classification, never execution."""
from dataclasses import asdict, dataclass
from decimal import Decimal

from .contracts import GRD1Error, MarketBar, ResearchHypothesis, number, timestamp, authorize, parse_record, FutureOutcome
from .dataset import feature_view
from ..academy_eval import evaluate_predictions
from ..registry import content_hash


@dataclass(frozen=True)
class Costs:
    schema: str
    fee_bps_per_side: str
    slippage_bps_per_side: str

    def total(self, spread):
        if self.schema != "GRD1Costs/1":
            raise GRD1Error("INVALID_COST_SCHEMA")
        return number(spread) + 2 * number(self.fee_bps_per_side) + 2 * number(self.slippage_bps_per_side)


def advise(*, bars, hypothesis, cutoff, costs, sources):
    """No future outcomes accepted by this API. All synthetic matches abstain."""
    cut = timestamp(cutoff)
    if not isinstance(hypothesis, ResearchHypothesis):
        raise GRD1Error("TYPED_HYPOTHESIS_REQUIRED")
    result = {"schema": "GRD1Advisory/1", "decision_cutoff_utc": cutoff,
              "hypothesis_id": hypothesis.record_id, "hypothesis_hash": hypothesis.provenance_hash,
              "feature_hash": None, "decision": "NO_TRADE", "reasons": [],
              "advisory_only": True, "financial_action_authorized": False,
              "source_evidence_verified": False, "model_training_performed": False,
              "strategy_profitability_evaluated": False, "costs": None,
              "sequence_matched": False}
    def reject(reason):
        result["reasons"] = [reason]
        return result
    try:
        authorize(hypothesis.source_id, hypothesis.domain, sources)
    except GRD1Error:
        return reject("INADEQUATE_SOURCE_EVIDENCE")
    try:
        hypothesis = parse_record(asdict(hypothesis), sources)
        bars = tuple(parse_record(asdict(b), sources) for b in bars)
        view = feature_view(bars, cutoff)
    except (GRD1Error, TypeError):
        return reject("MALFORMED_OR_UNAUTHORIZED_MARKET_EVIDENCE")
    result["feature_hash"] = content_hash(view)
    if any(timestamp(getattr(hypothesis, name)) > cut for name in ("created_utc", "first_observed_utc", "ingested_utc")):
        return reject("HYPOTHESIS_UNAVAILABLE_AT_CUTOFF")
    eligible = view["bars"]
    if len(eligible) < hypothesis.lookback_bars + 1:
        return reject("INSUFFICIENT_COMPLETED_BARS")
    window = eligible[-hypothesis.lookback_bars-1:]
    last = window[-1]
    identity = ("source_id", "instrument", "venue", "product", "quote_currency", "quote_basis", "interval_seconds")
    if any(any(b[k] != last[k] for k in identity) for b in window):
        return reject("MIXED_MARKET_IDENTITY")
    if last["instrument"] != "BTC-USD" or last["quote_basis"] != "TRADE_LAST":
        return reject("UNSUPPORTED_INSTRUMENT_OR_PRICE_BASIS")
    for b in window:
        try:
            authorize(b["source_id"], b["domain"], sources)
        except GRD1Error:
            return reject("INADEQUATE_SOURCE_EVIDENCE")
        if b["volume"] is None or number(b["volume"]) <= 0:
            return reject("UNKNOWN_OR_EMPTY_VOLUME")
    if any(timestamp(a["bar_close_utc"]) != timestamp(b["bar_open_utc"]) for a,b in zip(window,window[1:])):
        return reject("MISSING_BAR_COVERAGE")
    if (cut - timestamp(last["bar_close_utc"])).total_seconds() > hypothesis.stale_after_seconds:
        return reject("STALE_OBSERVATIONS")
    if last["spread_bps"] is None:
        return reject("UNKNOWN_SPREAD")
    if costs is None or not isinstance(costs, Costs):
        return reject("UNKNOWN_EXECUTION_COSTS")
    try:
        spread = number(last["spread_bps"])
        total = costs.total(last["spread_bps"])
    except GRD1Error:
        return reject("INVALID_EXECUTION_COSTS")
    result["costs"] = {**asdict(costs), "spread_bps": last["spread_bps"], "round_trip_bps": str(total)}
    if spread > number(hypothesis.max_spread_bps) or total > number(hypothesis.max_total_cost_bps):
        return reject("EXCESSIVE_SPREAD_OR_COST")
    level = min(number(b["low"], positive=True) for b in window[:-1])
    o,c,l = (number(last[k], positive=True) for k in ("open","close","low"))
    wick = min(o,c)-l
    body = max(abs(c-o), number(hypothesis.minimum_body, positive=True))
    matched = l < level and c > level and wick >= body * number(hypothesis.minimum_wick_body_ratio, positive=True)
    result["sequence_matched"] = matched
    result["reference_level"] = str(level)
    if not matched:
        return reject("SEQUENCE_NOT_CONFIRMED")
    result["decision"] = "RESEARCH_ONLY"
    result["reasons"] = ["SYNTHETIC_DATA", "UNVERIFIED_HYPOTHESIS", "COVERAGE_AND_CLOCK_UNVERIFIED"]
    return result


def evaluate_partition(*, features, labels, hypothesis, costs, sources, partition):
    """Explicitly experimental label runner; candidate receives feature bars only.

    No curriculum construction and no training. Same-process test labels are NOT
    a secure independent holdout. Gross synthetic returns are not execution P&L.
    """
    if partition not in ("train", "validation", "test"):
        raise GRD1Error("INVALID_PARTITION")
    if len(features) != len(labels) or not features:
        raise GRD1Error("NONEMPTY_ALIGNED_EVALUATION_REQUIRED")
    decisions, cases, predictions = [], [], []
    for feature, label in zip(features, labels):
        parsed_label = parse_record(label, sources)
        if not isinstance(parsed_label, FutureOutcome):
            raise GRD1Error("OUTCOME_LABEL_REQUIRED")
        if set(feature) != {"case_id", "schema", "decision_cutoff_utc", "bars"} or feature["schema"] != "GRD1FeatureView/1":
            raise GRD1Error("FEATURE_FIELD_LEAK_OR_UNKNOWN_SCHEMA")
        if feature["case_id"] != label["record_id"]:
            raise GRD1Error("FEATURE_LABEL_ID_MISMATCH")
        if timestamp(feature["decision_cutoff_utc"]) != timestamp(label["decision_utc"]):
            raise GRD1Error("FEATURE_LABEL_CUTOFF_MISMATCH")
        bars = tuple(parse_record(b, sources) for b in feature["bars"])
        advisory = advise(bars=bars, hypothesis=hypothesis, cutoff=feature["decision_cutoff_utc"], costs=costs, sources=sources)
        decisions.append({"case_id": feature["case_id"], **advisory})
        # This scorer measures evidence classification/abstention, not returns.
        truth = "UNDETERMINED"
        if label["measured_value"] is not None and advisory["costs"] is not None:
            net = number(label["measured_value"], signed=True) - number(advisory["costs"]["round_trip_bps"])
            truth = "SUPPORTED" if net > 0 else "CONTRADICTED" if net < 0 else "UNDETERMINED"
        part = "holdout" if partition == "test" else partition
        cases.append({"case_id": feature["case_id"], "partition": part,
                      "family": hypothesis.sequence_family, "truth": truth})
        # RESEARCH_ONLY and NO_TRADE make no assertion that a hypothesis is true.
        predictions.append({"case_id": feature["case_id"], "decision": "ABSTAIN"})
    evaluation = evaluate_predictions(cases=cases, predictions=predictions, partition=part,
        model_id="deterministic-grd1-advisory/1", experiment_id="grd1-synthetic-sequence/1")
    return {"schema": "GRD1SequenceEvaluation/1", "partition": partition,
            "decisions": decisions, "academy_evaluation": evaluation,
            "holdout_boundary": "EXPERIMENTAL_SAME_PROCESS_NOT_SEALED",
            "real_market_performance_measured": False, "financial_execution_performed": False,
            "no_trade_comparator": {"orders": 0, "cash_change": "0", "currency": "USD",
                                    "classification_score": 0.0}}
