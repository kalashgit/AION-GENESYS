"""BTC chart-geometry hypothesis primitives, with no future-bar access.

This module contains six founder-provided screenshot *annotations*, not imported
market OHLC or authenticated venue data. Its 1h-candle pattern detector reads
only completed bars. It proposes watch/candidate states, never order actions.
All opportunities are ex-post upper ranges, not executable PnL claims.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, localcontext

from research_math.synthetic_5pct import D, GateError, Protocol, number, rates

HOUR_MS = 3_600_000
LOOKBACK_HOURS = 24
COMPRESSION_MAX_PCT = D("6")
BREAKOUT_BUFFER_BPS = D("10")
BOUNCE_NEAR_SUPPORT_BPS = D("35")
NOISE_MIN_BARS = 24

# Screen 1-6 in the user's order. These are price ruler measurements read
# from the uploaded screenshots; no candles, bid/ask, timestamps, fills or
# verified chronology can be reconstructed from them.
ANNOTATIONS = (
    {"screenshot": 1, "from_price": "61259.41", "to_price": "55668.68",
     "ruler_bars": 46, "ruler_pct": "-9.13", "label": "drawn_downward_swing"},
    {"screenshot": 2, "from_price": "65636.88", "to_price": "64369.63",
     "ruler_bars": 72, "ruler_pct": "-1.93", "label": "congested_downward_swing"},
    {"screenshot": 3, "from_price": "64397.61", "to_price": "65249.23",
     "ruler_bars": 8, "ruler_pct": "1.32", "label": "range_upward_swing"},
    {"screenshot": 4, "from_price": "76947.70", "to_price": "80630.15",
     "ruler_bars": 74, "ruler_pct": "4.79", "label": "impulsive_upward_swing"},
    {"screenshot": 5, "from_price": "55667.37", "to_price": "61202.01",
     "ruler_bars": 5, "ruler_pct": "9.94", "label": "strong_upward_reversal_span"},
    {"screenshot": 6, "from_price": "64415.26", "to_price": "61190.90",
     "ruler_bars": 0, "ruler_pct": "-5.27", "label": "vertical_only_no_elapsed_bars"},
)


@dataclass(frozen=True)
class Candle1h:
    open_ms: int
    opening: str
    high: str
    low: str
    close: str
    volume: str


def screenshot_opportunity_diagnostic(protocol=Protocol()):
    """Report full-range *hypothetical* long capture only for upward rulers.

    Hypothetical fills take the favorable extreme prices, which is a
    hindsight bound, not a backtest. A drawn bearish ruler does NOT count
    toward an authorized long-only strategy, and 0-bar rulers are not
    temporally realizable observations.
    """
    fee, adverse = rates(protocol, 1)
    factor=(1-adverse)*(1-fee)/((1+adverse)*(1+fee))
    budget=number(protocol.max_new_notional,positive=True)
    account=number(protocol.starting_cash,positive=True)
    outcome=[]
    for observation in ANNOTATIONS:
        source=number(observation["from_price"],positive=True)
        target=number(observation["to_price"],positive=True)
        dirn="UP" if target>source else "DOWN"
        percent=(target/source-1)*100
        if observation["ruler_bars"]==0:
            status="NO_ELAPSED_BARS_CANNOT_DEFINE_A_TRADE"
            pnl=None
        elif dirn=="DOWN":
            status="BEARISH_SPAN_OUTSIDE_LOCKED_LONG_ONLY_POLICY"
            pnl=None
        else:
            status="RETROSPECTIVE_FULL_PRICE_RANGE_ONLY"
            pnl=budget*(target/source*factor-1)
        outcome.append({
            "screenshot":observation["screenshot"],
            "annotated_pattern":observation["label"],
            "observed_ruler_bars":observation["ruler_bars"],
            "price_from":str(source),"price_to":str(target),
            "direction":dirn,
            "computed_price_move_pct":str(percent),
            "ruler_label_pct":observation["ruler_pct"],
            "locked_policy_status":status,
            "full_range_net_dollars_hindsight_if_long":str(pnl) if pnl is not None else None,
            "full_range_portfolio_pct_hindsight_if_long":str(pnl/account*100) if pnl is not None else None,
            "actually_executable_in_snapshot":False,
        })
    return {
        "schema":"GenesisFounderMarketGeometry/1",
        "scope":"SCREENSHOT_ANNOTATION_EX_POST_NOT_VENUE_DATA",
        "risk":"1000_ACCOUNT_100_MAX_NEW_ONE_LONG_ONLY",
        "cost_basis":"10BPS_FEE_SIDE_5BPS_SLIPPAGE_SIDE_10BPS_FULL_SPREAD",
        "timeframe_note":"1h candles indicated by ruler bar counts and durations, not independently verified",
        "evidence_exclusions":["no actual bid/ask or fill","no signal as-of timestamp",
                               "no raw OHLC","no short trade permission",
                               "chart range may have been drawn backward in time",
                               "a 0-bar vertical ruler is not a completed trade"],
        "examples":outcome,"trades_completed":0,
        "success_metric_proven":False,
    }


def _v(x):
    return number(x, positive=True)


def validate_hourly(candles):
    if not isinstance(candles,(tuple,list)) or len(candles)<LOOKBACK_HOURS+1:
        raise GateError("REJECTED_INSUFFICIENT_CLOSED_CANDLES")
    if len(candles)>100_000:
        raise GateError("REJECTED_EXCESSIVE_CANDLES")
    prior=None
    for c in candles:
        if not isinstance(c,Candle1h) or type(c.open_ms) is not int or c.open_ms%HOUR_MS!=0:
            raise GateError("REJECTED_BAD_HOUR_CANDLE")
        if prior is not None and c.open_ms-prior!=HOUR_MS:
            raise GateError("REJECTED_GAPPED_OR_DUPLICATE_HOURS")
        prior=c.open_ms
        op,hi,lo,cl,vol=(_v(c.opening),_v(c.high),_v(c.low),_v(c.close),number(c.volume))
        if vol<0 or hi<max(op,cl) or lo>min(op,cl) or lo>hi:
            raise GateError("REJECTED_CONTRADICTORY_OHLC")


def geometry_asof(*, closed_hourly_candles, observation_cutoff_ms, asof_source="OWNED_SYNTHETIC"):
    """Use only complete candles before cutoff; no future labels or trade actions.

    A candidate is a falsifiable observation to score on next-open fills
    with a separate simulator, NOT a BUY/SELL command or price forecast.
    """
    if asof_source not in ("OWNED_SYNTHETIC","RIGHTS_REVIEWED_PERSONAL_HISTORICAL_BACKTEST"):
        raise GateError("REJECTED_SOURCE_RIGHTS")
    if type(observation_cutoff_ms) is not int:
        raise GateError("REJECTED_ASOF")
    validate_hourly(closed_hourly_candles)
    if closed_hourly_candles[-1].open_ms+HOUR_MS>observation_cutoff_ms:
        raise GateError("REJECTED_FUTURE_OR_INCOMPLETE_CANDLE")
    if closed_hourly_candles[-1].open_ms+HOUR_MS!=observation_cutoff_ms:
        raise GateError("REJECTED_STALE_OBSERVATION")
    recent=closed_hourly_candles[-(LOOKBACK_HOURS+1):]
    previous=recent[:-1]
    cur=recent[-1]
    range_hi=max(_v(b.high) for b in previous)
    range_lo=min(_v(b.low) for b in previous)
    curr_close=_v(cur.close)
    prior_width_pct=(range_hi/range_lo-1)*100
    compressed=prior_width_pct<=COMPRESSION_MAX_PCT
    breakout_high=range_hi*(1+BREAKOUT_BUFFER_BPS/D(10000))
    breakout_low=range_lo*(1-BREAKOUT_BUFFER_BPS/D(10000))
    groups=(previous[:8],previous[8:16],previous[16:])
    lows=[min(_v(b.low) for b in group) for group in groups]
    highs=[max(_v(b.high) for b in group) for group in groups]
    higher_lows=lows[0]<lows[1]<lows[2]
    lower_highs=highs[0]>highs[1]>highs[2]
    advancing=curr_close>_v(cur.opening)
    breakout=compressed and curr_close>breakout_high and advancing
    breakdown=compressed and curr_close<breakout_low and not advancing
    support_watch=(compressed and not breakout and advancing and
        _v(cur.low)<=range_lo*(1+BOUNCE_NEAR_SUPPORT_BPS/D(10000)) and
        curr_close>range_lo*(1+BOUNCE_NEAR_SUPPORT_BPS/D(10000)))
    if breakout:
        state="UPSIDE_BREAKOUT_CANDIDATE"
        direction="LONG_HYPOTHESIS_ONLY"
    elif breakdown:
        state="DOWNSIDE_BREAKDOWN_CANDIDATE"
        direction="SHORT_STUDY_OUTSIDE_LOCKED_LONG_ONLY_POLICY"
    elif support_watch:
        state="SUPPORT_REJECTION_WATCH"
        direction="LONG_WATCH_ONLY"
    else:
        state="NO_QUALIFYING_CLOSED_BAR_PATTERN"
        direction="ABSTAIN"
    room_from_close_pct=(range_hi/curr_close-1)*100
    kfee,kadverse=rates(Protocol(),1)
    minimum_gross_pct=((1+kadverse)*(1+kfee)/((1-kadverse)*(1-kfee))-1)*100
    return {
        "schema":"GenesisCausalGeometryObservation/1",
        "source_class":asof_source,
        "observed_through_utc_ms":observation_cutoff_ms,
        "next_eligible_fill_ms":observation_cutoff_ms,
        "last_completed_1h_open_ms":cur.open_ms,
        "lookback_hours":LOOKBACK_HOURS,
        "prior_range_high":str(range_hi),"prior_range_low":str(range_lo),
        "prior_range_width_pct":str(prior_width_pct),
        "compressed":compressed,
        "higher_lows_3x8h":higher_lows,
        "lower_highs_3x8h":lower_highs,
        "current_close":str(curr_close),
        "upside_breakout_threshold":str(breakout_high),
        "downside_breakdown_threshold":str(breakout_low),
        "prior_room_to_range_high_pct":str(room_from_close_pct),
        "fixed_cost_break_even_price_move_pct":str(minimum_gross_pct),
        "state":state,"direction":direction,
        "decision_is_order":False,
        "trading_authorized":False,
        "future_labels_read":False,
        "model_training_authorized":False,
        "signal_quality_verified":False,
    }
