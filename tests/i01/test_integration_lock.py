"""I01 adversarial validation tests: stale sources, duplicate lineage and unverified checks."""
import copy
import json
from pathlib import Path
import unittest
from scripts.verify_i01_integration import validate_lock, compare_expected_ref, probe_codex_skill_inputs

ROOT=Path(__file__).resolve().parents[2]
SOURCE=json.loads((ROOT/"campaign/integration-lock.json").read_text(encoding="utf-8"))

class TestI01Integrity(unittest.TestCase):
    def test_pinned_source_is_well_formed(self):
        validate_lock(copy.deepcopy(SOURCE))

    def test_duplicate_ancestry_is_rejected(self):
        lock=copy.deepcopy(SOURCE)
        lock["parent_edges"].append(copy.deepcopy(lock["parent_edges"][0]))
        with self.assertRaisesRegex(ValueError,"Duplicate ancestry"):
            validate_lock(lock)

    def test_missing_check_sha_is_rejected(self):
        lock=copy.deepcopy(SOURCE)
        lock["checks"][0].pop("sha")
        with self.assertRaisesRegex(ValueError,"Missing check source SHA"):
            validate_lock(lock)

    def test_nonancestor_application_edge_is_rejected(self):
        lock=copy.deepcopy(SOURCE)
        lock["parent_edges"][3]["github_behind_count"]=1
        with self.assertRaisesRegex(ValueError,"Divergent"):
            validate_lock(lock)

    def test_stale_remote_skill_branch_is_rejected(self):
        with self.assertRaisesRegex(ValueError,"STALE_SOURCE_REF"):
            compare_expected_ref(SOURCE,"kalashgit/AION-GENESYS","integration/oracle-lab-codex-skills-v1-20261122","a"*40)

    def test_stale_lab_pr10_is_rejected(self):
        with self.assertRaisesRegex(ValueError,"STALE_SOURCE_REF"):
            compare_expected_ref(SOURCE,"kalashgit/AION-ORACLE-LAB","campaign/full-system-research-v1","b"*40)

    def test_skill_discovery_requires_real_files_and_names(self):
        result=probe_codex_skill_inputs()
        self.assertEqual(len(result["skill_reads"]),4)
        self.assertFalse(result["codex_model_actually_read_skills"])
        self.assertEqual(len(set(row["sha256"] for row in result["skill_reads"])),4)
        self.assertTrue(all(row["bytes_read"]>100 for row in result["skill_reads"]))

if __name__=="__main__":
    unittest.main()
