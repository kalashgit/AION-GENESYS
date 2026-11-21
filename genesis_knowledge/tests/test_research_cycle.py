"""Executable single-cycle smoke test; external research and training remain disabled."""
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from genesis_knowledge.research_cycle import run_research_cycle
from genesis_knowledge.registry import KnowledgeLedger, KnowledgeError, content_hash

T0=datetime(2026,11,22,12,0,tzinfo=timezone.utc)


def owned_source():
    return {"schema":"GenesisSource/1","source_id":"academy",
            "title":"User reviewed document","url":"https://docs.google.com/document/d/example/edit",
            "domain":"oracle","source_class":"USER_DOCUMENT",
            "rights":"RETRIEVAL_ALLOWED","review_status":"REVIEWED"}


def bundle():
    return {
        "schema":"GenesisGeminiResearchBundle/1","bundle_id":"research-001",
        "domain":"oracle","created_at":"2026-11-22T11:00:00Z",
        "producer":"Gemini","research_question":"What strategy claims remain unsupported?",
        "claims":[{
            "claim_id":"s1","source_id":"academy","source_locator":"section A",
            "published_at":"2026-11-20T00:00:00Z","kind":"HYPOTHESIS",
            "claim":"An opportunity scanner might find valid breakout candidates.",
            "counterargument":"Costs and selection bias may erase any advantage.",
            "falsification_test":"Test a fixed sample with no-trade baseline."
        }]
    }


def cases(part="train"):
    return [{"case_id":"ex1","partition":part,"family":"source","truth":"CONTRADICTED"},
            {"case_id":"ex2","partition":part,"family":"time","truth":"UNDETERMINED"}]


def predictions():
    return [{"case_id":"ex1","decision":"SUPPORTED"},
            {"case_id":"ex2","decision":"ABSTAIN"}]


class CycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp=TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/"ledger.jsonl"
        self.ledger=KnowledgeLedger(self.path,clock=lambda:T0)
        self.catalog={"academy":owned_source()}

    def call(self,**overrides):
        args=dict(bundle=bundle(),ledger=self.ledger,source_catalog=self.catalog,
                  cases=cases(),predictions=predictions(),model_id="Qwen3-0.6B-base",
                  experiment_id="L001-development",partition="train")
        args.update(overrides)
        return run_research_cycle(**args)

    def test_dry_run_does_not_mutate(self):
        report=self.call()
        self.assertEqual(report["mode"],"DRY_RUN")
        self.assertIsNone(report["advisory_research"])
        self.assertFalse(self.path.exists())
        self.assertEqual(report["evaluation"]["false_support"],1)
        self.assertEqual(report["development_curriculum"]["priorities"][0]["family"],"source")
        self.assertFalse(report["actual_model_training"])

    def test_commit_preserves_unverified_evidence_and_reports_errors(self):
        report=self.call(commit=True)
        self.assertEqual(report["advisory_research"]["records"][0]["state"],"unverified")
        self.assertFalse(report["learning_promotion_authorized"])
        self.assertFalse(report["sealed_holdout_access_controls"])
        self.assertEqual(report["intake"]["new_notes"],1)
        self.assertEqual(report["intake"]["ledger"]["note_count"],1)
        self.assertEqual(content_hash({k:v for k,v in report.items() if k!="report_hash"}),report["report_hash"])

    def test_repeated_cycle_is_deterministic_after_intake(self):
        self.call(commit=True)
        reports=[self.call(commit=True) for _ in range(20)]
        self.assertEqual(len({r["report_hash"] for r in reports}),1)
        self.assertEqual(reports[0]["intake"]["skipped"],1)

    def test_holdout_is_not_feedback(self):
        report=self.call(partition="holdout",cases=cases("holdout"),commit=True)
        self.assertIsNone(report["development_curriculum"])
        self.assertEqual(report["evaluation"]["partition"],"holdout")
        self.assertFalse(report["learning_promotion_authorized"])

    def test_bad_evaluation_will_not_partially_ingest(self):
        with self.assertRaises(KnowledgeError):
            self.call(commit=True,predictions=[])
        self.assertFalse(self.path.exists())


if __name__=="__main__":
    unittest.main()
