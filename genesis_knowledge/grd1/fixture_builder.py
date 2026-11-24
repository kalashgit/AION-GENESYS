"""Rebuild the explicitly synthetic owned regression fixture. No historical prices.

    python -m genesis_knowledge.grd1.fixture_builder

The six unknown-source hypotheses are regression SENTINELS, not the unavailable
Gemini archive's actual claims. Catalog IDs reference design documents, never a
claim that these artificial prices came from those documents or an exchange.
"""
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .contracts import seal
from .dataset import canonical

FIXTURE = Path(__file__).with_name("fixtures") / "synthetic-v1.jsonl"
BOUNDARIES = ("2026-11-22T00:00:00Z", "2026-11-22T00:10:00Z",
              "2026-11-22T00:16:00Z", "2026-11-22T00:26:00Z")


def build_records():
    start = datetime(2026, 11, 22, tzinfo=timezone.utc)
    def ts(seconds):
        return (start + timedelta(seconds=seconds)).isoformat().replace("+00:00", "Z")
    bars = []
    for index in range(24):
        sweep = index % 4 == 3
        bar = {"schema": "GRD1MarketBar/1", "record_id": f"bar-{index:02}",
               "domain": "oracle", "source_id": "oracle-architecture", "source_rights": "SYNTHETIC_TEST_ONLY",
               "data_class": "SYNTHETIC", "instrument": "BTC-USD", "venue": "SYNTHETIC-NO-EXCHANGE",
               "product": "SPOT", "quote_currency": "USD", "quote_basis": "TRADE_LAST",
               "interval_seconds": 60, "bar_open_utc": ts(index*60), "bar_close_utc": ts((index+1)*60),
               "first_observed_utc": ts((index+1)*60+1), "ingested_utc": ts((index+1)*60+2),
               "source_published_utc": ts((index+1)*60), "completed": True, "revision": 0,
               "open": "100", "high": "101", "low": "97" if sweep else "99",
               "close": "100.2" if sweep else "100", "volume": "10", "spread_bps": "2",
               "quality_flags": ["SYNTHETIC_FIXTURE", "COVERAGE_UNKNOWN", "CLOCK_UNVERIFIED"],
               "source_locator": "Owned artificial regression values; design reference only; not historical/exchange evidence"}
        if index == 11:
            bar["spread_bps"] = None
            bar["quality_flags"].append("SPREAD_UNKNOWN")
        if index == 19:
            bar["spread_bps"] = "30"
        bars.append(seal(bar))
    hypothesis = seal({"schema": "GRD1ResearchHypothesis/1", "record_id": "synthetic-wick-v1",
        "domain": "oracle", "source_id": "marketflow-strategies", "source_rights": "RESEARCH_REFERENCE_ONLY",
        "sequence_family": "DOWNSIDE_WICK_SWEEP_RECLAIM", "lookback_bars": 3,
        "minimum_wick_body_ratio": "2", "minimum_body": "0.01", "max_spread_bps": "10",
        "max_total_cost_bps": "25", "stale_after_seconds": 120,
        "counterargument": "A wick can reflect noise; synthetic patterns imply no real market edge.",
        "falsification_test": "Compare unfamiliar historical observations to NO_TRADE with independently validated costs.",
        "verification_status": "UNVERIFIED", "created_utc": ts(-60), "published_utc": None,
        "first_observed_utc": ts(-60), "ingested_utc": ts(-59),
        "source_locator": "Synthetic mission-specified hypothesis; catalog design reference, not an extracted verified claim"})
    outcomes = []
    for index in range(3, 22):
        decision = (index+1)*60+5
        outcomes.append(seal({"schema": "GRD1FutureOutcome/1", "record_id": f"outcome-{index:02}",
            "domain": "oracle", "source_id": "oracle-architecture", "source_rights": "SYNTHETIC_TEST_ONLY",
            "data_class": "SYNTHETIC", "decision_bar_id": f"bar-{index:02}", "decision_utc": ts(decision),
            "window_start_utc": ts(decision), "window_end_utc": ts(decision+60),
            "observed_utc": ts(decision+61), "ingested_utc": ts(decision+62),
            "metric": "GROSS_RETURN_BPS", "measured_value": ("15", "-12", None)[index%3],
            "source_locator": "Arbitrary synthetic outcome label; not computed market return or evidence of profitability"}))
    sentinels = []
    for index in range(6):
        body = {k:v for k,v in hypothesis.items() if k != "provenance_hash"}
        body.update(record_id=f"unknown-source-sentinel-{index+1}", source_id="trader-casebook-20",
                    source_locator="Synthetic quarantine sentinel; not an original Gemini claim")
        sentinels.append(seal(body))
    return bars + outcomes + [hypothesis] + sentinels


if __name__ == "__main__":
    FIXTURE.parent.mkdir(exist_ok=True)
    FIXTURE.write_text("".join(canonical(r)+"\n" for r in build_records()), encoding="utf-8")
