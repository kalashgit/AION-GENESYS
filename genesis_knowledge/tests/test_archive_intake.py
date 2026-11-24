"""Archive bytes are untrusted data, not code or source approvals."""
from copy import deepcopy
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import socket
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from xml.sax.saxutils import escape
import zipfile

from genesis_knowledge.archive_intake import extract_archive, review_snapshot
from genesis_knowledge.grd1.__main__ import source_catalog
from genesis_knowledge.registry import KnowledgeError, content_hash

RECEIVED = "2026-11-22T01:21:36Z"
SEEDS = Path(__file__).resolve().parents[1]/"seeds"/"grd1-archive-001"


def bundle():
    return {"schema":"GenesisGeminiResearchBundle/1","bundle_id":"test-archive","domain":"oracle",
        "created_at":"2026-11-22T01:20:00Z","producer":"Gemini","research_question":"Can a sweep reclaim be tested?",
        "claims":[{"claim_id":"x","source_id":"marketflow-strategies","source_locator":"Synthetic test document",
            "published_at":None,"kind":"HYPOTHESIS","claim":"A completed wick reclaim is a research hypothesis.",
            "counterargument":"Costs and false breaks can dominate.","falsification_test":"Test unfamiliar cases against no trade."}]}


class ArchiveIntakeTests(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name); self.sources=source_catalog()

    def archive(self, text=None, member="Research/source.docx", xml=None):
        if text is None:text=json.dumps(bundle())
        if xml is None:
            xml=('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                 '<w:p><w:r><w:t>'+escape(text)+'</w:t></w:r></w:p></w:body></w:document>').encode()
        inner=io.BytesIO()
        with zipfile.ZipFile(inner,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr("word/document.xml",xml)
        path=self.root/"research.zip"
        with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr(member,inner.getvalue())
        return path

    def test_positive_archive_is_only_admissible_unverified_without_ledger_write(self):
        report=review_snapshot(extract_archive(self.archive()),self.sources,received_at=RECEIVED)
        self.assertEqual(report["admissible_claims"],1)
        self.assertEqual(report["ledger_notes_written"],0)
        self.assertFalse(report["claims"][0]["training_eligible"])
        self.assertEqual(report["claims"][0]["verification_status"],"UNVERIFIED")

    def test_unknown_source_claim_blocks_entire_original_bundle(self):
        original=bundle(); original["claims"].append(dict(original["claims"][0],claim_id="unknown",source_id="trader-casebook-20"))
        before=deepcopy(self.sources)
        report=review_snapshot(extract_archive(self.archive(json.dumps(original))),self.sources,received_at=RECEIVED)
        self.assertEqual(report["quarantined_claims"],2)
        self.assertEqual(report["unregistered_source_claims"],1)
        self.assertEqual(report["admissible_claims"],0)
        self.assertEqual(self.sources,before)

    def test_future_creation_preserved_and_quarantined(self):
        original=bundle(); original["created_at"]="2026-11-22T02:32:00Z"
        report=review_snapshot(extract_archive(self.archive(json.dumps(original))),self.sources,received_at=RECEIVED)
        self.assertEqual(report["future_dated_bundles"],1)
        self.assertEqual(report["claims"][0]["created_at_original"],original["created_at"])
        self.assertEqual(report["claims"][0]["first_observed_utc"],RECEIVED)

    def test_publication_after_creation_denied_without_date_repair(self):
        original=bundle(); original["claims"][0]["published_at"]="2026-11-22T01:21:00Z"
        report=review_snapshot(extract_archive(self.archive(json.dumps(original))),self.sources,received_at=RECEIVED)
        self.assertIn("PUBLICATION_AFTER_CREATION",report["bundles"][0]["reasons"])
        self.assertEqual(report["quarantined_claims"],1)

    def test_duplicate_bundle_ids_not_silently_deduplicated(self):
        text=json.dumps(bundle())+"\n"+json.dumps(bundle())
        report=review_snapshot(extract_archive(self.archive(text)),self.sources,received_at=RECEIVED)
        self.assertEqual(report["quarantined_bundles"],2)
        self.assertIn("DUPLICATE_BUNDLE_ID",report["bundles"][0]["reasons"])

    def test_extraction_retains_original_json_text_and_hashes(self):
        text=json.dumps(bundle(),indent=3,ensure_ascii=False)
        snapshot=extract_archive(self.archive(text))
        self.assertEqual(snapshot["documents"][0]["bundle_exports"][0]["original_json"],text)
        self.assertEqual(snapshot["snapshot_hash"],content_hash({k:v for k,v in snapshot.items() if k!="snapshot_hash"}))

    def test_archive_path_traversal_and_non_document_files_rejected(self):
        for member in ("../evil.docx","/absolute.docx","C:\\evil.docx","script.py"):
            with self.subTest(member=member),self.assertRaises(KnowledgeError):
                extract_archive(self.archive(member=member))

    def test_dtd_entity_expansion_and_non_utf8_xml_forbidden(self):
        for xml in (b'<!DOCTYPE x [<!ENTITY q "boom">]><x>&q;</x>', b'\xff\xfe<\x00x\x00/\x00>\x00'):
            with self.assertRaises((KnowledgeError,UnicodeError)):
                extract_archive(self.archive(xml=xml))

    def test_duplicate_member_names_rejected(self):
        path=self.archive()
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore",UserWarning)
            with zipfile.ZipFile(path,"a") as z:z.writestr("Research/source.docx",b"duplicate")
        with self.assertRaisesRegex(KnowledgeError,"duplicate-name"):
            extract_archive(path)

    def test_malformed_json_and_duplicate_keys_not_accepted(self):
        for text in ('{"schema":"GenesisGeminiResearchBundle/1",broken}',
                     json.dumps(bundle()).replace('"producer": "Gemini"','"producer": "Gemini", "producer": "Gemini"')):
            with self.assertRaises(KnowledgeError):
                extract_archive(self.archive(text))

    def test_document_code_is_never_executed_and_network_is_not_used(self):
        text="import pathlib; pathlib.Path('/tmp/SHOULD_NOT_EXIST_GRD1').touch()\n"+json.dumps(bundle())
        with patch.object(socket,"socket",side_effect=AssertionError("network forbidden")),patch("builtins.exec",side_effect=AssertionError("execution forbidden")):
            report=review_snapshot(extract_archive(self.archive(text)),self.sources,received_at=RECEIVED)
        self.assertEqual(report["admissible_claims"],1)

    def test_tampered_snapshot_and_original_json_hash_detected(self):
        snap=extract_archive(self.archive())
        snap["archive_sha256"]="0"*64
        with self.assertRaisesRegex(KnowledgeError,"snapshot hash"):
            review_snapshot(snap,self.sources,received_at=RECEIVED)
        snap["snapshot_hash"]=content_hash({k:v for k,v in snap.items() if k!="snapshot_hash"})
        snap["documents"][0]["bundle_exports"][0]["original_json"]+=" "
        snap["snapshot_hash"]=content_hash({k:v for k,v in snap.items() if k!="snapshot_hash"})
        with self.assertRaisesRegex(KnowledgeError,"JSON hash"):
            review_snapshot(snap,self.sources,received_at=RECEIVED)

    def test_uploaded_original_receipt_reproduces_exactly(self):
        snapshot=json.loads((SEEDS/"extraction.json").read_text())
        expected=json.loads((SEEDS/"review.json").read_text())
        with patch.object(socket,"socket",side_effect=AssertionError("network forbidden")):
            actual=review_snapshot(snapshot,self.sources,received_at=RECEIVED)
        self.assertEqual(actual,expected)
        self.assertEqual((actual["document_count"],actual["bundle_count"],actual["claim_count"],actual["bibliography_entries"]),(29,28,39,50))
        self.assertEqual(actual["unregistered_source_claims"],6)
        self.assertEqual((actual["quarantined_claims"],actual["admissible_claims"]),(39,0))


if __name__=="__main__":unittest.main()
