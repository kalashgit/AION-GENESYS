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
        self.assertEqual(len(result["registry"]), 82)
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

    def test_guide_pin_and_volume_threshold_use_closed_geometry_and_genuine_volume(self):
        bars = [
            dict(start_ts=i * 60, open=110 - i / 10, high=112 - i / 10,
                 low=108 - i / 10, close=109 - i / 10, volume=10)
            for i in range(22)
        ]
        bars[-1].update(open=100, high=102.25, low=95, close=102, volume=20)
        result = analyze(dict(interval=60, bars=bars))
        final = {item["key"]: item for item in result["patterns"] if item["time"] == bars[-1]["start_ts"]}
        self.assertIn("GUIDE_HAMMER_PIN", final)
        self.assertIn("GUIDE_VOLUME_CONFIRMATION", final)
        self.assertEqual(final["GUIDE_HAMMER_PIN"]["context"]["precedingTrend"], "DOWN")
        self.assertGreater(final["GUIDE_HAMMER_PIN"]["context"]["atrNormalized"]["lowerWick"], 0)
        self.assertFalse(next(item["eligible"] for item in result["registry"] if item["key"] == "CDLTASUKIGAP"))
        bars[-1]["volume"] = None
        result = analyze(dict(interval=60, bars=bars))
        self.assertFalse(any(item["key"] == "GUIDE_VOLUME_CONFIRMATION" for item in result["patterns"]))

    def test_transformed_rules_and_three_bar_failure_use_the_same_registry(self):
        bars = [dict(start_ts=i * 60, open=100, high=104, low=98, close=102, volume=10) for i in range(30)]
        bars[-1].update(open=99, low=99, close=111, high=112)
        result = analyze(dict(interval=60, bars=bars))
        current = {item["key"] for item in result["patterns"] if item["time"] == bars[-1]["start_ts"]}
        self.assertIn("OPENING_MARUBOZU", current)
        registry = {item["key"]: item for item in result["registry"]}
        self.assertEqual(registry["MATCHING_HIGH"]["baseRule"], "CDLMATCHINGLOW")
        self.assertEqual(registry["LADDER_TOP"]["transform"], "reflect")
        self.assertFalse(registry["BEARISH_MAT_HOLD"]["eligible"])
        bars[-3].update(high=110, low=90)
        bars[-2].update(open=99, high=105, low=95, close=101)
        bars[-1].update(open=99, high=104, low=89, close=101)
        result = analyze(dict(interval=60, bars=bars))
        self.assertTrue(any(item["key"] == "FAKEY" and item["value"] == 1 and
                            item["time"] == bars[-1]["start_ts"] for item in result["patterns"]))
