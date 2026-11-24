from importlib.util import find_spec
import unittest

if find_spec("talib") and find_spec("talipp"):
    from scripts.terminal_market_analysis import analyze
else:
    analyze = None


@unittest.skipUnless(analyze, "Terminal analysis packages are optional")
class TerminalAnalysisTest(unittest.TestCase):
    def test_closed_run_and_gaps_preserve_warmup_and_volume_absence(self):
        bars = [
            dict(start_ts=i * 60, open=100 + i, high=102 + i,
                 low=99 + i, close=101 + i, volume=None)
            for i in range(61)
        ]
        bars[-1].update(open=159, high=160.5, low=158.7, close=160)
        result = analyze(dict(interval=60, bars=bars))
        self.assertEqual(len(result["registry"]), 67)
        self.assertFalse(result["volumeAvailable"])
        self.assertNotIn("OBV", result["indicators"])
        self.assertIn("RSI", result["indicators"])
        self.assertTrue(any(p["key"] == "INSIDE_BAR" for p in result["patterns"]))
        latest = result["incremental"][-1]["SMA5"]
        self.assertAlmostEqual(latest, sum(bar["close"] for bar in bars[-5:]) / 5)
        result = analyze(dict(interval=60, bars=[*bars[:-2], bars[-1]]))
        self.assertEqual(result["candlesUsed"], 1)
        self.assertIsNone(result["incremental"][-1]["EMA5"])
        self.assertNotIn("RSI", result["indicators"])
