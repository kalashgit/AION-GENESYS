"""System 1 deterministic paper decisions; uncalibrated forecast lane abstains."""
from decimal import Decimal as D
from genesis_knowledge.market_replay.upstream_indicators import route_snapshot_for_research
from research_math.dual_speed_router import DeepPlan, SYNTHETIC_PROTOCOL
from research_math.synthetic_5pct import Intent, GateError, gross_break_even, Protocol
from .protocol import VARIANTS


def fast_decision(snapshot, variant, factor=1, previous=None):
    if variant not in VARIANTS:
        raise GateError("REJECTED_UNREGISTERED_STRATEGY")
    if (snapshot.get("family_version") != "FEAT02/1" or snapshot.get("source_id") != "OWNED_SYNTHETIC"
            or snapshot.get("mode") != "RESEARCH_ONLY" or snapshot.get("frame_ms") != 300000
            or snapshot["received_ms"] != snapshot["last_completed_end_ms"]):
        raise GateError("REJECTED_PAPER_DECISION_PROVENANCE_OR_DELAY")
    base = (snapshot["signal_class"] == "LONG_BREAKOUT" and snapshot["EMA5"] is not None
            and snapshot["SMA5"] is not None and D(snapshot["EMA5"]) > D(snapshot["SMA5"]))
    eligible = base
    if variant == "rsi_filter":
        eligible = base and snapshot["RSI14"] is not None and 50 <= snapshot["RSI14"] <= 70
    if variant == "atr_cost_filter":
        eligible = base and snapshot["atr_fraction"] is not None and D(str(snapshot["atr_fraction"])) >= 2*gross_break_even(Protocol(), factor)
    if variant == "donchian_retest":
        eligible = bool(base and previous and previous["donchian_prior_high"] is not None
                        and float(previous["close"]) > previous["donchian_prior_high"]
                        and D(snapshot["low"]) <= D(previous["close"]))
    # Do not manufacture an ATR-based forecast or probability to pass old router.
    plan = DeepPlan("FEAT02_FROZEN_PAPER", snapshot["received_ms"], snapshot["received_ms"]+1, True)
    routed = route_snapshot_for_research(snapshot, plan, SYNTHETIC_PROTOCOL)
    return {"lane": "FAST_PAPER_RULE" if eligible else "ABSTAIN", "eligible": bool(eligible),
            "base_eligible": bool(base), "strategy": variant, "source_hash": snapshot["source_hash"],
            "decision_ms": snapshot["received_ms"], "forecast_router": routed,
            "order_authorized": False, "model_call_count": 0}


def paper_intents(snapshots, variant, factor=1, *, horizon=864):
    """Online state machine: entry and exit depend only on observed prefix.

    Horizon is registered, not inferred from prefix length. Scheduled fixed exits
    and stop exits fill at next OPEN, never at a candle extreme or stop price.
    """
    intents, decisions = [], []
    position = None
    available = 0
    for i, snapshot in enumerate(snapshots):
        if position is not None:
            position["peak"] = max(position["peak"], D(snapshot["close"]))
            stop = (variant == "atr_exit" and position["atr"] is not None
                    and D(snapshot["close"]) <= position["peak"] - 2*position["atr"])
            if stop or i == position["entry"] + 6:
                intents.append(Intent(position["entry"], i, "100"))
                decisions[position["record"]]["exit_decision_bar"] = i
                decisions[position["record"]]["exit_reason"] = "CLOSED_ATR_TRAIL" if stop else "SIX_BAR_HOLD"
                decisions[position["record"]]["exit_source_hash"] = snapshot["source_hash"]
                decisions[position["record"]]["exit_decision_ms"] = snapshot["received_ms"]
                position = None
                available = i+2
            continue
        if i < available or i > horizon-8:
            continue
        decision = fast_decision(snapshot, variant, factor, snapshots[i-1] if i else None)
        if not decision["eligible"]:
            continue
        decision.update({"entry_decision_bar": i, "exit_decision_bar": None})
        decisions.append(decision)
        position = {"entry": i, "peak": D(snapshot["close"]),
                    "atr": None if snapshot["ATR14"] is None else D(str(snapshot["ATR14"])),
                    "record": len(decisions)-1}
    return tuple(intents), tuple(decisions)
