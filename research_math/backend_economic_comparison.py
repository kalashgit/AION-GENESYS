"""Paired, costed DEVELOPMENT-world comparison of native and pinned talipp features.

Research only. Fixed, deterministic, 15 owned-synthetic 72h worlds; no external
market data, model training, broker, private holdout or self-optimizing tuning.

Two *strategy* variants share all inputs: closed-5m 20-bar prior-high breakout,
with/without a 5m EMA5>SMA5 confirmation. Both backends implement the SAME
SMA5/EMA5 equations, and SHOULD yield identical trade outcomes within numeric
tolerance. Any profit differences belong to the PRE-REGISTERED strategy rule,
NOT to a library being slower.
"""
from __future__ import annotations

from decimal import Decimal as D, localcontext
from hashlib import sha256
from itertools import product
import json
from random import Random

from genesis_knowledge.market_replay.upstream_indicators import (
    ClosedMinute, ClosedMinuteFeatureStream, MINUTE_MS, UPSTREAM,
)
from research_math.synthetic_5pct import (
    Bar, Intent, Protocol, GateError, evaluate_world, rates,
)

BASE_MS = 1_800_000_000_000
REGIMES = ("trend_up", "trend_down", "mean_revert", "high_vol", "regime_shift")
SEEDS = (11, 29, 47)
STRATEGIES = ("breakout_only", "breakout_ema_confirmed")
BACKENDS = ("stdlib", "talipp")
WORLD_MINUTES = 864 * 5
HOLD_5M_BARS = 6
ENTRY_NOTIONAL = "100"
PROTOCOL = Protocol()
PREREGISTERED_VERSION = "GenesisBackendEconomicPair/1"
ENDPOINT_SHA = sha256(json.dumps(
    [PREREGISTERED_VERSION,REGIMES,SEEDS,STRATEGIES,BACKENDS,
     WORLD_MINUTES,HOLD_5M_BARS,ENTRY_NOTIONAL,PROTOCOL.__dict__],
    sort_keys=True,default=list
).encode()).hexdigest()


def generate_minute_world(regime, seed):
    """Synthetic paths have no claimed financial/market statistical calibration."""
    if regime not in REGIMES or seed not in SEEDS:
        raise GateError("REJECTED_UNREGISTERED_DEVELOPMENT_WORLD")
    prng=Random(seed*1009+REGIMES.index(regime)*367)
    price=100.0
    out=[]
    for index in range(WORLD_MINUTES):
        if regime == "trend_up":
            drift, sigma = .16, 8.0
        elif regime == "trend_down":
            drift, sigma = -.16, 8.0
        elif regime == "mean_revert":
            drift, sigma = max(-2.0,min(2.0,(100.0-price)*.17)), 8.0
        elif regime == "high_vol":
            drift, sigma = 0, 20.0
        else:
            drift, sigma = (.28 if index < WORLD_MINUTES//2 else -.28), 11.0
        # bps increments. A deterministic scheduled impulse is known only to
        # the WORLD GENERATOR, never passed as a prediction-time feature.
        scheduled_impulse = (35 if index%613==0 and regime=="high_vol" else 0)
        sampled = max(-95.0,min(95.0,drift+prng.gauss(0,sigma)+scheduled_impulse))
        opening=price
        closing=price*(1.0+sampled/10000.0)
        wick=abs(prng.gauss(0,1))*opening*.0001
        hi=max(opening,closing)+wick
        lo=min(opening,closing)-wick
        if lo<=0:
            raise GateError("REJECTED_SYNTHETIC_NONPOSITIVE_PRICE")
        fmt=lambda v:format(v,".10f")
        out.append(ClosedMinute(
            open_ms=BASE_MS+index*MINUTE_MS,
            opening=fmt(opening), high=fmt(hi), low=fmt(lo),
            close=fmt(closing), volume=fmt(10+prng.random()*10),
            observed_ms=BASE_MS+(index+1)*MINUTE_MS,
        ))
        price=closing
    return tuple(out)


def make_inputs(minute_bars, backend):
    """5m bar from ACTUAL contiguous completed 1m snapshots, not future labels."""
    if len(minute_bars)!=WORLD_MINUTES:
        raise GateError("REJECTED_INCOMPLETE_72H_WORLD")
    stream=ClosedMinuteFeatureStream(backend=backend)
    snapshots=[]
    for candle in minute_bars:
        results=stream.append(candle)
        snapshots.extend(s for s in results if s["frame_ms"]==5*MINUTE_MS)
    if len(snapshots)!=PROTOCOL.scored_bars:
        raise GateError("REJECTED_INCOMPLETE_5M_AGGREGATION")
    bars=[]
    for i,snapshot in enumerate(snapshots):
        expected=BASE_MS+(i+1)*5*MINUTE_MS
        if snapshot["last_completed_end_ms"]!=expected or snapshot["received_ms"]!=expected:
            raise GateError("REJECTED_FUTURE_OR_DELAYED_FEATURE")
        # The 5-minute OPEN is the actual first minute OPEN, not 5m close.
        bars.append(Bar(utc_ms=BASE_MS+i*5*MINUTE_MS,
                        opening=minute_bars[i*5].opening,
                        closing=snapshot["close"]))
    return tuple(bars),tuple(snapshots)


def propose_intents(snapshots, strategy):
    if strategy not in STRATEGIES:
        raise GateError("REJECTED_UNREGISTERED_STRATEGY")
    intents=[]
    next_available=0
    decisions=[]
    for i,snapshot in enumerate(snapshots):
        if i<next_available or i>len(snapshots)-HOLD_5M_BARS-2:
            continue
        potential=snapshot["signal_class"]=="LONG_BREAKOUT"
        if not potential:
            continue
        if strategy=="breakout_ema_confirmed":
            if snapshot["SMA5"] is None or snapshot["EMA5"] is None:
                continue
            potential=float(snapshot["EMA5"])>float(snapshot["SMA5"])
        if not potential:
            continue
        # Emission happened at end of scored candle i; entry only at (i+1)
        # OPEN, exit decision at i+HOLD, exit fill at i+HOLD+1 OPEN.
        exit_decision=i+HOLD_5M_BARS
        intents.append(Intent(entry_decision_bar=i,
                              exit_decision_bar=exit_decision,
                              notional=ENTRY_NOTIONAL))
        decisions.append({
            "entry_decision_bar":i,
            "signal_source_hash":snapshot["source_hash"],
            "decision_utc_ms":snapshot["last_completed_end_ms"],
            "earliest_fill_utc_ms":snapshot["last_completed_end_ms"],
            "exit_decision_bar":exit_decision,
            "rule":strategy,
        })
        next_available=exit_decision+2
    return tuple(intents),tuple(decisions)


def closed_trade_metrics(bars,intents,factor):
    """Independently reconstruct per-trade closed PnL from NEXT 5m opens."""
    fee,adverse=rates(PROTOCOL,factor)
    wins=[];losses=[];fills=[]
    for order in intents:
        enter_idx=order.entry_decision_bar+1
        exit_idx=order.exit_decision_bar+1
        buy=D(bars[enter_idx].opening)
        sell=D(bars[exit_idx].opening)
        budget=D(order.notional)
        qty=budget/(buy*(1+adverse)*(1+fee))
        buy_fill=buy*(1+adverse)
        sell_fill=sell*(1-adverse)
        credit=qty*sell_fill*(1-fee)
        pnl=credit-budget
        if pnl>0:wins.append(pnl)
        elif pnl<0:losses.append(pnl)
        fills.extend((
            {"side":"BUY","quantity":str(qty),"fill_price":str(buy_fill),"reference_price":str(buy)},
            {"side":"SELL","quantity":str(qty),"fill_price":str(sell_fill),"reference_price":str(sell)},
        ))
    n=len(intents)
    net=sum(wins+losses,D(0))
    gain=sum(wins,D(0))
    loss=-sum(losses,D(0))
    return {
        "completed_round_trips":n,
        "sum_closed_net_pnl":str(net),
        "expectancy_dollars":str(net/n) if n else None,
        "profit_factor":str(gain/loss) if loss>0 else None,
        "avg_win_dollars":str(gain/len(wins)) if wins else None,
        "avg_loss_dollars":str(loss/len(losses)) if losses else None,
        "win_probability":str(D(len(wins))/n) if n else None,
        "turnover_ratio":str(
            sum((D(x["quantity"])*D(x["fill_price"]) for x in fills),D(0))
            / ((D(PROTOCOL.starting_cash)*2+net)/2)
        ) if fills else "0",
        "modeled_fill_count":len(fills),
        "slippage_and_halfspread_bps_per_side":str(adverse*10000),
        "fee_bps_per_side":str(fee*10000),
    }


def execute_one(minute_bars,backend,strategy,factor=1):
    with localcontext() as ctx:
        ctx.prec=40
        bars,snapshots=make_inputs(minute_bars,backend)
        intents,signals=propose_intents(snapshots,strategy)
        receipt=evaluate_world(bars,intents,PROTOCOL,factor=factor)
        extra=closed_trade_metrics(bars,intents,factor)
        if abs(D(receipt["ending_liquidation_equity"])-D(PROTOCOL.starting_cash)-D(extra["sum_closed_net_pnl"]))>D("1e-18"):
            raise GateError("REJECTED_TRADE_LEDGER_RECONCILIATION")
        if receipt["completed_round_trips"]!=extra["completed_round_trips"]:
            raise GateError("REJECTED_COMPLETED_TRADE_MISMATCH")
        if receipt["open_positions_at_end"]:
            raise GateError("REJECTED_OPEN_END_UNEXPECTED")
        return {
            "backend":backend, "strategy":strategy,"cost_multiplier":factor,
            "world_source":"OWNED_SYNTHETIC",
            "protocol_sha256":ENDPOINT_SHA,
            "decision_digest":sha256(json.dumps(signals,sort_keys=True).encode()).hexdigest(),
            "signal_times":[x["entry_decision_bar"] for x in signals],
            "score":receipt,"metrics":extra,
            "sharpe":None,"sortino":None,"calmar":None,
            "annualized_risk_metrics_reason":"72H_DAILY_SAMPLES_INSUFFICIENT",
            "market_data_training_permitted":False,
            "model_call_count":0,"paper_only":True,"live_broker_calls":0,
        }


def compare_world(regime,seed,factors=(1,2,5)):
    minute_bars=generate_minute_world(regime,seed)
    price_digest=sha256(json.dumps(
        [(b.open_ms,b.opening,b.high,b.low,b.close) for b in minute_bars],
        separators=(",",":")).encode()).hexdigest()
    cases=[]
    # Baselines are computed independently from exactly the same 864 bars.
    # Capped passive enters at next 5m OPEN and exits at last available 5m
    # OPEN. It cannot use unseen future prices to select a better exit.
    baseline_bars,_ = make_inputs(minute_bars,"stdlib")
    baselines={}
    for factor in factors:
        baselines[str(factor)]={
            "cash":evaluate_world(baseline_bars,[],PROTOCOL,factor=factor),
            "capped_passive":evaluate_world(
                baseline_bars,[Intent(entry_decision_bar=0,
                                      exit_decision_bar=PROTOCOL.scored_bars-2,
                                      notional=ENTRY_NOTIONAL)],
                PROTOCOL,factor=factor),
        }
        if D(baselines[str(factor)]["cash"]["net_return_pct"])!=0:
            raise GateError("REJECTED_NONZERO_CASH_BASELINE")
    for backend in BACKENDS:
        for strat in STRATEGIES:
            for factor in factors:
                case=execute_one(minute_bars,backend,strat,factor)
                case["world_id"]=f"{regime}-{seed}"
                case["world_price_sha256"]=price_digest
                cases.append(case)
    for strategy in STRATEGIES:
        for factor in factors:
            a,b=(next(c for c in cases if c["backend"]==x and c["strategy"]==strategy
                      and c["cost_multiplier"]==factor) for x in BACKENDS)
            if a["signal_times"]!=b["signal_times"]:
                raise GateError("REJECTED_BACKEND_DECISION_DIVERGENCE")
            for metric in ("net_return_pct","max_drawdown_pct","completed_round_trips"):
                if D(a["score"][metric])!=D(b["score"][metric]):
                    raise GateError("REJECTED_BACKEND_ECONOMIC_DIVERGENCE")
    return {"world_id":f"{regime}-{seed}","regime":regime,"seed":seed,
            "price_sha256":price_digest,"cases":cases,
            "baselines":baselines,
            "broker_calls":0,"holdout_used":False}


def run_development_campaign(*,include_stress=True):
    results=[]
    for regime,seed in product(REGIMES,SEEDS):
        results.append(compare_world(regime,seed,
                                     factors=(1,2,5) if include_stress else (1,)))
    summary={}
    for strategy in STRATEGIES:
        for factor in ((1,2,5) if include_stress else (1,)):
            cases=[c for w in results for c in w["cases"]
                   if c["backend"]=="stdlib" and c["strategy"]==strategy
                   and c["cost_multiplier"]==factor]
            returns=[D(c["score"]["net_return_pct"]) for c in cases]
            passive=[D(w["baselines"][str(factor)]["capped_passive"]["net_return_pct"])
                     for w in results]
            cash=[D(w["baselines"][str(factor)]["cash"]["net_return_pct"])
                  for w in results]
            summary[f"{strategy}/cost_x{factor}"]={
                "worlds":len(cases),
                "capped_passive_mean_return_pct":str(sum(passive,D(0))/len(passive)),
                "cash_mean_return_pct":str(sum(cash,D(0))/len(cash)),
                "mean_excess_vs_capped_passive_pct_points":str(
                    sum((r-b for r,b in zip(returns,passive)),D(0))/len(returns)),
                "worlds_beating_capped_passive":sum(r>b for r,b in zip(returns,passive)),
                "mean_net_return_pct":str(sum(returns,D(0))/len(returns)),
                "worst_net_return_pct":str(min(returns)),
                "best_net_return_pct":str(max(returns)),
                "worlds_at_plus_5pct":sum(r>=5 for r in returns),
                "completed_round_trips":sum(c["score"]["completed_round_trips"] for c in cases),
                "max_drawdown_pct_worst":str(max(D(c["score"]["max_drawdown_pct"]) for c in cases)),
                "mean_expectancy_dollars_defined_only_on_traded_worlds":str(
                    sum((D(c["metrics"]["expectancy_dollars"]) for c in cases
                         if c["metrics"]["expectancy_dollars"] is not None),D(0))
                    /sum(c["metrics"]["expectancy_dollars"] is not None for c in cases)
                ) if any(c["metrics"]["expectancy_dollars"] is not None for c in cases) else None,
            }
    return {
        "schema":"GenesisSyntheticFeatureEconomicComparison/1",
        "experimental_status":"DEVELOPMENT_ONLY_NOT_SEALED",
        "preregistered_sha256":ENDPOINT_SHA,
        "worlds":len(results),
        "model_trained":False,
        "alpha_stability_proven":False,
        "holdout_exposed":False,
        "backend_is_strategy_change":False,
        "method":"PAIRED_IDENTICAL_5M_DECISIONS_NEXT_5M_OPEN_864_BARS_LONG_ONLY",
        "summary":summary, "world_results":results,
    }
