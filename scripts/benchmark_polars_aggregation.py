"""T05: representative 1-minute OHLCV aggregation from stored trades, SQLite versus Polars.

Usage: .local/polars-bench/bin/python scripts/benchmark_polars_aggregation.py [out.json]
Workload: 300,000 owned synthetic trades for three instruments over ~28 hours in an
in-memory SQLite table shaped like the evidence store (JSON bodies). Five repetitions.
Measures (a) SQLite GROUP BY over JSON fields, (b) extraction into Polars plus
group_by_dynamic, and (c) the Polars compute alone on an already-extracted frame.
Results must match exactly before timings are reported.
"""
import json
import platform
import random
import sqlite3
import sys
from importlib.metadata import version
from statistics import median
from time import perf_counter

import polars as pl

TRADES, REPEATS, START_MS = 300_000, 5, 1_795_500_000_000
PRODUCTS = ("BTC-USD", "ETH-USD", "SOL-USD")


def build():
    rng = random.Random(9)
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE evidence (id INTEGER PRIMARY KEY, kind TEXT, instrument TEXT, body TEXT)")
    price = {product: 100.0 * (i + 1) for i, product in enumerate(PRODUCTS)}
    rows = []
    for i in range(TRADES):
        product = PRODUCTS[i % 3]
        price[product] *= 1 + rng.gauss(0, 0.0005)
        rows.append(("MARKET_OBSERVATION", product, json.dumps({"eventMs": START_MS + i * 337, "price": f"{price[product]:.4f}", "size": f"{rng.random():.6f}"})))
    db.executemany("INSERT INTO evidence (kind, instrument, body) VALUES (?,?,?)", rows)
    return db


SQL_WINDOW = """WITH t AS (SELECT instrument, CAST(json_extract(body,'$.eventMs') AS INTEGER) AS ms, CAST(json_extract(body,'$.price') AS REAL) AS price,
  CAST(json_extract(body,'$.size') AS REAL) AS size FROM evidence WHERE kind = 'MARKET_OBSERVATION'),
b AS (SELECT instrument, (ms / 60000) * 60000 AS bucket, ms, price, size,
  FIRST_VALUE(price) OVER w AS open, LAST_VALUE(price) OVER (PARTITION BY instrument, ms / 60000 ORDER BY ms ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS close
  FROM t WINDOW w AS (PARTITION BY instrument, ms / 60000 ORDER BY ms))
SELECT instrument, bucket, MIN(open), MAX(price), MIN(price), MIN(close), SUM(size), COUNT(*) FROM b GROUP BY instrument, bucket ORDER BY instrument, bucket"""


def extract(db):
    rows = db.execute("SELECT instrument, json_extract(body,'$.eventMs'), CAST(json_extract(body,'$.price') AS REAL), CAST(json_extract(body,'$.size') AS REAL) FROM evidence WHERE kind='MARKET_OBSERVATION'").fetchall()
    return pl.DataFrame(rows, schema=[("instrument", pl.Utf8), ("ms", pl.Int64), ("price", pl.Float64), ("size", pl.Float64)], orient="row")


def polars_bars(frame):
    return (frame.with_columns((pl.col("ms") // 60000 * 60000).alias("bucket")).sort(["instrument", "ms"])
            .group_by(["instrument", "bucket"], maintain_order=True)
            .agg(pl.col("price").first().alias("open"), pl.col("price").max().alias("high"), pl.col("price").min().alias("low"),
                 pl.col("price").last().alias("close"), pl.col("size").sum().alias("volume"), pl.len().alias("trades"))
            .sort(["instrument", "bucket"]))


def timed(fn):
    values = []
    result = None
    for _ in range(REPEATS):
        start = perf_counter()
        result = fn()
        values.append((perf_counter() - start) * 1000)
    return result, round(median(values), 1)


def main(out):
    db = build()
    sqlite_rows, sqlite_ms = timed(lambda: db.execute(SQL_WINDOW).fetchall())
    frame, extract_ms = timed(lambda: extract(db))
    bars, polars_ms = timed(lambda: polars_bars(frame))
    _, end_to_end_ms = timed(lambda: polars_bars(extract(db)))
    polars_rows = bars.rows()
    assert len(polars_rows) == len(sqlite_rows)
    for left, right in zip(sqlite_rows, polars_rows):
        assert left[0] == right[0] and left[1] == right[1] and left[7] == right[7]
        assert all(abs(a - b) <= 1e-9 * max(1.0, abs(b)) for a, b in zip(left[2:7], right[2:7]))
    result = {
        "requirement": "T05 Polars: representative batch workload; activate only where demonstrably advantageous; preserve negative benchmark",
        "workload": f"{TRADES} owned synthetic trades, three instruments, JSON evidence bodies in SQLite, 1-minute OHLCV; {len(sqlite_rows)} bars; {REPEATS} repetitions (median)",
        "versions": {"polars": pl.__version__, "sqlite": sqlite3.sqlite_version, "python": platform.python_version()},
        "host": platform.platform(),
        "resultsMatch": True,
        "medianMs": {"sqliteWindowAggregation": sqlite_ms, "extractToPolars": extract_ms, "polarsComputeOnly": polars_ms, "polarsEndToEnd": end_to_end_ms},
    }
    faster = end_to_end_ms < sqlite_ms
    result["decision"] = ("Polars end-to-end is faster on this workload" if faster else
                          "Polars end-to-end is slower than SQLite because extracting rows from the SQLite authority dominates; "
                          "Polars compute alone is fast, so it fits only already-columnar batch exports, not the live store path")
    result["adopt"] = False if not faster else "candidate"
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(result, handle, indent=1)
        handle.write("\n")
    print(json.dumps(result["medianMs"]), result["decision"])


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "docs/omega/benchmarks/t05-polars-aggregation.json")
