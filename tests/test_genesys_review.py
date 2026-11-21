from copy import deepcopy
import json
from pathlib import Path
import unittest

from oracle.genesys_review import review, health
from aion_genesis.gml import operational_intake


def snapshot():
    return {"provider": "COINBASE_EXCHANGE", "basis": "TRADE_LAST", "symbol": "BTC-USD",
            "timeframe_seconds": 15, "as_of_ms": 60000, "data_class": "REPLAY",
            "candles": [{"open_time_ms": t, "open": 100, "high": 103,
                         "low": 99, "close": 102, "closed": True} for t in (0, 15000, 45000)]}


class ReviewTests(unittest.TestCase):
    def test_real_genesys_gate_and_hash_are_deterministic(self):
        first = review(snapshot())
        for _ in range(20):
            self.assertEqual(first, review(snapshot()))
        self.assertEqual(first["evidence_state"], "unverified")
        self.assertEqual(first["missing_buckets"], 1)
        self.assertEqual(first["action"], "NO_TRADE")
        self.assertFalse(first["training_eligible"])
        self.assertFalse(first["model_inference"])
        self.assertFalse(first["broker_writes"])

    def test_no_mutation_and_hash_changes_with_evidence(self):
        original = snapshot(); before = deepcopy(original)
        first = review(original)
        self.assertEqual(original, before)
        original["candles"][0]["close"] = 101
        self.assertNotEqual(first["snapshot_hash"], review(original)["snapshot_hash"])

    def test_future_or_forming_bars_cannot_enter_evidence(self):
        for field, value in (("open_time_ms", 60000), ("closed", False), ("open_time_ms", 1)):
            data = snapshot(); data["candles"][-1][field] = value
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                review(data)

    def test_duplicate_and_unordered_bars_rejected(self):
        for times in ((0, 0, 45000), (15000, 0, 45000)):
            data = snapshot()
            for c, t in zip(data["candles"], times): c["open_time_ms"] = t
            with self.assertRaises(ValueError): review(data)

    def test_prices_and_bounds_are_validated(self):
        for field, value in (("close", float("nan")), ("low", -1), ("high", 101),
                             ("open", True), ("close", float("inf"))):
            data = snapshot(); data["candles"][0][field] = value
            with self.subTest(value=value), self.assertRaises(ValueError): review(data)

    def test_broker_inputs_generated_code_and_wrong_sources_rejected(self):
        for field, value in (("api_key", "not-a-key"), ("instruction", "execute arbitrary code"),
                             ("provider", "ETORO"), ("basis", "QUOTE_MID"),
                             ("data_class", "REAL"), ("symbol", "UNKNOWN"), ("timeframe_seconds", True)):
            data = snapshot(); data[field] = value
            with self.subTest(field=field), self.assertRaises(ValueError): review(data)

    def test_bounds_and_empty_evidence_fail_closed(self):
        for bars in ([], snapshot()["candles"] * 44):
            data = snapshot(); data["candles"] = bars
            with self.assertRaises(ValueError): review(data)
        self.assertFalse(health()["training_started"])


class PortableIntakeTests(unittest.TestCase):
    def setUp(self):
        path = Path(__file__).parent / "fixtures/genesys-operational-baseline-failures.jsonl"
        self.failures = operational_intake.load(path)

    def test_actual_upstream_baseline_becomes_research_requests_not_labels(self):
        queue = operational_intake.build_queue(self.failures)
        self.assertEqual(queue["failures"], 19)
        self.assertEqual(queue["training_labels_created"], 0)
        self.assertTrue(all(not x["evaluation_cases_reusable_for_training"] for x in queue["proposals"]))

    def test_tampered_evaluation_record_rejected(self):
        with self.assertRaises(ValueError):
            operational_intake.validate({**self.failures[0], "trainingEligible": True})


if __name__ == "__main__": unittest.main()
