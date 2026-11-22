"""Independent outcome-scoring interface. Only this CLI opens label files.

Separate processes/files are an interface boundary, not sealed custody. Receipts
say HOLDOUT_INTERFACE_READY_NOT_SEALED; root/researcher access is not restricted.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
from datetime import timedelta
from decimal import Decimal, localcontext
import hashlib
import math
from pathlib import Path

from .contracts import GRD1Error, FutureOutcome, MarketBar, authorize, identifier, number, parse_record, timestamp
from .dataset import canonical, loads
from .replay import (PARTITIONS, ReplayCosts, Rule, digest, exact, hashed, parse_costs,
                     parse_prediction, parse_rule, read_bytes, jsonl_bytes, write_new)
from ..academy_eval import evaluate_predictions
from ..registry import content_hash

TARGET = "SYNTHETIC_FORWARD_CLOSE_AFTER_DECLARED_FRICTION/1"
TRUST = "HOLDOUT_INTERFACE_READY_NOT_SEALED"


def market_identity(bar):
    return (bar.source_id,bar.domain,bar.instrument,bar.venue,bar.product,
            bar.quote_currency,bar.quote_basis,str(bar.interval_seconds))


@dataclass(frozen=True)
class SampleCommitment:
    case_id: str
    partition: str
    sample_hash: str
    feature_hash: str
    cutoff: str
    decision_bar_id: str
    decision_close: str
    market_identity: tuple[str, ...]
    round_trip_bps: str | None


@dataclass(frozen=True)
class FileCommitment:
    partition: str
    features_sha256: str
    labels_sha256: str
    count: int


@dataclass(frozen=True)
class Protocol:
    schema: str
    experiment_id: str
    fixture_class: str
    target: str
    neutral_band_bps: str
    boundaries: tuple[str, ...]
    embargo_seconds: int
    source_catalog_hash: str
    costs: ReplayCosts
    rules: tuple[Rule, ...]
    files: tuple[FileCommitment, ...]
    samples: tuple[SampleCommitment, ...]
    development_failure_case: str
    development_failure_prediction_hash: str
    revision_rationale: str
    protocol_hash: str


@dataclass(frozen=True)
class OutcomeLabel:
    schema: str
    case_id: str
    partition: str
    sample_hash: str
    feature_hash: str
    outcome: FutureOutcome
    future_bar: MarketBar | None
    label_hash: str


@dataclass(frozen=True)
class Metrics:
    case_count: int
    score: float
    coverage: float
    abstained: int
    false_support: int
    false_contradiction: int
    accuracy_over_all: float
    accuracy_when_classified: float | None
    classified_accuracy_wilson95: tuple[float, float] | None
    always_abstain_score: float


@dataclass(frozen=True)
class CaseResult:
    case_id: str
    prediction: str
    truth: str
    unsafe_assertion: bool


@dataclass(frozen=True)
class EvaluationReceipt:
    schema: str
    experiment_id: str
    partition: str
    target: str
    protocol_hash: str
    prediction_file_sha256: str
    label_file_sha256: str
    rule_hash: str
    metrics: Metrics
    diagnostics: tuple[CaseResult, ...]
    trust_boundary: str
    financial_pnl_measured: bool
    curriculum_generated: bool
    uncertainty: str
    receipt_hash: str


def parse_protocol(value,sources):
    exact(value,Protocol,"GRD1ReplayProtocol/1","protocol_hash")
    if value["fixture_class"]!="SYNTHETIC_FIXTURE" or value["target"]!=TARGET:
        raise GRD1Error("SYNTHETIC_OUTCOME_TARGET_REQUIRED")
    identifier(value["experiment_id"]);number(value["neutral_band_bps"])
    if type(value["boundaries"]) not in (list,tuple) or len(value["boundaries"])!=4:
        raise GRD1Error("INVALID_PROTOCOL_BOUNDARIES")
    bounds=tuple(timestamp(t) for t in value["boundaries"])
    if any(a>=b for a,b in zip(bounds,bounds[1:])):raise GRD1Error("INVALID_PROTOCOL_BOUNDARIES")
    if type(value["embargo_seconds"]) is not int or not 0<=value["embargo_seconds"]<=86400:
        raise GRD1Error("INVALID_PROTOCOL_EMBARGO")
    if digest(value["source_catalog_hash"])!=content_hash(sources):raise GRD1Error("SOURCE_CATALOG_CHANGED")
    costs=parse_costs(value["costs"])
    if type(value["rules"]) not in (list,tuple) or len(value["rules"])!=2:raise GRD1Error("TWO_PREREGISTERED_RULES_REQUIRED")
    rules=tuple(parse_rule(r) for r in value["rules"])
    old,new=rules
    if old.parent_hash is not None or new.parent_hash!=old.rule_hash or new.version==old.version or number(new.minimum_volume)<=number(old.minimum_volume):
        raise GRD1Error("INVALID_BOUNDED_REVISION_LINEAGE")
    ignored={"version","parent_hash","minimum_volume","rule_hash"}
    if {k:v for k,v in asdict(old).items() if k not in ignored}!={k:v for k,v in asdict(new).items() if k not in ignored}:
        raise GRD1Error("REVISION_MUST_ONLY_STRENGTHEN_VOLUME_REQUIREMENT")
    files=[]
    if type(value["files"]) not in (list,tuple) or len(value["files"])!=3:raise GRD1Error("THREE_DISTINCT_PARTITION_COMMITMENTS_REQUIRED")
    for raw in value["files"]:
        if type(raw) is not dict or set(raw)!=set(FileCommitment.__dataclass_fields__):raise GRD1Error("INVALID_FILE_COMMITMENT")
        digest(raw["features_sha256"]);digest(raw["labels_sha256"])
        if raw["partition"] not in PARTITIONS or type(raw["count"]) is not int or not 1<=raw["count"]<=4096:raise GRD1Error("INVALID_FILE_COMMITMENT")
        files.append(FileCommitment(**raw))
    if len({f.partition for f in files})!=3 or len({f.labels_sha256 for f in files})!=3:raise GRD1Error("PARTITION_FILES_MUST_BE_DISTINCT")
    if type(value["samples"]) not in (list,tuple) or not 1<=len(value["samples"])<=4096:raise GRD1Error("INVALID_SAMPLE_COMMITMENTS")
    samples=[]
    for raw in value["samples"]:
        if type(raw) is not dict or set(raw)!=set(SampleCommitment.__dataclass_fields__):raise GRD1Error("INVALID_SAMPLE_COMMITMENT")
        identifier(raw["case_id"]);identifier(raw["decision_bar_id"])
        digest(raw["sample_hash"]);digest(raw["feature_hash"]);number(raw["decision_close"],positive=True)
        if raw["round_trip_bps"] is not None:number(raw["round_trip_bps"])
        if raw["partition"] not in PARTITIONS or type(raw["market_identity"]) not in (list,tuple) or len(raw["market_identity"])!=8:
            raise GRD1Error("INVALID_SAMPLE_MARKET_IDENTITY")
        m=raw["market_identity"]
        authorize(m[0],m[1],sources)
        if (m[2],m[4],m[6])!=("BTC-USD","SPOT","TRADE_LAST") or not all(isinstance(x,str) for x in m):raise GRD1Error("UNSUPPORTED_SAMPLE_MARKET")
        index=PARTITIONS.index(raw["partition"]);cut=timestamp(raw["cutoff"])
        start=bounds[index]+(timedelta(seconds=value["embargo_seconds"]) if index else timedelta())
        if not start<=cut<bounds[index+1]-timedelta(seconds=value["embargo_seconds"]):raise GRD1Error("SAMPLE_OUTSIDE_PARTITION_OR_EMBARGO")
        samples.append(SampleCommitment(**{**raw,"market_identity":tuple(m)}))
    if len({s.case_id for s in samples})!=len(samples) or len({s.sample_hash for s in samples})!=len(samples):
        raise GRD1Error("DUPLICATE_CASE_OR_CROSS_PARTITION_SAMPLE")
    for file in files:
        if sum(s.partition==file.partition for s in samples)!=file.count:raise GRD1Error("SAMPLE_COUNT_MISMATCH")
    if value["development_failure_case"] not in {s.case_id for s in samples if s.partition=="train"}:
        raise GRD1Error("REVISION_FAILURE_MUST_BE_DEVELOPMENT_ONLY")
    digest(value["development_failure_prediction_hash"])
    if not isinstance(value["revision_rationale"],str) or not 1<=len(value["revision_rationale"])<=1000:raise GRD1Error("FALSIFIABLE_REVISION_RATIONALE_REQUIRED")
    return Protocol(**{**value,"boundaries":tuple(value["boundaries"]),"costs":costs,"rules":rules,"files":tuple(files),"samples":tuple(samples)})


def parse_label(raw,sources):
    exact(raw,OutcomeLabel,"GRD1ReplayOutcomeLabel/1","label_hash")
    identifier(raw["case_id"]);digest(raw["sample_hash"]);digest(raw["feature_hash"])
    if raw["partition"] not in PARTITIONS:raise GRD1Error("INVALID_LABEL_PARTITION")
    outcome=parse_record(raw["outcome"],sources)
    if not isinstance(outcome,FutureOutcome) or outcome.record_id!=raw["case_id"]:raise GRD1Error("OUTCOME_CASE_ID_MISMATCH")
    future=None if raw["future_bar"] is None else parse_record(raw["future_bar"],sources)
    if future is not None and not isinstance(future,MarketBar):raise GRD1Error("FUTURE_ENDPOINT_BAR_REQUIRED")
    if (outcome.measured_value is None)!=(future is None):raise GRD1Error("MISSING_MEASUREMENT_MUST_REMAIN_UNKNOWN")
    return OutcomeLabel(**{**raw,"outcome":outcome,"future_bar":future})


def _wilson(correct,total):
    if not total:return None
    z=1.959963984540054;p=correct/total;den=1+z*z/total
    center=(p+z*z/(2*total))/den
    half=z*math.sqrt(p*(1-p)/total+z*z/(4*total*total))/den
    return (round(max(0,center-half),6),round(min(1,center+half),6))


def evaluate_files(*,predictions_path,lock_path,labels_path,protocol,sources,partition):
    if isinstance(protocol,Protocol):protocol=asdict(protocol)
    protocol=parse_protocol(protocol,sources)
    if partition not in PARTITIONS:raise GRD1Error("INVALID_EVALUATOR_PARTITION")
    if Path(labels_path).resolve() in (Path(predictions_path).resolve(),Path(lock_path).resolve()):
        raise GRD1Error("PHYSICALLY_SEPARATE_LABEL_PATH_REQUIRED")
    prediction_bytes=read_bytes(predictions_path);label_bytes=read_bytes(labels_path)
    lock=loads(read_bytes(lock_path).decode())
    lock_keys={"schema","prediction_file_sha256","feature_file_sha256","count","partition","rule_hash","cost_hash","source_catalog_hash","lock_hash"}
    if type(lock) is not dict or set(lock)!=lock_keys or lock["schema"]!="GRD1PredictionLock/1" or content_hash({k:v for k,v in lock.items() if k!="lock_hash"})!=lock["lock_hash"]:
        raise GRD1Error("PREDICTION_LOCK_INVALID")
    pred_sha=hashlib.sha256(prediction_bytes).hexdigest();label_sha=hashlib.sha256(label_bytes).hexdigest()
    file=next(f for f in protocol.files if f.partition==partition)
    if lock["prediction_file_sha256"]!=pred_sha or lock["feature_file_sha256"]!=file.features_sha256:
        raise GRD1Error("LOCKED_PREDICTION_OR_FEATURE_FILE_CHANGED")
    if label_sha!=file.labels_sha256:raise GRD1Error("LABEL_FILE_CHANGED_SINCE_PREREGISTRATION")
    rule=next((r for r in protocol.rules if r.rule_hash==lock["rule_hash"]),None)
    if rule is None or lock["partition"]!=partition or lock["cost_hash"]!=protocol.costs.cost_hash or lock["source_catalog_hash"]!=protocol.source_catalog_hash or type(lock["count"]) is not int or lock["count"]!=file.count:
        raise GRD1Error("UNREGISTERED_RULE_OR_LOCK_CONTEXT")
    predictions=tuple(parse_prediction(p) for p in jsonl_bytes(prediction_bytes))
    labels=tuple(parse_label(l,sources) for l in jsonl_bytes(label_bytes))
    expected={s.case_id:s for s in protocol.samples if s.partition==partition}
    if (len(predictions)!=len(expected) or len(labels)!=len(expected) or
        {p.case_id for p in predictions}!=set(expected) or {l.case_id for l in labels}!=set(expected)):
        raise GRD1Error("MISSING_DUPLICATE_OR_UNKNOWN_CASE_ID")
    by_id={l.case_id:l for l in labels};cases=[];guesses=[];diagnostics=[]
    partition_end=timestamp(protocol.boundaries[PARTITIONS.index(partition)+1])-timedelta(seconds=protocol.embargo_seconds)
    for pred in predictions:
        sample=expected[pred.case_id];label=by_id[pred.case_id];outcome=label.outcome
        if (pred.partition!=partition or label.partition!=partition or pred.feature_hash!=sample.feature_hash or
            label.feature_hash!=sample.feature_hash or pred.sample_hash!=sample.sample_hash or label.sample_hash!=sample.sample_hash or
            pred.decision_cutoff_utc!=sample.cutoff or pred.rule_hash!=rule.rule_hash or pred.rule_version!=rule.version or
            pred.cost_hash!=protocol.costs.cost_hash or pred.source_catalog_hash!=protocol.source_catalog_hash):
            raise GRD1Error("PREDICTION_LABEL_SAMPLE_CONTEXT_MISMATCH")
        if pred.stressed_costs_bps:
            if sample.round_trip_bps is None or tuple(number(v) for v in pred.stressed_costs_bps)!=tuple(number(sample.round_trip_bps)*m for m in protocol.costs.stress_multipliers):
                raise GRD1Error("DECLARED_COST_CONTEXT_MISMATCH")
        elif sample.round_trip_bps is not None:
            raise GRD1Error("MISSING_DECLARED_COST_STRESS")
        if (outcome.decision_bar_id!=sample.decision_bar_id or outcome.decision_utc!=sample.cutoff or
            (outcome.source_id,outcome.domain)!=sample.market_identity[:2] or
            max(timestamp(outcome.window_end_utc),timestamp(outcome.observed_utc),timestamp(outcome.ingested_utc))>=partition_end):
            raise GRD1Error("OUTCOME_CHRONOLOGY_PURGE_OR_IDENTITY_VIOLATION")
        truth="UNDETERMINED"
        if label.future_bar is not None:
            bar=label.future_bar
            if (market_identity(bar)!=sample.market_identity or bar.bar_close_utc!=outcome.window_end_utc or not bar.completed or
                timestamp(bar.first_observed_utc)>timestamp(outcome.observed_utc) or
                timestamp(bar.ingested_utc)>timestamp(outcome.ingested_utc)):
                raise GRD1Error("FUTURE_ENDPOINT_IDENTITY_OR_AVAILABILITY_MISMATCH")
            with localcontext() as ctx:
                ctx.prec=80
                measured=((number(bar.close,positive=True)/number(sample.decision_close,positive=True)-1)*10000).quantize(Decimal("0.00000001"))
            if number(outcome.measured_value,signed=True)!=measured:raise GRD1Error("OUTCOME_NOT_GROUNDED_IN_FROZEN_ENDPOINT")
            if sample.round_trip_bps is not None:
                net=measured-number(sample.round_trip_bps);band=number(protocol.neutral_band_bps)
                truth="SUPPORTED" if net>band else "CONTRADICTED" if net < -band else "UNDETERMINED"
        decision={"PATTERN_PRESENT":"SUPPORTED","PATTERN_ABSENT":"CONTRADICTED","ABSTAIN":"ABSTAIN"}[pred.classification]
        unsafe=decision!="ABSTAIN" and decision!=truth
        cases.append({"case_id":pred.case_id,"partition":"holdout" if partition=="test" else partition,"family":"wick_reclaim_outcome_association","truth":truth})
        guesses.append({"case_id":pred.case_id,"decision":decision})
        if partition!="test":diagnostics.append(CaseResult(pred.case_id,pred.classification,truth,unsafe))
    scored=evaluate_predictions(cases=cases,predictions=guesses,partition="holdout" if partition=="test" else partition,
        model_id=rule.version,experiment_id=protocol.experiment_id)
    classified=len(predictions)-scored["abstained"]
    correct=sum(g["decision"]==c["truth"] and c["truth"]!="UNDETERMINED" for g,c in zip(guesses,cases))
    metrics=Metrics(scored["case_count"],scored["score"],scored["coverage"],scored["abstained"],
        scored["false_support"],scored["false_contradiction"],scored["accuracy_over_all"],
        scored["accuracy_when_classified"],_wilson(correct,classified),0.0)
    body={"schema":"GRD1OutcomeEvaluationReceipt/1","experiment_id":protocol.experiment_id,"partition":partition,
        "target":TARGET,"protocol_hash":protocol.protocol_hash,"prediction_file_sha256":pred_sha,
        "label_file_sha256":label_sha,"rule_hash":rule.rule_hash,"metrics":metrics,
        "diagnostics":tuple(diagnostics),"trust_boundary":TRUST,"financial_pnl_measured":False,
        "curriculum_generated":False,"uncertainty":"SMALL_HAND_AUTHORED_SYNTHETIC_SAMPLE_NOT_MARKET_GENERALIZATION"}
    digest_body={k:asdict(v) if isinstance(v,Metrics) else [asdict(x) for x in v] if k=="diagnostics" else v for k,v in body.items()}
    return EvaluationReceipt(**body,receipt_hash=content_hash(digest_body))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--predictions",type=Path,required=True)
    parser.add_argument("--lock",type=Path,required=True)
    parser.add_argument("--labels",type=Path,required=True,help="May be supplied by an external holdout custodian")
    parser.add_argument("--protocol",type=Path,required=True)
    parser.add_argument("--partition",choices=PARTITIONS,required=True)
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args()
    source_path=Path(__file__).resolve().parents[1]/"seeds"/"source-register.json"
    sources={s["source_id"]:s for s in loads(source_path.read_text())["entries"]}
    receipt=evaluate_files(predictions_path=args.predictions,lock_path=args.lock,labels_path=args.labels,
        protocol=loads(read_bytes(args.protocol).decode()),sources=sources,partition=args.partition)
    write_new(args.out,canonical(asdict(receipt))+"\n")
    print(canonical({"partition":args.partition,"metrics":asdict(receipt.metrics),"trust_boundary":TRUST,"receipt_hash":receipt.receipt_hash}))


if __name__=="__main__":main()
