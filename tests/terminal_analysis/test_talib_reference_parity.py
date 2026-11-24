"""C1 / T01: independent reference check of TA-Lib 0.6.8 SMA, EMA, RSI and ATR.

The reference implementations below are written from the textbook definitions
(SMA seed, Wilder smoothing) and share no code with TA-Lib. Predeclared before
comparison: warmup = first valid index (SMA/EMA n-1, RSI/ATR n), tolerance
|a - b| <= 1e-8 * max(1, |b|) on every valid output, NaN everywhere before warmup.
"""
from importlib.util import find_spec
import math
import random
import unittest

TOLERANCE = 1e-8

if find_spec("talib"):
    import numpy as np
    import talib
else:
    talib = None


def sma(values, n):
    return [None] * (n - 1) + [sum(values[i - n + 1:i + 1]) / n for i in range(n - 1, len(values))]


def ema(values, n):
    out = [None] * (n - 1)
    k = 2 / (n + 1)
    current = sum(values[:n]) / n
    out.append(current)
    for value in values[n:]:
        current = value * k + current * (1 - k)
        out.append(current)
    return out


def rsi(values, n):
    changes = [values[i] - values[i - 1] for i in range(1, len(values))]
    gains = [max(change, 0.0) for change in changes]
    losses = [max(-change, 0.0) for change in changes]
    avg_gain, avg_loss = sum(gains[:n]) / n, sum(losses[:n]) / n
    out = [None] * n
    def value(g, l):
        return 100.0 if l == 0 and g > 0 else 0.0 if g == 0 and l == 0 else 100 - 100 / (1 + g / l)
    out.append(value(avg_gain, avg_loss))
    for g, l in zip(gains[n:], losses[n:]):
        avg_gain = (avg_gain * (n - 1) + g) / n
        avg_loss = (avg_loss * (n - 1) + l) / n
        out.append(value(avg_gain, avg_loss))
    return out


def atr(high, low, close, n):
    ranges = [max(high[i] - low[i], abs(high[i] - close[i - 1]), abs(low[i] - close[i - 1])) for i in range(1, len(close))]
    current = sum(ranges[:n]) / n
    out = [None] * n + [current]
    for value in ranges[n:]:
        current = (current * (n - 1) + value) / n
        out.append(current)
    return out


def bars(count, seed):
    rng = random.Random(seed)
    close, rows = 100.0, []
    for _ in range(count):
        open_ = close
        close = max(0.01, open_ * math.exp(rng.gauss(0, 0.004)))
        high = max(open_, close) * (1 + abs(rng.gauss(0, 0.002)))
        low = min(open_, close) * (1 - abs(rng.gauss(0, 0.002)))
        rows.append((open_, high, low, close))
    return rows


@unittest.skipUnless(talib, "TA-Lib is optional")
class TaLibReferenceParityTest(unittest.TestCase):
    def compare(self, name, expected, actual, warmup):
        self.assertEqual(len(expected), len(actual))
        for index, (want, got) in enumerate(zip(expected, actual)):
            if index < warmup:
                self.assertTrue(math.isnan(got), f"{name}[{index}] must be NaN during warmup")
                self.assertIsNone(want)
            else:
                self.assertLessEqual(abs(got - want), TOLERANCE * max(1.0, abs(want)), f"{name}[{index}] {got} vs {want}")

    def test_pinned_version(self):
        self.assertEqual(talib.__version__, "0.6.8")

    def test_reference_parity_across_seeds_and_periods(self):
        for seed in (3, 17, 42):
            rows = bars(2_000, seed)
            high = [row[1] for row in rows]; low = [row[2] for row in rows]; close = [row[3] for row in rows]
            arrays = {name: np.array(values, dtype=float) for name, values in (("high", high), ("low", low), ("close", close))}
            for n in (5, 14, 50):
                self.compare(f"SMA{n}", sma(close, n), list(talib.SMA(arrays["close"], timeperiod=n)), n - 1)
                self.compare(f"EMA{n}", ema(close, n), list(talib.EMA(arrays["close"], timeperiod=n)), n - 1)
                self.compare(f"RSI{n}", rsi(close, n), list(talib.RSI(arrays["close"], timeperiod=n)), n)
                self.compare(f"ATR{n}", atr(high, low, close, n), list(talib.ATR(arrays["high"], arrays["low"], arrays["close"], timeperiod=n)), n)

    def test_flat_series_edge_cases(self):
        close = [100.0] * 40
        arr = np.array(close)
        self.compare("RSI14-flat", rsi(close, 14), list(talib.RSI(arr, timeperiod=14)), 14)
        self.compare("ATR14-flat", atr(close, close, close, 14), list(talib.ATR(arr, arr, arr, timeperiod=14)), 14)


if __name__ == "__main__":
    unittest.main()
