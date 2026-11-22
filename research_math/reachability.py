"""Falsifiable development-only 864-bar reachability study.

The clairvoyant upper bound sees the future: it is NOT a trading algorithm.
The momentum control is causal but is NOT a Genesis inference run.
All worlds and recipes are openly predeclared DEVELOPMENT fixtures; none is
sealed, unbiased market data or an independent OOS evaluation.
"""
from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
from hashlib import sha256
import json
from math import exp
from random import Random

from research_math.synthetic_5pct import (
    Bar, D, GateError, Intent, Protocol, evaluate_world, rates, validate_bars,
)

WORLD_SEEDS = (102, 211, 319)
WORLD_REGIMES = ("null_low", "null_high", "up_trend", "down_trend", "switch")
START_UTC_MS = 1800000000000  # 5m aligned synthetic clock, NOT historical prices
MOMENTUM_LOOKBACK = 12
MOMENTUM_THRESHOLD = D("0.012")
MAX_HOLD_BARS = 48
FULL_NOTIONAL = "100"

def owned_dev_world(seed: int, regime: str, protocol=Protocol()):
    """Transparent (unfitted) stochastic simulator; parameters frozen in source.

    Five ex-ante regimes are artificial stress examples. They must not be
    treated as samples from a justified real market distribution.
    """
    if regime not in WORLD_REGIMES or seed not in WORLD_SEEDS:
        raise GateError("REJECTED_UNREGISTERED_DEV_WORLD")
    rng = Random(seed + 1_000_003 * WORLD_REGIMES.index(regime))
    price = 100.0
    rows = []
    for i in range(protocol.scored_bars):
        drift, vol = {
            "null_low": (0.0, 0.002),
            "null_high": (0.0, 0.007),
            "up_trend": (0.0005, 0.003),
            "down_trend": (-0.0005, 0.003),
            "switch": (0.0007 if i < 432 else -0.0007, 0.004),
        }[regime]
        opening = price
        price = round(opening * exp(drift + vol * rng.gauss(0, 1)), 8)
        if price <= 0:
            raise GateError("REJECTED_INVALID_GENERATOR_PRICE")
        rows.append(Bar(
            utc_ms=START_UTC_MS + i * protocol.interval_ms,
            opening=format(opening, ".8f"),
            closing=format(price, ".8f"),
        ))
    validate_bars(rows, protocol)
    return tuple(rows)

def causal_momentum_intents(bars):
    """One fixed, non-learning trailing-price baseline, no future observations.

    Decisions made after bar t closes; fills at next bar opening. Complete
    exit decision and next decision cannot share a fill bar.
    """
    prices = tuple(D(b.closing) for b in bars)
    orders = []
    entry_decision = None
    for t in range(MOMENTUM_LOOKBACK, len(bars)-1):
        moment = prices[t] / prices[t-MOMENTUM_LOOKBACK] - 1
        if entry_decision is None:
            if moment > MOMENTUM_THRESHOLD:
                entry_decision = t
            continue
        if moment < 0 or t - entry_decision >= MAX_HOLD_BARS:
            orders.append(Intent(entry_decision, t, FULL_NOTIONAL))
            entry_decision = None
    if entry_decision is not None:
        orders.append(Intent(entry_decision, None, FULL_NOTIONAL))
    return tuple(orders)

def clairvoyant_capital_upper_bound(bars, protocol=Protocol(), factor=1):
    """Exact full-$100 trade interval DP with future prices (NONCAUSAL UPPER BOUND).

    Under fixed costs and 1 long position, optimal trade sizing for each
    strictly profitable interval is the full cap. Cash never falls below $100
    because an oracle chooses only profitable intervals. Thus full-budget
    interval optimization is an upper bound on any causal admissible long/flat
    fixed-cost strategy, without discretionary intrabar fills.
    """
    validate_bars(bars, protocol)
    fee, adverse = rates(protocol, factor)
    budget = D(protocol.max_new_notional)
    ratio = (1-adverse)*(1-fee) / ((1+adverse)*(1+fee))
    opens = [D(b.opening) for b in bars]
    dp = [D(0)] * len(opens)
    for sell in range(2, len(opens)):
        best = dp[sell-1]
        sell_price = opens[sell]
        for buy in range(1, sell):
            pnl = budget * (sell_price/opens[buy]*ratio - 1)
            prior = dp[buy-1]
            candidate = prior + pnl
            if candidate > best:
                best = candidate
        dp[sell] = best
    # A still-open final position is only economically valued after a
    # conservative liquidation using the last completed close and exit cost.
    end_close = D(bars[-1].closing)
    best_end = dp[-1]
    for buy in range(1, len(opens)):
        candidate = dp[buy-1] + budget*(end_close/opens[buy]*ratio - 1)
        if candidate > best_end:
            best_end = candidate
    return {
        "schema": "GenesisClairvoyantBound/1",
        "mode": "SYNTHETIC_DEVELOPMENT_NONCAUSAL_BOUND",
        "factor": factor,
        "maximum_profits_dollars": str(best_end),
        "maximum_portfolio_return_pct": str(best_end / D(protocol.starting_cash) * 100),
        "target_reachable_for_clairvoyant": best_end >= D("50"),
        "is_tradable_strategy": False,
        "is_model_inference": False,
        "is_promotion_evidence": False,
    }

def study_development_worlds(protocol=Protocol()):
    """Fifteen transparently generated DEVELOP-only examples, never a holdout."""
    rows = []
    for regime in WORLD_REGIMES:
        for seed in WORLD_SEEDS:
            bars = owned_dev_world(seed, regime, protocol)
            orders = causal_momentum_intents(bars)
            hashes = [[b.utc_ms,b.opening,b.closing] for b in bars]
            fixture_hash = sha256(json.dumps(hashes, separators=(",", ":")).encode()).hexdigest()
            causal1 = evaluate_world(bars, orders, protocol, factor=1)
            causal2 = evaluate_world(bars, orders, protocol, factor=2)
            causal5 = evaluate_world(bars, orders, protocol, factor=5)
            capped_passive = evaluate_world(bars, [Intent(0, None, "100")], protocol, factor=1)
            oracle = clairvoyant_capital_upper_bound(bars, protocol, factor=1)
            rows.append({
                "regime": regime, "seed": seed, "fixture_sha256": fixture_hash,
                "causal_momentum_net_pct_1x": causal1["net_return_pct"],
                "causal_momentum_net_pct_2x": causal2["net_return_pct"],
                "causal_momentum_net_pct_5x": causal5["net_return_pct"],
                "causal_momentum_completed_round_trips": causal1["completed_round_trips"],
                "causal_momentum_open_positions": causal1["open_positions_at_end"],
                "capped_passive_net_pct_1x": capped_passive["net_return_pct"],
                "clairvoyant_upper_bound_pct_1x": oracle["maximum_portfolio_return_pct"],
                "target_reachable_even_with_future_information": oracle["target_reachable_for_clairvoyant"],
                "causal_momentum_target_met": causal1["target_met"],
            })
    return {
        "schema": "GenesisSyntheticReachabilityDevStudy/1",
        "generator_version": "transparent-dev-regime-1",
        "status": "DEVELOPMENT_EXPLORATORY_NOT_SEALED",
        "registered_regimes": list(WORLD_REGIMES),
        "registered_seeds": list(WORLD_SEEDS),
        "n": len(rows),
        "world_results": rows,
        "causal_momentum_wins": sum(int(x["causal_momentum_target_met"]) for x in rows),
        "oracle_feasible_worlds": sum(int(x["target_reachable_even_with_future_information"]) for x in rows),
        "iid_holdout_assumption_valid": False,
        "actual_genesis_model_called": False,
        "research_promotion_allowed": False,
        "real_returns": "NOT_MEASURED",
    }
