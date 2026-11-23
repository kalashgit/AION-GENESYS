"""FEAT02 bounded native Wilder RSI/ATR and prior-window Donchian features.

Optional talipp uses the reviewed FEAT01 pin. It retains upstream history;
native keeps bounded state and remains default. No market data or order IO.
"""
from collections import deque
from math import isfinite

from .upstream_indicators import ClosedMinuteFeatureStream, ClosedMinute, FRAMES
from research_math.synthetic_5pct import GateError, number


class IndicatorFamily:
    def __init__(self, backend="stdlib"):
        if backend not in ("stdlib", "talipp"):
            raise GateError("REJECTED_INDICATOR_BACKEND")
        self.backend = backend
        self.closes = deque(maxlen=15)
        self.trs = deque(maxlen=14)
        self.highs, self.lows = deque(maxlen=20), deque(maxlen=20)
        self.gain = self.loss = self.atr = self.previous = None
        self.count = 0
        self.previous_channel = None
        self.previous_breakout_level = None
        if backend == "talipp":
            try:
                from talipp.indicators import RSI, ATR, DonchianChannels
                from talipp.ohlcv import OHLCV
            except ImportError as exc:
                raise GateError("BLOCKED_PINNED_TALIPP_NOT_INSTALLED") from exc
            self.rsi_lib, self.atr_lib, self.dc_lib = RSI(14), ATR(14), DonchianChannels(20)
            self.ohlcv = OHLCV

    def push(self, row):
        hi, lo, close = (float(row[k]) for k in ("high", "low", "close"))
        self.count += 1
        if self.backend == "talipp":
            candle = self.ohlcv(open=float(row["opening"]), high=hi, low=lo,
                                close=close, volume=float(row["volume"]))
            # Upstream includes the current bar. Read PREVIOUS output first.
            channel = self.previous_channel
            self.rsi_lib.add(close)
            self.atr_lib.add(candle)
            self.dc_lib.add(candle)
            rsi, atr = self.rsi_lib[-1], self.atr_lib[-1]
            dc = self.dc_lib[-1]
            self.previous_channel = None if dc is None else (dc.ub, dc.lb)
        else:
            channel = (max(self.highs), min(self.lows)) if len(self.highs) == 20 else None
            tr = hi - lo if self.previous is None else max(hi-lo, abs(hi-self.previous), abs(lo-self.previous))
            self.trs.append(tr)
            if self.count == 14:
                self.atr = sum(self.trs) / 14
            elif self.count > 14:
                self.atr = (self.atr * 13 + tr) / 14
            self.closes.append(close)
            if self.count == 15:
                changes = [b-a for a,b in zip(self.closes, list(self.closes)[1:])]
                self.gain = sum(max(x, 0) for x in changes) / 14
                self.loss = sum(max(-x, 0) for x in changes) / 14
            elif self.count > 15:
                change = close - self.previous
                self.gain = (self.gain*13 + max(change, 0)) / 14
                self.loss = (self.loss*13 + max(-change, 0)) / 14
            # Pinned talipp convention: flat/zero-loss RSI = 100 (not 50).
            rsi = None if self.gain is None else (100.0 if self.loss == 0 else 100 - 100/(1+self.gain/self.loss))
            atr = self.atr
            self.highs.append(hi)
            self.lows.append(lo)
        prior_hi, prior_lo = channel if channel else (None, None)
        width = None if channel is None else prior_hi-prior_lo
        result = {"RSI14": rsi, "ATR14": atr, "donchian_prior_high": prior_hi,
                  "donchian_prior_low": prior_lo,
                  "atr_fraction": None if atr is None else atr/close,
                  "compression_atr": None if width is None or not atr else width/atr,
                  "breakout": bool(channel and close > prior_hi),
                  "retest": bool(self.previous_breakout_level is not None and
                                 lo <= self.previous_breakout_level < close)}
        self.previous_breakout_level = prior_hi if channel and close > prior_hi else None
        self.previous = close
        return result


class FamilyFeatureStream(ClosedMinuteFeatureStream):
    """Strict complete as-of multi-frame stream, preserving PR84 schema/logic.

    Provenance hashes identify owned synthetic content, not provider signatures.
    All numeric conversions and arrival chronology checked before mutation.
    """
    def __init__(self, *, backend="stdlib"):
        super().__init__(backend=backend)
        self.families = {frame: IndicatorFamily(backend) for frame in FRAMES}
        self.last_observed_ms = None
        self.latest = {}

    def append(self, candle):
        if type(candle) is not ClosedMinute:
            raise GateError("REJECTED_CANDLE_TYPE")
        for key in ("opening", "high", "low", "close", "volume"):
            val = number(getattr(candle, key), positive=key != "volume")
            # Bound the research float domain so rolling sums/differences cannot
            # overflow and subnormal Decimal values cannot silently become zero.
            if not isfinite(float(val)) or abs(val) > number("1e100") or (key != "volume" and val < number("1e-100")):
                raise GateError("REJECTED_FLOAT_BOUNDARY")
        if (self.last_observed_ms is not None and type(candle.observed_ms) is int
                and candle.observed_ms < self.last_observed_ms):
            raise GateError("REJECTED_ARRIVAL_TIME_REORDER")
        emitted = super().append(candle)
        self.last_observed_ms = candle.observed_ms
        self.latest.update({x["frame_ms"]: x for x in emitted})
        return emitted

    def _emit(self, row, frame):
        result = super()._emit(row, frame)
        result.update(self.families[frame].push(row))
        result.update({k: row[k] for k in ("opening", "high", "low")})
        result["family_version"] = "FEAT02/1"
        return result

    def as_of(self, decision_ms):
        # Never return a completed but not yet received higher frame.
        return {frame: dict(row) for frame,row in self.latest.items()
                if row["received_ms"] <= decision_ms and row["last_completed_end_ms"] <= decision_ms}
