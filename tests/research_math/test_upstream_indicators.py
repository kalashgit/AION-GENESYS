"""Adversarial tests for optional pinned upstream talipp indicator integration.

Original frozen researcher contracts and paper ledger are not modified.
Tests use only owned synthetic prices; all predictive values are fixtures.
"""
from __future__ import annotations

from dataclasses import replace
from decimal import Decimal as D
import importlib.util
import unittest

from genesis_knowledge.market_replay.upstream_indicators import (
    ClosedMinute, ClosedMinuteFeatureStream, FRAMES, MINUTE_MS,
    route_snapshot_for_research,
)
from research_math.dual_speed_router import DeepPlan, SYNTHETIC_PROTOCOL
from research_math.synthetic_5pct import GateError

BASE=1800000000000
HAS_TALIPP=importlib.util.find_spec("talipp") is not None


def row(i, price=None, *, observed_delay=0, source_id="OWNED_SYNTHETIC"):
    p = D("100") if price is None else D(str(price))
    return ClosedMinute(
        open_ms=BASE+i*MINUTE_MS, opening=str(p-D(".05")),
        high=str(p+D(".1")), low=str(p-D(".1")), close=str(p),
        volume="12.5", observed_ms=BASE+(i+1)*MINUTE_MS+observed_delay,
        source_id=source_id,
    )


def approved_plan():
    return DeepPlan(
        policy_version="DEVELOPMENT_PINNED",
        valid_from_ms=BASE, expires_at_ms=BASE+180_000_000,
        reviewed_for_development=True,
    )


class StrictAggregation(unittest.TestCase):
    def test_1m_5m_1h_exact_numbers_no_partial(self):
        stream=ClosedMinuteFeatureStream()
        result=[]
        for i in range(60):
            result.extend(stream.append(row(i, "100")))
        self.assertEqual(len([x for x in result if x["frame_ms"]==MINUTE_MS]),60)
        self.assertEqual(len([x for x in result if x["frame_ms"]==5*MINUTE_MS]),12)
        one_hour=[x for x in result if x["frame_ms"]==60*MINUTE_MS]
        self.assertEqual(len(one_hour),1)
        self.assertEqual(one_hour[0]["last_completed_end_ms"],BASE+60*MINUTE_MS)
        self.assertEqual(one_hour[0]["volume"],"750.0")
        self.assertIsNone(one_hour[0]["SMA5"])
        self.assertFalse(one_hour[0]["can_execute"])

    def test_aggregate_open_and_close_only_at_complete_boundary(self):
        stream=ClosedMinuteFeatureStream()
        for i in range(4):
            r=stream.append(row(i,str(100+i)))
            self.assertEqual(len(r),1)
        r=stream.append(row(4,"104"))
        fifth=[x for x in r if x["frame_ms"]==5*MINUTE_MS]
        self.assertEqual(len(fifth),1)
        self.assertEqual(fifth[0]["close"],"104")
        self.assertEqual(fifth[0]["last_completed_end_ms"],BASE+5*MINUTE_MS)

    def test_first_bar_must_begin_full_hour(self):
        s=ClosedMinuteFeatureStream()
        with self.assertRaisesRegex(GateError,"INCOMPLETE_INITIAL_HOUR"):
            s.append(row(1))

    def test_partial_or_future_bar_rejected(self):
        s=ClosedMinuteFeatureStream()
        c=row(0)
        with self.assertRaisesRegex(GateError,"PREMATURE_OBSERVATION"):
            s.append(replace(c,observed_ms=c.open_ms+MINUTE_MS-1))

    def test_gap_duplicates_and_replay_reordered_rejected(self):
        for i in (0,2):
            stream=ClosedMinuteFeatureStream()
            stream.append(row(0))
            with self.assertRaisesRegex(GateError,"GAP_DUPLICATE_OR_REORDER"):
                stream.append(row(i))

    def test_invalid_record_does_not_advance_clock(self):
        stream=ClosedMinuteFeatureStream()
        with self.assertRaisesRegex(GateError,"CONTRADICTORY_OHLCV"):
            stream.append(replace(row(0),low="1000"))
        actual=stream.append(row(0))
        self.assertEqual(actual[0]["last_completed_end_ms"],BASE+MINUTE_MS)

    def test_no_negative_volume(self):
        with self.assertRaisesRegex(GateError,"CONTRADICTORY_OHLCV"):
            ClosedMinuteFeatureStream().append(replace(row(0),volume="-1"))

    def test_disallow_unknown_market_rights_and_instruments(self):
        with self.assertRaisesRegex(GateError,"SOURCE_ID_OR_INSTRUMENT"):
            ClosedMinuteFeatureStream().append(row(0,source_id="ETORO_LIVE"))
        with self.assertRaisesRegex(GateError,"SOURCE_ID_OR_INSTRUMENT"):
            ClosedMinuteFeatureStream().append(replace(row(0),instrument="BTCUSDT_REAL"))

    def test_128_samples_stable_aggregation_hash_and_data(self):
        def build():
            stream=ClosedMinuteFeatureStream()
            return [x for i in range(128) for x in
                    stream.append(row(i, D(100)+(D(i%7)/D(20))))]
        self.assertEqual(build(),build())

    def test_unsupported_indicator_backend_fails_closed(self):
        with self.assertRaisesRegex(GateError,"INDICATOR_BACKEND"):
            ClosedMinuteFeatureStream(backend="unreviewed_model")


class PatternAndRouter(unittest.TestCase):
    def test_20_prior_bars_cannot_use_current_high(self):
        s=ClosedMinuteFeatureStream()
        for i in range(20):
            snapshots=s.append(row(i,"100"))
            self.assertEqual(snapshots[0]["signal_class"],"UNCLASSIFIED")
        final=s.append(row(20,"101"))
        one_minute=next(x for x in final if x["frame_ms"]==MINUTE_MS)
        self.assertEqual(one_minute["signal_class"],"LONG_BREAKOUT")
        self.assertEqual(one_minute["prior_20_bar_high"],"100.1")
        self.assertFalse(one_minute["model_inference_performed"])
        self.assertEqual(
            route_snapshot_for_research(one_minute,approved_plan(),SYNTHETIC_PROTOCOL)["reason"],
            "NO_CALIBRATED_CAUSAL_FORECAST",
        )

    def test_external_forecast_cannot_grant_trading_authority(self):
        s=ClosedMinuteFeatureStream()
        for i in range(20):
            s.append(row(i))
        snapshot=s.append(row(20,"101"))[0]
        outcome=route_snapshot_for_research(
            snapshot,approved_plan(),SYNTHETIC_PROTOCOL,
            forecast_gross_move_bps="100",
            forecast_confidence="0.92",
            forecast_novelty="0.05",
        )
        self.assertEqual(outcome["lane"],"FAST_RESEARCH_CANDIDATE")
        self.assertTrue(outcome["forecast_is_external_unverified_test_input"])
        self.assertFalse(outcome["order_authorized"])
        self.assertFalse(outcome["model_inference_performed"])
        self.assertEqual(outcome["source_hash"],snapshot["source_hash"])

    def test_stale_source_time_routed_to_abstain(self):
        s=ClosedMinuteFeatureStream()
        for i in range(20):
            s.append(row(i))
        x=s.append(row(20,"101",observed_delay=MINUTE_MS+1))[0]
        outcome=route_snapshot_for_research(
            x,approved_plan(),SYNTHETIC_PROTOCOL,
            forecast_gross_move_bps="100",
            forecast_confidence="0.9",
            forecast_novelty="0.05",
        )
        self.assertEqual(outcome["lane"],"ABSTAIN")
        self.assertEqual(outcome["reason"],"STALE_MARKET_OBSERVATION")

    def test_not_a_breakout_abstains_even_with_external_forecast(self):
        s=ClosedMinuteFeatureStream()
        x=s.append(row(0))[0]
        out=route_snapshot_for_research(
            x,approved_plan(),SYNTHETIC_PROTOCOL,
            forecast_gross_move_bps="100",
            forecast_confidence="0.99",
            forecast_novelty="0",
        )
        self.assertEqual(out["reason"],"NO_REGISTERED_BREAKOUT")

    def test_no_untrusted_feature_envelope(self):
        with self.assertRaisesRegex(GateError,"FEATURE_SCHEMA"):
            route_snapshot_for_research({},approved_plan(),SYNTHETIC_PROTOCOL)


@unittest.skipUnless(HAS_TALIPP, "Pinned upstream talipp is not installed in base environment")
class TalippParity(unittest.TestCase):
    def test_sma_ema_1m_5m_1h_against_reference(self):
        std=ClosedMinuteFeatureStream(backend="stdlib")
        lib=ClosedMinuteFeatureStream(backend="talipp")
        for i in range(360):
            price=D("100") + D(i)/D(100) + D((i*17)%11)/D(1000)
            a=std.append(row(i,price))
            b=lib.append(row(i,price))
            self.assertEqual([x["frame_ms"] for x in a],[x["frame_ms"] for x in b])
            for first,second in zip(a,b):
                self.assertEqual(first["source_hash"],second["source_hash"])
                self.assertEqual(first["signal_class"],second["signal_class"])
                for key in ("SMA5","EMA5"):
                    if first[key] is None:
                        self.assertIsNone(second[key])
                    else:
                        self.assertAlmostEqual(float(first[key]),float(second[key]),places=9)

    def test_no_upstream_network_or_order_capabilities(self):
        s=ClosedMinuteFeatureStream(backend="talipp")
        for i in range(21):
            emitted=s.append(row(i, "101" if i==20 else "100"))
        self.assertFalse(emitted[0]["can_execute"])
        self.assertEqual(emitted[0]["source_id"],"OWNED_SYNTHETIC")
        self.assertFalse(emitted[0]["model_inference_performed"])


if __name__=="__main__":
    unittest.main()
