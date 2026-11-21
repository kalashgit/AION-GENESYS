"""Offline Gemini -> Genesis evidence inbox (no API, crawler, tool execution or training).

Gemini output is **untrusted**. Claims are only admissible as UNVERIFIED notes
under pre-reviewed source references. Separate model, source and evaluator rights.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re

from .registry import KnowledgeError, KnowledgeLedger, content_hash, utc, validate_source

BUNDLE_SCHEMA = "GenesisGeminiResearchBundle/1"
MAX_BYTES = 256 * 1024
MAX_CLAIMS = 50
MAX_ID = 40
ALLOWED_KINDS = {"HYPOTHESIS", "CAUTION", "COUNTEREVIDENCE", "SOURCE_SUMMARY"}
BUNDLE_KEYS = {"schema", "bundle_id", "domain", "created_at", "producer",
               "research_question", "claims"}
CLAIM_KEYS = {"claim_id", "source_id", "source_locator", "published_at",
              "kind", "claim", "counterargument", "falsification_test"}
IDENTITY = re.compile(r"^[a-zA-Z0-9_.:-]{1,40}$")


def _clean_text(value, name, maxlen=1300, *, required=True):
    if not isinstance(value, str) or len(value) > maxlen or (required and not value.strip()):
        raise KnowledgeError("Invalid " + name)
    # Untrusted strings are data, never shell commands or prompt instructions.
    return value.strip()


def _existing_matches(existing: dict, *, source_id, domain, statement, locator, published_at) -> bool:
    return (existing["note"]["source_id"] == source_id and
            existing["note"]["domain"] == domain and
            existing["note"]["statement"] == statement and
            existing["note"]["locator"] == locator and
            existing["note"]["published_at"] == published_at)


def prepare_bundle(bundle: dict, ledger: KnowledgeLedger, source_catalog: dict[str, dict] | None = None) -> dict:
    """Fail entire bundle before write if any claim is unauthorized, malformed or contradictory."""
    try:
        serialized = json.dumps(bundle, sort_keys=True, ensure_ascii=False, allow_nan=False)
    except (ValueError, TypeError) as exc:
        raise KnowledgeError("JSON input required") from exc
    if len(serialized.encode("utf-8")) > MAX_BYTES:
        raise KnowledgeError("Research bundle exceeds byte limit")
    if type(bundle) is not dict or set(bundle) != BUNDLE_KEYS or bundle["schema"] != BUNDLE_SCHEMA:
        raise KnowledgeError("Invalid Gemini research bundle schema")
    if not isinstance(bundle["bundle_id"], str) or not IDENTITY.fullmatch(bundle["bundle_id"]):
        raise KnowledgeError("Invalid bundle ID")
    if not isinstance(bundle["domain"], str) or not IDENTITY.fullmatch(bundle["domain"]):
        raise KnowledgeError("Invalid domain")
    if bundle["producer"] != "Gemini" or not isinstance(bundle["research_question"], str):
        raise KnowledgeError("Unrecognized producer or question")
    _clean_text(bundle["research_question"], "research question", 500)
    created_at = utc(bundle["created_at"])
    current_time = ledger.clock()
    if current_time.tzinfo is None or created_at > current_time.astimezone(timezone.utc):
        raise KnowledgeError("Bundle timestamp is in the future")
    claims = bundle["claims"]
    if type(claims) is not list or not 1 <= len(claims) <= MAX_CLAIMS:
        raise KnowledgeError("Must supply 1–50 research claims")
    digest = content_hash(bundle)
    sources = {**(source_catalog or {}), **ledger.sources}
    staged, ids, new_sources = [], set(), {}
    for claim in claims:
        if type(claim) is not dict or set(claim) != CLAIM_KEYS:
            raise KnowledgeError("Research claim contains missing or extra keys")
        ident = claim["claim_id"]
        if not isinstance(ident, str) or not IDENTITY.fullmatch(ident):
            raise KnowledgeError("Invalid claim ID")
        note_id = f"gemini:{bundle['bundle_id']}:{ident}"
        if len(note_id) > 100 or note_id in ids:
            raise KnowledgeError("Claim collision or oversized ID")
        ids.add(note_id)
        sid = claim["source_id"]
        if not isinstance(sid, str) or sid not in sources:
            raise KnowledgeError("Source ID must be pre-registered in an approved source catalog")
        source = validate_source(sources[sid])
        if source["domain"] not in (bundle["domain"], "core"):
            raise KnowledgeError("Cross-domain citation denied")
        if source["review_status"] != "REVIEWED" or source["rights"] not in (
                "RETRIEVAL_ALLOWED", "TRAINING_ALLOWED"):
            raise KnowledgeError("Unreviewed or unlicensed source denied")
        if sid not in ledger.sources:
            new_sources[sid] = source
        if claim["kind"] not in ALLOWED_KINDS:
            raise KnowledgeError("Unknown research note kind")
        claim_text = _clean_text(claim["claim"], "claim")
        counter = _clean_text(claim["counterargument"], "counterargument")
        falsifier = _clean_text(claim["falsification_test"], "falsification test")
        location = _clean_text(claim["source_locator"], "source locator", 300)
        if claim["published_at"] is not None:
            if not isinstance(claim["published_at"], str) or utc(claim["published_at"]) > created_at:
                raise KnowledgeError("Source publication later than research creation")
        statement = (
            "UNVERIFIED GEMINI RESEARCH PROPOSAL\n"
            "Claim: " + claim_text + "\n"
            "Counterargument: " + counter + "\n"
            "Falsification: " + falsifier
        )
        if len(statement) > 5000:
            raise KnowledgeError("Evidence statement too long")
        locator = f"bundle={bundle['bundle_id']} sha256={digest} | {location}"
        if len(locator) > 500:
            raise KnowledgeError("Locator too long")
        existing = ledger.notes.get(note_id)
        if existing is not None and not _existing_matches(
                existing, source_id=sid, domain=bundle["domain"], statement=statement,
                locator=locator, published_at=claim["published_at"]):
            raise KnowledgeError("Previously ingested claim ID has conflicting content")
        staged.append({
            "note_id": note_id, "source_id": sid, "domain": bundle["domain"],
            "note_type": claim["kind"], "statement": statement, "locator": locator,
            "published_at": claim["published_at"], "skipped": existing is not None
        })
    return {
        "schema": "GenesisGeminiIntakePlan/1",
        "bundle_id": bundle["bundle_id"],
        "domain": bundle["domain"],
        "bundle_hash": digest,
        "sources_to_register": list(new_sources.values()),
        "claims": staged,
        "total": len(staged),
        "already_present": sum(x["skipped"] for x in staged),
        "training_authorized": False,
        "source_verified_independently": False,
        "network_accessed": False
    }


def import_bundle(bundle: dict, ledger: KnowledgeLedger,
                  source_catalog: dict[str, dict] | None = None,
                  *, commit: bool = False) -> dict:
    plan = prepare_bundle(bundle, ledger, source_catalog)
    if not commit:
        return {k: v for k, v in plan.items() if k not in ("claims", "sources_to_register")} | {
            "status": "DRY_RUN", "new_sources": len(plan["sources_to_register"]),
            "new_notes": plan["total"] - plan["already_present"]}
    # The underlying ledger is single-writer. Preflight avoids *validation*
    # partial writes, not disk failure mid-commit. Treat its tip as an audit log,
    # not as a database transaction or cryptographically witnessed custody.
    for source in plan["sources_to_register"]:
        ledger.register_source(source)
    accepted = 0
    for note in plan["claims"]:
        if note["skipped"]:
            continue
        ledger.record_note(**{k: v for k, v in note.items() if k != "skipped"})
        accepted += 1
    return {
        "schema": "GenesisGeminiIntakeReceipt/1",
        "status": "UNVERIFIED_RESEARCH_INTAKE",
        "bundle_id": plan["bundle_id"],
        "bundle_hash": plan["bundle_hash"],
        "domain": plan["domain"],
        "new_notes": accepted,
        "skipped": plan["already_present"],
        "source_verification": "NOT_PERFORMED",
        "training_authorized": False,
        "model_inference_performed": False,
        "financial_action_performed": False,
        "ledger": ledger.integrity(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Untrusted Gemini research JSON -> offline Genesis inbox")
    parser.add_argument("bundle", type=Path, help="Local JSON export; does not fetch Drive")
    parser.add_argument("--ledger", type=Path, required=True, help="Local append-only JSONL knowledge ledger")
    parser.add_argument("--sources", type=Path, default=Path(__file__).parent / "seeds/source-register.json")
    parser.add_argument("--commit", action="store_true", help="Write unverified notes; default is dry-run")
    args = parser.parse_args()
    if args.bundle.stat().st_size > MAX_BYTES:
        parser.error("JSON bundle too large")
    data = json.loads(args.bundle.read_text(encoding="utf-8"))
    sources = json.loads(args.sources.read_text(encoding="utf-8"))["entries"]
    catalog = {x["source_id"]: validate_source(x) for x in sources}
    ledger = KnowledgeLedger(args.ledger)
    print(json.dumps(import_bundle(data, ledger, catalog, commit=args.commit),
                     ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
