"""Offline DOCX research-archive extraction and fail-closed bundle preflight.

Document code is text, never imported or executed. No crawling, source approval,
training or financial actions. Original JSON strings and timestamps are retained.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET
import zipfile

from .gemini_intake import prepare_bundle, BUNDLE_SCHEMA
from .grd1.dataset import canonical, loads
from .registry import KnowledgeError, KnowledgeLedger, content_hash, utc

VERSION = "GenesisArchiveExtractor/1"
MAX_ARCHIVE = 16 * 1024 * 1024
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def _sha(data):
    return hashlib.sha256(data).hexdigest()


def _inventory(archive, *, max_members=256):
    infos = archive.infolist()
    if len(infos) > max_members or len({i.filename for i in infos}) != len(infos):
        raise KnowledgeError("Archive member count/duplicate-name violation")
    if sum(i.file_size for i in infos) > MAX_ARCHIVE:
        raise KnowledgeError("Archive decompressed-size limit")
    for info in infos:
        path = PurePosixPath(info.filename)
        if (path.is_absolute() or ".." in path.parts or "\\" in info.filename
                or ":" in info.filename or info.flag_bits & 1
                or ((info.external_attr >> 16) & 0o170000) == 0o120000):
            raise KnowledgeError("Unsafe/encrypted archive member")
    return infos


def _xml(raw):
    if len(raw) > 2 * 1024 * 1024 or b"\0" in raw:
        raise KnowledgeError("Document XML size/encoding violation")
    decoded = raw.decode("utf-8")
    if "<!DOCTYPE" in decoded.upper() or "<!ENTITY" in decoded.upper():
        raise KnowledgeError("DTD/entities forbidden")
    return ET.fromstring(decoded)


def extract_archive(path):
    with Path(path).open("rb") as stream:
        raw = stream.read(MAX_ARCHIVE + 1)
    if len(raw) > MAX_ARCHIVE:
        raise KnowledgeError("Archive byte-size limit")
    documents = []
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        infos = _inventory(archive, max_members=64)
        for info in sorted(infos, key=lambda i: i.filename):
            if info.is_dir():
                continue
            if not info.filename.lower().endswith(".docx"):
                raise KnowledgeError("Only DOCX documents permitted; no executable/dataset files admitted")
            doc_raw = archive.read(info)
            with zipfile.ZipFile(io.BytesIO(doc_raw)) as doc:
                _inventory(doc)
                xml_raw = doc.read("word/document.xml")
                root = _xml(xml_raw)
                paragraphs = ["".join(n.text or "" for n in p.iter(W+"t")) for p in root.iter(W+"p")]
                core = doc.read("docProps/core.xml") if "docProps/core.xml" in doc.namelist() else None
                core_times = {}
                if core is not None:
                    for node in _xml(core).iter():
                        if node.tag.rsplit("}",1)[-1] in ("created","modified"):
                            core_times[node.tag.rsplit("}",1)[-1]] = node.text
            text = "\n".join(paragraphs)
            if text.count("{") > 4096:
                raise KnowledgeError("Excessive JSON candidates")
            exports = []
            decoder = json.JSONDecoder()
            for match in re.finditer(r"\{", text):
                try:
                    value, end = decoder.raw_decode(text[match.start():])
                except (ValueError, RecursionError):
                    continue
                if type(value) is dict and value.get("schema") == BUNDLE_SCHEMA:
                    original = text[match.start():match.start()+end]
                    loads(original)  # Reject duplicate keys/nonfinite literals.
                    exports.append({"original_json": original, "original_json_sha256": _sha(original.encode()),
                                    "paragraph_text_offset": match.start()})
            if re.search(r'"schema"\s*:\s*"GenesisGeminiResearchBundle/1"',text) and not exports:
                raise KnowledgeError("Malformed research bundle JSON in document")
            books = [{"paragraph_index": index, "original_text": line, "rights": "REFERENCE_ONLY",
                      "verification": "UNVERIFIED", "training_eligible": False}
                     for index,line in enumerate(paragraphs)
                     if " | Core Concept: " in line and " | GRD-1 Hypothesis Angle: " in line]
            documents.append({"member_name": info.filename, "docx_sha256": _sha(doc_raw),
                "document_xml_sha256": _sha(xml_raw), "zip_declared_modified": list(info.date_time),
                "core_declared_times": core_times, "paragraph_count": len(paragraphs),
                "bundle_exports": exports, "bibliography": books})
    snapshot = {"schema": VERSION, "archive_sha256": _sha(raw), "archive_bytes": len(raw),
                "documents": documents, "provenance_note": "Hashes bind extraction to supplied bytes; not independent source verification"}
    return {**snapshot, "snapshot_hash": content_hash(snapshot)}


def review_snapshot(snapshot, source_catalog, *, received_at):
    try:
        return _review_snapshot(snapshot, source_catalog, received_at=received_at)
    except KnowledgeError:
        raise
    except (ValueError, TypeError, KeyError, OverflowError, RecursionError) as exc:
        raise KnowledgeError("Malformed extraction snapshot: " + type(exc).__name__) from exc


def _review_snapshot(snapshot, source_catalog, *, received_at):
    """Keep existing atomic-bundle policy. Never salvage/rewrite blocked claims."""
    cutoff = utc(received_at)
    if snapshot.get("schema") != VERSION or content_hash({k:v for k,v in snapshot.items() if k != "snapshot_hash"}) != snapshot.get("snapshot_hash"):
        raise KnowledgeError("Extraction snapshot hash/schema mismatch")
    bundles, ids = [], Counter()
    for document in snapshot["documents"]:
        for export in document["bundle_exports"]:
            if _sha(export["original_json"].encode()) != export["original_json_sha256"]:
                raise KnowledgeError("Original bundle JSON hash mismatch")
            bundle = loads(export["original_json"])
            ids[bundle["bundle_id"]] += 1
            bundles.append((document, export, bundle))
    claims, reviews = [], []
    sources_before = content_hash(source_catalog)
    with TemporaryDirectory() as tmp:
        ledger = KnowledgeLedger(Path(tmp)/"dry-run.jsonl", clock=lambda:cutoff)
        for document, export, bundle in bundles:
            reasons = []
            if utc(bundle["created_at"]) > cutoff:
                reasons.append("DECLARED_CREATION_AFTER_RECEIPT")
            if ids[bundle["bundle_id"]] != 1:
                reasons.append("DUPLICATE_BUNDLE_ID")
            unregistered = sorted({c["source_id"] for c in bundle["claims"] if c["source_id"] not in source_catalog})
            if unregistered:
                reasons.append("UNREGISTERED_SOURCE")
            for claim in bundle["claims"]:
                if claim["published_at"] is not None and utc(claim["published_at"]) > utc(bundle["created_at"]):
                    reasons.append("PUBLICATION_AFTER_CREATION")
            try:
                prepare_bundle(bundle, ledger, source_catalog)
            except KnowledgeError as exc:
                reasons.append("EXISTING_INTAKE_DENIED:"+str(exc))
            reasons = sorted(set(reasons))
            disposition = "QUARANTINED" if reasons else "ADMISSIBLE_UNVERIFIED_NOT_COMMITTED"
            reviews.append({"bundle_id":bundle["bundle_id"], "bundle_hash":content_hash(bundle),
                "member_name":document["member_name"], "created_at_original":bundle["created_at"],
                "received_at":received_at, "claim_count":len(bundle["claims"]),
                "disposition":disposition, "reasons":reasons, "unregistered_sources":unregistered})
            for claim in bundle["claims"]:
                claims.append({"schema":"GenesisArchiveClaimReview/1", "bundle_id":bundle["bundle_id"],
                    "bundle_hash":content_hash(bundle), "document_sha256":document["docx_sha256"],
                    "archive_sha256":snapshot["archive_sha256"], "created_at_original":bundle["created_at"],
                    "first_observed_utc":received_at, "original_claim":claim,
                    "disposition":disposition, "bundle_reasons":reasons,
                    "unregistered_source":claim["source_id"] not in source_catalog,
                    "verification_status":"UNVERIFIED", "training_eligible":False})
        if ledger.sources or ledger.notes or content_hash(source_catalog) != sources_before:
            raise KnowledgeError("Read-only archive preflight mutated knowledge/source authority")
    report = {"schema":"GenesisArchiveReview/1", "extractor_version":VERSION,
        "archive_sha256":snapshot["archive_sha256"], "snapshot_hash":snapshot["snapshot_hash"],
        "received_at":received_at, "source_catalog_hash":sources_before,
        "document_count":len(snapshot["documents"]), "bundle_count":len(bundles), "claim_count":len(claims),
        "bibliography_entries":sum(len(d["bibliography"]) for d in snapshot["documents"]),
        "unregistered_source_claims":sum(c["unregistered_source"] for c in claims),
        "future_dated_bundles":sum("DECLARED_CREATION_AFTER_RECEIPT" in b["reasons"] for b in reviews),
        "future_dated_claims":sum("DECLARED_CREATION_AFTER_RECEIPT" in c["bundle_reasons"] for c in claims),
        "quarantined_bundles":sum(b["disposition"]=="QUARANTINED" for b in reviews),
        "quarantined_claims":sum(c["disposition"]=="QUARANTINED" for c in claims),
        "admissible_claims":sum(c["disposition"]!="QUARANTINED" for c in claims),
        "ledger_notes_written":0, "new_sources_approved":0, "model_training_performed":False,
        "financial_action_performed":False, "raw_market_data_admitted":False,
        "bundles":reviews, "claims":claims,
        "timestamp_policy":"Original strings retained; creation after receipt quarantines; no clock repair or automatic re-admission"}
    return {**report, "report_hash":content_hash(report)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--received-at",required=True,help="Actual original UTC receipt cutoff; never a future override")
    args=parser.parse_args()
    if utc(args.received_at)>datetime.now(timezone.utc):
        parser.error("Receipt cutoff cannot be in the future")
    catalog_path=Path(__file__).with_name("seeds")/"source-register.json"
    catalog={s["source_id"]:s for s in loads(catalog_path.read_text())["entries"]}
    snapshot=extract_archive(args.archive)
    report=review_snapshot(snapshot,catalog,received_at=args.received_at)
    args.out.mkdir(parents=True,exist_ok=False)
    (args.out/"extraction.json").write_text(canonical(snapshot)+"\n",encoding="utf-8")
    (args.out/"review.json").write_text(canonical(report)+"\n",encoding="utf-8")
    print(canonical({k:v for k,v in report.items() if k not in ("claims","bundles")}))


if __name__=="__main__":
    main()
