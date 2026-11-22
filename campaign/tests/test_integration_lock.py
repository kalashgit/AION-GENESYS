"""I01 source-lock adversarial tests (offline, never contact market providers)."""
from __future__ import annotations
import copy
import json
from pathlib import Path
import unittest
from campaign.verify_integration_lock import (
    LOCK, LockError, validate_lock, validate_live_sources,
)

class TestIntegrationLock(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = json.loads(LOCK.read_text(encoding="utf-8"))

    def test_exact_pinned_lock_admitted(self):
        self.assertTrue(validate_lock(self.source))
        self.assertEqual(len(self.source["observed_sources"]), 20)
        self.assertEqual(len(self.source["parent_edges"]), 14)

    def test_duplicate_source_pr_denied(self):
        lock = copy.deepcopy(self.source)
        lock["observed_sources"].append(copy.deepcopy(lock["observed_sources"][1]))
        with self.assertRaisesRegex(LockError, "DUPLICATE_SOURCE_PR"):
            validate_lock(lock)

    def test_missing_or_invalid_check_sha_denied(self):
        for wrong in (None, "", "not-a-commit", "f"*39):
            with self.subTest(value=wrong):
                lock = copy.deepcopy(self.source)
                lock["checks"][0]["sha"] = wrong
                with self.assertRaisesRegex(LockError, "INVALID_SHA"):
                    validate_lock(lock)

    def test_hidden_lab_divergence_denied(self):
        lock = copy.deepcopy(self.source)
        lock["exceptions"] = []
        with self.assertRaisesRegex(LockError, "LAB_DIVERGENCE_NOT_DECLARED"):
            validate_lock(lock)

    def test_broken_private_pr_ancestry_denied(self):
        lock = copy.deepcopy(self.source)
        lock["parent_edges"][4]["parent_sha"] = "a" * 40
        with self.assertRaisesRegex(LockError, "BROKEN_APPLICATION_CHAIN"):
            validate_lock(lock)

    def test_escalated_mode_and_order_permission_denied(self):
        for change in (
            lambda x: x.__setitem__("mode", "LIVE"),
            lambda x: x["risk_and_data_rights"].__setitem__("broker_orders", True),
            lambda x: x["risk_and_data_rights"].__setitem__("model_training", True),
        ):
            lock = copy.deepcopy(self.source)
            change(lock)
            with self.assertRaises(LockError):
                validate_lock(lock)

    def test_current_heads_accepted_and_stale_head_denied(self):
        expected = {(row["repo"], row["pr"]): {
            "head_sha": row["sha"], "base_ref": row["base_ref"]
        } for row in self.source["observed_sources"]}
        self.assertTrue(validate_live_sources(self.source, expected))
        stale = copy.deepcopy(expected)
        stale[("kalashgit/AION-GENESYS", 65)]["head_sha"] = "b"*40
        with self.assertRaisesRegex(LockError, "STALE_HEAD_OR_BASE"):
            validate_live_sources(self.source, stale)
        changed_base = copy.deepcopy(expected)
        changed_base[("kalashgit/AION-ORACLE-LAB", 19)]["base_ref"] = "main"
        with self.assertRaisesRegex(LockError, "STALE_HEAD_OR_BASE"):
            validate_live_sources(self.source, changed_base)

    def test_missing_head_result_denied(self):
        expected = {(row["repo"], row["pr"]): {
            "head_sha": row["sha"], "base_ref": row["base_ref"]
        } for row in self.source["observed_sources"]}
        expected.pop(("kalashgit/AION-GENESYS", 13))
        with self.assertRaisesRegex(LockError, "LIVE_SOURCE_SET_CHANGED"):
            validate_live_sources(self.source, expected)

if __name__ == "__main__":
    unittest.main()

class TestReconciledControls(unittest.TestCase):
    def test_pass_cannot_be_declared_without_artifact_hash(self):
        lock=copy.deepcopy(json.loads(LOCK.read_text()))
        lock['checks'][0]['result']='PASS'
        lock['checks'][0]['artifact_hash']=None
        with self.assertRaisesRegex(LockError,'UNSUPPORTED_PASS'):
            validate_lock(lock)
