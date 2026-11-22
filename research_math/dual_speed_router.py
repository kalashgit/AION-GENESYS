"""AION Genesis dual-speed **research-only** decision router, not an order engine.

Founder architecture: Notion "AION GENESIS REASONING REFERENCE" 2026-11-22:
System 1 FAST (small deterministic model / precomputed validated parameters);
System 2 SLOW (deeper reasoning, proposes reviewed parameter/memory changes).
Both see as-of observations only. The independent guardrails hold veto power.
There are no network requests, model calls, memory edits, orders or broker APIs.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal as D, localcontext

from research_math.synthetic_5pct import GateError, number

# These are proposed development policy budgets, not measured hardware latency.
MAX_FAST_FEATURE_AGE_MS = {60_000: 60_000, 300_000: 300_000, 3_600_000: 3_600_000}
MIN_NET_EDGE_BPS = D("20")    # predeclared development margin over the modeled full costs
MIN_FAST_CONFIDENCE = D("0.80")   # proposed threshold, NOT calibrated evidence
MAX_FAST_NOVELTY = D("0.20")     # proposed threshold, NOT validated

@dataclass(frozen=True)
class VenueCosts:
    name: str
    buy_fee_bps: str
    sell_fee_bps: str
    # Missing spread/slippage explicitly makes edge UNPRICED.
    full_spread_bps: str | None
    slippage_bps_side: str | None

SYNTHETIC_PROTOCOL = VenueCosts("SYNTHETIC_FIXED_10_5_10", "10", "10", "10", "5")
# Official eToro standard baseline: fee often 1% PER BUY and 1% PER SELL.
# Its market spread varies. Never invent a constant market spread here.
ETORO_STANDARD_UNPRICED = VenueCosts("ETORO_CRYPTO_STANDARD_FEES_UNPRICED_SPREAD",
                                     "100", "100", None, None)

@dataclass(frozen=True)
class MarketState:
    frame_ms: int
    # market as-of cut is the END of the last complete candle
    last_completed_end_ms: int
    decision_time_ms: int
    source_authorized_for_purpose: bool
    signal_class: str                 # register as-of: LONG_BREAKOUT, SUPPORT_REJECTION, etc.
    predicted_gross_move_bps: str    # inference proposal, NOT screenshot hindsight
    forecast_confidence: str         # a calibrated model would supply this
    novelty: str                     # as-of OOD score, not future-world label
    risk_or_regime_shift: bool
    account_initial: str = "1000"
    entry_notional: str = "100"

@dataclass(frozen=True)
class DeepPlan:
    policy_version: str
    valid_from_ms: int
    expires_at_ms: int
    reviewed_for_development: bool  # TRUE alone is NOT a cryptographic signature
    allowed_signals: tuple[str,...] = ("LONG_BREAKOUT","SUPPORT_REJECTION")
    one_position_long_only: bool = True
    allow_live_orders: bool = False


def per_position_roundtrip_net_pct(gross_move_bps: str, costs: VenueCosts):
    """One full, $100 all-in LONG round trip in identical reference-price units.

    The approximate market-price move must be forecast BEFORE the move.
    Returns an optimistic mathematical bound if spread or slippage is unknown;
    that bound can reject a bad trade but NEVER authorize a positive trade.
    """
    with localcontext() as ctx:
        ctx.prec=40
        movement=number(gross_move_bps)/D(10000)
        fbuy=number(costs.buy_fee_bps)/D(10000)
        fsell=number(costs.sell_fee_bps)/D(10000)
        if not D(0)<=fbuy<D("0.25") or not D(0)<=fsell<D("0.25"):
            raise GateError("REJECTED_VENUE_FEE")
        unknown=(costs.full_spread_bps is None or costs.slippage_bps_side is None)
        if unknown:
            adverse=D(0)  # best-case: zero additional cost; NEVER a real quote
        else:
            spread=number(costs.full_spread_bps)
            slip=number(costs.slippage_bps_side)
            if spread<0 or slip<0:
                raise GateError("REJECTED_NEGATIVE_COST")
            adverse=(spread/D(2)+slip)/D(10000)
        if adverse>=1 or 1+movement<=0:
            raise GateError("REJECTED_INVALID_PRICE_OR_COST")
        multiplier=(1+movement)*(1-adverse)*(1-fsell)/((1+adverse)*(1+fbuy))
        return {
            "gross_move_bps":str(number(gross_move_bps)),
            "full_roundtrip_net_position_pct":str((multiplier-1)*100),
            "net_position_edge_bps":str((multiplier-1)*10000),
            "costs_fully_priced":not unknown,
            "fee_bps_each_side":[str(fbuy*10000),str(fsell*10000)],
            "market_spread_bps":costs.full_spread_bps,
            "slippage_bps_side":costs.slippage_bps_side,
            "type":"FEE_ONLY_OPTIMISTIC_UPPER_BOUND" if unknown else "MODELED_FULL_COST_DEVELOPMENT",
        }


def decide_speed(state: MarketState, plan: DeepPlan, venue: VenueCosts):
    """Simple deterministic state machine; no self-granted execution authority.

    FAST means eligible for a cached *research action proposal*, NOT placing an
    order. SLOW means request a deeper analysis outside this invocation. HARD
    failures always abstain. An unknown execution cost never becomes a FAST YES.
    """
    base={
        "schema":"GenesisDualSpeedDecision/1",
        "lane":"ABSTAIN", "reason":"UNINITIALIZED",
        "policy_version":plan.policy_version,
        "venue":venue.name, "research_only":True,
        "broker_call_count":0, "model_call_count":0,
        "weights_updated":False,"memory_updated":False,
        "order_authorized":False,"live_execution":False,
    }
    def finish(lane,reason,cost=None):
        v=dict(base,lane=lane,reason=reason)
        if cost is not None:
            v["estimated_cost_result"]=cost
            notional=number(state.entry_notional,positive=True)
            start=number(state.account_initial,positive=True)
            v["net_portfolio_pct_if_forecast_realizes"]=str(
                (D(cost["full_roundtrip_net_position_pct"])/100)*notional/start*100
            )
        return v
    if state.frame_ms not in MAX_FAST_FEATURE_AGE_MS:
        return finish("ABSTAIN","UNREGISTERED_TIMEFRAME")
    if type(state.last_completed_end_ms) is not int or type(state.decision_time_ms) is not int:
        return finish("ABSTAIN","INVALID_TIME")
    if state.last_completed_end_ms%state.frame_ms or state.decision_time_ms<state.last_completed_end_ms:
        return finish("ABSTAIN","FUTURE_OR_UNFINISHED_BAR")
    if state.decision_time_ms-state.last_completed_end_ms>MAX_FAST_FEATURE_AGE_MS[state.frame_ms]:
        return finish("ABSTAIN","STALE_MARKET_OBSERVATION")
    if not state.source_authorized_for_purpose:
        return finish("ABSTAIN","SOURCE_RIGHTS_UNKNOWN_OR_DENIED")
    if (type(plan.valid_from_ms) is not int or type(plan.expires_at_ms) is not int or
            not plan.valid_from_ms<=state.decision_time_ms<plan.expires_at_ms or
            not plan.reviewed_for_development or
            not plan.one_position_long_only or plan.allow_live_orders):
        return finish("ABSTAIN","PLAN_EXPIRED_UNREVIEWED_OR_UNSAFE")
    account=number(state.account_initial,positive=True)
    notional=number(state.entry_notional,positive=True)
    if account!=D(1000) or notional>D(100) or notional>account:
        return finish("ABSTAIN","FOUNDER_CAPITAL_OR_NOTIONAL_VIOLATION")
    if state.signal_class not in plan.allowed_signals:
        return finish("ABSTAIN","SIGNAL_UNREGISTERED_OR_SHORT_FORBIDDEN")
    conf=number(state.forecast_confidence)
    novelty=number(state.novelty)
    if not D(0)<=conf<=1 or not D(0)<=novelty<=1:
        return finish("ABSTAIN","INVALID_UNCERTAINTY")
    calc=per_position_roundtrip_net_pct(state.predicted_gross_move_bps,venue)
    # Even under fee-only best case, return is insufficient.
    if D(calc["net_position_edge_bps"])<=MIN_NET_EDGE_BPS:
        return finish("ABSTAIN","EXPECTED_EDGE_BELOW_REGISTERED_FULL_COST_MARGIN",calc)
    # Route complicated states to slow analysis; never let it block risk vetoes.
    if not calc["costs_fully_priced"]:
        return finish("SLOW_RESEARCH","EXECUTION_SPREAD_OR_SLIPPAGE_UNPRICED",calc)
    if state.risk_or_regime_shift or conf<MIN_FAST_CONFIDENCE or novelty>MAX_FAST_NOVELTY:
        return finish("SLOW_RESEARCH","NOVEL_OR_UNCERTAIN_STATE_REQUIRES_REVIEW",calc)
    return finish("FAST_RESEARCH_CANDIDATE","PREAPPROVED_CAUSAL_RULE_ELIGIBLE",calc)


def founder_ruler_examples():
    """All 7 newly uploaded chart ruler annotations, isolated as ex-post values.

    Times are chart measurement durations, not latency benchmarks. Some price
    intervals overlap, so they cannot be summed as independent executable
    entries. NONE has source-authenticated execution timestamps.
    """
    screenshots=[
        ("IMG_6366.png","8 bars 8h","1150.07","1.79",3_600_000),
        ("IMG_6369.png","182 bars 3h2m","495.17","0.82",60_000),
        ("IMG_6368.jpeg","10 bars 10m","153.29","0.25",60_000),
        ("IMG_6367.png","6 bars 6m","370.83","0.61",60_000),
        ("IMG_6370.jpeg","154 bars 2h34m","659.14","1.09",60_000),
        ("IMG_6371.jpeg","80 bars 6h40m","2889.38","4.93",300_000),
        ("IMG_6372.jpeg","54 bars 4h30m","2147.71","3.66",300_000),
    ]
    data=[]
    for name,duration,nominal,percentage,frame in screenshots:
        gross_bps=D(percentage)*100
        modeled=per_position_roundtrip_net_pct(str(gross_bps),SYNTHETIC_PROTOCOL)
        etoro_bound=per_position_roundtrip_net_pct(str(gross_bps),ETORO_STANDARD_UNPRICED)
        data.append({
            "image":name,"ruler_bars_duration":duration,
            "nominal_price_range":nominal,
            "expost_ruler_price_move_pct":percentage,
            "frame_ms":frame,
            "synthetic_10_5_10_full_range_position_net_pct":modeled["full_roundtrip_net_position_pct"],
            "synthetic_10_5_10_full_range_portfolio_pct":str(D(modeled["full_roundtrip_net_position_pct"])/D(10)),
            "etoro_1pct_each_side_fee_only_upper_position_net_pct":etoro_bound["full_roundtrip_net_position_pct"],
            "etoro_market_spread_unpriced":True,
            "hindsight_range_not_executable_fill":True,
            "independence_not_established_overlaps_possible":True,
        })
    return {"schema":"GenesisSevenScreenshotsCostComparison/1",
            "examples":data,
            "actual_strategy_returns":"NOT_MEASURED",
            "user_specific_etoro_fee_tier":"UNKNOWN",
            "venue_spread":"UNKNOWN",
            "time_to_decision_latency":"NOT_MEASURED",
            "trades_executed":0,
            "no_model_inference":True}
