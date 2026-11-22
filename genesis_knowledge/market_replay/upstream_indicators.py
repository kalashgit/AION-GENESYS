"""Source-locked synthetic 1m->5m/1h feature pilot using optional MIT talipp.

Only completed, contiguous, aligned OWNED_SYNTHETIC minute bars. This is a
research feature adapter, not an exchange feed, neural forecast or trading
engine. Talipp is an OPTIONAL pinned upstream dependency and never receives
keys, orders, restricted data or evaluation holdout labels.

Upstream: nardew/talipp @ f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5 (2.7.0)
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
import json

from research_math.synthetic_5pct import GateError, number
from research_math.dual_speed_router import MarketState, decide_speed

D = Decimal
MINUTE_MS = 60_000
FRAMES = (MINUTE_MS, 5 * MINUTE_MS, 60 * MINUTE_MS)
UPSTREAM = "nardew/talipp@f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5"
BACKENDS = ("stdlib", "talipp")


@dataclass(frozen=True)
class ClosedMinute:
    open_ms: int
    opening: str
    high: str
    low: str
    close: str
    volume: str
    observed_ms: int
    source_id: str = "OWNED_SYNTHETIC"
    instrument: str = "SYNTHETIC_BTCUSDT"


class IncrementalIndicators:
    """5-period SMA + EMA. talipp is opt-in and only used for feature math."""

    def __init__(self, backend):
        if backend not in BACKENDS:
            raise GateError("REJECTED_INDICATOR_BACKEND")
        self.backend = backend
        self._recent = deque(maxlen=5)
        self._prev_ema = None
        if backend == "talipp":
            try:
                from talipp.indicators import SMA, EMA
            except ImportError as exc:
                raise GateError("BLOCKED_PINNED_TALIPP_NOT_INSTALLED") from exc
            self._sma, self._ema = SMA(5), EMA(5)

    def push(self, close):
        price = float(close)
        if self.backend == "talipp":
            self._sma.add(price)
            self._ema.add(price)
            sma = self._sma[-1]
            ema = self._ema[-1]
        else:
            self._recent.append(price)
            if len(self._recent) < 5:
                return {"SMA5": None, "EMA5": None}
            sma = sum(self._recent) / 5.0
            self._prev_ema = sma if self._prev_ema is None else (
                price * (2.0 / 6.0) + self._prev_ema * (4.0 / 6.0)
            )
            ema = self._prev_ema
        return {
            "SMA5": str(sma) if sma is not None else None,
            "EMA5": str(ema) if ema is not None else None,
        }


class ClosedMinuteFeatureStream:
    """Append a source-verified 1m bar. Emit exactly completed frame features.

    Starts only at a UTC hour boundary, ensuring no hidden partial 1h bucket.
    The bar observation may occur later than candle close, but never earlier.
    Gaps and revisions are rejected; retry requires a new explicit stream.
    """

    def __init__(self, *, backend="stdlib"):
        self.backend = backend
        self.indicators = {frame: IncrementalIndicators(backend) for frame in FRAMES}
        self.pending = {5: [], 60: []}
        self.prior_highs = {frame: deque(maxlen=20) for frame in FRAMES}
        self.prior_lows = {frame: deque(maxlen=20) for frame in FRAMES}
        self.last_open_ms = None
        self.count = 0

    def append(self, candle: ClosedMinute):
        if type(candle) is not ClosedMinute:
            raise GateError("REJECTED_CANDLE_TYPE")
        if type(candle.open_ms) is not int or candle.open_ms % MINUTE_MS:
            raise GateError("REJECTED_UNALIGNED_1M")
        if type(candle.observed_ms) is not int or candle.observed_ms < candle.open_ms + MINUTE_MS:
            raise GateError("REJECTED_PREMATURE_OBSERVATION")
        if candle.source_id != "OWNED_SYNTHETIC" or candle.instrument != "SYNTHETIC_BTCUSDT":
            raise GateError("REJECTED_SOURCE_ID_OR_INSTRUMENT")
        if self.last_open_ms is None and candle.open_ms % (60 * MINUTE_MS):
            raise GateError("REJECTED_INCOMPLETE_INITIAL_HOUR")
        if self.last_open_ms is not None and candle.open_ms != self.last_open_ms + MINUTE_MS:
            raise GateError("REJECTED_CANDLE_GAP_DUPLICATE_OR_REORDER")
        op = number(candle.opening, positive=True)
        hi = number(candle.high, positive=True)
        lo = number(candle.low, positive=True)
        cl = number(candle.close, positive=True)
        vol = number(candle.volume)
        if vol < 0 or hi < max(op, cl) or lo > min(op, cl) or lo > hi:
            raise GateError("REJECTED_CONTRADICTORY_OHLCV")
        # Critical: mutate only after every validation has passed.
        self.last_open_ms = candle.open_ms
        self.count += 1
        row = {
            "opening": str(op), "high": str(hi), "low": str(lo),
            "close": str(cl), "volume": str(vol), "open_ms": candle.open_ms,
            "observed_ms": candle.observed_ms,
        }
        row["source_hash"] = sha256(json.dumps(row, sort_keys=True).encode()).hexdigest()
        results = [self._emit(row, MINUTE_MS)]
        for size in (5, 60):
            bucket = self.pending[size]
            bucket.append(row)
            if len(bucket) == size:
                aggregate = self._aggregate(bucket)
                results.append(self._emit(aggregate, size * MINUTE_MS))
                bucket.clear()
        return results

    @staticmethod
    def _aggregate(bucket):
        if not bucket:
            raise GateError("REJECTED_EMPTY_BUCKET")
        summary = {
            "open_ms": bucket[0]["open_ms"],
            "opening": bucket[0]["opening"],
            "high": str(max(D(row["high"]) for row in bucket)),
            "low": str(min(D(row["low"]) for row in bucket)),
            "close": bucket[-1]["close"],
            "volume": str(sum((D(row["volume"]) for row in bucket), D(0))),
            "observed_ms": bucket[-1]["observed_ms"],
            "source_hash": sha256(
                "".join(row["source_hash"] for row in bucket).encode()
            ).hexdigest(),
        }
        return summary

    def _emit(self, row, frame):
        end = row["open_ms"] + frame
        if end % frame:
            raise GateError("REJECTED_PARTIAL_AGGREGATE")
        close = D(row["close"])
        highs, lows = self.prior_highs[frame], self.prior_lows[frame]
        prior_hi = max(highs) if len(highs) == 20 else None
        prior_lo = min(lows) if len(lows) == 20 else None
        valid_breakout = (prior_hi is not None
                          and close > prior_hi * D("1.001")
                          and close > D(row["opening"]))
        indicators = self.indicators[frame].push(close)
        highs.append(D(row["high"]))
        lows.append(D(row["low"]))
        result = {
            "schema": "GenesisAsOfFeatureSnapshot/1",
            "frame_ms": frame,
            "start_ms": row["open_ms"],
            "last_completed_end_ms": end,
            "received_ms": row["observed_ms"],
            "source_id": "OWNED_SYNTHETIC",
            "instrument": "SYNTHETIC_BTCUSDT",
            "source_hash": row["source_hash"],
            "backend": self.backend,
            "close": str(close),
            "volume": row["volume"],
            "prior_20_bar_high": str(prior_hi) if prior_hi is not None else None,
            "prior_20_bar_low": str(prior_lo) if prior_lo is not None else None,
            "signal_class": "LONG_BREAKOUT" if valid_breakout else "UNCLASSIFIED",
            "mode": "RESEARCH_ONLY",
            "can_execute": False,
            "model_inference_performed": False,
        }
        result.update(indicators)
        return result


def route_snapshot_for_research(snapshot, plan, venue, *,
                                forecast_gross_move_bps=None,
                                forecast_confidence=None,
                                forecast_novelty=None):
    """Bridge actual source-validated features into the already staged router.

    Missing causal forecast remains ABSTAIN; never infer a win probability from
    EMA-SMA crossover or a hindsight price ruler.
    """
    if snapshot.get("schema") != "GenesisAsOfFeatureSnapshot/1":
        raise GateError("REJECTED_FEATURE_SCHEMA")
    if snapshot.get("mode") != "RESEARCH_ONLY" or snapshot.get("source_id") != "OWNED_SYNTHETIC":
        raise GateError("REJECTED_FEATURE_AUTHORITY")
    if snapshot.get("signal_class") != "LONG_BREAKOUT":
        return {"lane": "ABSTAIN", "reason": "NO_REGISTERED_BREAKOUT",
                "order_authorized": False, "model_inference_performed": False}
    if any(v is None for v in (forecast_gross_move_bps, forecast_confidence, forecast_novelty)):
        return {"lane": "ABSTAIN", "reason": "NO_CALIBRATED_CAUSAL_FORECAST",
                "order_authorized": False, "model_inference_performed": False}
    state = MarketState(
        frame_ms=snapshot["frame_ms"],
        last_completed_end_ms=snapshot["last_completed_end_ms"],
        decision_time_ms=snapshot["received_ms"],
        source_authorized_for_purpose=True,
        signal_class=snapshot["signal_class"],
        predicted_gross_move_bps=forecast_gross_move_bps,
        forecast_confidence=forecast_confidence,
        novelty=forecast_novelty,
        risk_or_regime_shift=False,
    )
    result = decide_speed(state, plan, venue)
    result["source_hash"] = snapshot["source_hash"]
    result["model_inference_performed"] = False
    result["forecast_is_external_unverified_test_input"] = True
    return result
