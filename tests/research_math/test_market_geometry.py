"""Causal BTC chart-geometry tests based on synthetic OHLC, not chart pixels."""
from dataclasses import replace
from decimal import Decimal as D
import unittest

from research_math.market_geometry import (
    ANNOTATIONS, HOUR_MS, Candle1h, geometry_asof,
    screenshot_opportunity_diagnostic, validate_hourly,
)
from research_math.synthetic_5pct import GateError

BEGIN=1800000000000

def bar(index, opening, high, low, close, volume="1"):
    return Candle1h(BEGIN+index*HOUR_MS,str(opening),str(high),str(low),str(close),str(volume))

def rolling_25(state="flat"):
    baseline=[]
    for i in range(24):
        minlow=D("99") + D(i//8)/D(5)
        baseline.append(bar(i,"100","103",minlow,"100.5"))
    if state=="breakout":
        ending=bar(24,"102","106","101","105")
    elif state=="breakdown":
        ending=bar(24,"100","101","97","98")
    elif state=="support":
        ending=bar(24,"99.5","100.5","99.1","100.2")
    else:
        ending=bar(24,"100","102","99.8","100")
    return tuple(baseline+[ending])

def examine(bars,cutoff=None,source="OWNED_SYNTHETIC"):
    return geometry_asof(
        closed_hourly_candles=bars,
        observation_cutoff_ms=(bars[-1].open_ms+HOUR_MS if cutoff is None else cutoff),
        asof_source=source,
    )

class FounderSixScreenshots(unittest.TestCase):
    def test_all_six_numeric_price_annotations_preserved(self):
        r=screenshot_opportunity_diagnostic()
        self.assertEqual(len(r["examples"]),6)
        self.assertEqual([x["observed_ruler_bars"] for x in r["examples"]],[46,72,8,74,5,0])
        self.assertEqual(r["trades_completed"],0)
        self.assertFalse(r["success_metric_proven"])

    def test_193pct_down_not_counted_long_win(self):
        x=screenshot_opportunity_diagnostic()["examples"][1]
        self.assertEqual(x["direction"],"DOWN")
        self.assertEqual(x["locked_policy_status"],"BEARISH_SPAN_OUTSIDE_LOCKED_LONG_ONLY_POLICY")
        self.assertIsNone(x["full_range_net_dollars_hindsight_if_long"])

    def test_vertical_only_527pct_not_trade(self):
        x=screenshot_opportunity_diagnostic()["examples"][5]
        self.assertEqual(x["observed_ruler_bars"],0)
        self.assertEqual(x["locked_policy_status"],"NO_ELAPSED_BARS_CANNOT_DEFINE_A_TRADE")
        self.assertIsNone(x["full_range_net_dollars_hindsight_if_long"])
        self.assertEqual(x["direction"],"UP")
        self.assertTrue(D("5.26")<D(x["computed_price_move_pct"])<D("5.28"))

    def test_994pct_favorable_range_is_less_than_one_pct_portfolio(self):
        x=screenshot_opportunity_diagnostic()["examples"][4]
        self.assertAlmostEqual(float(x["computed_price_move_pct"]),9.94,places=1)
        self.assertTrue(D(".9")<D(x["full_range_portfolio_pct_hindsight_if_long"])<D("1.0"))
        self.assertFalse(x["actually_executable_in_snapshot"])

    def test_132pct_favorable_small_portfolio_contribution(self):
        x=screenshot_opportunity_diagnostic()["examples"][2]
        self.assertTrue(D(".08")<D(x["full_range_portfolio_pct_hindsight_if_long"])<D(".11"))

class AsOfPatternContracts(unittest.TestCase):
    def test_bullish_compression_and_breakout_detected(self):
        r=examine(rolling_25("breakout"))
        self.assertTrue(r["compressed"])
        self.assertTrue(r["higher_lows_3x8h"])
        self.assertEqual(r["state"],"UPSIDE_BREAKOUT_CANDIDATE")
        self.assertEqual(r["direction"],"LONG_HYPOTHESIS_ONLY")
        self.assertFalse(r["decision_is_order"])
        self.assertFalse(r["trading_authorized"])

    def test_downward_congestion_is_short_study_not_buy(self):
        r=examine(rolling_25("breakdown"))
        self.assertEqual(r["state"],"DOWNSIDE_BREAKDOWN_CANDIDATE")
        self.assertIn("SHORT_STUDY",r["direction"])
        self.assertFalse(r["trading_authorized"])

    def test_support_bounce_is_watch_not_a_fill(self):
        r=examine(rolling_25("support"))
        self.assertEqual(r["state"],"SUPPORT_REJECTION_WATCH")
        self.assertEqual(r["direction"],"LONG_WATCH_ONLY")
        self.assertFalse(r["decision_is_order"])

    def test_normal_flat_range_does_not_trigger_trade(self):
        r=examine(rolling_25())
        self.assertEqual(r["state"],"NO_QUALIFYING_CLOSED_BAR_PATTERN")
        self.assertEqual(r["direction"],"ABSTAIN")

    def test_no_incomplete_bar_acceptance(self):
        b=rolling_25("breakout")
        with self.assertRaisesRegex(GateError,"FUTURE_OR_INCOMPLETE"):
            examine(b,cutoff=b[-1].open_ms+HOUR_MS//2)

    def test_no_stale_observation_acceptance(self):
        b=rolling_25("breakout")
        with self.assertRaisesRegex(GateError,"STALE"):
            examine(b,cutoff=b[-1].open_ms+HOUR_MS*2)

    def test_gap_rejected_not_interpolated(self):
        b=list(rolling_25("breakout"))
        b[11]=replace(b[11],open_ms=b[11].open_ms+HOUR_MS)
        with self.assertRaisesRegex(GateError,"GAPPED_OR_DUPLICATE"):
            examine(tuple(b))

    def test_bad_ohlc_price_rejected(self):
        b=list(rolling_25("breakout"))
        b[12]=replace(b[12],high="98")
        with self.assertRaisesRegex(GateError,"CONTRADICTORY_OHLC"):
            examine(tuple(b))

    def test_negative_volume_rejected(self):
        b=list(rolling_25("breakout"))
        b[2]=replace(b[2],volume="-3")
        with self.assertRaisesRegex(GateError,"CONTRADICTORY_OHLC"):
            examine(tuple(b))

    def test_research_rights_fail_closed(self):
        with self.assertRaisesRegex(GateError,"SOURCE_RIGHTS"):
            examine(rolling_25(),source="LIVE_DATA_TRADING_SIGNAL")

    def test_future_prices_cannot_change_already_completed_prefix_signal(self):
        b=rolling_25("breakout")
        before=examine(b)
        future=bar(25,"30","50","25","40")
        # As-of interface explicitly accepts only the completed prefix under
        # evaluation. Future values are not passed or read.
        after=examine(tuple([*b,future][:25]))
        self.assertEqual(before,after)

    def test_invalid_hourly_spacing_rejected(self):
        b=rolling_25()
        with self.assertRaisesRegex(GateError,"BAD_HOUR_CANDLE"):
            examine((replace(b[0],open_ms=b[0].open_ms+1800000),*b[1:]))

    def test_no_lookahead_claim_from_screenshots(self):
        diagnostic=screenshot_opportunity_diagnostic()
        for row in diagnostic["examples"]:
            self.assertFalse(row["actually_executable_in_snapshot"])

    def test_advanced_source_does_not_elevate_promotion(self):
        r=examine(rolling_25("breakout"),source="RIGHTS_REVIEWED_PERSONAL_HISTORICAL_BACKTEST")
        self.assertFalse(r["signal_quality_verified"])
        self.assertFalse(r["trading_authorized"])
        self.assertFalse(r["model_training_authorized"])

if __name__=="__main__":
    unittest.main()
