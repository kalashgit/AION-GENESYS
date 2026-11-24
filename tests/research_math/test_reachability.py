"""Predeclared synthetic DEVELOPMENT reachability tests; no profitable-model claim."""
from dataclasses import replace
from decimal import Decimal
import unittest

from research_math.reachability import (
    WORLD_REGIMES, WORLD_SEEDS, owned_dev_world, causal_momentum_intents,
    clairvoyant_capital_upper_bound, study_development_worlds,
)
from research_math.synthetic_5pct import Bar, GateError, evaluate_world

class DevelopmentWorldTests(unittest.TestCase):
    def test_fifteen_world_registration(self):
        self.assertEqual(len(WORLD_REGIMES)*len(WORLD_SEEDS), 15)

    def test_seed_reproduction(self):
        a = owned_dev_world(102, "null_low")
        b = owned_dev_world(102, "null_low")
        self.assertEqual(a, b)
        self.assertEqual(len(a), 864)
        self.assertEqual(a[0].opening, "100.00000000")

    def test_missing_or_unregistered_world_rejected(self):
        with self.assertRaisesRegex(GateError, "UNREGISTERED_DEV_WORLD"):
            owned_dev_world(99, "up_trend")

    def test_next_open_causal_intents_have_no_overlap(self):
        for regime in WORLD_REGIMES:
            bars = owned_dev_world(102, regime)
            intents = causal_momentum_intents(bars)
            result = evaluate_world(bars, intents)
            self.assertTrue(int(result["completed_round_trips"]) >= 0)
            self.assertTrue(0 <= int(result["open_positions_at_end"]) <= 1)
            self.assertFalse(result["learning_proven"])

    def test_flat_market_clairvoyant_cannot_get_free_edge(self):
        bars = [Bar(1800000000000 + i*300000, "100", "100") for i in range(864)]
        result = clairvoyant_capital_upper_bound(bars)
        self.assertEqual(result["maximum_profits_dollars"], "0")
        self.assertFalse(result["target_reachable_for_clairvoyant"])
        self.assertFalse(result["is_tradable_strategy"])

    def test_clairvoyant_is_stronger_than_causal_on_same_price_path(self):
        for regime in WORLD_REGIMES:
            bars = owned_dev_world(211, regime)
            orders = causal_momentum_intents(bars)
            causal = evaluate_world(bars, orders)
            oracle = clairvoyant_capital_upper_bound(bars)
            self.assertGreaterEqual(
                Decimal(oracle["maximum_portfolio_return_pct"]),
                Decimal(causal["net_return_pct"]) - Decimal("1e-18")
            )

    def test_future_oracle_positive_only_on_profitable_intervals(self):
        bars = [Bar(1800000000000 + i*300000, "100", "100") for i in range(864)]
        bars[3] = replace(bars[3], opening="160")
        result = clairvoyant_capital_upper_bound(bars)
        self.assertGreater(Decimal(result["maximum_profits_dollars"]), 50)
        self.assertTrue(result["target_reachable_for_clairvoyant"])

    def test_report_never_claims_genesis_inference_or_sealed_holdout(self):
        result = study_development_worlds()
        self.assertEqual(result["n"], 15)
        self.assertEqual(result["status"], "DEVELOPMENT_EXPLORATORY_NOT_SEALED")
        self.assertFalse(result["iid_holdout_assumption_valid"])
        self.assertFalse(result["actual_genesis_model_called"])
        self.assertFalse(result["research_promotion_allowed"])
        self.assertEqual(result["real_returns"], "NOT_MEASURED")
        self.assertEqual(len(set(x["fixture_sha256"] for x in result["world_results"])), 15)
        self.assertTrue(0 <= result["causal_momentum_wins"] <= 15)
        self.assertTrue(0 <= result["oracle_feasible_worlds"] <= 15)

if __name__ == "__main__":
    unittest.main()
