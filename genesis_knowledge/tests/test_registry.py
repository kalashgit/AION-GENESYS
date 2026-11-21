"""Contract, contamination, provenance, and seed-inventory tests. No network/API/model calls."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from genesis_knowledge.registry import KnowledgeError, KnowledgeLedger, content_hash, validate_source


ROOT = Path(__file__).resolve().parents[1]
T0 = datetime(2026, 11, 22, 0, 0, tzinfo=timezone.utc)


def source(source_id="marketflow", domain="oracle", rights="RETRIEVAL_ALLOWED"):
    return {
        "schema": "GenesisSource/1", "source_id": source_id,
        "title": "User-authored MARKETFLOW reference",
        "url": "https://docs.google.com/document/d/example/edit",
        "domain": domain, "source_class": "USER_DOCUMENT",
        "rights": rights, "review_status": "REVIEWED",
    }


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "evidence.jsonl"
        self.moment = T0
        self.ledger = KnowledgeLedger(self.path, clock=lambda: self.moment)

    def note(self, **updates):
        values = {
            "note_id": "hyp-001", "source_id": "marketflow", "domain": "oracle",
            "note_type": "HYPOTHESIS",
            "statement": "A price breakout might show continuation after liquidity confirmation",
            "locator": "strategy 2",
        }
        values.update(updates)
        return self.ledger.record_note(**values)

    def test_register_and_replay_roundtrip(self):
        src = source()
        before = json.dumps(src, sort_keys=True)
        self.ledger.register_source(src)
        self.note()
        self.assertEqual(json.dumps(src, sort_keys=True), before)
        saved = self.ledger.integrity()
        self.assertEqual(saved["event_count"], 2)
        reopened = KnowledgeLedger(self.path, clock=lambda: self.moment)
        self.assertEqual(saved, reopened.integrity())
        self.assertEqual(reopened.sources["marketflow"]["domain"], "oracle")

    def test_no_leaked_future_knowledge(self):
        self.ledger.register_source(source())
        self.moment += timedelta(hours=1)
        self.note(published_at="2026-11-21T18:00:00Z")
        self.assertEqual(self.ledger.retrieve(
            domain="oracle", query="breakout", as_of="2026-11-22T00:30:00Z"
        ), [])
        found = self.ledger.retrieve(
            domain="oracle", query="breakout", as_of="2026-11-22T01:00:00Z"
        )
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["first_observed_at"], "2026-11-22T01:00:00Z")
        self.assertFalse(found[0]["training_eligible"])
        self.assertEqual(found[0]["review_status"], "UNVERIFIED")

    def test_future_published_claim_rejected(self):
        self.ledger.register_source(source())
        with self.assertRaises(KnowledgeError):
            self.note(published_at="2026-11-23T00:00:00Z")
        self.assertEqual(self.ledger.integrity()["event_count"], 1)

    def test_domain_isolation(self):
        self.ledger.register_source(source())
        self.note()
        self.assertEqual(self.ledger.retrieve(
            domain="tradeflow", query="breakout", as_of="2026-11-23T00:00:00Z"
        ), [])
        with self.assertRaises(KnowledgeError):
            self.note(note_id="wrong-scope", domain="northline")

    def test_allowed_core_knowledge_cross_domain(self):
        self.ledger.register_source(source("research-gates", "core"))
        self.ledger.record_note(note_id="note-core", source_id="research-gates",
            domain="core", note_type="CAUTION", statement="Evidence must precede claims",
            locator="research protocol")
        for domain in ("oracle", "tradeflow", "northline"):
            self.assertEqual(len(self.ledger.retrieve(
                domain=domain, query="evidence", as_of="2026-11-22T00:00:00Z"
            )), 1)

    def test_blocked_and_reference_only_sources_never_retrieved(self):
        for sid, rights in (("blocked", "BLOCKED"), ("reference", "REFERENCE_ONLY")):
            self.ledger.register_source(source(sid, rights=rights))
        with self.assertRaises(KnowledgeError):
            self.ledger.record_note(note_id="blocked-note", source_id="blocked",
                domain="oracle", note_type="HYPOTHESIS", statement="untrusted",
                locator="no rights")
        self.ledger.record_note(note_id="ref-note", source_id="reference",
            domain="oracle", note_type="SOURCE_SUMMARY",
            statement="reference only, not ingestible into retrieval", locator="reference")
        self.assertEqual(self.ledger.retrieve(
            domain="oracle", query="reference", as_of="2026-11-22T00:00:00Z"
        ), [])

    def test_proposals_are_not_network_fetches(self):
        self.ledger.register_source(source())
        record = self.ledger.propose_fetch(domain="oracle",source_id="marketflow",reason="review strategy")
        self.assertFalse(record["payload"]["network_executed"])
        self.assertEqual(self.ledger.integrity()["network_fetches_started"], 0)
        with self.assertRaises(KnowledgeError):
            self.ledger.propose_fetch(domain="tradeflow",source_id="marketflow",reason="cross-tenant")

    def test_duplicate_id_rejected(self):
        self.ledger.register_source(source())
        with self.assertRaises(KnowledgeError):
            self.ledger.register_source(source())
        self.note()
        with self.assertRaises(KnowledgeError):
            self.note()
        self.assertEqual(self.ledger.integrity()["event_count"], 2)

    def test_reject_corrupt_and_reordered_event_lines(self):
        self.ledger.register_source(source())
        self.note()
        original = self.path.read_text()
        self.path.write_text(original.replace("breakout", "profitable"))
        with self.assertRaises(KnowledgeError):
            KnowledgeLedger(self.path)
        self.path.write_text(original)
        a = original.splitlines()
        self.path.write_text("\n".join(a[::-1]) + "\n")
        with self.assertRaises(KnowledgeError):
            KnowledgeLedger(self.path)

    def test_invalid_source_rights_schema_and_reference_url(self):
        for key, val in (("rights", "ALL_ACCESS"),("url", "file:///tmp/a"),
                         ("schema", "GenesisSource/999"),("domain", "../other")):
            invalid = source()
            invalid[key] = val
            with self.subTest(key=key), self.assertRaises(KnowledgeError):
                validate_source(invalid)
        invalid = source()
        invalid["secret"] = "hidden"
        with self.assertRaises(KnowledgeError):
            validate_source(invalid)

    def test_note_fields_cannot_self_promote_or_become_training_labels(self):
        self.ledger.register_source(source())
        self.note()
        lines = [json.loads(x) for x in self.path.read_text().splitlines()]
        lines[1]["payload"]["training_eligible"] = True
        lines[1]["hash"] = content_hash({k:v for k,v in lines[1].items() if k!="hash"})
        self.path.write_text("".join(json.dumps(x)+"\n" for x in lines))
        with self.assertRaises(KnowledgeError):
            KnowledgeLedger(self.path)

    def test_complete_seed_catalogues_and_no_track_record_claims(self):
        with (ROOT/"seeds/marketflow-patterns.json").open() as f:
            catalog = json.load(f)
        self.assertEqual(catalog["research_status"], "UNTESTED_REFERENCE_PATTERNS")
        self.assertFalse(catalog["training_labels_approved"])
        patterns = catalog["patterns"]
        self.assertEqual(len(patterns), 100)
        self.assertEqual([p["id"] for p in patterns],
                         [f"P{i:03}" for i in range(1, 101)])
        self.assertTrue(all(p["primary_failure"] for p in patterns))
        with (ROOT/"seeds/strategy-families.json").open() as f:
            strategies = json.load(f)
        self.assertEqual(len(strategies["strategies"]), 12)
        self.assertFalse(strategies["unseen_evaluation"])
        with (ROOT/"seeds/trader-casebook.json").open() as f:
            people = json.load(f)
        self.assertEqual(len(people["profiles"]), 12)
        self.assertTrue(all(p["track_record"]=="NOT_VERIFIED" for p in people["profiles"]))
        with (ROOT/"seeds/source-register.json").open() as f:
            registers = json.load(f)
        for entry in registers["entries"]:
            validate_source(entry)
        self.assertTrue(all(p["rights"]!="TRAINING_ALLOWED" for p in registers["entries"]))


if __name__ == "__main__":
    unittest.main()
