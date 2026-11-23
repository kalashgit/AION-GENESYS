"""Adversarial FEAT02 causality, mathematical and independent accounting gates."""
from dataclasses import replace
from decimal import Decimal as D, localcontext
import importlib.util
import unittest

from genesis_knowledge.market_replay.indicator_families import FamilyFeatureStream
from research_math.feat02.campaign import features, compare_features, execute
from research_math.feat02.decisions import paper_intents
from research_math.feat02.worlds import generate_minute_world
from research_math.feat02.protocol import VARIANTS
from research_math.synthetic_5pct import GateError, Bar, Intent, Protocol, evaluate_world
from research_math.feat02.reviewer import audit_ledger
from research_math.metric_truths import proposed_correction


class FamilyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.minutes = generate_minute_world("high_vol",211)

    def test_frame_counts_and_no_future(self):
        stream = FamilyFeatureStream()
        counts = {60000:0,300000:0,3600000:0}
        for b in self.minutes[:181]:
            for row in stream.append(b):
                counts[row["frame_ms"]] += 1
            for row in stream.as_of(b.observed_ms).values():
                self.assertLessEqual(row["last_completed_end_ms"],b.observed_ms)
        self.assertEqual(counts,{60000:181,300000:36,3600000:3})
        self.assertEqual(stream.as_of(self.minutes[0].open_ms),{})

    def test_prefix_invariance_all_frames(self):
        full = features(self.minutes[:601],"stdlib")
        for cutoff in (1,14,15,20,21,59,60,61,300):
            prefix = features(self.minutes[:cutoff],"stdlib")
            self.assertEqual(prefix,[x for x in full if x["received_ms"] <= self.minutes[cutoff-1].observed_ms])

    def test_invalid_inputs_do_not_mutate(self):
        bad = (replace(self.minutes[0],observed_ms=self.minutes[0].open_ms),
               replace(self.minutes[0],volume=None),replace(self.minutes[0],volume="-1"),
               replace(self.minutes[0],close="NaN"),replace(self.minutes[0],high="Infinity"),
               replace(self.minutes[0],high="1e400"),replace(self.minutes[0],high="1e308"),replace(self.minutes[0],close="1e-400"),
               replace(self.minutes[0],source_id="EXCHANGE_UNLICENSED"),
               replace(self.minutes[0],low="200"),replace(self.minutes[0],open_ms=self.minutes[0].open_ms+1))
        for bar in bad:
            stream = FamilyFeatureStream()
            with self.assertRaises(GateError):
                stream.append(bar)
            self.assertEqual(stream.count,0)
            self.assertEqual(stream.latest,{})

    def test_gap_duplicate_reorder(self):
        for next_bar in (self.minutes[0],self.minutes[2]):
            stream = FamilyFeatureStream()
            stream.append(self.minutes[0])
            with self.assertRaises(GateError): stream.append(next_bar)
            self.assertEqual(stream.count,1)

    def test_late_observation_cannot_be_backfilled(self):
        stream = FamilyFeatureStream()
        late = replace(self.minutes[0],observed_ms=self.minutes[0].observed_ms+600000)
        stream.append(late)
        self.assertEqual(stream.as_of(self.minutes[0].observed_ms),{})
        with self.assertRaises(GateError): stream.append(self.minutes[1])

    def test_wilder_known_sequence_and_prior_channel(self):
        stream = FamilyFeatureStream()
        rows = []
        for i,b in enumerate(self.minutes[:22]):
            p=str(100+i)
            rows.append(stream.append(replace(b,opening=p,close=p,high=str(101+i),low=str(99+i)))[0])
        self.assertIsNone(rows[12]["ATR14"])
        self.assertEqual(rows[13]["ATR14"],2)
        self.assertIsNone(rows[13]["RSI14"])
        self.assertEqual(rows[14]["RSI14"],100)
        self.assertIsNone(rows[19]["donchian_prior_high"])
        self.assertEqual(rows[20]["donchian_prior_high"],120)
        self.assertEqual(rows[20]["donchian_prior_low"],99)

    def test_known_mixed_wilder_rsi(self):
        prices=[44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28]
        stream=FamilyFeatureStream()
        for price,b in zip(prices,self.minutes):
            row=stream.append(replace(b,opening=str(price),close=str(price),high=str(price+.1),low=str(price-.1)))[0]
        self.assertAlmostEqual(row["RSI14"],70.4641350211,places=8)

    def test_twenty_normalized_paper_replays(self):
        snapshots=[x for x in features(self.minutes,"stdlib") if x["frame_ms"]==300000]
        bars=tuple(Bar(x["start_ms"],x["opening"],x["close"]) for x in snapshots)
        receipts={execute(bars,snapshots,"atr_exit",2)["receipt_sha256"] for _ in range(20)}
        self.assertEqual(len(receipts),1)

    def test_source_hash_binds_volume_and_timestamp(self):
        a = features(self.minutes[:1],"stdlib")[0]
        b = features((replace(self.minutes[0],volume="999"),),"stdlib")[0]
        self.assertNotEqual(a["source_hash"],b["source_hash"])

    def test_original_reference_seeds_not_admitted(self):
        with self.assertRaises(GateError): generate_minute_world("trend_up",11)

    def test_no_forecast_and_no_authority(self):
        snapshots = [x for x in features(self.minutes,"stdlib") if x["frame_ms"] == 300000]
        _,decisions = paper_intents(snapshots,"genesis_ema")
        self.assertGreater(len(decisions),0)
        for d in decisions:
            self.assertFalse(d["order_authorized"])
            self.assertEqual(d["forecast_router"]["reason"],"NO_CALIBRATED_CAUSAL_FORECAST")

    def test_decision_prefixes_and_next_open(self):
        snaps = [x for x in features(self.minutes,"stdlib") if x["frame_ms"] == 300000]
        for variant in VARIANTS:
            full,decisions = paper_intents(snaps,variant)
            for cutoff in (125,201,401,701):
                partial,pd = paper_intents(snaps[:cutoff],variant)
                self.assertEqual(partial,tuple(x for x in full if x.exit_decision_bar < cutoff))
                self.assertEqual([d["entry_decision_bar"] for d in pd], [d["entry_decision_bar"] for d in decisions if d["entry_decision_bar"]<cutoff])
            for d in decisions:
                self.assertEqual(d["decision_ms"],snaps[d["entry_decision_bar"]]["last_completed_end_ms"])
                self.assertGreater(d["exit_decision_bar"],d["entry_decision_bar"])

    def test_base_rule_matches_frozen_pr84(self):
        from research_math.backend_economic_comparison import propose_intents
        snaps=[x for x in features(self.minutes,"stdlib") if x["frame_ms"] == 300000]
        original,_ = propose_intents(snaps,"breakout_ema_confirmed")
        new,_ = paper_intents(snaps,"genesis_ema")
        self.assertEqual(original,new)

    def test_independent_cash_fills_and_cost_stress(self):
        with localcontext() as ctx:
            ctx.prec=40
            bars=tuple(Bar(1800000000000+i*300000,str(100+i/100),str(100+i/100)) for i in range(864))
            orders=(Intent(20,26,"100"),Intent(30,36,"100"))
            last=None
            for factor in (1,2,5):
                score=evaluate_world(bars,orders,Protocol(),factor)
                audit=audit_ledger(bars,orders,factor)
                self.assertEqual(score["max_drawdown_pct"],audit["canonical"]["result"]["MDD_pct"])
                self.assertEqual(score["ending_liquidation_equity"],audit["equity_path"][-1])
                self.assertEqual([x["bar_index"] for x in audit["fills"]],[21,27,31,37])
                if last is not None: self.assertLess(D(score["net_return_pct"]),last)
                last=D(score["net_return_pct"])
            self.assertEqual(D(audit_ledger(bars,[],1)["canonical"]["result"]["R_pct"]),0)

    def test_model_leakage_negative_fixture(self):
        import json
        from pathlib import Path
        from research_math.feat02.prediction_audit import validate_prediction_claim
        fixture=json.loads(Path(__file__).with_name("feat02_leakage_fixture.json").read_text())
        for key in ("full_sample_scaler","predict_y_test"):
            with self.assertRaises(GateError): validate_prediction_claim(**fixture[key])

    def test_protected_outcomes_rejected(self):
        with self.assertRaises(GateError):
            proposed_correction(truth_id="T03",predicted="YES",actual="NO",partition="sealed_test",
                feature_cutoff_ms=1,decision_ms=2,outcome_observed_ms=3,model_sha="none",evidence_hash="abc")

    @unittest.skipUnless(importlib.util.find_spec("talipp"),"optional pinned talipp absent; dedicated CI requires it")
    def test_all_frame_backend_parity_4320_events(self):
        a=features(self.minutes,"stdlib")
        b=features(self.minutes,"talipp")
        self.assertLess(compare_features(a,b),1e-9)

    @unittest.skipUnless(importlib.util.find_spec("talipp"),"optional pinned talipp absent")
    def test_flat_monotonic_discontinuous_paths(self):
        for path in (lambda i:100,lambda i:100+i,lambda i:200-i,lambda i:100+(i%2)*50):
            minutes=tuple(replace(b,opening=str(path(i)),close=str(path(i)),high=str(path(i)+1),low=str(path(i)-1)) for i,b in enumerate(self.minutes[:100]))
            self.assertLess(compare_features(features(minutes,"stdlib"),features(minutes,"talipp")),1e-9)


if __name__ == "__main__": unittest.main()
