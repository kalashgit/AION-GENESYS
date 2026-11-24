"""T02: per-new-bar cost of talipp incremental updates versus repeated batch recomputation.

Usage: .local/terminal-analysis/bin/python scripts/benchmark_talipp_incremental.py [out.json]
Workload: SMA5, EMA5 and RSI14 over a 2,000-bar owned synthetic window, 500 new closed bars.
Strategies per new bar: talipp add (incremental); talipp rebuild over the window; TA-Lib batch
over the window. Container CPU timings, not founder hardware.
"""
import json
import math
import platform
import random
import sys
from importlib.metadata import version
from statistics import median
from time import perf_counter_ns

import numpy as np
import talib
from talipp.indicators import EMA, RSI, SMA

WINDOW, NEW = 2000, 500


def series(count, seed=5):
    rng, value, out = random.Random(seed), 100.0, []
    for _ in range(count):
        value *= math.exp(rng.gauss(0, 0.004))
        out.append(value)
    return out


def run():
    values = series(WINDOW + NEW)
    base, incoming = values[:WINDOW], values[WINDOW:]
    live = [SMA(5, input_values=base), EMA(5, input_values=base), RSI(14, input_values=base)]
    incremental, rebuild, batch = [], [], []
    window = list(base)
    for value in incoming:
        start = perf_counter_ns()
        for indicator in live:
            indicator.add(value)
            indicator.purge_oldest(1)
        incremental.append(perf_counter_ns() - start)
        window = window[1:] + [value]
        start = perf_counter_ns()
        SMA(5, input_values=window); EMA(5, input_values=window); RSI(14, input_values=window)
        rebuild.append(perf_counter_ns() - start)
        array = np.array(window)
        start = perf_counter_ns()
        talib.SMA(array, 5); talib.EMA(array, 5); talib.RSI(array, 14)
        batch.append(perf_counter_ns() - start)
    assert abs(live[1][-1] - talib.EMA(np.array(window), 5)[-1]) <= 1e-8 * abs(live[1][-1])
    summary = lambda xs: {"medianUs": round(median(xs) / 1000, 2), "p95Us": round(sorted(xs)[int(len(xs) * 0.95) - 1] / 1000, 2)}
    result = {
        "requirement": "T02 talipp: measure savings against repeated batch recomputation",
        "workload": f"SMA5 + EMA5 + RSI14, {WINDOW}-bar window, {NEW} new closed bars, owned synthetic random walk",
        "versions": {"talipp": version("talipp"), "TA-Lib": talib.__version__, "numpy": np.__version__, "python": platform.python_version()},
        "host": platform.platform(),
        "perNewBar": {"talippIncremental": summary(incremental), "talippFullRebuild": summary(rebuild), "talibBatchRecompute": summary(batch)},
    }
    inc, reb, bat = (median(x) for x in (incremental, rebuild, batch))
    result["ratios"] = {"rebuildOverIncremental": round(reb / inc, 1), "talibBatchOverIncremental": round(bat / inc, 2)}
    result["interpretation"] = (
        "Incremental talipp is far cheaper than rebuilding talipp each bar, but native C TA-Lib recomputing the whole "
        "window is faster than talipp's Python incremental update at this window size (negative speed result). "
        "talipp's distinct role is correction-aware in-place updates, bounded state and an independent cross-check, "
        "not throughput against TA-Lib. Ratios are host-specific.")
    return result


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "docs/omega/benchmarks/t02-talipp-incremental.json"
    result = run()
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(result, handle, indent=1)
        handle.write("\n")
    print(json.dumps({"perNewBar": result["perNewBar"], "ratios": result["ratios"]}))
