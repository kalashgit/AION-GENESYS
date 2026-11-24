"""Dual-speed bounded research router, seven screenshots and safety tests."""
from dataclasses import replace
from decimal import Decimal as D
import unittest

from research_math.dual_speed_router import (
    ETORO_STANDARD_UNPRICED, SYNTHETIC_PROTOCOL, MarketState, DeepPlan, VenueCosts,
    decide_speed, founder_ruler_examples, per_position_roundtrip_net_pct
)
from research_math.synthetic_5pct import GateError

BASE=1800000000000

def state(**kw):
    params=dict(frame_ms=60000,last_completed_end_ms=BASE,
                decision_time_ms=BASE+30,
                source_authorized_for_purpose=True,
                signal_class="LONG_BREAKOUT",
                predicted_gross_move_bps="100",
                forecast_confidence="0.92",novelty="0.05",
                risk_or_regime_shift=False)
    params.update(kw)
    return MarketState(**params)

def plan(**kw):
    params=dict(policy_version="SYNTHETIC_V1",
                valid_from_ms=BASE-1000,expires_at_ms=BASE+1000000,
                reviewed_for_development=True)
    params.update(kw)
    return DeepPlan(**params)

class FeeMathematics(unittest.TestCase):
    def test_synthetic_1x_exact_40bps_break_even_approximately(self):
        x=per_position_roundtrip_net_pct("40.08012016",SYNTHETIC_PROTOCOL)
        self.assertAlmostEqual(float(x["net_position_edge_bps"]),0,places=5)
        self.assertTrue(x["costs_fully_priced"])

    def test_025pct_gross_is_negative_at_synthetic_costs(self):
        x=per_position_roundtrip_net_pct("25",SYNTHETIC_PROTOCOL)
        self.assertLess(D(x["net_position_edge_bps"]),0)

    def test_etoro_061pct_cannot_cover_fee_even_without_spread(self):
        x=per_position_roundtrip_net_pct("61",ETORO_STANDARD_UNPRICED)
        self.assertLess(D(x["full_roundtrip_net_position_pct"]),0)
        self.assertFalse(x["costs_fully_priced"])
        self.assertEqual(x["type"],"FEE_ONLY_OPTIMISTIC_UPPER_BOUND")

    def test_etoro_109pct_cannot_cover_buy_sell_fees(self):
        x=per_position_roundtrip_net_pct("109",ETORO_STANDARD_UNPRICED)
        self.assertLess(D(x["net_position_edge_bps"]),0)

    def test_etoro_493pct_has_only_optimistic_possible_profit(self):
        x=per_position_roundtrip_net_pct("493",ETORO_STANDARD_UNPRICED)
        self.assertGreater(D(x["net_position_edge_bps"]),0)
        self.assertFalse(x["costs_fully_priced"])

    def test_reject_negative_slippage(self):
        c=VenueCosts("BAD","10","10","10","-1")
        with self.assertRaisesRegex(GateError,"NEGATIVE_COST"):
            per_position_roundtrip_net_pct("100",c)

    def test_reject_nan_and_out_of_range_price(self):
        with self.assertRaisesRegex(GateError,"NON_FINITE"):
            per_position_roundtrip_net_pct("NaN",SYNTHETIC_PROTOCOL)
        with self.assertRaisesRegex(GateError,"INVALID_PRICE"):
            per_position_roundtrip_net_pct("-11000",SYNTHETIC_PROTOCOL)

class DecisionRouter(unittest.TestCase):
    def test_small_forecast_is_abstain_and_no_order(self):
        r=decide_speed(state(predicted_gross_move_bps="25"),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["lane"],"ABSTAIN")
        self.assertFalse(r["order_authorized"])

    def test_normal_asof_high_confidence_enters_fast_research_lane(self):
        r=decide_speed(state(),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["lane"],"FAST_RESEARCH_CANDIDATE")
        self.assertEqual(r["broker_call_count"],0)
        self.assertEqual(r["model_call_count"],0)
        self.assertFalse(r["live_execution"])

    def test_unknown_etoro_spread_routes_deep_never_fast(self):
        r=decide_speed(state(predicted_gross_move_bps="493"),plan(),ETORO_STANDARD_UNPRICED)
        self.assertEqual(r["lane"],"SLOW_RESEARCH")
        self.assertEqual(r["reason"],"EXECUTION_SPREAD_OR_SLIPPAGE_UNPRICED")

    def test_fee_dominated_etoro_move_abstains_without_slow_waste(self):
        r=decide_speed(state(predicted_gross_move_bps="61"),plan(),ETORO_STANDARD_UNPRICED)
        self.assertEqual(r["lane"],"ABSTAIN")
        self.assertEqual(r["reason"],"EXPECTED_EDGE_BELOW_REGISTERED_FULL_COST_MARGIN")

    def test_novel_market_escalates_to_slow_research(self):
        r=decide_speed(state(novelty="0.9"),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["lane"],"SLOW_RESEARCH")

    def test_uncertain_forecast_escalates_to_slow_research(self):
        r=decide_speed(state(forecast_confidence="0.5"),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["lane"],"SLOW_RESEARCH")

    def test_regime_shift_escalates_to_slow_research(self):
        r=decide_speed(state(risk_or_regime_shift=True),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["lane"],"SLOW_RESEARCH")

    def test_market_asof_future_candle_rejected(self):
        r=decide_speed(state(decision_time_ms=BASE-1),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"FUTURE_OR_UNFINISHED_BAR")

    def test_market_asof_stale_rejected(self):
        r=decide_speed(state(decision_time_ms=BASE+60001),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"STALE_MARKET_OBSERVATION")

    def test_permission_denied_precedes_probability(self):
        r=decide_speed(state(source_authorized_for_purpose=False),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"SOURCE_RIGHTS_UNKNOWN_OR_DENIED")

    def test_expired_or_unreviewed_deep_plan_rejected(self):
        for p in (plan(expires_at_ms=BASE+2),plan(reviewed_for_development=False),
                  plan(allow_live_orders=True),plan(one_position_long_only=False)):
            r=decide_speed(state(),p,SYNTHETIC_PROTOCOL)
            self.assertEqual(r["reason"],"PLAN_EXPIRED_UNREVIEWED_OR_UNSAFE")

    def test_short_signal_rejected_while_long_only_locked(self):
        r=decide_speed(state(signal_class="SHORT_BREAKDOWN"),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"SIGNAL_UNREGISTERED_OR_SHORT_FORBIDDEN")

    def test_size_cap_enforced(self):
        for k in ("100.0000001","500","1000"):
            r=decide_speed(state(entry_notional=k),plan(),SYNTHETIC_PROTOCOL)
            self.assertEqual(r["reason"],"FOUNDER_CAPITAL_OR_NOTIONAL_VIOLATION")
        r=decide_speed(state(account_initial="1100"),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"FOUNDER_CAPITAL_OR_NOTIONAL_VIOLATION")

    def test_no_fabricated_speed_or_model_performance(self):
        r=decide_speed(state(),plan(),SYNTHETIC_PROTOCOL)
        self.assertNotIn("observed_latency_ms",r)
        self.assertNotIn("actual_profitability",r)
        self.assertFalse(r["weights_updated"])
        self.assertFalse(r["memory_updated"])
        self.assertFalse(r["order_authorized"])

    def test_hourly_and_five_minute_intervals_allowed(self):
        for frame in (300000,3600000):
            r=decide_speed(state(frame_ms=frame),plan(),SYNTHETIC_PROTOCOL)
            self.assertEqual(r["lane"],"FAST_RESEARCH_CANDIDATE")

    def test_invalid_timeframe_rejected(self):
        r=decide_speed(state(frame_ms=15000),plan(),SYNTHETIC_PROTOCOL)
        self.assertEqual(r["reason"],"UNREGISTERED_TIMEFRAME")

class ScreenshotStudy(unittest.TestCase):
    def test_seven_screenshots_with_exact_relative_timeframes(self):
        r=founder_ruler_examples()
        self.assertEqual(len(r["examples"]),7)
        self.assertEqual([x["frame_ms"] for x in r["examples"]],
                         [3600000,60000,60000,60000,60000,300000,300000])
        self.assertEqual(r["trades_executed"],0)

    def test_screenshot_zero_fee_profitability_never_claimed(self):
        r=founder_ruler_examples()
        for x in r["examples"]:
            self.assertTrue(x["hindsight_range_not_executable_fill"])
            self.assertTrue(x["etoro_market_spread_unpriced"])
            self.assertTrue(x["independence_not_established_overlaps_possible"])
        self.assertEqual(r["actual_strategy_returns"],"NOT_MEASURED")

    def test_one_minute_025_and_061_under_etoro_fee_floor(self):
        r=founder_ruler_examples()
        for i in (2,3):
            self.assertLess(D(r["examples"][i]["etoro_1pct_each_side_fee_only_upper_position_net_pct"]),0)

    def test_five_minute_493pct_still_less_than_full_portfolio_493pct(self):
        r=founder_ruler_examples()
        self.assertTrue(0<D(r["examples"][5]["synthetic_10_5_10_full_range_portfolio_pct"])<D("0.493"))

if __name__=="__main__":
    unittest.main()
