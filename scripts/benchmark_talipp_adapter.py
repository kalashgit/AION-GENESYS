"""10,000-event verified-owned-synthetic streaming feature benchmark.

Reports the GitHub runner's elapsed p50/p95/p99 timings, not iPhone/TV
hardware, broker-network latency or AI inference time.
"""
from __future__ import annotations

from decimal import Decimal as D
from pathlib import Path
import argparse
import json
from hashlib import sha256
from statistics import mean
from time import perf_counter_ns

from genesis_knowledge.market_replay.upstream_indicators import (
    ClosedMinute, ClosedMinuteFeatureStream, MINUTE_MS, UPSTREAM,
)

BASE = 1800000000000
WARMUP = 200
EVENTS = 10_000


def bench(backend):
    stream=ClosedMinuteFeatureStream(backend=backend)
    elapsed=[]
    snapshots=0
    for i in range(WARMUP+EVENTS):
        price=D("100") + D((i*31)%350)/D(1000) + D(i)/D(100000)
        v=str(price)
        candle=ClosedMinute(
            open_ms=BASE+i*MINUTE_MS,opening=v,
            high=str(price+D(".1")),low=str(price-D(".1")),close=v,
            volume="2.5",observed_ms=BASE+(i+1)*MINUTE_MS,
        )
        begin=perf_counter_ns()
        emitted=stream.append(candle)
        nanoseconds=perf_counter_ns()-begin
        if i>=WARMUP:
            elapsed.append(nanoseconds)
            snapshots+=len(emitted)
    ranked=sorted(elapsed)
    def percentile(p):
        idx=min(len(ranked)-1,int((len(ranked)-1)*p))
        return ranked[idx]/1_000_000
    return {
        "backend":backend,
        "events":len(elapsed),
        "features_emitted":snapshots,
        "p50_ms":percentile(.50),
        "p95_ms":percentile(.95),
        "p99_ms":percentile(.99),
        "elapsed_total_ms":sum(elapsed)/1_000_000,
        "last_source_open_ms":stream.last_open_ms,
        "independent_model_calls":0,
        "executed_orders":0,
        "model_training":False,
        "target_hardware":"GITHUB_ACTIONS_CPU_ONLY_NOT_IPHONE",
        "benchmark_is_research":True,
    }


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    native=bench("stdlib")
    upstream=bench("talipp")
    report={
        "schema":"GenesisIncrementalIndicatorPilot/1",
        "source":"OWNED_SYNTHETIC",
        "upstream_repository":"https://github.com/nardew/talipp",
        "upstream_pin":UPSTREAM,
        "upstream_declared_spdx":"MIT",
        "samples_pre_warmup_excluded":WARMUP,
        "results":[native,upstream],
        "note":"Performance from ephemeral GitHub CPU only; correctness and maintained-source licensing require separate review",
        "trade_results":"NOT_MEASURED",
        "right_to_use_market_data":"NOT_GRANTED_BY_PACKAGE",
        "user_source_images_imported":False,
    }
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,indent=2,sort_keys=True)+"\n",encoding="utf8")
    print("10k synthetic-event native CPU p99 ms:",native["p99_ms"])
    print("10k synthetic-event talipp CPU p99 ms:",upstream["p99_ms"])
    print("Talipp faster p99 (runner only):",upstream["p99_ms"]<native["p99_ms"])
    print("PROFIT=NOT_MEASURED; MODEL_CALLS=0; TRADE_AUTHORITY=NONE")


if __name__ == "__main__":
    main()
