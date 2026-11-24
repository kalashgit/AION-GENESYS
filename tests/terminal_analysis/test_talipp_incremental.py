"""T02: talipp incremental state, correction rebuild parity and agreement with TA-Lib."""
from importlib.util import find_spec
import math
import random
import unittest

AVAILABLE = find_spec("talipp") and find_spec("talib")
if AVAILABLE:
    import numpy as np
    import talib
    from talipp.indicators import EMA, RSI, SMA


def closes(count, seed):
    rng, value, out = random.Random(seed), 100.0, []
    for _ in range(count):
        value *= math.exp(rng.gauss(0, 0.004))
        out.append(value)
    return out


def fresh(values):
    return {"SMA5": list(SMA(5, input_values=values)), "EMA5": list(EMA(5, input_values=values)), "RSI14": list(RSI(14, input_values=values))}


def close_enough(a, b):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= 1e-9 * max(1.0, abs(b))


@unittest.skipUnless(AVAILABLE, "talipp and TA-Lib are optional")
class TalippIncrementalTest(unittest.TestCase):
    def setUp(self):
        self.values = closes(600, 11)
        self.live = {"SMA5": SMA(5), "EMA5": EMA(5), "RSI14": RSI(14)}
        for value in self.values:
            for indicator in self.live.values():
                indicator.add(value)

    def assert_matches(self, values):
        expected = fresh(values)
        for name, indicator in self.live.items():
            got = list(indicator)
            self.assertEqual(len(got), len(expected[name]), name)
            self.assertTrue(all(close_enough(a, b) for a, b in zip(got, expected[name])), name)

    def test_incremental_equals_fresh_computation(self):
        self.assert_matches(self.values)

    def test_revising_the_developing_bar_updates_in_place(self):
        revised = self.values[:-1] + [self.values[-1] * 1.01]
        for indicator in self.live.values():
            indicator.update(revised[-1])
        self.assert_matches(revised)

    def test_late_correction_rebuilds_only_the_affected_suffix(self):
        depth = 7
        revised = list(self.values)
        revised[-depth] *= 0.995
        for indicator in self.live.values():
            for _ in range(depth):
                indicator.remove()
            for value in revised[-depth:]:
                indicator.add(value)
        self.assert_matches(revised)

    def test_agreement_with_talib_after_warmup(self):
        array = np.array(self.values)
        references = {"SMA5": talib.SMA(array, 5), "EMA5": talib.EMA(array, 5), "RSI14": talib.RSI(array, 14)}
        for name, indicator in self.live.items():
            for got, want in zip(list(indicator), references[name]):
                if got is None:
                    self.assertTrue(math.isnan(want), name)
                else:
                    self.assertLessEqual(abs(got - want), 1e-8 * max(1.0, abs(want)), name)

    def test_bounded_state_keeps_recent_outputs(self):
        bounded = EMA(5)
        for value in self.values:
            bounded.add(value)
            if len(bounded.input_values) > 50:
                bounded.purge_oldest(1)
        self.assertLessEqual(len(bounded.input_values), 50)
        self.assertTrue(close_enough(bounded[-1], list(EMA(5, input_values=self.values))[-1]))


if __name__ == "__main__":
    unittest.main()
