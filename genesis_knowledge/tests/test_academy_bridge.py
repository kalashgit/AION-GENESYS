"""Ensure Gemini text stays reported/unverified inside real Genesis EvidenceGate."""
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from genesis_knowledge.academy_bridge import academy_evidence_view
from genesis_knowledge.gemini_intake import import_bundle
from genesis_knowledge.registry import KnowledgeError, KnowledgeLedger

NOW=datetime(2026,11,22,12,0,tzinfo=timezone.utc)


def owned_source():
    return {"schema":"GenesisSource/1", "source_id":"academy",
            "title":"Reviewed user-owned strategy doc",
            "url":"https://docs.google.com/document/d/example/edit",
            "domain":"oracle", "source_class":"USER_DOCUMENT",
            "rights":"RETRIEVAL_ALLOWED", "review_status":"REVIEWED"}


def bundle():
    return {
        "schema":"GenesisGeminiResearchBundle/1", "bundle_id":"session-abc",
        "domain":"oracle", "created_at":"2026-11-22T11:00:00Z",
        "producer":"Gemini", "research_question":"Test breakout ideas",
        "claims":[{
            "claim_id":"x1", "source_id":"academy", "source_locator":"paragraph 4",
            "published_at":"2026-11-20T00:00:00Z",
            "kind":"HYPOTHESIS",
            "claim":"Breakouts may persist under liquid conditions.",
            "counterargument":"Noise and spread can dominate.",
            "falsification_test":"Replay unfamiliar market windows with costs."
        }]
    }


class AcademyBridgeTests(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.ledger=KnowledgeLedger(Path(self.temp.name)/"notes.jsonl",clock=lambda:NOW)
        import_bundle(bundle(),self.ledger,{"academy":owned_source()},commit=True)

    def test_real_genesis_evidence_gate_keeps_gemini_unverified(self):
        view=academy_evidence_view(self.ledger,domain="oracle",as_of="2026-11-22T12:00:00Z")
        self.assertTrue(view["advisory_only"])
        self.assertFalse(view["academy_training_performed"])
        self.assertEqual(len(view["records"]),1)
        item=view["records"][0]
        self.assertEqual(item["state"],"unverified")
        self.assertEqual(item["source_url"],"https://docs.google.com/document/d/example/edit")
        self.assertFalse(item["model_training_eligible"])
        self.assertFalse(item["financial_action_authorized"])
        self.assertIn("UNVERIFIED GEMINI RESEARCH PROPOSAL",item["research_statement"])

    def test_evidence_not_visible_before_receipt_time(self):
        view=academy_evidence_view(self.ledger,domain="oracle",as_of="2026-11-22T11:59:59Z")
        self.assertEqual(view["records"],[])

    def test_advisory_information_expires(self):
        view=academy_evidence_view(self.ledger,domain="oracle",as_of="2026-11-24T12:00:00Z",ttl_seconds=3600)
        self.assertEqual(view["records"][0]["state"],"stale")

    def test_domain_scope_is_not_bypassed_by_model_text(self):
        view=academy_evidence_view(self.ledger,domain="tradeflow",as_of="2026-11-23T12:00:00Z")
        self.assertEqual(view["records"],[])
        with self.assertRaises(KnowledgeError):
            academy_evidence_view(self.ledger,domain="oracle",as_of="2026-11-23T12:00:00Z",ttl_seconds=0)


if __name__=="__main__":
    unittest.main()
