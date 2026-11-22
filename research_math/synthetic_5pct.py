"""Independent, stdlib-only *synthetic* +5% mathematics diagnostic.

This is not an alpha strategy, sealed evaluator, Genesis model run, or promotion
service. The runner checks cash accounting and the original position constraints;
source/split independence and model causality require separate trusted custody.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, getcontext
from hashlib import sha256
from math import comb
import json

getcontext().prec = 34

class GateError(ValueError):
    pass

D = Decimal

@dataclass(frozen=True)
class Protocol:
    starting_cash: str = "1000"
    max_new_notional: str = "100"
    target_return_pct: str = "5"
    scored_bars: int = 864
    interval_ms: int = 300000
    fee_bps_side: str = "10"
    slippage_bps_side: str = "5"
    full_spread_bps: str = "10"
    target_worlds: int = 15
    min_success_worlds: int = 10

@dataclass(frozen=True)
class Bar:
    utc_ms: int
    opening: str
    closing: str

@dataclass(frozen=True)
class Intent:
    entry_decision_bar: int
    exit_decision_bar: int | None
    notional: str

def number(value, *, positive=False):
    if isinstance(value, bool) or value is None:
        raise GateError("REJECTED_NON_FINITE_OR_INVALID_NUMBER")
    try:
        n = D(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise GateError("REJECTED_NON_FINITE_OR_INVALID_NUMBER") from None
    if not n.is_finite() or (positive and n <= 0):
        raise GateError("REJECTED_NON_FINITE_OR_INVALID_NUMBER")
    return n

def rates(protocol: Protocol, factor=1):
    if factor not in (1, 2, 5):
        raise GateError("REJECTED_UNREGISTERED_COST_MULTIPLIER")
    fee = number(protocol.fee_bps_side) * factor / D(10000)
    adverse = (number(protocol.slippage_bps_side) +
               number(protocol.full_spread_bps) / 2) * factor / D(10000)
    if min(fee, adverse) < 0 or max(fee, adverse) >= 1:
        raise GateError("REJECTED_COST_PARAMETERS")
    return fee, adverse

def gross_break_even(protocol: Protocol, factor=1):
    fee, adverse = rates(protocol, factor)
    return (1 + fee) * (1 + adverse) / ((1 - fee) * (1 - adverse)) - 1

def required_price_move(protocol: Protocol, round_trips, notional=None, factor=1):
    """Exact per-trade gross price move for equal, fully deployed closed trades.

    Necessary only under the stated uniform-price-move/no-open-position
    approximation; real candidate evaluation uses the cash ledger below.
    """
    if isinstance(round_trips, bool) or not isinstance(round_trips, int) or round_trips <= 0:
        raise GateError("REJECTED_INVALID_TRADE_COUNT")
    budget = number(notional if notional is not None else protocol.max_new_notional, positive=True)
    if budget > number(protocol.max_new_notional, positive=True):
        raise GateError("REJECTED_POSITION_LIMIT")
    target_cash = number(protocol.starting_cash, positive=True) * number(protocol.target_return_pct) / 100
    fee, adverse = rates(protocol, factor)
    recovery_factor = (1 - adverse) * (1 - fee) / ((1 + adverse) * (1 + fee))
    return (1 + target_cash / (budget * round_trips)) / recovery_factor - 1

def validate_bars(bars, protocol: Protocol):
    if len(bars) != protocol.scored_bars:
        raise GateError("REJECTED_INCOMPLETE_864_BAR_WINDOW")
    prior = None
    for bar in bars:
        if not isinstance(bar.utc_ms, int) or isinstance(bar.utc_ms, bool):
            raise GateError("REJECTED_BAD_TIMESTAMP")
        if bar.utc_ms % protocol.interval_ms != 0:
            raise GateError("REJECTED_BAD_TIMESTAMP")
        if prior is not None and bar.utc_ms - prior != protocol.interval_ms:
            raise GateError("REJECTED_TIME_GAP_OR_DUPLICATE")
        prior = bar.utc_ms
        number(bar.opening, positive=True)
        number(bar.closing, positive=True)

def evaluate_world(bars, intents, protocol=Protocol(), factor=1, *,
                   source_rights="OWNED_SYNTHETIC", mode="SYNTHETIC"):
    """Independently reconstruct cash and liquidation equity.

    A decision at completed bar t may fill only at next bar t+1 OPEN.
    A position left open at the horizon is marked after exit costs, but is
    not counted as a completed entry/exit round trip.
    """
    if mode != "SYNTHETIC" or source_rights != "OWNED_SYNTHETIC":
        raise GateError("REJECTED_RIGHTS_OR_MODE")
    validate_bars(bars, protocol)
    fee, adverse = rates(protocol, factor)
    starts, ends = {}, {}
    prev_exit = -1
    size = len(bars)
    for order_idx, intent in enumerate(intents):
        if not isinstance(intent.entry_decision_bar, int) or isinstance(intent.entry_decision_bar, bool):
            raise GateError("REJECTED_DECISION_TIME")
        enter = intent.entry_decision_bar + 1
        if enter <= prev_exit or enter <= 0 or enter >= size:
            raise GateError("REJECTED_OVERLAP_OR_LOOKAHEAD")
        notional = number(intent.notional, positive=True)
        if notional > number(protocol.max_new_notional, positive=True):
            raise GateError("REJECTED_POSITION_LIMIT")
        if intent.exit_decision_bar is None:
            if order_idx != len(intents) - 1:
                raise GateError("REJECTED_OPEN_POSITION_OVERLAP")
            prev_exit = size
        else:
            if not isinstance(intent.exit_decision_bar, int) or isinstance(intent.exit_decision_bar, bool):
                raise GateError("REJECTED_DECISION_TIME")
            leave = intent.exit_decision_bar + 1
            if leave <= enter or leave >= size:
                raise GateError("REJECTED_OVERLAP_OR_LOOKAHEAD")
            ends[leave] = order_idx
            prev_exit = leave
        starts[enter] = (order_idx, notional)
    cash = number(protocol.starting_cash, positive=True)
    highwater = cash
    deepest = D(0)
    quantity = D(0)
    entry_cost = D(0)
    closed = 0
    gross_returns = []
    entry_price = None
    for i, bar in enumerate(bars):
        opening = number(bar.opening, positive=True)
        closing = number(bar.closing, positive=True)
        if i in ends:
            if quantity <= 0:
                raise GateError("REJECTED_EXIT_WITHOUT_POSITION")
            cash += quantity * opening * (1 - adverse) * (1 - fee)
            gross_returns.append(opening / entry_price - 1)
            quantity = D(0)
            entry_price = None
            entry_cost = D(0)
            closed += 1
        if i in starts:
            if quantity != 0:
                raise GateError("REJECTED_OVERLAPPING_POSITION")
            _, entry_cost = starts[i]
            if entry_cost > cash:
                raise GateError("REJECTED_INSUFFICIENT_CASH")
            quantity = entry_cost / (opening * (1 + adverse) * (1 + fee))
            cash -= entry_cost
            entry_price = opening
        equity_liquidated = cash + (
            quantity * closing * (1 - adverse) * (1 - fee) if quantity else D(0)
        )
        if equity_liquidated > highwater:
            highwater = equity_liquidated
        dd = (highwater - equity_liquidated) / highwater * 100
        if dd > deepest:
            deepest = dd
    original = number(protocol.starting_cash, positive=True)
    result = {
        "schema": "GenesisSyntheticMathReceipt/1",
        "evidence_class": "LOCAL_SYNTHETIC_RECOMPUTED_UNVERIFIED_CUSTODY",
        "mode": "SYNTHETIC",
        "factor": factor,
        "scored_bars": size,
        "starting_equity": str(original),
        "ending_liquidation_equity": str(equity_liquidated),
        "net_return_pct": str((equity_liquidated / original - 1) * 100),
        "completed_round_trips": closed,
        "open_positions_at_end": int(quantity > 0),
        "mean_completed_gross_move_pct": (
            str(sum(gross_returns, D(0)) / len(gross_returns) * 100)
            if gross_returns else None
        ),
        "max_drawdown_pct": str(deepest),
        "target_met": equity_liquidated >= original * (1 + number(protocol.target_return_pct) / 100),
        "live_order_authorized": False,
        "learning_proven": False,
    }
    return result

def prefix_invariance(signal_fn, bars, cutoffs):
    """Diagnostic only; actual strategy execution must pass prefixes, not full bars."""
    full = tuple(signal_fn(tuple(bars)))
    if len(full) != len(bars):
        raise GateError("REJECTED_SIGNAL_LENGTH")
    for cutoff in cutoffs:
        if not 0 < cutoff < len(bars):
            raise GateError("REJECTED_INVALID_CUTOFF")
        prefix = tuple(signal_fn(tuple(bars[:cutoff])))
        if len(prefix) != cutoff or prefix != full[:cutoff]:
            raise GateError("REJECTED_LOOKAHEAD_LEAK")
    return True

def one_sided_binomial_lower(successes, total, alpha=D("0.05")):
    """Exact Clopper-Pearson lower confidence bound; IID is an ASSUMPTION."""
    if (not isinstance(successes, int) or not isinstance(total, int)
            or isinstance(successes, bool) or isinstance(total, bool)
            or total <= 0 or not 0 <= successes <= total):
        raise GateError("REJECTED_INVALID_SAMPLE")
    if successes == 0:
        return D(0)
    lo, hi = D(0), D(1)
    for _ in range(120):
        mid = (lo + hi) / 2
        tail = sum((D(comb(total, j)) * mid ** j * (1-mid) ** (total-j)
                    for j in range(successes, total+1)), D(0))
        if tail < alpha:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2

def grade_worlds(worlds, protocol=Protocol()):
    """Compute world outcomes from raw fixtures, not reported performance numbers.

    A unique world hash is necessary, not sufficient, for statistically independent
    worlds; a private evaluator must still seal seeds/labels and sign receipts.
    """
    if len(worlds) != protocol.target_worlds:
        raise GateError("REJECTED_MISSING_OR_EXTRA_HOLDOUT_WORLDS")
    names, hashes = set(), set()
    successes = 0
    receipts = []
    generator_version = None
    for world in worlds:
        world_id = world["world_id"]
        if not isinstance(world_id, str) or not world_id or world_id in names:
            raise GateError("REJECTED_DUPLICATE_WORLD")
        names.add(world_id)
        if world["generator_version"] != generator_version and generator_version is not None:
            raise GateError("REJECTED_GENERATOR_VERSION_MISMATCH")
        generator_version = world["generator_version"]
        bars = world["bars"]
        payload = [[b.utc_ms, b.opening, b.closing] for b in bars]
        digest = sha256(json.dumps(payload, separators=(",", ":")).encode()).hexdigest()
        if digest in hashes:
            raise GateError("REJECTED_DUPLICATE_WORLD_CONTENT")
        hashes.add(digest)
        score = evaluate_world(bars, world["intents"], protocol)
        receipts.append({"world_id": world_id, "fixture_sha256": digest, **score})
        successes += int(score["target_met"])
    lower = one_sided_binomial_lower(successes, protocol.target_worlds)
    stable_bound = lower > D(protocol.min_success_worlds) / D(protocol.target_worlds)
    return {
        "schema": "GenesisSyntheticWorldSetDiagnostic/1",
        "worlds": len(worlds),
        "successful_worlds": successes,
        "empirical_10_of_15_met": successes >= protocol.min_success_worlds,
        "one_sided_95pct_lower_bound": str(lower),
        "statistical_stability_gate_met_if_iid": stable_bound,
        "iid_proven": False,
        "holdout_sealed": False,
        "independent_evaluator_signed": False,
        "can_promote": False,
        "real_market_return": "NOT_MEASURED",
        "world_results": receipts,
    }
