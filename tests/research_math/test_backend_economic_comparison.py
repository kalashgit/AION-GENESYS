"""Paired-world adversarial economic checks, owned synthetic only."""
from decimal import Decimal as D
import importlib.util
import unittest

HAS_TALIPP = importlib.util.find_spec('talipp') is not None

from research_math.backend_economic_comparison import (
    REGIMES,SEEDS,PROTOCOL,WORLD_MINUTES,
    generate_minute_world,make_inputs,propose_intents,execute_one,
    compare_world,closed_trade_metrics,ENDPOINT_SHA,run_development_campaign,
)
from research_math.synthetic_5pct import GateError,Intent,evaluate_world


class SyntheticEconomicIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.minute_bars=generate_minute_world("trend_up",11)

    def test_exact_72h_and_original_position_rules(self):
        self.assertEqual(len(self.minute_bars),4320)
        self.assertEqual(PROTOCOL.starting_cash,"1000")
        self.assertEqual(PROTOCOL.max_new_notional,"100")
        self.assertEqual(PROTOCOL.scored_bars,864)
        self.assertEqual(PROTOCOL.interval_ms,300000)

    def test_reproducible_world_and_distinct_seeds(self):
        self.assertEqual(self.minute_bars,generate_minute_world("trend_up",11))
        self.assertNotEqual(self.minute_bars,generate_minute_world("trend_up",29))

    def test_unregistered_generator_seed_rejected(self):
        with self.assertRaisesRegex(GateError,"UNREGISTERED_DEVELOPMENT_WORLD"):
            generate_minute_world("founder_chosen_profitable_market",11)
        with self.assertRaisesRegex(GateError,"UNREGISTERED_DEVELOPMENT_WORLD"):
            generate_minute_world("trend_up",13)

    def test_864_complete_5m_features_only(self):
        bars,snapshots=make_inputs(self.minute_bars,"stdlib")
        self.assertEqual(len(bars),864)
        self.assertEqual(len(snapshots),864)
        self.assertEqual(bars[0].opening,self.minute_bars[0].opening)
        self.assertEqual(bars[0].closing,self.minute_bars[4].close)
        self.assertEqual(bars[-1].closing,self.minute_bars[-1].close)
        self.assertEqual(snapshots[0]["last_completed_end_ms"],bars[1].utc_ms)
        self.assertEqual(snapshots[-1]["last_completed_end_ms"],bars[-1].utc_ms+300000)

    def test_features_cannot_be_built_from_truncated_world(self):
        with self.assertRaisesRegex(GateError,"INCOMPLETE_72H_WORLD"):
            make_inputs(self.minute_bars[:-1],"stdlib")

    def test_fixed_next_bar_trade_and_expiry(self):
        bars,snapshots=make_inputs(self.minute_bars,"stdlib")
        intents,signals=propose_intents(snapshots,"breakout_only")
        self.assertEqual(len(intents),len(signals))
        for order,s in zip(intents,signals):
            self.assertEqual(order.entry_decision_bar,s["entry_decision_bar"])
            self.assertEqual(s["earliest_fill_utc_ms"],bars[order.entry_decision_bar+1].utc_ms)
            self.assertEqual(order.exit_decision_bar-order.entry_decision_bar,6)
            self.assertLess(order.exit_decision_bar+1,864)
        self.assertTrue(all(a.exit_decision_bar+1<b.entry_decision_bar+1 for a,b in zip(intents,intents[1:])))

    def test_invalid_strategy_name_rejected(self):
        _,snapshots=make_inputs(self.minute_bars,"stdlib")
        with self.assertRaisesRegex(GateError,"UNREGISTERED_STRATEGY"):
            propose_intents(snapshots,"hindsight_high_to_low_oracle")

    def test_closed_pnl_reconciles_direct_independent_ledger(self):
        bars,snapshots=make_inputs(self.minute_bars,"stdlib")
        intents,_=propose_intents(snapshots,"breakout_only")
        report=evaluate_world(bars,intents,PROTOCOL)
        components=closed_trade_metrics(bars,intents,1)
        self.assertEqual(report["completed_round_trips"],components["completed_round_trips"])
        self.assertLess(abs(D(report["ending_liquidation_equity"])-1000-D(components["sum_closed_net_pnl"])),D("1e-18"))

    def test_no_trade_empty_equity_and_pf_unknown(self):
        bars,_=make_inputs(self.minute_bars,"stdlib")
        receipt=evaluate_world(bars,[],PROTOCOL)
        t=closed_trade_metrics(bars,[],1)
        self.assertEqual(receipt["net_return_pct"],"0")
        self.assertIsNone(t["expectancy_dollars"])
        self.assertIsNone(t["profit_factor"])

    def test_all_realized_returns_source_replayed_no_model_or_broker(self):
        r=execute_one(self.minute_bars,"stdlib","breakout_only",1)
        self.assertFalse(r["score"]["learning_proven"])
        self.assertFalse(r["score"]["live_order_authorized"])
        self.assertEqual(r["model_call_count"],0)
        self.assertEqual(r["live_broker_calls"],0)
        self.assertEqual(r["protocol_sha256"],ENDPOINT_SHA)
        self.assertIsNone(r["sharpe"])

    def test_same_backend_same_market_extra_cost_cannot_improve_fixed_trade_pnl(self):
        lower=execute_one(self.minute_bars,"stdlib","breakout_only",1)
        higher=execute_one(self.minute_bars,"stdlib","breakout_only",2)
        self.assertEqual(lower["signal_times"],higher["signal_times"])
        self.assertGreaterEqual(D(lower["score"]["net_return_pct"]),D(higher["score"]["net_return_pct"]))

    @unittest.skipUnless(HAS_TALIPP, 'Pinned optional talipp installed only in dedicated CI')
    def test_talipp_and_native_produce_identical_paired_decisions_and_returns(self):
        r=compare_world("mean_revert",29,factors=(1,))
        self.assertEqual(len(r["cases"]),4)
        self.assertFalse(r["holdout_used"])
        native=next(x for x in r["cases"] if x["backend"]=="stdlib" and x["strategy"]=="breakout_only")
        talipp=next(x for x in r["cases"] if x["backend"]=="talipp" and x["strategy"]=="breakout_only")
        self.assertEqual(native["signal_times"],talipp["signal_times"])
        self.assertEqual(native["score"]["net_return_pct"],talipp["score"]["net_return_pct"])
        self.assertEqual(native["score"]["max_drawdown_pct"],talipp["score"]["max_drawdown_pct"])

    @unittest.skipUnless(HAS_TALIPP, 'Paired case calls both backends; requires pinned talipp')
    def test_exact_capped_passive_and_cash_baselines(self):
        r=compare_world("mean_revert",29,factors=(1,))
        b=r["baselines"]["1"]
        self.assertEqual(b["cash"]["net_return_pct"],"0")
        self.assertEqual(b["capped_passive"]["completed_round_trips"],1)
        self.assertEqual(b["capped_passive"]["open_positions_at_end"],0)
        self.assertFalse(b["capped_passive"]["learning_proven"])

    def test_regime_set_is_not_unseen_holdout(self):
        self.assertEqual(len(REGIMES)*len(SEEDS),15)
        self.assertEqual(len(set(REGIMES)),5)
        self.assertEqual(len(set(SEEDS)),3)


if __name__=="__main__":
    unittest.main()
