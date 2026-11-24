"""Bounded market evidence review. No model inference, training or execution."""
from dataclasses import asdict
import math
import re
import struct
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vendor" / "genesys"))
from aion_genesis.gml.contracts import content_hash
from aion_genesis.gml.autonomous_academy import AcademyBudget
from aion_genesis.learning_v3.grounding import EvidenceFact, EvidenceGate

SOURCE_COMMIT = "9606d722eeb9dedf042a7751b381896c4091c6dd"
SYMBOLS = {"BTC-USD", "ETH-USD", "SOL-USD", "DOGE-USD", "XRP-USD", "ADA-USD"}
FIELDS = {"provider", "basis", "symbol", "timeframe_seconds", "as_of_ms", "data_class", "candles"}
BAR_FIELDS = {"open_time_ms", "open", "high", "low", "close", "closed"}
REQUEST_FIELDS = {"schema", "request_id", "snapshot_revision", "research_cutoff_ms", "evidence_hash", "snapshot_hash", "snapshot"}


def identity_projection(value):
    if value is None: return ["null"]
    if type(value) is bool: return ["bool", value]
    if type(value) is str: return ["str", value]
    if type(value) in (int, float):
        if not math.isfinite(value): raise ValueError("Non-finite evidence")
        return ["f64", struct.pack(">d", 0.0 if value == 0 else float(value)).hex()]
    if type(value) is list: return ["list", [identity_projection(v) for v in value]]
    if type(value) is dict: return ["obj", [[k, identity_projection(value[k])] for k in sorted(value)]]
    raise ValueError("Unsupported evidence value")


def identity_hash(value):
    return content_hash(identity_projection(value))


def health():
    return {"engine": "genesys", "status": "RESEARCH_ONLY", "source_commit": SOURCE_COMMIT,
            "model_inference": False, "broker_writes": False,
            "modules": ["gml.contracts", "gml.autonomous_academy", "learning_v3.grounding"],
            "academy_budget": asdict(AcademyBudget()), "training_started": False}


def _integer(value, name, minimum=0):
    if type(value) is not int or not minimum <= value <= 9007199254740991:
        raise ValueError("Invalid " + name)
    return value


def _review_snapshot(snapshot):
    if not isinstance(snapshot, dict) or set(snapshot) != FIELDS:
        raise ValueError("Unexpected snapshot fields")
    source_contract = (snapshot["provider"], snapshot["basis"], snapshot["data_class"])
    permitted_contracts = {
        ("COINBASE_EXCHANGE", "TRADE_LAST", "BROWSER_REFERENCE"),
        ("COINBASE_EXCHANGE", "TRADE_LAST", "REPLAY"),
        ("OWNED_SYNTHETIC", "SYNTHETIC_OHLC", "SYNTHETIC"),
    }
    if any(type(field) is not str for field in source_contract) or source_contract not in permitted_contracts:
        raise ValueError("Unsupported provider, price basis or data class")
    if not isinstance(snapshot["symbol"], str) or snapshot["symbol"] not in SYMBOLS:
        raise ValueError("Unsupported symbol")
    seconds = _integer(snapshot["timeframe_seconds"], "timeframe", 1)
    if seconds not in {15, 30, 60, 300, 900, 3600}:
        raise ValueError("Unsupported timeframe")
    cutoff = _integer(snapshot["as_of_ms"], "cutoff")
    candles = snapshot["candles"]
    if not isinstance(candles, list) or not 1 <= len(candles) <= 128:
        raise ValueError("Review requires 1–128 completed candles")
    prior = None
    gaps = 0
    for candle in candles:
        if not isinstance(candle, dict) or set(candle) != BAR_FIELDS:
            raise ValueError("Unexpected candle fields")
        stamp = _integer(candle["open_time_ms"], "candle timestamp")
        step = seconds * 1000
        if candle["closed"] is not True or stamp % step or stamp + step > cutoff:
            raise ValueError("Incomplete, misaligned or future candle")
        if prior is not None:
            if stamp <= prior:
                raise ValueError("Candles must be unique and source-time ordered")
            gaps += (stamp - prior) // step - 1
        prior = stamp
        values = [candle[k] for k in ("open", "high", "low", "close")]
        if any(type(v) not in (int, float) or not math.isfinite(v) or v <= 0 for v in values):
            raise ValueError("Invalid candle price")
        o, h, lo, c = values
        if h < max(o, c, lo) or lo > min(o, c):
            raise ValueError("Invalid OHLC bounds")
    # This is a report supplied by the browser, not authenticated provider evidence.
    # Do not relabel real prices as synthetic to bypass ObservationV1's restriction.
    digest = identity_hash(snapshot)
    gate = EvidenceGate(snapshot["symbol"])
    gate.observe(EvidenceFact(scope=snapshot["symbol"], topic="completed_candles",
        value="present", source_ref="snapshot/" + digest, revision=1,
        observed_tick=cutoff, expires_tick=cutoff, trust="reported"))
    assessment = gate.assess("completed_candles", cutoff)
    return {"schema": "OracleGenesysReview/2", **health(), "snapshot_hash": digest,
            "symbol": snapshot["symbol"], "provider": snapshot["provider"],
            "basis": snapshot["basis"], "data_class": snapshot["data_class"],
            "as_of_ms": cutoff, "timeframe_seconds": seconds, "candles_reviewed": len(candles),
            "missing_buckets": gaps, "evidence_state": assessment.state,
            "source_refs": list(assessment.source_refs), "action": "NO_TRADE",
            "training_eligible": False, "promotion": False,
            "reasons": ["Research evidence review only; no strategy or cost evaluation.",
                        "Owned fixture evidence does not establish market provenance."
                        if snapshot["data_class"] == "SYNTHETIC" else
                        "Browser-reported data has no verified receipt/first-observed history.",
                        "Model inference and broker execution are disabled."]}


def review(request):
    if not isinstance(request, dict) or set(request) != REQUEST_FIELDS or request["schema"] != "OracleGenesysRequest/2":
        raise ValueError("Invalid request envelope")
    if not isinstance(request["request_id"], str) or not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", request["request_id"]):
        raise ValueError("Invalid request ID")
    _integer(request["snapshot_revision"], "snapshot revision", 1)
    cutoff = _integer(request["research_cutoff_ms"], "research cutoff")
    result = _review_snapshot(request["snapshot"])
    if cutoff != request["snapshot"]["as_of_ms"]:
        raise ValueError("Cutoff mismatch")
    evidence = {k: v for k, v in request["snapshot"].items() if k != "as_of_ms"}
    digest = identity_hash(evidence)
    if request["evidence_hash"] != digest or request["snapshot_hash"] != result["snapshot_hash"]:
        raise ValueError("Evidence hash mismatch")
    for key in ("modules", "academy_budget"): result.pop(key)
    return {**result, "request_id": request["request_id"], "snapshot_revision": request["snapshot_revision"],
            "research_cutoff_ms": cutoff, "evidence_hash": digest, "strategy_evaluated": False,
            "status": "UNVERIFIED_RESEARCH_ONLY"}


def main():
    import json
    try:
        raw = sys.stdin.buffer.read(65537)
        if len(raw) > 65536:
            raise ValueError("Request too large")
        request = json.loads(raw)
        if request == {"operation": "health"}:
            result = health()
        elif isinstance(request, dict) and set(request) == {"operation", "request"} and request["operation"] == "review":
            result = review(request["request"])
        else:
            raise ValueError("Unsupported operation")
        print(json.dumps(result, allow_nan=False))
    except (ValueError, TypeError, KeyError, OverflowError):
        print(json.dumps({"error": "Invalid research snapshot"}))
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
