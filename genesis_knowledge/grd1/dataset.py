"""Offline JSONL intake, conservative chronological purging and reproducible exports."""
from __future__ import annotations

from dataclasses import asdict
from datetime import timedelta
import hashlib
import json
from pathlib import Path

from .contracts import (GRD1Error, MarketBar, FutureOutcome, ResearchHypothesis,
                        parse_record, parse_manifest, timestamp)
from ..registry import content_hash

ALGORITHM = "grd1-intake-split/1"
PARTITIONS = ("train", "validation", "test")


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise GRD1Error("DUPLICATE_JSON_KEY")
        result[key] = value
    return result


def _constant(_):
    raise GRD1Error("NONFINITE_JSON_NUMBER")


def loads(raw):
    return json.loads(raw, object_pairs_hook=_pairs, parse_constant=_constant)


def bar_key(bar):
    return (bar.source_id, bar.instrument, bar.venue, bar.product, bar.quote_currency,
            bar.quote_basis, bar.interval_seconds, timestamp(bar.bar_open_utc))


def feature_view(bars, cutoff):
    """Only immutable completed observations available at cutoff; never labels."""
    cut = timestamp(cutoff)
    latest = {}
    seen_revisions = {}
    for bar in bars:
        if not isinstance(bar, MarketBar):
            raise GRD1Error("FEATURES_REQUIRE_MARKET_BARS_ONLY")
        if (bar.completed and timestamp(bar.bar_close_utc) <= cut
                and timestamp(bar.first_observed_utc) <= cut and timestamp(bar.ingested_utc) <= cut):
            key = bar_key(bar)
            revision_key = (key, bar.revision)
            if revision_key in seen_revisions and seen_revisions[revision_key] != bar.provenance_hash:
                raise GRD1Error("CONFLICTING_FEATURE_BAR_REVISION")
            seen_revisions[revision_key] = bar.provenance_hash
            if key not in latest or bar.revision > latest[key].revision:
                latest[key] = bar
    ordered = sorted(latest.values(), key=lambda b: (timestamp(b.bar_close_utc), bar_key(b), b.record_id))
    return {"schema": "GRD1FeatureView/1", "decision_cutoff_utc": cutoff,
            "bars": [asdict(b) for b in ordered]}


def _boundaries(boundaries, embargo_seconds):
    if type(boundaries) not in (list, tuple) or len(boundaries) != 4:
        raise GRD1Error("FOUR_CHRONOLOGICAL_BOUNDARIES_REQUIRED")
    parsed = tuple(timestamp(x) for x in boundaries)
    if any(a >= b for a, b in zip(parsed, parsed[1:])):
        raise GRD1Error("INVALID_CHRONOLOGICAL_BOUNDARIES")
    if type(embargo_seconds) is not int or not 0 <= embargo_seconds <= 86400:
        raise GRD1Error("INVALID_EMBARGO")
    return parsed


def split_dataset(bars, outcomes, *, boundaries, embargo_seconds=0):
    """Half-open decision partitions; labels must end before end minus embargo.

    A later partition also starts after its embargo. Labels remain in a separate
    export. This is logical separation, NOT access-controlled holdout custody.
    """
    bounds = _boundaries(boundaries, embargo_seconds)
    delta = timedelta(seconds=embargo_seconds)
    result = {p: {"features": [], "labels": []} for p in PARTITIONS}
    exclusions = []
    by_id = {b.record_id: b for b in bars}
    for outcome in sorted(outcomes, key=lambda o: (timestamp(o.decision_utc), o.record_id)):
        decision = timestamp(outcome.decision_utc)
        index = next((i for i in range(3) if bounds[i] <= decision < bounds[i+1]), None)
        reason = None
        if index is None:
            reason = "OUTSIDE_SPLIT_BOUNDARIES"
        elif (index > 0 and decision < bounds[index] + delta):
            reason = "START_EMBARGO"
        elif timestamp(outcome.window_end_utc) >= bounds[index+1] - delta:
            reason = "PURGED_OVERLAPPING_OUTCOME_OR_END_EMBARGO"
        elif max(timestamp(outcome.observed_utc), timestamp(outcome.ingested_utc)) >= bounds[index+1] - delta:
            reason = "LABEL_NOT_AVAILABLE_BEFORE_PARTITION_END"
        elif outcome.decision_bar_id not in by_id:
            reason = "MISSING_DECISION_BAR"
        if reason:
            exclusions.append((outcome.record_id, reason))
            continue
        features = feature_view(bars, outcome.decision_utc)
        if outcome.decision_bar_id not in {b["record_id"] for b in features["bars"]}:
            exclusions.append((outcome.record_id, "DECISION_BAR_UNAVAILABLE_OR_SUPERSEDED"))
            continue
        part = result[PARTITIONS[index]]
        part["features"].append({"case_id": outcome.record_id, **features})
        part["labels"].append(asdict(outcome))
    return result, tuple(exclusions)


def import_jsonl(path, sources, *, boundaries, embargo_seconds=0, out_dir=None):
    _boundaries(boundaries, embargo_seconds)
    with Path(path).open("rb") as stream:
        raw_bytes = stream.read(4 * 1024 * 1024 + 1)
    if len(raw_bytes) > 4 * 1024 * 1024:
        raise GRD1Error("INPUT_SIZE_LIMIT")
    try:
        lines = raw_bytes.decode("utf-8").splitlines()
    except UnicodeDecodeError as exc:
        raise GRD1Error("UTF8_REQUIRED") from exc
    if len(lines) > 4096:
        raise GRD1Error("RECORD_COUNT_LIMIT")
    candidates, quarantined = [], []
    def reject(line, raw, reason):
        quarantined.append({"line": line, "reason": reason, "original_jsonl": raw,
                            "raw_sha256": hashlib.sha256(raw.encode()).hexdigest()})
    for line, raw in enumerate(lines, 1):
        try:
            if len(raw.encode()) > 16384:
                raise GRD1Error("RECORD_SIZE_LIMIT")
            record = parse_record(loads(raw), sources)
            candidates.append((line, raw, record))
        except (ValueError, TypeError, KeyError, OverflowError, RecursionError) as exc:
            reject(line, raw, str(exc) if isinstance(exc, GRD1Error) else "MALFORMED_RECORD:" + type(exc).__name__)
    # Preflight every identity before admitting anything; no first-writer wins.
    groups = {}
    for line, raw, rec in candidates:
        identities = [("id", rec.record_id)]
        if isinstance(rec, MarketBar):
            identities.append(("bar", *bar_key(rec), rec.revision))
        if isinstance(rec, FutureOutcome):
            identities.append(("outcome", rec.decision_bar_id, timestamp(rec.decision_utc), rec.metric))
        for key in identities:
            groups.setdefault(key, []).append((line, rec.provenance_hash))
    bad = {line for items in groups.values() if len({h for _, h in items}) > 1 for line, _ in items}
    accepted, seen, duplicates = [], set(), 0
    for line, raw, rec in candidates:
        if line in bad:
            reject(line, raw, "CONTRADICTORY_DUPLICATE_ID_OR_BAR")
        elif rec.provenance_hash in seen:
            duplicates += 1
        else:
            seen.add(rec.provenance_hash)
            accepted.append((line, raw, rec))
    bars = [r for _, _, r in accepted if isinstance(r, MarketBar)]
    bar_ids = {b.record_id: b for b in bars}
    final = []
    for line, raw, rec in accepted:
        if isinstance(rec, FutureOutcome):
            b = bar_ids.get(rec.decision_bar_id)
            if b is None or rec.decision_bar_id not in {x["record_id"] for x in feature_view(bars, rec.decision_utc)["bars"]}:
                reject(line, raw, "OUTCOME_REFERENCES_UNAVAILABLE_DECISION_BAR")
                continue
        final.append(rec)
    records = tuple(sorted(final, key=lambda r: (r.schema, r.record_id)))
    bars = tuple(r for r in records if isinstance(r, MarketBar))
    outcomes = tuple(r for r in records if isinstance(r, FutureOutcome))
    hypotheses = tuple(r for r in records if isinstance(r, ResearchHypothesis))
    splits, exclusions = split_dataset(bars, outcomes, boundaries=boundaries, embargo_seconds=embargo_seconds)
    files = {"bars.jsonl": [asdict(b) for b in bars], "future-outcomes.jsonl": [asdict(o) for o in outcomes],
             "hypotheses.jsonl": [asdict(h) for h in hypotheses],
             "quarantine.jsonl": sorted(quarantined, key=lambda q: q["line"])}
    for part, data in splits.items():
        files["features-" + part + ".jsonl"] = data["features"]
        files["labels-" + part + ".jsonl"] = data["labels"]
    payloads = {name: "".join(canonical(row) + "\n" for row in rows).encode() for name, rows in files.items()}
    payloads["input.jsonl"] = raw_bytes
    input_hash = hashlib.sha256(raw_bytes).hexdigest()
    manifest_body = {"schema": "GRD1DatasetManifest/1", "dataset_id": "grd1:" + input_hash[:24],
        "input_sha256": input_hash, "accepted_record_hashes": sorted(r.provenance_hash for r in records),
        "output_hashes": sorted((name, hashlib.sha256(data).hexdigest()) for name, data in payloads.items()),
        "split_boundaries": list(boundaries), "embargo_seconds": embargo_seconds,
        "exclusions": list(exclusions), "reproducibility": [("algorithm", ALGORITHM), ("seed", "none-deterministic"),
            ("source_register_sha256", content_hash(sources)), ("source_data", "SYNTHETIC_ONLY"),
            ("holdout_custody", "EXPERIMENTAL_SAME_PROCESS_NOT_SEALED"),
            ("duplicate_count", str(duplicates))]}
    manifest = parse_manifest({**manifest_body, "manifest_hash": content_hash(manifest_body)})
    if out_dir is not None:
        dest = Path(out_dir)
        dest.mkdir(parents=True, exist_ok=False)
        for name, data in payloads.items():
            (dest / name).write_bytes(data)
        (dest / "manifest.json").write_text(canonical(asdict(manifest)) + "\n", encoding="utf-8")
    return {"records": records, "bars": bars, "outcomes": outcomes, "hypotheses": hypotheses,
            "quarantine": tuple(files["quarantine.jsonl"]), "duplicate_count": duplicates,
            "splits": splits, "manifest": manifest}


def verify_export(directory):
    root = Path(directory)
    manifest = parse_manifest(loads((root / "manifest.json").read_text(encoding="utf-8")))
    expected = {"input.jsonl", "bars.jsonl", "future-outcomes.jsonl", "hypotheses.jsonl", "quarantine.jsonl"}
    expected |= {prefix + p + ".jsonl" for p in PARTITIONS for prefix in ("features-", "labels-")}
    if {name for name, _ in manifest.output_hashes} != expected or len(manifest.output_hashes) != len(expected):
        raise GRD1Error("INVALID_EXPORT_FILE_SET")
    for name, digest in manifest.output_hashes:
        path = root / name
        if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise GRD1Error("TAMPERED_EXPORT:" + name)
    if hashlib.sha256((root / "input.jsonl").read_bytes()).hexdigest() != manifest.input_sha256:
        raise GRD1Error("ORIGINAL_INPUT_HASH_MISMATCH")
    return manifest
