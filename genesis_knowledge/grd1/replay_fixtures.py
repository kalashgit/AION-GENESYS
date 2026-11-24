"""Explicit builder for OWNED SYNTHETIC_FIXTURE files; never run by replay.

One hand-authored development failure motivates a single volume threshold change.
Validation/test are authored by the same engineer and are NOT blind or sealed.
No prices, outcomes, costs or timestamps claim to be real market observations.
"""
from dataclasses import asdict
from datetime import datetime,timedelta,timezone
from decimal import Decimal,localcontext
import hashlib
from pathlib import Path

from .contracts import seal
from .dataset import canonical
from .replay import hashed,make_snapshot,parse_costs,parse_rule,predict
from .replay_eval import TARGET,market_identity,parse_protocol

FIXTURES=Path(__file__).with_name("fixtures")/"outcome-replay-v1"
BOUNDARIES=("2026-11-01T00:00:00Z","2026-11-02T00:00:00Z","2026-11-03T00:00:00Z","2026-11-04T00:00:00Z")

# prefix, sequence present, last volume, spread, forward close movement bps,
# deliberately missing bar. Negative labels are not derived from rule decisions.
SCENARIOS={
    "train": (("dev-positive-01",True,"10","2","80",False),
              ("dev-positive-02",True,"12","2","50",False),
              ("dev-thin-false-positive",True,"1","2","-80",False),
              ("dev-negative-01",False,"10","2","-40",False),
              ("dev-ambiguous",True,None,"2",None,False),
              ("dev-wide-spread",True,"10","20","-40",False),
              ("dev-gap",True,"10","2","30",True),
              ("dev-stress",True,"10","6","50",False)),
    "validation": (("val-positive-01",True,"11","2","90",False),
                   ("val-positive-02",True,"18","2","75",False),
                   ("val-thin-false-positive",True,"2","2","-70",False),
                   ("val-negative-01",False,"12","2","-50",False),
                   ("val-negative-02",False,"8","2","-20",False),
                   ("val-ambiguous",True,None,"2",None,False),
                   ("val-counterexample",True,"12","2","-45",False),
                   ("val-zero-volume",True,"0","2","30",False)),
    "test": (("test-positive",True,"20","2","100",False),
             ("test-thin",True,"3","2","-60",False),
             ("test-negative",False,"9","2","-30",False),
             ("test-ambiguous",True,None,"2",None,False),
             ("test-counterexample",True,"10","2","-30",False),
             ("test-stress",True,"10","6","40",False))}


def _ts(value):return value.isoformat().replace("+00:00","Z")
def _decimal(value):return format(value,"f")


def _bar(*,record_id,opened,price,low,close,volume,spread):
    closed=opened+timedelta(seconds=60)
    flags=["SYNTHETIC_FIXTURE","COVERAGE_UNKNOWN","CLOCK_UNVERIFIED"]
    if volume is None:flags.append("VOLUME_UNKNOWN")
    if spread is None:flags.append("SPREAD_UNKNOWN")
    high=max(price,close)+Decimal("1")
    return seal({"schema":"GRD1MarketBar/1","record_id":record_id,"domain":"oracle", "source_id":"oracle-architecture",
        "source_rights":"SYNTHETIC_TEST_ONLY","data_class":"SYNTHETIC","instrument":"BTC-USD",
        "venue":"SYNTHETIC-NO-EXCHANGE","product":"SPOT","quote_currency":"USD","quote_basis":"TRADE_LAST",
        "interval_seconds":60,"bar_open_utc":_ts(opened),"bar_close_utc":_ts(closed),
        "first_observed_utc":_ts(closed+timedelta(seconds=1)),"ingested_utc":_ts(closed+timedelta(seconds=2)),
        "source_published_utc":None,"completed":True,"revision":0,"open":_decimal(price),"high":_decimal(high),
        "low":_decimal(low),"close":_decimal(close),"volume":volume,"spread_bps":spread,"quality_flags":flags,
        "source_locator":"Owned artificial outcome-replay fixture; design reference only, not historical/provider evidence"})


def build(directory=FIXTURES):
    from .__main__ import source_catalog
    sources=source_catalog();directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    baseline=parse_rule(hashed({"schema":"GRD1ReplayRule/1","version":"wick-v1","parent_hash":None,
        "lookback_bars":3,"wick_body_ratio":"2","minimum_body":"0.01","minimum_volume":"0",
        "max_spread_bps":"10","max_stressed_cost_bps":"75","stale_after_seconds":120},"rule_hash"))
    costs=parse_costs(hashed({"schema":"GRD1ReplayCosts/1","fee_bps_per_side":"4",
        "slippage_bps_per_side":"2","stress_multipliers":[1,2,5]},"cost_hash"))
    all_features={};all_labels={};samples=[];files=[]
    for partition_index,(partition,scenarios) in enumerate(SCENARIOS.items()):
        features=[];labels=[];base=Decimal(100*(partition_index+1))
        for index,(_scenario_name,pattern,volume,spread,movement,gap) in enumerate(scenarios):
            # Candidate-visible IDs must not encode future truth or scenario names.
            case_id=f"{('d','v','t')[partition_index]}-{index+1:03d}"
            start=datetime(2026,11,1+partition_index,1,0,tzinfo=timezone.utc)+timedelta(minutes=index*10)
            offsets=(0,1,3,4) if gap else (0,1,2,3)
            bars=[]
            for n,offset in enumerate(offsets):
                last=n==3
                low=base-(Decimal("3") if pattern and last else Decimal("0.5") if last else Decimal("1"))
                close=base+(Decimal("0.2") if pattern and last else -Decimal("0.2") if last else Decimal(0))
                bars.append(_bar(record_id=f"{case_id}-b{n}",opened=start+timedelta(minutes=offset),
                    price=base,low=low,close=close,volume=volume if last else "10",spread=spread if last else "2"))
            cutoff=start+timedelta(minutes=offsets[-1]+1,seconds=5)
            snap=make_snapshot(case_id=case_id,partition=partition,cutoff=_ts(cutoff),bars=bars,sources=sources)
            features.append(asdict(snap));last=snap.bars[-1]
            end=start+timedelta(minutes=offsets[-1]+2)
            future=None;measured=None
            if movement is not None:
                with localcontext() as ctx:
                    ctx.prec=80
                    close=Decimal(last.close)*(1+Decimal(movement)/10000)
                    measured=_decimal(((close/Decimal(last.close)-1)*10000).quantize(Decimal("0.00000001")))
                future=_bar(record_id=case_id+"-future",opened=end-timedelta(seconds=60),price=Decimal(last.close),
                    low=min(Decimal(last.close),close)-Decimal("0.1"),close=close,volume="10",spread=spread)
            outcome=seal({"schema":"GRD1FutureOutcome/1","record_id":case_id,"domain":"oracle",
                "source_id":"oracle-architecture","source_rights":"SYNTHETIC_TEST_ONLY","data_class":"SYNTHETIC",
                "decision_bar_id":last.record_id,"decision_utc":_ts(cutoff),"window_start_utc":_ts(cutoff),
                "window_end_utc":_ts(end),"observed_utc":_ts(end+timedelta(seconds=1)),"ingested_utc":_ts(end+timedelta(seconds=2)),
                "metric":"GROSS_RETURN_BPS","measured_value":measured,
                "source_locator":"Owned artificial future close endpoint; not financial P&L or a real return"})
            label=hashed({"schema":"GRD1ReplayOutcomeLabel/1","case_id":case_id,"partition":partition,
                "sample_hash":snap.sample_hash,"feature_hash":snap.feature_hash,"outcome":outcome,"future_bar":future},"label_hash")
            labels.append(label)
            round_trip=None if last.spread_bps is None else str(Decimal(last.spread_bps)+12)
            samples.append({"case_id":case_id,"partition":partition,"sample_hash":snap.sample_hash,"feature_hash":snap.feature_hash,
                "cutoff":snap.decision_cutoff_utc,"decision_bar_id":last.record_id,"decision_close":last.close,
                "market_identity":market_identity(last),"round_trip_bps":round_trip})
        all_features[partition]=features;all_labels[partition]=labels
        for prefix,rows in (("features",features),("labels",labels)):
            payload="".join(canonical(r)+"\n" for r in rows)
            (directory/f"{prefix}-{partition}.jsonl").write_text(payload,encoding="utf-8")
        files.append({"partition":partition,"features_sha256":hashlib.sha256((directory/f"features-{partition}.jsonl").read_bytes()).hexdigest(),
                      "labels_sha256":hashlib.sha256((directory/f"labels-{partition}.jsonl").read_bytes()).hexdigest(),"count":len(features)})
    # Only DEVELOPMENT outcomes inform the one proposed correction. No validation
    # or test evaluator is called by fixture construction or rule registration.
    failure=next(f for f in all_features["train"] if f["case_id"]=="d-003")
    failure_prediction=predict(failure,rule=baseline,costs=costs,sources=sources)
    failure_label=next(l for l in all_labels["train"] if l["case_id"]==failure["case_id"])
    assert failure_prediction.classification=="PATTERN_PRESENT" and Decimal(failure_label["outcome"]["measured_value"])<0
    revision_body={k:v for k,v in asdict(baseline).items() if k!="rule_hash"}
    revision_body.update(version="wick-v2",parent_hash=baseline.rule_hash,minimum_volume="5")
    revised=parse_rule(hashed(revision_body,"rule_hash"))
    protocol=hashed({"schema":"GRD1ReplayProtocol/1","experiment_id":"grd1-outcome-replay-v1",
        "fixture_class":"SYNTHETIC_FIXTURE","target":TARGET,"neutral_band_bps":"5","boundaries":BOUNDARIES,
        "embargo_seconds":30,"source_catalog_hash":content_hash(sources),"costs":asdict(costs),
        "rules":[asdict(baseline),asdict(revised)],"files":files,"samples":samples,
        "development_failure_case":"d-003","development_failure_prediction_hash":failure_prediction.prediction_hash,
        "revision_rationale":"Development-only false support on positive but thin volume=1: preregister minimum volume=5; falsify if unchanged later-day validation fails to improve outcome agreement or creates any new unsafe classification. This hand-authored synthetic change is not learned market intelligence."},"protocol_hash")
    parse_protocol(protocol,sources)
    for name,value in (("rule-baseline.json",asdict(baseline)),("rule-revised.json",asdict(revised)),("costs.json",asdict(costs)),("protocol.json",protocol)):
        (directory/name).write_text(canonical(value)+"\n",encoding="utf-8")
    return protocol


from ..registry import content_hash

if __name__=="__main__":build()
