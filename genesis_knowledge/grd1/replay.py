"""Feature-only synthetic candidate. This module never opens outcome labels.

PATTERN_PRESENT/ABSENT are hypothesis predictions, not verified facts or orders.
The outcome target and its independent scoring live in replay_eval, not here.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
from decimal import Decimal, localcontext
import hashlib
from pathlib import Path
import re

from .contracts import GRD1Error, MarketBar, authorize, identifier, number, parse_record, timestamp
from .dataset import bar_key, canonical, feature_view, loads
from ..registry import content_hash

PARTITIONS = ("train", "validation", "test")
DECISIONS = ("PATTERN_PRESENT", "PATTERN_ABSENT", "ABSTAIN")
MAX_FILE = 4 * 1024 * 1024


def digest(value):
    if not isinstance(value,str) or not re.fullmatch(r"[a-f0-9]{64}",value):
        raise GRD1Error("INVALID_REPLAY_DIGEST")
    return value


def hashed(body, field):
    return {**body,field:content_hash(body)}


def exact(value, cls, schema, hash_field):
    if type(value) is not dict or set(value) != set(cls.__dataclass_fields__) or value.get("schema") != schema:
        raise GRD1Error("REPLAY_SCHEMA_OR_UNKNOWN_FIELDS")
    digest(value[hash_field])
    if content_hash({k:v for k,v in value.items() if k!=hash_field}) != value[hash_field]:
        raise GRD1Error("REPLAY_CONTENT_HASH_MISMATCH")


@dataclass(frozen=True)
class Rule:
    schema: str
    version: str
    parent_hash: str | None
    lookback_bars: int
    wick_body_ratio: str
    minimum_body: str
    minimum_volume: str
    max_spread_bps: str
    max_stressed_cost_bps: str
    stale_after_seconds: int
    rule_hash: str


@dataclass(frozen=True)
class ReplayCosts:
    schema: str
    fee_bps_per_side: str
    slippage_bps_per_side: str
    stress_multipliers: tuple[int, ...]
    cost_hash: str


@dataclass(frozen=True)
class Snapshot:
    schema: str
    case_id: str
    partition: str
    decision_cutoff_utc: str
    bars: tuple[MarketBar, ...]
    sample_hash: str
    feature_hash: str


@dataclass(frozen=True)
class Prediction:
    schema: str
    case_id: str
    partition: str
    decision_cutoff_utc: str
    sample_hash: str
    feature_hash: str
    source_catalog_hash: str
    rule_version: str
    rule_hash: str
    cost_hash: str
    classification: str
    financial_advisory: str
    reasons: tuple[str, ...]
    stressed_costs_bps: tuple[str, ...]
    prediction_hash: str


def parse_rule(value):
    if isinstance(value,Rule): value=asdict(value)
    exact(value,Rule,"GRD1ReplayRule/1","rule_hash")
    identifier(value["version"])
    if value["parent_hash"] is not None: digest(value["parent_hash"])
    if type(value["lookback_bars"]) is not int or not 1<=value["lookback_bars"]<=100:
        raise GRD1Error("INVALID_REPLAY_LOOKBACK")
    if type(value["stale_after_seconds"]) is not int or not 1<=value["stale_after_seconds"]<=86400:
        raise GRD1Error("INVALID_REPLAY_STALENESS")
    for key in ("wick_body_ratio","minimum_body","minimum_volume","max_spread_bps","max_stressed_cost_bps"):
        number(value[key],positive=key in ("wick_body_ratio","minimum_body"))
    return Rule(**value)


def parse_costs(value):
    if isinstance(value,ReplayCosts):value=asdict(value)
    exact(value,ReplayCosts,"GRD1ReplayCosts/1","cost_hash")
    number(value["fee_bps_per_side"]);number(value["slippage_bps_per_side"])
    if type(value["stress_multipliers"]) not in (list,tuple) or tuple(value["stress_multipliers"])!=(1,2,5) or any(type(x) is not int for x in value["stress_multipliers"]):
        raise GRD1Error("COST_STRESS_MUST_BE_1_2_5")
    return ReplayCosts(**{**value,"stress_multipliers":tuple(value["stress_multipliers"])})


def parse_snapshot(value, sources):
    if isinstance(value,Snapshot): value=asdict(value)
    exact(value,Snapshot,"GRD1ReplayFeatures/1","feature_hash")
    identifier(value["case_id"])
    if value["partition"] not in PARTITIONS: raise GRD1Error("INVALID_REPLAY_PARTITION")
    cut=timestamp(value["decision_cutoff_utc"])
    if type(value["bars"]) not in (list,tuple) or not 1<=len(value["bars"])<=101:
        raise GRD1Error("BOUNDED_MARKET_FEATURES_REQUIRED")
    bars=[];seen=set()
    for raw in value["bars"]:
        if type(raw) is not dict or raw.get("schema")!="GRD1MarketBar/1":
            raise GRD1Error("LABELS_AND_NON_MARKET_INPUT_FORBIDDEN")
        bar=parse_record(raw,sources)
        if not isinstance(bar,MarketBar):raise GRD1Error("MARKET_BARS_ONLY")
        if not bar.completed or any(timestamp(t)>cut for t in (bar.bar_close_utc,bar.first_observed_utc,bar.ingested_utc)):
            raise GRD1Error("UNAVAILABLE_OR_FUTURE_BAR")
        if bar.record_id in seen:raise GRD1Error("DUPLICATE_FEATURE_RECORD_ID")
        seen.add(bar.record_id);bars.append(bar)
    # Conflicting same revisions raise; multiple visible revisions must already
    # have been reduced to the actual immutable cutoff snapshot by ingestion.
    canonical_bars=feature_view(bars,value["decision_cutoff_utc"])["bars"]
    if len(canonical_bars)!=len(bars) or canonical_bars!=[asdict(b) for b in bars]:
        raise GRD1Error("NONCANONICAL_OR_SUPERSEDED_SNAPSHOT")
    identity=lambda b:(b.domain,b.source_id,b.instrument,b.venue,b.product,b.quote_currency,b.quote_basis,b.interval_seconds)
    if len({identity(b) for b in bars})!=1:raise GRD1Error("MIXED_DOMAIN_OR_MARKET_IDENTITY")
    if bars[-1].instrument!="BTC-USD" or bars[-1].quote_basis!="TRADE_LAST":
        raise GRD1Error("UNSUPPORTED_REPLAY_MARKET")
    sample=content_hash({"decision_cutoff_utc":value["decision_cutoff_utc"],"bars":[asdict(b) for b in bars]})
    if digest(value["sample_hash"])!=sample:raise GRD1Error("SAMPLE_IDENTITY_MISMATCH")
    return Snapshot(**{**value,"bars":tuple(bars)})


def make_snapshot(*, case_id,partition,cutoff,bars,sources):
    body={"schema":"GRD1ReplayFeatures/1","case_id":case_id,"partition":partition,
          "decision_cutoff_utc":cutoff,"bars":[asdict(b) if isinstance(b,MarketBar) else b for b in bars]}
    body["sample_hash"]=content_hash({"decision_cutoff_utc":cutoff,"bars":body["bars"]})
    return parse_snapshot(hashed(body,"feature_hash"),sources)


def predict(snapshot, *, rule, costs, sources):
    snapshot=parse_snapshot(snapshot,sources);rule=parse_rule(rule);costs=parse_costs(costs)
    reasons=[];classification="ABSTAIN";stressed=()
    bars=snapshot.bars;window=bars[-rule.lookback_bars-1:];last=bars[-1]
    if len(window)!=rule.lookback_bars+1:reasons.append("INSUFFICIENT_COMPLETED_BARS")
    if any(timestamp(a.bar_close_utc)!=timestamp(b.bar_open_utc) for a,b in zip(window,window[1:])):
        reasons.append("MISSING_COVERAGE")
    if (timestamp(snapshot.decision_cutoff_utc)-timestamp(last.bar_close_utc)).total_seconds()>rule.stale_after_seconds:
        reasons.append("STALE_OBSERVATIONS")
    if any(b.volume is None or number(b.volume)<=0 for b in window):reasons.append("ZERO_OR_UNKNOWN_VOLUME")
    elif any(number(b.volume)<number(rule.minimum_volume) for b in window):reasons.append("LOW_VOLUME_CONFIDENCE")
    if last.spread_bps is None:reasons.append("UNKNOWN_SPREAD")
    else:
        spread=number(last.spread_bps)
        total=spread+2*number(costs.fee_bps_per_side)+2*number(costs.slippage_bps_per_side)
        stressed=tuple(str(total*m) for m in costs.stress_multipliers)
        if spread>number(rule.max_spread_bps):reasons.append("WIDE_SPREAD")
        if any(number(v)>number(rule.max_stressed_cost_bps) for v in stressed):reasons.append("EXECUTION_COST_STRESS_FAILED")
    if not reasons:
        with localcontext() as ctx:
            ctx.prec=80
            level=min(number(b.low,positive=True) for b in window[:-1])
            o,c,l=(number(getattr(last,k),positive=True) for k in ("open","close","low"))
            body=max(abs(c-o),number(rule.minimum_body,positive=True))
            matched=l<level and c>level and min(o,c)-l>=body*number(rule.wick_body_ratio,positive=True)
        classification="PATTERN_PRESENT" if matched else "PATTERN_ABSENT"
        reasons=["COMPLETED_WICK_RECLAIM" if matched else "SEQUENCE_NOT_CONFIRMED"]
    result={"schema":"GRD1ReplayPrediction/1","case_id":snapshot.case_id,"partition":snapshot.partition,
        "decision_cutoff_utc":snapshot.decision_cutoff_utc,"sample_hash":snapshot.sample_hash,
        "feature_hash":snapshot.feature_hash,"source_catalog_hash":content_hash(sources),
        "rule_version":rule.version,"rule_hash":rule.rule_hash,"cost_hash":costs.cost_hash,
        "classification":classification,"financial_advisory":"RESEARCH_ONLY" if classification=="PATTERN_PRESENT" else "NO_TRADE",
        "reasons":tuple(reasons),"stressed_costs_bps":stressed}
    return parse_prediction(hashed(result,"prediction_hash"))


def parse_prediction(value):
    if isinstance(value,Prediction):value=asdict(value)
    exact(value,Prediction,"GRD1ReplayPrediction/1","prediction_hash")
    identifier(value["case_id"]);identifier(value["rule_version"]);timestamp(value["decision_cutoff_utc"])
    if value["partition"] not in PARTITIONS or value["classification"] not in DECISIONS:
        raise GRD1Error("INVALID_REPLAY_PREDICTION")
    for key in ("sample_hash","feature_hash","source_catalog_hash","rule_hash","cost_hash"):digest(value[key])
    advisory="RESEARCH_ONLY" if value["classification"]=="PATTERN_PRESENT" else "NO_TRADE"
    if value["financial_advisory"]!=advisory:raise GRD1Error("FINANCIAL_ACTION_FORBIDDEN")
    if type(value["reasons"]) not in (list,tuple) or not 1<=len(value["reasons"])<=8 or any(not isinstance(r,str) or not re.fullmatch(r"[A-Z_]{1,80}",r) for r in value["reasons"]):
        raise GRD1Error("INVALID_PREDICTION_REASONS")
    if type(value["stressed_costs_bps"]) not in (list,tuple) or len(value["stressed_costs_bps"]) not in (0,3):
        raise GRD1Error("INVALID_COST_STRESS_OUTPUT")
    for x in value["stressed_costs_bps"]:number(x)
    gates={"INSUFFICIENT_COMPLETED_BARS","MISSING_COVERAGE","STALE_OBSERVATIONS","ZERO_OR_UNKNOWN_VOLUME",
           "LOW_VOLUME_CONFIDENCE","UNKNOWN_SPREAD","WIDE_SPREAD","EXECUTION_COST_STRESS_FAILED"}
    if value["classification"]=="ABSTAIN":
        if not set(value["reasons"])<=gates:raise GRD1Error("ABSTENTION_REASON_MISMATCH")
    else:
        reason="COMPLETED_WICK_RECLAIM" if value["classification"]=="PATTERN_PRESENT" else "SEQUENCE_NOT_CONFIRMED"
        if tuple(value["reasons"])!=(reason,) or len(value["stressed_costs_bps"])!=3:
            raise GRD1Error("CLASSIFICATION_REQUIRES_VALIDATED_RISK_CONTEXT")
    if value["stressed_costs_bps"]:
        first=number(value["stressed_costs_bps"][0])
        if tuple(number(v) for v in value["stressed_costs_bps"])!=(first,first*2,first*5):
            raise GRD1Error("COST_STRESS_MULTIPLIER_MISMATCH")
    return Prediction(**{**value,"reasons":tuple(value["reasons"]),"stressed_costs_bps":tuple(value["stressed_costs_bps"])})


def read_bytes(path):
    with Path(path).open("rb") as stream:data=stream.read(MAX_FILE+1)
    if len(data)>MAX_FILE:raise GRD1Error("REPLAY_FILE_SIZE_LIMIT")
    return data


def read_jsonl(path):
    return jsonl_bytes(read_bytes(path))


def jsonl_bytes(data):
    lines=data.decode("utf-8").splitlines()
    if not 1<=len(lines)<=4096:raise GRD1Error("REPLAY_CASE_COUNT_LIMIT")
    return [loads(line) for line in lines]


def write_new(path, value):
    with Path(path).open("x",encoding="utf-8") as stream:stream.write(value)


def predict_file(*, features_path,rule,costs,sources,output):
    raw=read_bytes(features_path);rows=jsonl_bytes(raw)
    predictions=[predict(row,rule=rule,costs=costs,sources=sources) for row in rows]
    if len({p.case_id for p in predictions})!=len(predictions) or len({p.partition for p in predictions})!=1:
        raise GRD1Error("DUPLICATE_CASE_OR_MIXED_PARTITION")
    payload="".join(canonical(asdict(p))+"\n" for p in predictions)
    lock={"schema":"GRD1PredictionLock/1","prediction_file_sha256":hashlib.sha256(payload.encode()).hexdigest(),
          "feature_file_sha256":hashlib.sha256(raw).hexdigest(),"count":len(predictions),
          "partition":predictions[0].partition,"rule_hash":predictions[0].rule_hash,
          "cost_hash":predictions[0].cost_hash,"source_catalog_hash":content_hash(sources)}
    write_new(output,payload)
    write_new(str(output)+".lock.json",canonical(hashed(lock,"lock_hash"))+"\n")
    Path(output).chmod(0o444);Path(str(output)+".lock.json").chmod(0o444)
    return predictions


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--features",type=Path,required=True)
    parser.add_argument("--rule",type=Path,required=True)
    parser.add_argument("--costs",type=Path,required=True)
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args()
    source_path=Path(__file__).resolve().parents[1]/"seeds"/"source-register.json"
    sources={s["source_id"]:s for s in loads(source_path.read_text())["entries"]}
    predictions=predict_file(features_path=args.features,rule=loads(args.rule.read_text()),costs=loads(args.costs.read_text()),sources=sources,output=args.out)
    print(canonical({"predictions_locked":len(predictions),"labels_read":False}))


if __name__=="__main__":main()
