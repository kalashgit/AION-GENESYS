"""Read-only bridge from Genesis knowledge ledger into existing Genesis EvidenceGate.

No edits to the extracted Genesis core, no model calls or training.
The bridge never constructs host_verified facts from Gemini-supplied prose.
"""
from __future__ import annotations

from pathlib import Path
import sys

from .registry import KnowledgeError, KnowledgeLedger, utc

ROOT = Path(__file__).resolve().parents[1]
GENESIS_VENDOR = ROOT / "vendor" / "genesys"
if str(GENESIS_VENDOR) not in sys.path:
    sys.path.insert(0, str(GENESIS_VENDOR))

from aion_genesis.learning_v3.grounding import EvidenceFact, EvidenceGate  # noqa: E402


def academy_evidence_view(ledger: KnowledgeLedger, *, domain: str,
                          as_of: str, limit: int = 50,
                          ttl_seconds: int = 86400) -> dict:
    """Create bounded advisory Genesis assessments for eligible reference notes.

    Trust remains reported; EvidenceGate will not return supported without a
    separate privileged host-verification path, which this module does not have.
    """
    cutoff = utc(as_of)
    if type(ttl_seconds) is not int or not 1 <= ttl_seconds <= 86400 * 30:
        raise KnowledgeError("Invalid advisory evidence TTL")
    if type(limit) is not int or not 1 <= limit <= 100:
        raise KnowledgeError("Invalid retrieval limit")
    gate = EvidenceGate(domain)
    notes = ledger.retrieve(domain=domain, query="", as_of=as_of, limit=limit)
    result = []
    for note in notes:
        observed = int(utc(note["first_observed_at"]).timestamp())
        cutoff_tick = int(cutoff.timestamp())
        topic = note["note_id"]
        source_ref = "r:" + note["event_hash"][:48]
        fact = EvidenceFact(
            scope=domain, topic=topic,
            value="claim:" + note["event_hash"][:48],
            source_ref=source_ref,
            revision=1,
            observed_tick=observed,
            expires_tick=observed + ttl_seconds,
            trust="reported",
        )
        gate.observe(fact)
        assessment = gate.assess(topic, cutoff_tick)
        if assessment.state not in ("unverified", "stale"):
            raise KnowledgeError("External research must never become host-verified")
        result.append({
            "note_id": note["note_id"],
            "state": assessment.state,
            "source_refs": list(assessment.source_refs),
            "first_observed_at": note["first_observed_at"],
            "source_url": note["source_url"],
            "source_locator": note["locator"],
            "research_statement": note["statement"],
            "model_training_eligible": False,
            "financial_action_authorized": False,
        })
    return {
        "schema": "GenesisAcademyResearchView/1",
        "domain": domain,
        "as_of": cutoff.isoformat(),
        "records": result,
        "advisory_only": True,
        "evidence_independently_verified": False,
        "academy_training_performed": False,
    }
