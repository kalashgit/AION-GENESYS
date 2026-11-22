"""Independent negative fixtures and exact cutoffs for the offline GRD-1 slice."""
from copy import deepcopy
from dataclasses import asdict, FrozenInstanceError, replace
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import json
import socket
import unittest
from unittest.mock import patch

from genesis_knowledge.grd1.contracts import GRD1Error, parse_record, parse_manifest, seal, timestamp
from genesis_knowledge.grd1.dataset import import_jsonl, feature_view, split_dataset, verify_export, canonical
from genesis_knowledge.grd1.fixture_builder import build_records, FIXTURE, BOUNDARIES
from genesis_knowledge.grd1.strategy import Costs, advise, evaluate_partition
from genesis_knowledge.grd1.__main__ import source_catalog, run_demo
from genesis_knowledge.registry import content_hash
from genesis_knowledge.academy_eval import curriculum_from_development


class GRD1Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.sources = source_catalog()
        self.raw = build_records()
        self.base = self.raw[0]
        self.hyp = parse_record(self.raw[43], self.sources)
        self.costs = Costs("GRD1Costs/1", "4", "2")

    def changed(self, value=None, **changes):
        body = {k:deepcopy(v) for k,v in (value or self.base).items() if k != "provenance_hash"}
        return seal({**body, **changes})

    def ingest(self, records=None, **kwargs):
        path = self.root / "input.jsonl"
        path.write_text("".join(canonical(r)+"\n" for r in (records if records is not None else self.raw)), encoding="utf-8")
        return import_jsonl(path, self.sources, boundaries=BOUNDARIES, embargo_seconds=30, **kwargs)

    def advisory(self, bars=None, cutoff="2026-11-22T00:04:05Z", **kwargs):
        values = bars if bars is not None else self.raw[:4]
        parsed = tuple(parse_record(v, self.sources) for v in values)
        return advise(bars=parsed, hypothesis=self.hyp, cutoff=cutoff,
                      costs=kwargs.get("costs", self.costs), sources=self.sources)

    def test_frozen_fixture_matches_owned_builder_exactly(self):
        expected = "".join(canonical(r)+"\n" for r in self.raw).encode()
        self.assertEqual(FIXTURE.read_bytes(), expected)

    def test_valid_contracts_are_frozen_and_original_times_preserved(self):
        bar = parse_record(self.base, self.sources)
        self.assertEqual(bar.bar_close_utc, self.base["bar_close_utc"])
        self.assertIsInstance(bar.quality_flags, tuple)
        with self.assertRaises(FrozenInstanceError):
            bar.close = "101"

    def test_ohlc_invalidity_rejected(self):
        for changes in ({"high":"98"}, {"low":"101"}, {"close":"102"}, {"open":"0"}, {"low":"-1"}):
            with self.subTest(changes=changes), self.assertRaises(GRD1Error):
                parse_record(self.changed(**changes), self.sources)

    def test_nonfinite_float_and_missing_prices_rejected(self):
        for value in ("NaN", "Infinity", "-Infinity", "1e9", None, 100.0, float("nan")):
            with self.subTest(value=value), self.assertRaises((GRD1Error, ValueError)):
                parse_record(self.changed(close=value), self.sources)

    def test_malformed_and_non_utc_timestamps_rejected(self):
        for value in (None, "2026-11-22", "2026-11-22T00:00:00", "2026-11-22T00:00:00+01:00", "2026-02-30T00:00:00Z"):
            with self.subTest(value=value), self.assertRaises(GRD1Error):
                parse_record(self.changed(first_observed_utc=value), self.sources)

    def test_missing_provenance_and_unexpected_fields_rejected(self):
        for field in ("source_id", "source_rights", "provenance_hash", "ingested_utc"):
            value = dict(self.base); del value[field]
            with self.subTest(field=field), self.assertRaises(GRD1Error):
                parse_record(value, self.sources)
        with self.assertRaises(GRD1Error):
            parse_record(self.changed(future_profit="999"), self.sources)

    def test_tampered_hash_rejected_even_when_price_valid(self):
        value = dict(self.base); value["close"] = "100.1"
        with self.assertRaisesRegex(GRD1Error, "HASH_MISMATCH"):
            parse_record(value, self.sources)

    def test_no_synthetic_data_can_claim_authenticated_market_status(self):
        for changes in ({"data_class":"AUTHENTICATED"}, {"source_rights":"LIVE_DATA_ALLOWED"},
                        {"quality_flags":["AUTHENTICATED"]}):
            with self.subTest(changes=changes), self.assertRaises(GRD1Error):
                parse_record(self.changed(**changes), self.sources)

    def test_unknown_and_unapproved_sources_rejected_without_registry_mutation(self):
        original = deepcopy(self.sources)
        for sid in ("trader-casebook-20", "coinbase-marketdata"):
            with self.assertRaises(GRD1Error):
                parse_record(self.changed(source_id=sid), self.sources)
        self.assertEqual(original, self.sources)

    def test_cross_domain_isolation(self):
        with self.assertRaisesRegex(GRD1Error, "CROSS_DOMAIN"):
            parse_record(self.changed(domain="tradeflow"), self.sources)

    def test_timestamp_discrepancy_quarantines_original_without_rewriting(self):
        value = self.changed(first_observed_utc="2026-11-22T00:00:59Z")
        result = self.ingest([value])
        self.assertEqual(len(result["records"]), 0)
        q = result["quarantine"][0]
        self.assertEqual(q["reason"], "PROVENANCE_TIMESTAMP_DISCREPANCY")
        self.assertEqual(json.loads(q["original_jsonl"])["first_observed_utc"], value["first_observed_utc"])

    def test_quotes_never_create_trade_volume(self):
        with self.assertRaisesRegex(GRD1Error, "QUOTE_UPDATES"):
            parse_record(self.changed(quote_basis="MID"), self.sources)

    def test_missing_volume_and_spread_require_explicit_flags(self):
        with self.assertRaises(GRD1Error):
            parse_record(self.changed(volume=None), self.sources)
        valid = self.changed(volume=None, spread_bps=None,
            quality_flags=self.base["quality_flags"]+["VOLUME_UNKNOWN","SPREAD_UNKNOWN"])
        parsed = parse_record(valid, self.sources)
        self.assertIsNone(parsed.volume)
        self.assertIsNone(parsed.spread_bps)

    def test_unknown_source_six_sentinels_quarantined_not_approved(self):
        result = self.ingest()
        self.assertEqual(len(result["records"]), 44)
        self.assertEqual(len(result["quarantine"]), 6)
        self.assertEqual({q["reason"] for q in result["quarantine"]}, {"UNREGISTERED_SOURCE:trader-casebook-20"})
        self.assertNotIn("trader-casebook-20", self.sources)

    def test_exact_duplicates_deduplicated(self):
        result = self.ingest([self.base, self.base])
        self.assertEqual(len(result["bars"]), 1)
        self.assertEqual(result["duplicate_count"], 1)

    def test_conflicting_duplicates_quarantine_both_regardless_of_order(self):
        other = self.changed(close="100.1")
        for records in ([self.base,other], [other,self.base]):
            result = self.ingest(records)
            self.assertEqual(len(result["records"]), 0)
            self.assertEqual(len(result["quarantine"]), 2)

    def test_same_bar_different_identifiers_cannot_evade_conflict(self):
        result = self.ingest([self.base, self.changed(record_id="evade",close="100.1")])
        self.assertEqual(len(result["quarantine"]), 2)
        with self.assertRaisesRegex(GRD1Error,"CONFLICTING_FEATURE"):
            feature_view([parse_record(self.base,self.sources),
                          parse_record(self.changed(close="100.1"),self.sources)],BOUNDARIES[-1])

    def test_json_duplicate_keys_and_nonfinite_numbers_quarantined(self):
        path = self.root / "invalid.jsonl"
        path.write_text('{"schema":"x","schema":"y"}\n{"price":NaN}\n{bad\n')
        result = import_jsonl(path, self.sources, boundaries=BOUNDARIES)
        self.assertEqual(len(result["quarantine"]), 3)
        self.assertEqual(len(result["records"]), 0)

    def test_cutoff_requires_close_first_observed_and_ingestion(self):
        bar = parse_record(self.base, self.sources)
        for cut, count in (("00:00:59",0),("00:01:00",0),("00:01:01",0),("00:01:02",1)):
            self.assertEqual(len(feature_view([bar], "2026-11-22T"+cut+"Z")["bars"]), count)

    def test_incomplete_bar_not_visible_even_after_close(self):
        bar = parse_record(self.changed(completed=False), self.sources)
        self.assertEqual(feature_view([bar], BOUNDARIES[-1])["bars"], [])

    def test_late_revision_cannot_rewrite_earlier_decision(self):
        original = parse_record(self.base, self.sources)
        correction = parse_record(self.changed(record_id="bar-00-r1", revision=1, close="100.1",
            first_observed_utc="2026-11-22T00:03:00Z", ingested_utc="2026-11-22T00:03:01Z"), self.sources)
        self.assertEqual(feature_view([correction,original], "2026-11-22T00:02:00Z")["bars"][0]["close"], "100")
        self.assertEqual(feature_view([original,correction], "2026-11-22T00:04:00Z")["bars"][0]["close"], "100.1")

    def test_future_outcome_not_accepted_as_feature(self):
        outcome = parse_record(self.raw[24], self.sources)
        with self.assertRaisesRegex(GRD1Error, "MARKET_BARS_ONLY"):
            feature_view([outcome], BOUNDARIES[-1])
        result = self.ingest()
        for part in result["splits"].values():
            self.assertNotIn("measured_value", canonical(part["features"]))
            self.assertNotIn("window_end_utc", canonical(part["features"]))

    def test_future_outcome_window_and_unavailable_decision_rejected(self):
        value = self.changed(self.raw[24], observed_utc="2026-11-22T00:04:00Z")
        with self.assertRaises(GRD1Error):
            parse_record(value, self.sources)
        future = self.changed(self.raw[24], decision_bar_id="bar-23")
        result = self.ingest(self.raw[:24]+[future])
        self.assertEqual(len(result["outcomes"]), 0)
        self.assertIn("UNAVAILABLE_DECISION_BAR", result["quarantine"][0]["reason"])

    def test_purging_and_embargo_leave_no_crossing_label_windows(self):
        result = self.ingest()
        self.assertEqual({p:len(s["features"]) for p,s in result["splits"].items()}, {"train":5,"validation":4,"test":6})
        self.assertEqual(len(result["manifest"].exclusions), 4)
        for index, part in enumerate(result["splits"].values()):
            for label in part["labels"]:
                self.assertLess(timestamp(label["window_end_utc"]), timestamp(BOUNDARIES[index+1]))
                self.assertGreaterEqual(timestamp(label["decision_utc"]), timestamp(BOUNDARIES[index]))

    def test_late_label_cannot_enter_earlier_partition(self):
        label = self.changed(self.raw[24], observed_utc="2026-11-22T00:12:00Z",ingested_utc="2026-11-22T00:12:01Z")
        result = self.ingest(self.raw[:24]+[label])
        self.assertEqual(len(result["splits"]["train"]["features"]), 0)
        self.assertEqual(result["manifest"].exclusions[0][1], "LABEL_NOT_AVAILABLE_BEFORE_PARTITION_END")

    def test_invalid_split_configuration_rejected(self):
        for kwargs in ({"boundaries":BOUNDARIES[::-1]}, {"boundaries":BOUNDARIES,"embargo_seconds":-1}):
            with self.assertRaises(GRD1Error):
                split_dataset([],[],**kwargs)

    def test_shuffled_observations_have_identical_cutoff_features(self):
        bars = [parse_record(r,self.sources) for r in self.raw[:24]]
        self.assertEqual(feature_view(bars,BOUNDARIES[-1]), feature_view(bars[::-1],BOUNDARIES[-1]))

    def test_utc_alignment_and_exact_boundaries(self):
        for changes in ({"bar_open_utc":"2026-11-22T00:00:00.000001Z"},
                        {"bar_close_utc":"2026-11-22T00:01:01Z"}, {"interval_seconds":True}):
            with self.subTest(changes=changes), self.assertRaises(GRD1Error):
                parse_record(self.changed(**changes),self.sources)

    def test_no_pattern_is_no_trade_despite_valid_cost_inputs(self):
        result = self.advisory(self.raw[:5],cutoff="2026-11-22T00:05:05Z")
        self.assertEqual(result["decision"],"NO_TRADE")
        self.assertFalse(result["sequence_matched"])

    def test_unknown_source_typed_hypothesis_fails_advisory_gate(self):
        result = advise(bars=(),hypothesis=replace(self.hyp,source_id="trader-casebook-20"),
            cutoff=BOUNDARIES[-1],costs=self.costs,sources=self.sources)
        self.assertEqual(result["reasons"],["INADEQUATE_SOURCE_EVIDENCE"])

    def test_invalid_or_negative_costs_never_default_to_zero(self):
        for costs in (Costs("wrong","4","2"), Costs("GRD1Costs/1","-1","2"), Costs("GRD1Costs/1","NaN","2")):
            with self.subTest(costs=costs):
                self.assertEqual(self.advisory(costs=costs)["reasons"],["INVALID_EXECUTION_COSTS"])

    def test_malformed_manifests_and_path_traversal_rejected(self):
        manifest = asdict(self.ingest()["manifest"])
        invalid = dict(manifest,accepted_record_hashes=[{}])
        with self.assertRaises(GRD1Error):
            parse_manifest(invalid)
        out = self.root/"export"
        self.ingest(out_dir=out)
        manifest["output_hashes"] = [["../escape", "0"*64]]
        manifest["manifest_hash"] = content_hash({k:v for k,v in manifest.items() if k != "manifest_hash"})
        (out/"manifest.json").write_text(canonical(manifest))
        with self.assertRaisesRegex(GRD1Error,"INVALID_EXPORT_FILE_SET"):
            verify_export(out)

    def test_deeply_nested_json_quarantined_instead_of_crashing(self):
        path = self.root/"deep.jsonl"
        path.write_text("["*1500+"0"+"]"*1500+"\n")
        result = import_jsonl(path,self.sources,boundaries=BOUNDARIES)
        self.assertEqual(len(result["quarantine"]),1)

    def test_feature_label_cutoff_and_identifier_must_match(self):
        result = self.ingest()
        for key,value in (("decision_cutoff_utc",BOUNDARIES[-1]), ("case_id","unrelated")):
            part = deepcopy(result["splits"]["test"])
            part["features"][0][key] = value
            with self.subTest(key=key), self.assertRaises(GRD1Error):
                evaluate_partition(**part,hypothesis=self.hyp,costs=self.costs,sources=self.sources,partition="test")

    def test_manifest_and_all_export_files_tamper_detected(self):
        out = self.root / "export"
        result = self.ingest(out_dir=out)
        self.assertEqual(verify_export(out), result["manifest"])
        (out / "bars.jsonl").write_text("tampered\n")
        with self.assertRaisesRegex(GRD1Error, "TAMPERED_EXPORT"):
            verify_export(out)
        value = asdict(result["manifest"]); value["embargo_seconds"] = 0
        with self.assertRaisesRegex(GRD1Error, "MANIFEST_HASH"):
            parse_manifest(value)

    def test_export_refuses_to_overwrite_existing_data(self):
        out = self.root / "existing"; out.mkdir()
        with self.assertRaises(FileExistsError):
            self.ingest(out_dir=out)

    def test_strategy_detects_wick_reclaim_but_only_research_advisory(self):
        result = self.advisory()
        self.assertTrue(result["sequence_matched"])
        self.assertEqual(result["decision"], "RESEARCH_ONLY")
        self.assertEqual(result["costs"]["round_trip_bps"], "14")
        self.assertFalse(result["financial_action_authorized"])
        self.assertFalse(result["strategy_profitability_evaluated"])

    def test_strategy_stale_missing_and_excessive_spread_fail_closed(self):
        self.assertEqual(self.advisory(cutoff="2026-11-22T00:07:00Z")["reasons"], ["STALE_OBSERVATIONS"])
        for spread, reason in ((None,"UNKNOWN_SPREAD"),("99","EXCESSIVE_SPREAD_OR_COST")):
            value = self.changed(self.raw[3], spread_bps=spread,
                quality_flags=self.raw[3]["quality_flags"]+(["SPREAD_UNKNOWN"] if spread is None else []))
            result = self.advisory(self.raw[:3]+[value])
            self.assertEqual(result["decision"], "NO_TRADE")
            self.assertEqual(result["reasons"], [reason])

    def test_strategy_missing_costs_volume_and_gaps_do_not_get_favorable_defaults(self):
        self.assertEqual(self.advisory(costs=None)["decision"], "NO_TRADE")
        for volume in (None,"0"):
            bar = self.changed(self.raw[3], volume=volume, quality_flags=self.raw[3]["quality_flags"]+(["VOLUME_UNKNOWN"] if volume is None else []))
            self.assertEqual(self.advisory(self.raw[:3]+[bar])["decision"], "NO_TRADE")
        self.assertEqual(self.advisory(self.raw[:2]+self.raw[3:5], cutoff="2026-11-22T00:05:05Z")["reasons"], ["MISSING_BAR_COVERAGE"])

    def test_strategy_revalidates_forged_typed_records(self):
        bars = tuple(parse_record(r,self.sources) for r in self.raw[:4])
        forged = replace(bars[-1], close="NaN")
        result = advise(bars=bars[:-1]+(forged,),hypothesis=self.hyp,cutoff="2026-11-22T00:04:05Z",costs=self.costs,sources=self.sources)
        self.assertEqual(result["decision"], "NO_TRADE")
        self.assertEqual(result["reasons"], ["MALFORMED_OR_UNAUTHORIZED_MARKET_EVIDENCE"])

    def test_hypothesis_self_verification_and_future_receipt_denied(self):
        with self.assertRaises(GRD1Error):
            parse_record(self.changed(self.raw[43], verification_status="VERIFIED"), self.sources)
        hyp = parse_record(self.changed(self.raw[43],first_observed_utc="2026-11-22T00:05:00Z",ingested_utc="2026-11-22T00:05:01Z"), self.sources)
        result = advise(bars=(),hypothesis=hyp,cutoff="2026-11-22T00:04:05Z",costs=self.costs,sources=self.sources)
        self.assertEqual(result["reasons"], ["HYPOTHESIS_UNAVAILABLE_AT_CUTOFF"])

    def test_model_visible_feature_field_leak_rejected(self):
        result = self.ingest(); part = deepcopy(result["splits"]["test"])
        part["features"][0]["measured_value"] = "999"
        with self.assertRaisesRegex(GRD1Error, "FEATURE_FIELD_LEAK"):
            evaluate_partition(**part,hypothesis=self.hyp,costs=self.costs,sources=self.sources,partition="test")

    def test_holdout_cannot_feed_development_curriculum(self):
        with self.assertRaises(ValueError):
            curriculum_from_development(cases=[], predictions=[], partition="holdout")

    def test_full_vertical_slice_20_replays_with_network_disabled(self):
        with patch.object(socket, "socket", side_effect=AssertionError("network forbidden")):
            report = run_demo(out_dir=self.root/"demo")
        self.assertEqual(report["deterministic_replays"]["identical"], 20)
        self.assertEqual(report["advisory_counts"], {"NO_TRADE":13,"RESEARCH_ONLY":2})
        self.assertFalse(report["model_training_performed"])
        self.assertEqual(report["academy_bridge"]["records"][0]["state"], "unverified")
        for evaluation in report["evaluation"].values():
            academy = evaluation["academy_evaluation"]
            self.assertEqual(academy["score"], 0)
            self.assertFalse(academy["holdout_is_sealed_by_access_control"])
            self.assertFalse(academy["approved_for_training"])


if __name__ == "__main__":
    unittest.main()
