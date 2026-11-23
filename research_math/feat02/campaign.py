"""Execute the frozen FEAT02 experiment, retaining every world and loss."""
from dataclasses import asdict
from decimal import Decimal as D, localcontext
from math import isclose
from .protocol import REGISTRY, REGISTRY_HASH, VARIANTS, digest
from .worlds import generate_minute_world
from .decisions import paper_intents, fast_decision
from .reviewer import audit_ledger
from genesis_knowledge.market_replay.indicator_families import FamilyFeatureStream
from research_math.synthetic_5pct import Bar, Intent, Protocol, evaluate_world, GateError
from research_math.metric_truths import proposed_correction

PARITY_FIELDS = ("RSI14", "ATR14", "donchian_prior_high", "donchian_prior_low",
                 "atr_fraction", "compression_atr", "SMA5", "EMA5")


def compare_features(left, right):
    if len(left) != len(right):
        raise GateError("REJECTED_PARITY_LENGTH")
    max_error = 0.0
    for a,b in zip(left,right):
        for key in ("frame_ms", "received_ms", "last_completed_end_ms", "source_hash", "signal_class", "breakout", "retest"):
            if a[key] != b[key]:
                raise GateError("REJECTED_PARITY_PROVENANCE")
        for key in PARITY_FIELDS:
            x,y = a[key],b[key]
            if (x is None) != (y is None):
                raise GateError("REJECTED_PARITY_WARMUP")
            if x is not None:
                error = abs(float(x)-float(y))
                max_error = max(max_error, error)
                if not isclose(float(x),float(y), rel_tol=1e-10, abs_tol=1e-9):
                    raise GateError("REJECTED_FEATURE_DIVERGENCE:"+key)
    return max_error


def features(minutes, backend):
    stream = FamilyFeatureStream(backend=backend)
    all_rows = []
    for candle in minutes:
        rows = stream.append(candle)
        if any(r["received_ms"] > candle.observed_ms or r["last_completed_end_ms"] > candle.observed_ms for r in stream.as_of(candle.observed_ms).values()):
            raise GateError("REJECTED_LOOKAHEAD")
        all_rows.extend(rows)
    return all_rows


def execute(bars, snapshots, variant, factor):
    if variant == "cash":
        intents, decisions = (), ()
    elif variant == "capped_passive":
        intents, decisions = (Intent(0, len(bars)-2, "100"),), ()
    else:
        intents, decisions = paper_intents(snapshots, variant, factor)
    score = evaluate_world(bars, intents, Protocol(), factor=factor)
    audit = audit_ledger(bars, intents, factor)
    values = audit["canonical"]["result"]
    for left,right in ((score["net_return_pct"],values["R_pct"]),
                       (score["max_drawdown_pct"],values["MDD_pct"]),
                       (score["ending_liquidation_equity"],audit["equity_path"][-1])):
        if abs(D(left)-D(right)) > D("1e-18"):
            raise GateError("REJECTED_INDEPENDENT_LEDGER_MISMATCH")
    if score["completed_round_trips"] != len(audit["closed_trade_pnls"]):
        raise GateError("REJECTED_INDEPENDENT_TRADE_COUNT")
    if audit["canonical"]["truths"]["T02_closed_pnl_reconciles"]["value"] != "YES":
        raise GateError("REJECTED_CASH_RECONCILIATION")
    return {"strategy": variant, "cost_multiplier": factor, "score": score, "audit": audit,
            "intents": [asdict(x) for x in intents], "decisions": decisions,
            "receipt_sha256": digest([score,audit,decisions])}


def attribution(base, candidate, bars, snapshots, variant, factor):
    base_entries = {x["entry_decision_bar"] for x in base["intents"]}
    candidate_entries = {x["entry_decision_bar"] for x in candidate["intents"]}
    avoided_losses, missed_wins, denied = 0,0,0
    missed_pnl = D(0)
    delay_bars = []
    # Each omitted baseline trade is scored as an isolated paired opportunity.
    # This is descriptive attribution, not an extra strategy or a causal claim.
    for intent,pnl in zip(base["intents"],base["audit"]["closed_trade_pnls"]):
        i = intent["entry_decision_bar"]
        if i in candidate_entries:
            continue
        rejected = not fast_decision(snapshots[i], variant, factor, snapshots[i-1] if i else None)["eligible"]
        denied += int(rejected)
        avoided_losses += int(D(pnl) < 0)
        missed_wins += int(D(pnl) > 0)
        missed_pnl += D(pnl)
        later = [j for j in candidate_entries if i < j <= i+6]
        if later:
            delay_bars.append(min(later)-i)
    return {"omitted_baseline_entries": len(base_entries-candidate_entries),
            "filter_denied_baseline_entries": denied,
            "omitted_baseline_losing_trades": avoided_losses,
            "omitted_baseline_winning_trades": missed_wins,
            "omitted_baseline_net_pnl": str(missed_pnl),
            "new_entries_due_to_capacity_or_exit": len(candidate_entries-base_entries),
            "later_entries_within_baseline_hold_delay_bars": sorted(delay_bars),
            "confirmation_delay_causality": "DESCRIPTIVE_ONLY_NOT_IDENTIFIED",
            "paired_net_delta_pp": str(D(candidate["score"]["net_return_pct"])-D(base["score"]["net_return_pct"]))}


def run_world(regime, seed, backends):
    minutes = generate_minute_world(regime,seed)
    world_hash = digest([asdict(x) for x in minutes])
    results, reference = [], None
    max_error = 0.0
    for backend in backends:
        emitted = features(minutes,backend)
        if reference is None:
            reference = emitted
        else:
            max_error = max(max_error,compare_features(reference,emitted))
        snapshots = [x for x in emitted if x["frame_ms"] == 300000]
        bars = tuple(Bar(x["start_ms"],x["opening"],x["close"]) for x in snapshots)
        for factor in REGISTRY["cost_multipliers"]:
            cases = [execute(bars,snapshots,v,factor) for v in (*VARIANTS,"cash","capped_passive")]
            for case in cases:
                case["backend"] = backend
                if case["strategy"] in VARIANTS[1:]:
                    case["attribution"] = attribution(cases[0],case,bars,snapshots,case["strategy"],factor)
            results.extend(cases)
    if len(backends) == 2:
        for a,b in zip(results[:len(results)//2],results[len(results)//2:]):
            if a["intents"] != b["intents"] or a["score"] != b["score"] or a["audit"] != b["audit"]:
                raise GateError("REJECTED_BACKEND_ECONOMIC_DIVERGENCE")
    return {"world_id": f"feat02-{regime}-{seed}", "regime": regime, "seed": seed,
            "source_sha256": world_hash, "source": "OWNED_SYNTHETIC", "holdout_used": False,
            "feature_count_by_frame": {str(f):sum(x["frame_ms"]==f for x in reference) for f in (60000,300000,3600000)},
            "parity_max_abs_error": max_error, "cases": results}


def summary(worlds):
    out = []
    for factor in REGISTRY["cost_multipliers"]:
        for variant in (*VARIANTS,"cash","capped_passive"):
            cases = [next(x for x in w["cases"] if x["strategy"]==variant and x["backend"]=="stdlib" and x["cost_multiplier"]==factor) for w in worlds]
            mean = lambda xs: str(sum((D(x) for x in xs),D(0))/len(cases))
            out.append({"strategy": variant, "cost_multiplier": factor,
                        "world_count": len(cases), "mean_net_pct": mean(c["score"]["net_return_pct"] for c in cases),
                        "completed_round_trips": sum(c["score"]["completed_round_trips"] for c in cases),
                        "positive_worlds": sum(D(c["score"]["net_return_pct"])>0 for c in cases),
                        "target_5pct_worlds": sum(c["score"]["target_met"] for c in cases),
                        "mean_drawdown_pct": mean(c["score"]["max_drawdown_pct"] for c in cases),
                        "total_fees": str(sum((D(c["audit"]["fee_dollars"]) for c in cases),D(0))),
                        "beat_passive_worlds": sum(D(c["score"]["net_return_pct"]) > D(next(x for x in w["cases"] if x["backend"]=="stdlib" and x["strategy"]=="capped_passive" and x["cost_multiplier"]==factor)["score"]["net_return_pct"]) for c,w in zip(cases,worlds))})
    return out


def correction(worlds):
    # Deterministic non-model System 2 analysis of actual primitive outcomes.
    # Never emit a fabricated prediction or inference receipt.
    for world in worlds:
        for case in world["cases"]:
            if case["backend"] != "stdlib" or case["strategy"] != "genesis_ema" or case["cost_multiplier"] != 1:
                continue
            if case["audit"]["canonical"]["truths"]["T03_expectancy_positive"]["value"] != "NO":
                continue
            for intent,pnl in zip(case["intents"],case["audit"]["closed_trade_pnls"]):
                if D(pnl) >= 0:
                    continue
                decision = next(x for x in case["decisions"] if x["entry_decision_bar"] == intent["entry_decision_bar"])
                proposal = proposed_correction(truth_id="T03_expectancy_positive", predicted="ABSTAIN", actual="NO",
                    partition="train", feature_cutoff_ms=decision["decision_ms"], decision_ms=decision["decision_ms"],
                    outcome_observed_ms=decision["exit_decision_ms"]+300000, model_sha="NO_MODEL_DETERMINISTIC_REVIEW_V1",
                    evidence_hash=case["receipt_sha256"])
                proposal.update({"experiment_id": REGISTRY["experiment_id"], "registry_sha256": REGISTRY_HASH,
                    "world_source_sha256": world["source_sha256"], "world_id": world["world_id"],
                    "analysis_kind": "DETERMINISTIC_AFTER_OUTCOME_REVIEW_NOT_INFERENCE",
                    "observed_failure": {"entry_bar": intent["entry_decision_bar"], "net_trade_pnl": pnl,
                                         "canonical_truth": case["audit"]["canonical"]["truths"]["T03_expectancy_positive"]},
                    "hypothesis": "RSI selection reduces fee drag but remains below cash; test one stricter RSI ceiling on NEW development seeds, retaining missed winners.",
                    "paired_outcomes": [{"strategy":x["strategy"],"net_pct":x["score"]["net_return_pct"],"trades":x["score"]["completed_round_trips"]} for x in world["cases"] if x["backend"]=="stdlib" and x["cost_multiplier"]==1],
                    "proposed_change": {"parameter": "rsi_upper_bound", "from": "70", "to": "65", "bounds": ["65","70"]},
                    "review_status": "PENDING_HUMAN_REVIEW", "review_receipt": None,
                    "applied": False, "model_calls": 0, "tokens": None,
                    "prompt_version": None, "model_checkpoint": None,
                    "after_correction_result": "NOT_RUN_REQUIRES_NEW_REGISTRATION_AND_REVIEW"})
                proposal["proposal_sha256"] = digest(proposal)
                return proposal
    return {"status": "NO_LOSING_BASE_TRADE", "applied": False}


def campaign(backends=("stdlib","talipp")):
    with localcontext() as ctx:
        ctx.prec = 40
        worlds = [run_world(r,s,backends) for r in REGISTRY["regimes"] for s in REGISTRY["seeds"]]
        return {"schema": "GenesisFEAT02Campaign/1", "experiment_id": REGISTRY["experiment_id"],
            "registry_sha256": REGISTRY_HASH, "partition": "DEVELOPMENT_ONLY", "worlds": worlds,
            "summary": summary(worlds), "regime_summary": {r:summary([w for w in worlds if w["regime"]==r]) for r in REGISTRY["regimes"]}, "trial_count": sum(len(w["cases"]) for w in worlds),
            "system2_proposal": correction(worlds), "backtrader_mcp": "BLOCKED_MCP_UNAVAILABLE",
            "langfuse": "NOT_CONNECTED", "holdout_access": False, "live_orders": 0,
            "model_calls": 0, "training_runs": 0, "can_promote": False,
            "decision_accuracy": "NOT_ESTIMATED_NO_REGISTERED_FORECAST_LABELS",
            "limitations": ["New development seeds are not independently protected confirmation.",
                "OHLCV cannot identify L2/L3 queues or actual exchange fill latency.",
                "Local reviewer is independent code, not independent custody or Backtrader.",
                "No calibrated forecast, genuine model inference or learned improvement.",
                "Native remains default. Talipp retains upstream history; no speed implies alpha."]}
