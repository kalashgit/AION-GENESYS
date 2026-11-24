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
        self.assertEqual(len(result["registry"]), 85)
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

    def test_heikin_ashi_continuation_is_directional_and_never_backdated(self):
        for direction in (1, -1):
            bars = [dict(start_ts=i * 60, open=100 + 2 * i * direction, high=101 + 2 * i * direction,
                         low=99 + 2 * i * direction, close=100 + (2 * i + 1) * direction, volume=None)
                    for i in range(8)]

            def marks(window):
                result = analyze(dict(interval=60, bars=window))
                return [(p["time"], p["value"]) for p in result["patterns"] if p["key"] == "HEIKIN_ASHI_CONTINUATION"]
            self.assertEqual(marks(bars[:3]), [])
            self.assertEqual(marks(bars[:4]), [(180, direction)])
            self.assertEqual(marks(bars), [(180, direction)])
            self.assertEqual(marks([*bars[:2], *bars[3:5]]), [])

    def test_volume_climax_requires_real_quantity_and_excludes_the_candidate_from_its_baseline(self):
        bars = [dict(start_ts=i * 60, open=110 - i / 10, high=112 - i / 10,
                     low=108 - i / 10, close=109 - i / 10, volume=10)
                for i in range(22)]
        bars[-1].update(open=100, high=102.25, low=95, close=102, volume=20)
        def mark():
            return next((p for p in analyze(dict(interval=60, bars=bars))["patterns"]
                         if p["key"] == "VOLUME_CLIMAX_REVERSAL"), None)
        self.assertEqual(mark()["context"]["priorVolumeRatio"], 2.0)
        bars[-1]["volume"] = 19.99
        self.assertIsNone(mark())
        bars[-1]["volume"] = 100
        bars[-2]["volume"] = None
        self.assertIsNone(mark())

    def test_ema_confluence_requires_daily_interval_rising_average_and_price_intersection(self):
        bars = [dict(start_ts=i * 86_400, open=100 + .2 * i, high=101 + .2 * i,
                     low=99 + .2 * i, close=100.5 + .2 * i, volume=None)
                for i in range(55)]
        bars[-2].update(open=110, close=108, high=111, low=107)
        bars[-1].update(open=104, close=113, high=114, low=103)
        result = analyze(dict(interval=86_400, bars=bars))
        marks = [p for p in result["patterns"] if p["key"] == "DAILY_EMA_CONFLUENCE"]
        self.assertEqual([(p["time"], p["context"]["emaPeriods"]) for p in marks], [(bars[-1]["start_ts"], [50])])
        minutes = [dict(bar, start_ts=idx * 60) for idx, bar in enumerate(bars)]
        self.assertFalse(any(p["key"] == "DAILY_EMA_CONFLUENCE" for p in analyze(dict(interval=60, bars=minutes))["patterns"]))
        bars[-1].update(open=107, low=106.9)
        self.assertFalse(any(p["key"] == "DAILY_EMA_CONFLUENCE" for p in analyze(dict(interval=86_400, bars=bars))["patterns"]))
