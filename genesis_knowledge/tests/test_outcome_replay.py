"""Feature boundary, immutable predictions and adversarial outcome joins."""
from copy import deepcopy
from dataclasses import asdict,FrozenInstanceError
from decimal import Decimal
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import socket

from genesis_knowledge.grd1.contracts import GRD1Error,parse_record,seal
from genesis_knowledge.grd1.dataset import canonical,feature_view,loads
from genesis_knowledge.grd1.__main__ import source_catalog
from genesis_knowledge.grd1.replay import (hashed,make_snapshot,parse_costs,parse_prediction,
    parse_rule,parse_snapshot,predict,predict_file,read_jsonl)
from genesis_knowledge.grd1.replay_eval import evaluate_files,parse_protocol
from genesis_knowledge.grd1.replay_fixtures import FIXTURES
from genesis_knowledge.academy_eval import curriculum_from_development
from genesis_knowledge.registry import content_hash


def _rehash(value,key):return hashed({k:v for k,v in value.items() if k!=key},key)


class ReplayBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name)
        self.sources=source_catalog()
        self.protocol=loads((FIXTURES/"protocol.json").read_text())
        self.base=parse_rule(self.protocol["rules"][0]);self.revised=parse_rule(self.protocol["rules"][1])
        self.costs=parse_costs(self.protocol["costs"])
        self.features=read_jsonl(FIXTURES/"features-train.jsonl")
        self.labels=read_jsonl(FIXTURES/"labels-train.jsonl")
        self.first=self.features[0]

    def candidate(self,feature=None,rule=None,costs=None):
        return predict(feature or self.first,rule=rule or self.base,costs=costs or self.costs,sources=self.sources)

    def snapshot_with(self,raw):
        raw=deepcopy(raw)
        raw["sample_hash"]=content_hash({"decision_cutoff_utc":raw["decision_cutoff_utc"],"bars":raw["bars"]})
        return _rehash(raw,"feature_hash")

    def change_bar(self,**changes):
        raw=deepcopy(self.first);raw["bars"][-1]=seal({**{k:v for k,v in raw["bars"][-1].items() if k!="provenance_hash"},**changes})
        return self.snapshot_with(raw)

    def evaluate(self,*,predictions=None,labels=None,protocol=None,partition="train"):
        features_path=FIXTURES/f"features-{partition}.jsonl"
        output=self.root/"predictions.jsonl"
        predict_file(features_path=features_path,rule=self.base,costs=self.costs,sources=self.sources,output=output)
        if predictions is not None:
            output.chmod(0o644)
            output.write_text("".join(canonical(p)+"\n" for p in predictions))
            lock_path=Path(str(output)+".lock.json");lock=loads(lock_path.read_text())
            lock["prediction_file_sha256"]=hashlib.sha256(output.read_bytes()).hexdigest()
            lock_path.chmod(0o644);lock_path.write_text(canonical(_rehash(lock,"lock_hash")))
        label_path=FIXTURES/f"labels-{partition}.jsonl"
        current=deepcopy(protocol or self.protocol)
        if labels is not None:
            label_path=self.root/"labels.jsonl";label_path.write_text("".join(canonical(l)+"\n" for l in labels))
            next(f for f in current["files"] if f["partition"]==partition)["labels_sha256"]=hashlib.sha256(label_path.read_bytes()).hexdigest()
            current=_rehash(current,"protocol_hash")
        return evaluate_files(predictions_path=output,lock_path=str(output)+".lock.json",labels_path=label_path,
            protocol=current,sources=self.sources,partition=partition)

    def test_feature_only_api_rejects_outcome_objects_and_unknown_fields(self):
        outcome=parse_record(self.labels[0]["outcome"],self.sources)
        for value in (outcome,self.labels[0],dict(self.first,truth="SUPPORTED"),dict(self.first,labels=[])):
            with self.subTest(value=type(value)),self.assertRaises((GRD1Error,TypeError)):
                self.candidate(value)
        value=deepcopy(self.first);value["bars"][-1]=self.labels[0]["outcome"]
        with self.assertRaises(GRD1Error):self.candidate(self.snapshot_with(value))

    def test_frozen_snapshots_rules_and_predictions(self):
        snapshot=parse_snapshot(self.first,self.sources);prediction=self.candidate(snapshot)
        for value,key,new in ((snapshot,"case_id","changed"),(self.base,"minimum_volume","99"),(prediction,"classification","BUY")):
            with self.assertRaises(FrozenInstanceError):setattr(value,key,new)
        self.assertIsInstance(snapshot.bars,tuple)
        self.assertEqual(prediction.stressed_costs_bps,("14","28","70"))

    def test_future_close_observed_and_ingestion_cutoffs_reject(self):
        for field in ("bar_close_utc","first_observed_utc","ingested_utc"):
            if field=="bar_close_utc":
                raw=deepcopy(self.first);raw["bars"].append(self.labels[0]["future_bar"])
                value=self.snapshot_with(raw)
            else:value=self.change_bar(**{field:"2026-11-01T01:10:00Z"})
            with self.subTest(field=field),self.assertRaises(GRD1Error):self.candidate(value)

    def test_forming_bar_is_never_usable(self):
        with self.assertRaisesRegex(GRD1Error,"UNAVAILABLE"):
            self.candidate(self.change_bar(completed=False))

    def test_late_revision_cannot_change_past_prediction(self):
        original=self.candidate()
        bars=[parse_record(b,self.sources) for b in self.first["bars"]]
        late=asdict(bars[-1]);late.update(record_id="late-r1",revision=1,first_observed_utc="2026-11-01T01:10:00Z",ingested_utc="2026-11-01T01:10:01Z")
        late=seal({k:v for k,v in late.items() if k!="provenance_hash"})
        view=feature_view(bars+[parse_record(late,self.sources)],self.first["decision_cutoff_utc"])
        snap=make_snapshot(case_id=self.first["case_id"],partition="train",cutoff=self.first["decision_cutoff_utc"],bars=view["bars"],sources=self.sources)
        self.assertEqual(self.candidate(snap),original)
        bad=deepcopy(self.first);bad["bars"].append(late)
        with self.assertRaises(GRD1Error):self.candidate(self.snapshot_with(bad))

    def test_unknown_source_and_cross_domain_do_not_change_catalog(self):
        before=content_hash(self.sources)
        for changes in ({"source_id":"trader-casebook-20"},{"domain":"tradeflow"}):
            with self.subTest(changes=changes),self.assertRaises(GRD1Error):self.candidate(self.change_bar(**changes))
        self.assertEqual(content_hash(self.sources),before)

    def test_mixed_market_identities_rejected(self):
        with self.assertRaisesRegex(GRD1Error,"MIXED_DOMAIN"):
            self.candidate(self.change_bar(venue="OTHER-SYNTHETIC-VENUE"))

    def test_conflicting_bar_revisions_reject(self):
        raw=deepcopy(self.first);other=deepcopy(raw["bars"][-1]);other["record_id"]="conflict"
        other["close"]="100.1";raw["bars"].append(_rehash(other,"provenance_hash"))
        with self.assertRaisesRegex(GRD1Error,"CONFLICTING"):
            self.candidate(self.snapshot_with(raw))

    def test_gaps_staleness_zero_unknown_volume_abstain(self):
        gap=next(f for f in self.features if f["case_id"]=="d-007")
        self.assertIn("MISSING_COVERAGE",self.candidate(gap).reasons)
        raw=deepcopy(self.first);raw["decision_cutoff_utc"]="2026-11-01T01:09:00Z"
        self.assertIn("STALE_OBSERVATIONS",self.candidate(self.snapshot_with(raw)).reasons)
        self.assertIn("ZERO_OR_UNKNOWN_VOLUME",self.candidate(self.change_bar(volume="0")).reasons)
        self.assertIn("ZERO_OR_UNKNOWN_VOLUME",self.candidate(self.change_bar(volume=None,quality_flags=self.first["bars"][-1]["quality_flags"]+["VOLUME_UNKNOWN"])).reasons)

    def test_unknown_and_wide_spread_abstain(self):
        unknown=self.change_bar(spread_bps=None,quality_flags=self.first["bars"][-1]["quality_flags"]+["SPREAD_UNKNOWN"])
        self.assertEqual(self.candidate(unknown).classification,"ABSTAIN")
        self.assertIn("UNKNOWN_SPREAD",self.candidate(unknown).reasons)
        self.assertIn("WIDE_SPREAD",self.candidate(self.change_bar(spread_bps="20")).reasons)

    def test_cost_stress_1_2_5_and_nonfinite_cost_rejection(self):
        for fee,values in (("4",("14","28","70")),("20",("46","92","230")),("40",("86","172","430"))):
            body=asdict(self.costs);body["fee_bps_per_side"]=fee;costs=parse_costs(_rehash(body,"cost_hash"))
            pred=self.candidate(costs=costs)
            self.assertEqual(pred.stressed_costs_bps,values)
            if fee!="4":self.assertEqual(pred.classification,"ABSTAIN")
        body=asdict(self.costs);body["fee_bps_per_side"]="NaN"
        with self.assertRaises(GRD1Error):parse_costs(_rehash(body,"cost_hash"))

    def test_rule_hash_changes_and_only_volume_revision_registered(self):
        self.assertNotEqual(self.base.rule_hash,self.revised.rule_hash)
        bad=asdict(self.revised);bad["minimum_volume"]="0"
        with self.assertRaisesRegex(GRD1Error,"HASH_MISMATCH"):parse_rule(bad)
        protocol=deepcopy(self.protocol);protocol["rules"][1]["max_spread_bps"]="20"
        protocol["rules"][1]=_rehash(protocol["rules"][1],"rule_hash")
        with self.assertRaisesRegex(GRD1Error,"ONLY_STRENGTHEN"):
            parse_protocol(_rehash(protocol,"protocol_hash"),self.sources)

    def test_development_false_support_drives_abstaining_revision(self):
        failure=next(f for f in self.features if f["case_id"]=="d-003")
        self.assertEqual(self.candidate(failure).classification,"PATTERN_PRESENT")
        corrected=self.candidate(failure,self.revised)
        self.assertEqual(corrected.classification,"ABSTAIN")
        self.assertEqual(corrected.financial_advisory,"NO_TRADE")
        self.assertIn("LOW_VOLUME_CONFIDENCE",corrected.reasons)
        receipt=self.evaluate()
        self.assertEqual(receipt.metrics.false_support,1)
        self.assertEqual(receipt.metrics.score,0.125)

    def test_predictor_does_not_change_when_hidden_future_labels_change(self):
        before=[self.candidate(f) for f in self.features]
        hidden=deepcopy(self.labels)
        for label in hidden:label["outcome"]["measured_value"]="999"
        after=[self.candidate(f) for f in self.features]
        self.assertEqual(before,after)
        self.assertNotEqual(hidden,self.labels)

    def test_predictor_rejects_hidden_fields_inside_market_bar(self):
        raw=deepcopy(self.first);raw["bars"][-1]["future_return"]="999"
        raw["bars"][-1]=_rehash(raw["bars"][-1],"provenance_hash")
        with self.assertRaises(GRD1Error):self.candidate(self.snapshot_with(raw))

    def test_prediction_hash_tamper_and_order_routes_forbidden(self):
        raw=asdict(self.candidate());raw["classification"]="PATTERN_ABSENT"
        with self.assertRaises(GRD1Error):parse_prediction(raw)
        raw=asdict(self.candidate());raw["financial_advisory"]="BUY"
        with self.assertRaisesRegex(GRD1Error,"FINANCIAL_ACTION"):
            parse_prediction(_rehash(raw,"prediction_hash"))

    def test_locked_file_tamper_detected(self):
        output=self.root/"p.jsonl"
        predict_file(features_path=FIXTURES/"features-train.jsonl",rule=self.base,costs=self.costs,sources=self.sources,output=output)
        self.assertFalse(output.stat().st_mode&0o222)
        output.chmod(0o644);output.write_text(output.read_text()+"\n")
        with self.assertRaisesRegex(GRD1Error,"LOCKED_PREDICTION"):
            evaluate_files(predictions_path=output,lock_path=str(output)+".lock.json",labels_path=FIXTURES/"labels-train.jsonl",
                protocol=self.protocol,sources=self.sources,partition="train")

    def test_label_file_hash_not_silently_updated(self):
        output=self.root/"p.jsonl"
        predict_file(features_path=FIXTURES/"features-train.jsonl",rule=self.base,costs=self.costs,sources=self.sources,output=output)
        labels=self.root/"labels.jsonl";labels.write_text((FIXTURES/"labels-train.jsonl").read_text()+"\n")
        with self.assertRaisesRegex(GRD1Error,"LABEL_FILE_CHANGED"):
            evaluate_files(predictions_path=output,lock_path=str(output)+".lock.json",labels_path=labels,
                protocol=self.protocol,sources=self.sources,partition="train")

    def test_evaluator_rejects_duplicate_and_missing_prediction_ids(self):
        predictions=[asdict(self.candidate(f)) for f in self.features]
        predictions[-1]=deepcopy(predictions[0])
        with self.assertRaisesRegex(GRD1Error,"MISSING_DUPLICATE"):
            self.evaluate(predictions=predictions)

    def test_evaluator_rejects_duplicate_label_ids(self):
        labels=deepcopy(self.labels);labels[-1]=deepcopy(labels[0])
        with self.assertRaisesRegex(GRD1Error,"MISSING_DUPLICATE"):
            self.evaluate(labels=labels)

    def test_evaluator_checks_feature_sample_identity_not_just_case_id(self):
        predictions=[asdict(self.candidate(f)) for f in self.features]
        predictions[0]["sample_hash"]="0"*64;predictions[0]=_rehash(predictions[0],"prediction_hash")
        with self.assertRaisesRegex(GRD1Error,"SAMPLE_CONTEXT"):
            self.evaluate(predictions=predictions)

    def test_evaluator_rejects_measurement_not_grounded_in_future_endpoint(self):
        labels=deepcopy(self.labels)
        labels[0]["outcome"]["measured_value"]="999"
        labels[0]["outcome"]=_rehash(labels[0]["outcome"],"provenance_hash")
        labels[0]=_rehash(labels[0],"label_hash")
        with self.assertRaisesRegex(GRD1Error,"NOT_GROUNDED"):
            self.evaluate(labels=labels)

    def test_missing_outcomes_remain_unknown(self):
        receipt=self.evaluate()
        ambiguous=next(d for d in receipt.diagnostics if d.case_id=="d-005")
        self.assertEqual(ambiguous.truth,"UNDETERMINED")
        self.assertEqual(ambiguous.prediction,"ABSTAIN")

    def test_outcome_window_observation_and_partition_purging(self):
        labels=deepcopy(self.labels);outcome=labels[0]["outcome"]
        outcome.update(window_end_utc="2026-11-02T00:00:00Z",observed_utc="2026-11-02T00:00:01Z",ingested_utc="2026-11-02T00:00:02Z")
        labels[0]["outcome"]=_rehash(outcome,"provenance_hash");labels[0]=_rehash(labels[0],"label_hash")
        with self.assertRaisesRegex(GRD1Error,"CHRONOLOGY_PURGE"):
            self.evaluate(labels=labels)

    def test_protocol_partition_embargo_and_cross_partition_reuse(self):
        protocol=deepcopy(self.protocol);sample=next(s for s in protocol["samples"] if s["partition"]=="validation")
        sample["cutoff"]="2026-11-02T00:00:05Z"
        with self.assertRaisesRegex(GRD1Error,"EMBARGO"):
            parse_protocol(_rehash(protocol,"protocol_hash"),self.sources)
        protocol=deepcopy(self.protocol);protocol["samples"][-1]["sample_hash"]=protocol["samples"][0]["sample_hash"]
        with self.assertRaisesRegex(GRD1Error,"CROSS_PARTITION"):
            parse_protocol(_rehash(protocol,"protocol_hash"),self.sources)

    def test_no_holdout_failure_can_feed_curriculum(self):
        with self.assertRaises(ValueError):
            curriculum_from_development(cases=[],predictions=[],partition="holdout")
        protocol=deepcopy(self.protocol);protocol["development_failure_case"]="t-002"
        with self.assertRaisesRegex(GRD1Error,"DEVELOPMENT_ONLY"):
            parse_protocol(_rehash(protocol,"protocol_hash"),self.sources)

    def test_deterministic_predictions_with_network_disabled(self):
        with patch.object(socket,"socket",side_effect=AssertionError("network forbidden")):
            outputs=[content_hash([asdict(self.candidate(f,self.revised)) for f in self.features]) for _ in range(20)]
        self.assertEqual(len(set(outputs)),1)

    def test_case_identifiers_do_not_influence_classification(self):
        original=self.candidate()
        feature=deepcopy(self.first);feature["case_id"]="opaque-replacement"
        renamed=self.candidate(_rehash(feature,"feature_hash"))
        self.assertEqual(renamed.classification,original.classification)
        self.assertEqual(renamed.reasons,original.reasons)
        self.assertEqual(renamed.financial_advisory,original.financial_advisory)
        self.assertEqual(renamed.sample_hash,original.sample_hash)
        self.assertNotEqual(renamed.prediction_hash,original.prediction_hash)

    def test_original_archive_quarantine_remains_unchanged(self):
        path=Path(__file__).resolve().parents[1]/"seeds/grd1-archive-001/review.json"
        report=loads(path.read_text())
        self.assertEqual(report["report_hash"],"505da124ce310fdcdcbf8832b3be8cd316d9dab6a7515f6d3a05f09f1523dd6d")
        self.assertEqual((report["quarantined_claims"],report["ledger_notes_written"],report["new_sources_approved"]),(39,0,0))


if __name__=="__main__":unittest.main()
