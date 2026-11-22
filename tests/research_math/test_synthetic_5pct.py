"""Adversarial first-pass tests for independent synthetic capital math."""
from dataclasses import replace
from decimal import Decimal
import unittest

from research_math.synthetic_5pct import (
    Bar, GateError, Intent, Protocol, evaluate_world, grade_worlds,
    gross_break_even, one_sided_binomial_lower, prefix_invariance,
    required_price_move,
)

BASE_MS = 1800000000000

def flat_bars(level="100", shift=0):
    return tuple(Bar(BASE_MS + 300000 * i, level,
                     str(Decimal(level) + (Decimal(shift) if i == 863 else 0)))
                 for i in range(864))

def many_trades(gross="0.75", count=144):
    bars = list(flat_bars())
    trades = []
    for k in range(count):
        start = k * 4
        end_fill = start + 3
        bars[end_fill] = replace(
            bars[end_fill], opening=str(Decimal("100") + Decimal(gross))
        )
        trades.append(Intent(start, start+2, "100"))
    return tuple(bars), tuple(trades)

class CostAndFeasibility(unittest.TestCase):
    def test_exact_cost_bound(self):
        p = Protocol()
        self.assertAlmostEqual(float(gross_break_even(p, 1)), 0.004008012016, places=9)
        self.assertAlmostEqual(float(gross_break_even(p, 2)), 0.008032096256, places=9)
        self.assertAlmostEqual(float(gross_break_even(p, 5)), 0.020201510062, places=9)

    def test_144_trade_target_edge_uses_whole_portfolio(self):
        edge = required_price_move(Protocol(), 144) * 100
        self.assertTrue(Decimal("0.749") < edge < Decimal("0.750"))

    def test_price_target_achieved_if_full_budget_144_times(self):
        bars, trades = many_trades("0.75")
        result = evaluate_world(bars, trades)
        self.assertEqual(result["completed_round_trips"], 144)
        self.assertEqual(result["open_positions_at_end"], 0)
        self.assertTrue(result["target_met"])
        self.assertLess(Decimal("5"), Decimal(result["net_return_pct"]))
        self.assertFalse(result["live_order_authorized"])
        self.assertFalse(result["learning_proven"])

    def test_unprofitable_at_smaller_edge(self):
        bars, trades = many_trades("0.70")
        self.assertFalse(evaluate_world(bars, trades)["target_met"])

    def test_cost_5x_destroys_unstressed_fictional_edge(self):
        bars, trades = many_trades("0.75")
        score1 = evaluate_world(bars, trades, factor=1)
        score2 = evaluate_world(bars, trades, factor=2)
        score5 = evaluate_world(bars, trades, factor=5)
        self.assertGreater(Decimal(score1["net_return_pct"]), Decimal(score2["net_return_pct"]))
        self.assertGreater(Decimal(score2["net_return_pct"]), Decimal(score5["net_return_pct"]))
        self.assertLess(Decimal(score5["net_return_pct"]), 0)

    def test_portfolio_return_not_deployed_position_return(self):
        b = list(flat_bars())
        b[3] = replace(b[3], opening="110")
        r = evaluate_world(tuple(b), [Intent(0, 2, "100")])
        self.assertTrue(0 < Decimal(r["net_return_pct"]) < 1)
        self.assertEqual(r["completed_round_trips"], 1)

    def test_no_trade_is_cash_zero_not_5pct(self):
        r = evaluate_world(flat_bars(), [])
        self.assertEqual(r["net_return_pct"], "0")
        self.assertEqual(r["completed_round_trips"], 0)
        self.assertFalse(r["target_met"])

    def test_open_is_liquidated_but_not_completed(self):
        r = evaluate_world(flat_bars(shift=20), [Intent(0, None, "100")])
        self.assertEqual(r["completed_round_trips"], 0)
        self.assertEqual(r["open_positions_at_end"], 1)
        self.assertTrue(1 < Decimal(r["net_return_pct"]) < 2)

class FailClosed(unittest.TestCase):
    def test_gap(self):
        b = list(flat_bars())
        b[100] = replace(b[100], utc_ms=b[100].utc_ms + 300000)
        with self.assertRaisesRegex(GateError, "TIME_GAP"):
            evaluate_world(b, [])

    def test_missing_bar(self):
        with self.assertRaisesRegex(GateError, "INCOMPLETE_864"):
            evaluate_world(flat_bars()[:-1], [])

    def test_nan_price(self):
        b = list(flat_bars())
        b[90] = replace(b[90], closing="NaN")
        with self.assertRaisesRegex(GateError, "NON_FINITE"):
            evaluate_world(b, [])

    def test_inflated_notional(self):
        with self.assertRaisesRegex(GateError, "POSITION_LIMIT"):
            evaluate_world(flat_bars(), [Intent(0, 2, "1000")])

    def test_overlapping_intents(self):
        with self.assertRaisesRegex(GateError, "OVERLAP"):
            evaluate_world(flat_bars(), [Intent(0, 2, "100"), Intent(2, 4, "100")])

    def test_exit_on_entry_bar(self):
        with self.assertRaisesRegex(GateError, "OVERLAP"):
            evaluate_world(flat_bars(), [Intent(0, 0, "100")])

    def test_unknown_rights(self):
        with self.assertRaisesRegex(GateError, "RIGHTS"):
            evaluate_world(flat_bars(), [], source_rights="UNVERIFIED_RESEARCH")

    def test_unknown_multiplier(self):
        with self.assertRaisesRegex(GateError, "COST"):
            evaluate_world(flat_bars(), [], factor=3)

    def test_future_feature_leak(self):
        bars = list(flat_bars())
        bars[1] = replace(bars[1], opening="101")
        def leaky(seq):
            return [int(i+1 < len(seq) and seq[i+1].opening == "101")
                    for i in range(len(seq))]
        with self.assertRaisesRegex(GateError, "LOOKAHEAD"):
            prefix_invariance(leaky, bars, (1, 10, 100))
        self.assertTrue(prefix_invariance(lambda x: [0]*len(x), bars, (1, 10, 100)))

    def test_invalid_trade_count(self):
        with self.assertRaisesRegex(GateError, "TRADE_COUNT"):
            required_price_move(Protocol(), 0)

class StatisticalEvidence(unittest.TestCase):
    def test_10_of_15_is_not_stable_with_95pct_lower_bound(self):
        p = one_sided_binomial_lower(10, 15)
        self.assertTrue(Decimal(".4225") < p < Decimal(".4226"))
        self.assertLess(p, Decimal(2)/3)

    def test_13_of_15_still_does_not_prove_2thirds(self):
        self.assertLess(one_sided_binomial_lower(13, 15), Decimal(2)/3)
        self.assertGreater(one_sided_binomial_lower(14, 15), Decimal(2)/3)

    def test_world_set_no_trade_remains_unverified(self):
        worlds = []
        for i in range(15):
            worlds.append({"world_id": "independent-claim-"+str(i),
                           "generator_version": "fake-v1",
                           "bars": flat_bars(shift=i), "intents": []})
        r = grade_worlds(worlds)
        self.assertEqual(r["successful_worlds"], 0)
        self.assertFalse(r["empirical_10_of_15_met"])
        self.assertFalse(r["holdout_sealed"])
        self.assertFalse(r["can_promote"])
        self.assertEqual(r["real_market_return"], "NOT_MEASURED")

    def test_missing_and_repeated_world_reject(self):
        worlds = [{"world_id": str(i), "generator_version": "a",
                   "bars": flat_bars(shift=i), "intents": []} for i in range(15)]
        with self.assertRaisesRegex(GateError, "MISSING"):
            grade_worlds(worlds[:-1])
        worlds[1]["bars"] = worlds[0]["bars"]
        with self.assertRaisesRegex(GateError, "DUPLICATE_WORLD_CONTENT"):
            grade_worlds(worlds)

if __name__ == "__main__":
    unittest.main()
