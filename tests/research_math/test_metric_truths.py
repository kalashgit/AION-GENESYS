"""Notion-equation regression checks; these are SYNTHETIC fixtures, not Genesis results."""
from decimal import Decimal as D
import unittest

from research_math.metric_truths import compute_metric_truths, proposed_correction
from research_math.synthetic_5pct import GateError

def example(**overrides):
    kw={
      "starting_equity":"1000", "ending_equity":"1050",
      "equity_path":["1000","990","1040","1050"],
      "closed_trade_pnls":["80","-30"],
      "open_positions_at_end":0,
      "fills":[
        {"side":"BUY","quantity":"1","fill_price":"101","reference_price":"100"},
        {"side":"SELL","quantity":"1","fill_price":"110","reference_price":"111"}
      ],
      "elapsed_days":"3",
    }
    kw.update(overrides)
    return compute_metric_truths(**kw)

class CanonicalNotionEquations(unittest.TestCase):
    def test_return_and_target(self):
        r=example()
        self.assertEqual(r["result"]["R_pct"],"5.00")
        self.assertEqual(r["result"]["net_pnl"],"50")
        self.assertEqual(r["truths"]["T01_equity_target"]["value"],"YES")

    def test_win_loss_factor_and_expectancy(self):
        r=example()["result"]
        self.assertEqual(r["N_trades_completed_round_trips"],2)
        self.assertAlmostEqual(float(r["Profit_Factor"]),80/30,places=12)
        self.assertEqual(r["Expectancy_quote_per_closed_trade"],"25")
        self.assertEqual(r["p_win"],"0.5")
        self.assertEqual(r["p_loss"],"0.5")
        self.assertEqual(r["avg_win_quote"],"80")
        self.assertEqual(r["avg_loss_quote"],"30")

    def test_drawdown_peak_to_trough(self):
        r=example()["result"]
        self.assertEqual(D(r["MDD_pct"]),D("1"))
        self.assertEqual(r["peak_value_at_max_drawdown"],"1000")
        self.assertEqual(r["trough_value_at_max_drawdown"],"990")

    def test_slippage_is_side_signed_not_pure_cost(self):
        r=example()["result"]
        self.assertEqual(r["signed_adverse_fill_reference_quote"],"2")
        self.assertGreater(D(r["signed_adverse_fill_reference_bps_weighted"]),0)
        self.assertEqual(r["total_fill_notional"],"211")
        self.assertAlmostEqual(float(r["Turnover_ratio"]),float(D(211)/D(1025)),places=12)

    def test_ratios_missing_with_only_three_days(self):
        r=example()["result"]
        self.assertIsNone(r["Sharpe"])
        self.assertIsNone(r["Sortino"])
        self.assertIsNone(r["Calmar"])
        self.assertIsNotNone(r["CAGR_pct_descriptive"])

    def test_profit_factor_2_is_not_five_percent(self):
        r=example(ending_equity="1010",equity_path=["1000","1010"],
                  closed_trade_pnls=["20","-10"])
        self.assertEqual(r["result"]["Profit_Factor"],"2")
        self.assertEqual(r["truths"]["T01_equity_target"]["value"],"NO")

    def test_no_trade_unmeasured_factor_and_expectancy(self):
        r=example(ending_equity="1000",equity_path=["1000","1000"],
                  closed_trade_pnls=[],fills=[])
        self.assertEqual(r["result"]["R_pct"],"0")
        self.assertIsNone(r["result"]["Profit_Factor"])
        self.assertIsNone(r["result"]["Expectancy_quote_per_closed_trade"])
        self.assertEqual(r["truths"]["T03_expectancy_positive"]["value"],"UNKNOWN")
        self.assertEqual(r["truths"]["T04_profit_factor_above_one"]["value"],"UNKNOWN")

    def test_no_losses_factor_undefined_not_infinity(self):
        r=example(ending_equity="1020",equity_path=["1000","1020"],
                  closed_trade_pnls=["10","10"])
        self.assertIsNone(r["result"]["Profit_Factor"])

    def test_no_win_factor_zero_with_losses(self):
        r=example(ending_equity="990",equity_path=["1000","990"],
                  closed_trade_pnls=["-5","-5"])
        self.assertEqual(r["result"]["Profit_Factor"],"0")

    def test_open_position_makes_closed_pnl_reconciliation_unknown(self):
        r=example(open_positions_at_end=1)
        self.assertEqual(r["truths"]["T02_closed_pnl_reconciles"]["value"],"UNKNOWN")

    def test_ledger_wrong_pnl_marked_no_not_massaged(self):
        r=example(closed_trade_pnls=["80","-50"])
        self.assertEqual(r["truths"]["T02_closed_pnl_reconciles"]["value"],"NO")

    def test_risk_and_cost_thresholds_conditional(self):
        r=example(max_drawdown_limit_pct="0.5",
                  max_execution_deviation_bps="5",
                  max_turnover="0.1")
        self.assertEqual(r["truths"]["T05_drawdown_within_budget"]["value"],"NO")
        self.assertEqual(r["truths"]["T06_execution_deviation_within_budget"]["value"],"NO")
        self.assertEqual(r["truths"]["T07_turnover_within_budget"]["value"],"NO")
        q=example()
        self.assertEqual(q["truths"]["T05_drawdown_within_budget"]["value"],"UNKNOWN")

    def test_favorable_price_improvement_negative_adverse(self):
        r=example(fills=[{"side":"SELL","quantity":"2","fill_price":"101","reference_price":"100"}])
        self.assertEqual(D(r["result"]["signed_adverse_fill_reference_quote"]),D("-2"))

    def test_daily_sharpe_sortino_can_be_measured_when_sufficient(self):
        vals=[D("1000")]
        for i in range(30):
            vals.append(vals[-1]*(D("1.01") if i%2==0 else D("0.995")))
        rows=[str(x) for x in vals]
        net=vals[-1]-vals[0]
        r=example(ending_equity=rows[-1],equity_path=rows,
                  daily_equity=rows,elapsed_days="30",
                  closed_trade_pnls=[str(net)])
        out=r["result"]
        self.assertGreater(D(out["Sharpe"]),0)
        self.assertGreater(D(out["Sortino"]),0)
        self.assertGreater(D(out["Calmar"]),0)
        self.assertEqual(r["truths"]["T08_sharpe_positive"]["value"],"YES")

    def test_constant_positive_returns_sigma_or_downside_undefined(self):
        vals=[D("1000")]
        for _ in range(30):
            vals.append(vals[-1]*D("1.01"))
        rows=[str(x) for x in vals]
        r=example(ending_equity=rows[-1],equity_path=rows,
                  daily_equity=rows,elapsed_days="30",
                  closed_trade_pnls=[str(vals[-1]-vals[0])])
        # There are no downside observations; Sortino must never be infinity.
        self.assertIsNone(r["result"]["Sortino"])

    def test_equity_endpoints_mismatch_rejected(self):
        with self.assertRaisesRegex(GateError,"ENDPOINT_MISMATCH"):
            example(equity_path=["1000","1049"])

    def test_nan_rejected(self):
        with self.assertRaisesRegex(GateError,"NON_FINITE"):
            example(ending_equity="NaN")

    def test_fill_fields_rejected(self):
        with self.assertRaisesRegex(GateError,"FILL_FIELDS"):
            example(fills=[{"side":"BUY","quantity":"1","fill_price":"101"}])

    def test_negative_risk_budget_rejected(self):
        with self.assertRaisesRegex(GateError,"NEGATIVE_BUDGET"):
            example(max_drawdown_limit_pct="-1")

    def test_missing_daily_data_not_fake_sharpe(self):
        r=example(daily_equity=["1000","1050"])
        self.assertIsNone(r["result"]["Sharpe"])

    def test_unmeasured_learning_and_lookahead_not_yes(self):
        r=example()
        for x in ("T10_no_future_leak","T11_independent_outcomes","T12_genuine_model_learning"):
            self.assertEqual(r["truths"][x]["value"],"UNKNOWN")
        self.assertFalse(r["can_train_or_promote"])

class CorrectiveFeedback(unittest.TestCase):
    def base(self,**overrides):
        kw={"truth_id":"T03_expectancy_positive","predicted":"YES",
            "actual":"NO","partition":"train","feature_cutoff_ms":1000,
            "decision_ms":2000,"outcome_observed_ms":3000,
            "model_sha":"model-test-v1","evidence_hash":"owned-fixture-sha"}
        kw.update(overrides)
        return proposed_correction(**kw)

    def test_error_is_proposal_only(self):
        r=self.base()
        self.assertEqual(r["outcome"],"MISCLASSIFIED")
        self.assertEqual(r["next_action"],"REVIEW_ONE_CAUSAL_VARIABLE_AND_NEW_DEV_CASES")
        self.assertFalse(r["memory_write_approved"])
        self.assertFalse(r["model_weights_updated"])

    def test_holdout_cannot_train(self):
        with self.assertRaisesRegex(GateError,"PROTECTED_OUTCOME"):
            self.base(partition="holdout")

    def test_future_leak_cannot_be_scored(self):
        with self.assertRaisesRegex(GateError,"LOOKAHEAD"):
            self.base(feature_cutoff_ms=2500)

    def test_predicted_abstain_not_false_success(self):
        r=self.base(predicted="ABSTAIN")
        self.assertEqual(r["outcome"],"ABSTAINED")
        self.assertEqual(r["next_action"],"NO_AUTOMATIC_UPDATE")

    def test_unknown_truth_not_false_learning(self):
        r=self.base(actual="UNKNOWN")
        self.assertEqual(r["outcome"],"UNKNOWN")
        self.assertEqual(r["next_action"],"NO_AUTOMATIC_UPDATE")

if __name__=="__main__":
    unittest.main()
