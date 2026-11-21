"""Minimal domain-scoped, append-only Genesis knowledge ledger.

No network access, model inference, autonomous training, or market orders.
Single-writer local research utility; not a tamper-proof external custody service.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
from typing import Callable


class KnowledgeError(ValueError):
    """Invalid evidence, rights, time, scope, or ledger integrity."""


SOURCE_SCHEMA = "GenesisSource/1"
NOTE_SCHEMA = "GenesisEvidenceNote/1"
EVENT_SCHEMA = "GenesisKnowledgeEvent/1"

SOURCE_FIELDS = frozenset({
    "schema", "source_id", "title", "url", "domain", "source_class",
    "rights", "review_status"
})
SOURCE_CLASSES = frozenset({
    "USER_DOCUMENT", "REGULATOR", "EXCHANGE", "ACADEMIC",
    "BOOK_METADATA", "INTERVIEW", "PUBLIC_FILING", "NEWS", "OTHER"
})
RIGHTS = frozenset({
    "REFERENCE_ONLY", "RETRIEVAL_ALLOWED", "TRAINING_ALLOWED", "BLOCKED"
})
SOURCE_STATUS = frozenset({"UNREVIEWED", "REVIEWED", "REJECTED"})
NOTE_TYPES = frozenset({
    "HYPOTHESIS", "HISTORICAL_CASE", "CAUTION",
    "MARKET_STRUCTURE", "SOURCE_SUMMARY", "COUNTEREVIDENCE"
})
IDENTIFIER = re.compile(r"^[a-zA-Z0-9_.:-]{1,100}$")


def _canonical(value: object) -> bytes:
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True,
        separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def content_hash(value: object) -> str:
    return hashlib.sha256(_canonical(value)).hexdigest()


def utc(value: str) -> datetime:
    if not isinstance(value, str) or not value:
        raise KnowledgeError("UTC timestamp required")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise KnowledgeError("Invalid timestamp") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise KnowledgeError("Timezone-aware timestamp required")
    return parsed.astimezone(timezone.utc)


def _now(clock: Callable[[], datetime]) -> str:
    moment = clock()
    if not isinstance(moment, datetime) or moment.tzinfo is None:
        raise KnowledgeError("Clock must return a timezone-aware datetime")
    return moment.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def validate_source(source: dict) -> dict:
    if not isinstance(source, dict) or frozenset(source) != SOURCE_FIELDS:
        raise KnowledgeError("Incorrect GenesisSource/1 fields")
    if source["schema"] != SOURCE_SCHEMA:
        raise KnowledgeError("Unsupported source schema")
    for key in ("source_id", "domain"):
        if not isinstance(source[key], str) or not IDENTIFIER.fullmatch(source[key]):
            raise KnowledgeError("Invalid " + key)
    if not isinstance(source["title"], str) or not source["title"].strip() or len(source["title"]) > 256:
        raise KnowledgeError("Invalid source title")
    if not isinstance(source["url"], str) or not (
        source["url"].startswith("https://") and len(source["url"]) <= 2048
    ):
        raise KnowledgeError("Expected a reference HTTPS URL, not arbitrary code or a local file")
    if source["source_class"] not in SOURCE_CLASSES:
        raise KnowledgeError("Unknown source class")
    if source["rights"] not in RIGHTS:
        raise KnowledgeError("Unknown rights status")
    if source["review_status"] not in SOURCE_STATUS:
        raise KnowledgeError("Unknown source review status")
    return json.loads(_canonical(source))


class KnowledgeLedger:
    """Single-writer research ledger, with explicit evidence time and domain gates.

    Chain hashes reveal accidental file edits if externally anchored. They do not
    secure the file against an attacker who rewrites the whole chain.
    """

    def __init__(self, path: str | Path, clock: Callable[[], datetime] | None = None):
        self.path = Path(path)
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.events: list[dict] = []
        self.sources: dict[str, dict] = {}
        self.notes: dict[str, dict] = {}
        self._read()

    def _read(self) -> None:
        if not self.path.exists():
            return
        prior = "0" * 64
        with self.path.open("r", encoding="utf-8") as stream:
            for line_number, line in enumerate(stream, 1):
                try:
                    event = json.loads(line)
                    digest = event.pop("hash")
                    if (event["schema"] != EVENT_SCHEMA or
                        event["sequence"] != line_number or
                        event["previous_hash"] != prior or
                        content_hash(event) != digest):
                        raise KnowledgeError("Event chain mismatch")
                    event["hash"] = digest
                    self._apply(event)
                    self.events.append(event)
                    prior = digest
                except (ValueError, KeyError, TypeError) as exc:
                    raise KnowledgeError(f"Invalid ledger at line {line_number}") from exc

    def _apply(self, event: dict) -> None:
        payload = event["payload"]
        if event["event_type"] == "SOURCE_REGISTERED":
            source = validate_source(payload)
            if source["source_id"] in self.sources:
                raise KnowledgeError("Duplicate source ID")
            if source["domain"] != event["domain"]:
                raise KnowledgeError("Source domain mismatch")
            self.sources[source["source_id"]] = source
        elif event["event_type"] == "NOTE_RECORDED":
            required = {"schema", "note_id", "source_id", "domain", "note_type",
                        "statement", "locator", "published_at", "review_status", "training_eligible"}
            if set(payload) != required or payload["schema"] != NOTE_SCHEMA:
                raise KnowledgeError("Unsupported evidence note schema")
            if payload["review_status"] != "UNVERIFIED" or payload["training_eligible"] is not False:
                raise KnowledgeError("Research notes cannot self-certify or enter training")
            if not isinstance(payload["note_id"], str) or not IDENTIFIER.fullmatch(payload["note_id"]):
                raise KnowledgeError("Invalid note identifier")
            if payload["note_id"] in self.notes:
                raise KnowledgeError("Duplicate note ID")
            source = self.sources.get(payload["source_id"])
            if source is None or source["rights"] == "BLOCKED":
                raise KnowledgeError("Missing or blocked source")
            if payload["domain"] != event["domain"]:
                raise KnowledgeError("Note domain mismatch")
            if source["domain"] not in (payload["domain"], "core"):
                raise KnowledgeError("Cross-domain knowledge mixing denied")
            if payload["note_type"] not in NOTE_TYPES or not payload["statement"].strip():
                raise KnowledgeError("Invalid research note")
            if payload["published_at"] is not None and utc(payload["published_at"]) > utc(event["recorded_at"]):
                raise KnowledgeError("Future publication cannot be observed")
            self.notes[payload["note_id"]] = {
                "event": event, "note": payload,
            }
        elif event["event_type"] == "FETCH_PROPOSED":
            if (set(payload) != {"source_id", "reason", "network_executed"} or
                payload["network_executed"] is not False or
                not isinstance(payload.get("source_id"), str) or
                not isinstance(payload.get("reason"), str) or not payload["reason"]):
                raise KnowledgeError("Invalid fetch proposal")
            source = self.sources.get(payload["source_id"])
            if not source or source["domain"] not in (event["domain"], "core"):
                raise KnowledgeError("Unauthorized fetch proposal")
        else:
            raise KnowledgeError("Unsupported event type")

    def _append(self, event_type: str, domain: str, payload: dict) -> dict:
        if not IDENTIFIER.fullmatch(domain):
            raise KnowledgeError("Invalid domain")
        event = {
            "schema": EVENT_SCHEMA,
            "sequence": len(self.events) + 1,
            "previous_hash": self.events[-1]["hash"] if self.events else "0" * 64,
            "recorded_at": _now(self.clock),
            "domain": domain,
            "event_type": event_type,
            "payload": json.loads(_canonical(payload)),
        }
        digest = content_hash(event)
        event["hash"] = digest
        # Validate before committing the line. Ledger is intended for one writer.
        self._apply(event)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as stream:
            stream.write(_canonical(event).decode("utf-8") + "\n")
            stream.flush()
            os.fsync(stream.fileno())
        self.events.append(event)
        return json.loads(_canonical(event))

    def register_source(self, source: dict) -> dict:
        source = validate_source(source)
        return self._append("SOURCE_REGISTERED", source["domain"], source)

    def record_note(
        self, *, note_id: str, source_id: str, domain: str,
        note_type: str, statement: str, locator: str,
        published_at: str | None = None,
    ) -> dict:
        if not IDENTIFIER.fullmatch(note_id):
            raise KnowledgeError("Invalid note ID")
        if not isinstance(statement, str) or not statement.strip() or len(statement) > 5000:
            raise KnowledgeError("Invalid statement")
        if not isinstance(locator, str) or not locator.strip() or len(locator) > 500:
            raise KnowledgeError("Source locator required")
        payload = {
            "schema": NOTE_SCHEMA,
            "note_id": note_id,
            "source_id": source_id,
            "domain": domain,
            "note_type": note_type,
            "statement": statement,
            "locator": locator,
            "published_at": published_at,
            "review_status": "UNVERIFIED",
            "training_eligible": False,
        }
        return self._append("NOTE_RECORDED", domain, payload)

    def propose_fetch(self, *, domain: str, source_id: str, reason: str) -> dict:
        """Record a proposed retrieval; deliberately performs no network request."""
        if not isinstance(reason, str) or not reason.strip() or len(reason) > 600:
            raise KnowledgeError("Reason required")
        return self._append("FETCH_PROPOSED", domain, {
            "source_id": source_id, "reason": reason,
            "network_executed": False,
        })

    def retrieve(self, *, domain: str, query: str, as_of: str, limit: int = 20) -> list[dict]:
        if not IDENTIFIER.fullmatch(domain) or not isinstance(query, str):
            raise KnowledgeError("Invalid query")
        if type(limit) is not int or not 1 <= limit <= 100:
            raise KnowledgeError("Invalid retrieval limit")
        cutoff = utc(as_of)
        terms = {word.lower() for word in re.findall(r"[A-Za-z0-9]+", query) if len(word) > 2}
        results = []
        for item in self.notes.values():
            event, note = item["event"], item["note"]
            source = self.sources[note["source_id"]]
            if note["domain"] != domain and note["domain"] != "core":
                continue
            if source["rights"] not in {"RETRIEVAL_ALLOWED", "TRAINING_ALLOWED"}:
                continue
            if utc(event["recorded_at"]) > cutoff:
                continue
            if note["published_at"] is not None and utc(note["published_at"]) > cutoff:
                continue
            content = (note["statement"] + " " + source["title"]).lower()
            if terms and not all(term in content for term in terms):
                continue
            results.append({
                **json.loads(_canonical(note)),
                "first_observed_at": event["recorded_at"],
                "source_url": source["url"],
                "source_rights": source["rights"],
                "event_hash": event["hash"],
            })
            if len(results) >= limit:
                break
        return results

    def integrity(self) -> dict:
        """Return an external-manifest-ready tip; does not imply independent custody."""
        return {
            "event_count": len(self.events),
            "tip_hash": self.events[-1]["hash"] if self.events else "0" * 64,
            "source_count": len(self.sources),
            "note_count": len(self.notes),
            "training_runs_started": 0,
            "network_fetches_started": 0,
        }
