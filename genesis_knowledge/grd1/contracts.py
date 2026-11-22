"""Versioned immutable GRD-1 contracts. Decimal strings; explicit UTC; no source approvals."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import re
from typing import Mapping

from ..registry import KnowledgeError, content_hash, validate_source


class GRD1Error(KnowledgeError):
    pass


def timestamp(value: str) -> datetime:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z", value):
        raise GRD1Error("MALFORMED_UTC_TIMESTAMP")
    try:
        return datetime.fromisoformat(value[:-1] + "+00:00")
    except ValueError as exc:
        raise GRD1Error("MALFORMED_UTC_TIMESTAMP") from exc


def number(value: str, *, positive=False, signed=False) -> Decimal:
    if not isinstance(value, str) or len(value) > 40 or not re.fullmatch(r"-?(?:0|[1-9]\d{0,16})(?:\.\d{1,12})?", value):
        raise GRD1Error("FINITE_DECIMAL_STRING_REQUIRED")
    try:
        result = Decimal(value)
    except InvalidOperation as exc:
        raise GRD1Error("FINITE_DECIMAL_STRING_REQUIRED") from exc
    if not result.is_finite() or (positive and result <= 0) or (not signed and result < 0):
        raise GRD1Error("INVALID_PRICE_OR_MEASUREMENT")
    return result


def identifier(value: str):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}", value):
        raise GRD1Error("INVALID_IDENTIFIER")


def text(value: str, maxlen=2000):
    if not isinstance(value, str) or not value.strip() or len(value) > maxlen:
        raise GRD1Error("MISSING_OR_INVALID_RESEARCH_TEXT")


def authorize(source_id: str, domain: str, sources: Mapping[str, dict]):
    if domain != "oracle":
        raise GRD1Error("CROSS_DOMAIN_DENIED")
    if source_id not in sources:
        raise GRD1Error("UNREGISTERED_SOURCE:" + str(source_id))
    source = validate_source(sources[source_id])
    if source["source_id"] != source_id or source["domain"] not in (domain, "core"):
        raise GRD1Error("SOURCE_DOMAIN_OR_ID_MISMATCH")
    if source["review_status"] != "REVIEWED" or source["rights"] not in ("RETRIEVAL_ALLOWED", "TRAINING_ALLOWED"):
        raise GRD1Error("SOURCE_RIGHTS_NOT_AUTHORIZED")
    return source


@dataclass(frozen=True)
class MarketBar:
    schema: str
    record_id: str
    domain: str
    source_id: str
    source_rights: str
    data_class: str
    instrument: str
    venue: str
    product: str
    quote_currency: str
    quote_basis: str
    interval_seconds: int
    bar_open_utc: str
    bar_close_utc: str
    first_observed_utc: str
    ingested_utc: str
    source_published_utc: str | None
    completed: bool
    revision: int
    open: str
    high: str
    low: str
    close: str
    volume: str | None
    spread_bps: str | None
    quality_flags: tuple[str, ...]
    source_locator: str
    provenance_hash: str


@dataclass(frozen=True)
class FutureOutcome:
    schema: str
    record_id: str
    domain: str
    source_id: str
    source_rights: str
    data_class: str
    decision_bar_id: str
    decision_utc: str
    window_start_utc: str
    window_end_utc: str
    observed_utc: str
    ingested_utc: str
    metric: str
    measured_value: str | None
    source_locator: str
    provenance_hash: str


@dataclass(frozen=True)
class ResearchHypothesis:
    schema: str
    record_id: str
    domain: str
    source_id: str
    source_rights: str
    sequence_family: str
    lookback_bars: int
    minimum_wick_body_ratio: str
    minimum_body: str
    max_spread_bps: str
    max_total_cost_bps: str
    stale_after_seconds: int
    counterargument: str
    falsification_test: str
    verification_status: str
    created_utc: str
    published_utc: str | None
    first_observed_utc: str
    ingested_utc: str
    source_locator: str
    provenance_hash: str


@dataclass(frozen=True)
class DatasetManifest:
    schema: str
    dataset_id: str
    input_sha256: str
    accepted_record_hashes: tuple[str, ...]
    output_hashes: tuple[tuple[str, str], ...]
    split_boundaries: tuple[str, str, str, str]
    embargo_seconds: int
    exclusions: tuple[tuple[str, str], ...]
    reproducibility: tuple[tuple[str, str], ...]
    manifest_hash: str


RECORDS = {"GRD1MarketBar/1": MarketBar, "GRD1FutureOutcome/1": FutureOutcome,
           "GRD1ResearchHypothesis/1": ResearchHypothesis}


def seal(body: dict) -> dict:
    """For owned fixture construction only; hashing does not authenticate a source."""
    return {**body, "provenance_hash": content_hash(body)}


def parse_record(value: dict, sources: Mapping[str, dict]):
    try:
        return _parse_record(value, sources)
    except GRD1Error:
        raise
    except (ValueError, TypeError, KeyError, OverflowError) as exc:
        raise GRD1Error("MALFORMED_RECORD:" + type(exc).__name__) from exc


def _parse_record(value: dict, sources: Mapping[str, dict]):
    if type(value) is not dict or value.get("schema") not in RECORDS:
        raise GRD1Error("UNKNOWN_GRD1_SCHEMA")
    cls = RECORDS[value["schema"]]
    if set(value) != set(cls.__dataclass_fields__):
        raise GRD1Error("MISSING_OR_UNKNOWN_FIELDS")
    identifier(value["record_id"])
    authorize(value["source_id"], value["domain"], sources)
    text(value["source_locator"], 500)
    digest = value["provenance_hash"]
    if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest) or content_hash({k:v for k,v in value.items() if k != "provenance_hash"}) != digest:
        raise GRD1Error("PROVENANCE_HASH_MISMATCH")
    if cls is ResearchHypothesis:
        if value["source_rights"] != "RESEARCH_REFERENCE_ONLY" or value["verification_status"] != "UNVERIFIED":
            raise GRD1Error("HYPOTHESIS_CANNOT_SELF_VERIFY_OR_GRANT_TRAINING")
        if value["sequence_family"] != "DOWNSIDE_WICK_SWEEP_RECLAIM":
            raise GRD1Error("UNSUPPORTED_SEQUENCE_FAMILY")
        for name in ("lookback_bars", "stale_after_seconds"):
            if type(value[name]) is not int or not 1 <= value[name] <= (100 if name == "lookback_bars" else 86400):
                raise GRD1Error("INVALID_BOUNDED_RULE")
        for name in ("minimum_wick_body_ratio", "minimum_body", "max_spread_bps", "max_total_cost_bps"):
            number(value[name], positive=name in ("minimum_body", "minimum_wick_body_ratio"))
        text(value["counterargument"]); text(value["falsification_test"])
        created, first, ingested = (timestamp(value[x]) for x in ("created_utc", "first_observed_utc", "ingested_utc"))
        if created > first or first > ingested or (value["published_utc"] is not None and timestamp(value["published_utc"]) > created):
            raise GRD1Error("PROVENANCE_TIMESTAMP_DISCREPANCY")
    else:
        if value["source_rights"] != "SYNTHETIC_TEST_ONLY" or value["data_class"] != "SYNTHETIC":
            raise GRD1Error("ONLY_EXPLICIT_SYNTHETIC_FIXTURES_ALLOWED")
        if cls is MarketBar:
            for name in ("instrument", "venue", "quote_currency"): identifier(value[name])
            if value["product"] != "SPOT" or value["quote_basis"] not in ("TRADE_LAST", "BID", "ASK", "MID"):
                raise GRD1Error("UNSUPPORTED_PRODUCT_OR_BASIS")
            if type(value["interval_seconds"]) is not int or not 1 <= value["interval_seconds"] <= 86400:
                raise GRD1Error("INVALID_INTERVAL")
            if type(value["revision"]) is not int or value["revision"] < 0 or type(value["completed"]) is not bool:
                raise GRD1Error("INVALID_COMPLETION_OR_REVISION")
            opened, closed, first, ingested = (timestamp(value[x]) for x in ("bar_open_utc","bar_close_utc","first_observed_utc","ingested_utc"))
            epoch_delta = opened - datetime(1970, 1, 1, tzinfo=timezone.utc)
            epoch_us = (epoch_delta.days * 86400 + epoch_delta.seconds) * 1_000_000 + epoch_delta.microseconds
            if ((closed-opened).total_seconds() != value["interval_seconds"] or
                epoch_us % (value["interval_seconds"] * 1_000_000)):
                raise GRD1Error("BAR_INTERVAL_OR_ALIGNMENT_MISMATCH")
            if first > ingested or (value["completed"] and closed > first):
                raise GRD1Error("PROVENANCE_TIMESTAMP_DISCREPANCY")
            if value["source_published_utc"] is not None:
                published = timestamp(value["source_published_utc"])
                if published > first or (value["completed"] and published < closed):
                    raise GRD1Error("PROVENANCE_TIMESTAMP_DISCREPANCY")
            o,h,l,c = (number(value[k], positive=True) for k in ("open","high","low","close"))
            if h < max(o,c,l) or l > min(o,c): raise GRD1Error("INVALID_OHLC")
            if value["volume"] is not None:
                number(value["volume"])
                if value["quote_basis"] != "TRADE_LAST": raise GRD1Error("QUOTE_UPDATES_CANNOT_HAVE_TRADE_VOLUME")
            if value["spread_bps"] is not None: number(value["spread_bps"])
            flags = value["quality_flags"]
            allowed = {"SYNTHETIC_FIXTURE","COVERAGE_UNKNOWN","CLOCK_UNVERIFIED","VOLUME_UNKNOWN","SPREAD_UNKNOWN"}
            if type(flags) not in (list, tuple) or len(set(flags)) != len(flags) or not set(flags) <= allowed or not {"SYNTHETIC_FIXTURE","COVERAGE_UNKNOWN","CLOCK_UNVERIFIED"} <= set(flags):
                raise GRD1Error("INVALID_OR_MISSING_QUALITY_FLAGS")
            if (value["volume"] is None and "VOLUME_UNKNOWN" not in flags) or (value["spread_bps"] is None and "SPREAD_UNKNOWN" not in flags):
                raise GRD1Error("MISSING_INFORMATION_MUST_BE_EXPLICIT")
        else:
            identifier(value["decision_bar_id"])
            decision, start, end, seen, ingested = (timestamp(value[k]) for k in ("decision_utc","window_start_utc","window_end_utc","observed_utc","ingested_utc"))
            if not decision <= start < end <= seen <= ingested:
                raise GRD1Error("OUTCOME_WINDOW_OR_OBSERVATION_DISCREPANCY")
            if value["metric"] != "GROSS_RETURN_BPS": raise GRD1Error("UNSUPPORTED_OUTCOME_METRIC")
            if value["measured_value"] is not None: number(value["measured_value"], signed=True)
    body = dict(value)
    if cls is MarketBar: body["quality_flags"] = tuple(body["quality_flags"])
    return cls(**body)


def parse_manifest(value: dict) -> DatasetManifest:
    try:
        return _parse_manifest(value)
    except GRD1Error:
        raise
    except (ValueError, TypeError, KeyError, OverflowError) as exc:
        raise GRD1Error("MALFORMED_MANIFEST:" + type(exc).__name__) from exc


def _parse_manifest(value: dict) -> DatasetManifest:
    if type(value) is not dict or set(value) != set(DatasetManifest.__dataclass_fields__) or value["schema"] != "GRD1DatasetManifest/1":
        raise GRD1Error("INVALID_DATASET_MANIFEST")
    for name in ("accepted_record_hashes", "output_hashes", "split_boundaries", "exclusions", "reproducibility"):
        if type(value[name]) not in (list, tuple):
            raise GRD1Error("INVALID_MANIFEST_COLLECTION")
    for name in ("output_hashes", "exclusions", "reproducibility"):
        if any(type(pair) not in (list,tuple) or len(pair) != 2 or any(not isinstance(s,str) or not s for s in pair) for pair in value[name]):
            raise GRD1Error("INVALID_MANIFEST_PAIRS")
        if len({p[0] for p in value[name]}) != len(value[name]):
            raise GRD1Error("DUPLICATE_MANIFEST_KEY")
    if len(set(value["accepted_record_hashes"])) != len(value["accepted_record_hashes"]):
        raise GRD1Error("DUPLICATE_ACCEPTED_RECORD_HASH")
    if content_hash({k:v for k,v in value.items() if k != "manifest_hash"}) != value["manifest_hash"]:
        raise GRD1Error("MANIFEST_HASH_MISMATCH")
    for h in [value["input_sha256"], value["manifest_hash"], *value["accepted_record_hashes"], *[x[1] for x in value["output_hashes"]]]:
        if not isinstance(h,str) or not re.fullmatch(r"[a-f0-9]{64}",h): raise GRD1Error("INVALID_MANIFEST_DIGEST")
    if type(value["embargo_seconds"]) is not int or not 0 <= value["embargo_seconds"] <= 86400:
        raise GRD1Error("INVALID_EMBARGO")
    bounds = value["split_boundaries"]
    if len(bounds) != 4 or any(timestamp(a) >= timestamp(b) for a,b in zip(bounds,bounds[1:])):
        raise GRD1Error("INVALID_CHRONOLOGICAL_BOUNDARIES")
    if value["dataset_id"] != "grd1:" + value["input_sha256"][:24]: raise GRD1Error("DATASET_ID_MISMATCH")
    body=dict(value)
    for name in ("accepted_record_hashes","split_boundaries"): body[name]=tuple(body[name])
    for name in ("output_hashes","exclusions","reproducibility"): body[name]=tuple(tuple(x) for x in body[name])
    return DatasetManifest(**body)
