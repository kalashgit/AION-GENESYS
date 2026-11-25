"""T05 / S09: independent Polars reconstruction of closed 1-minute Sentinel bars from retained trades.

Usage: .local/polars-bench/bin/python scripts/audit_bars_polars.py <genesis.sqlite> [summary.json] [--since-ms <epoch ms>]
With --since-ms only trades and closed bars from that minute onward are read (bounded runtime audit).
Opens the store read-only. Rebuilds each closed 1m bar from MARKET_OBSERVATION receipts with the
Sentinel edge order (event ms, sub-millisecond digits, trade id) and exact 1e-12 size units, then
compares open/high/low/close, volume units, count and first/last trade id with the stored closed
bar head. The summary holds counts only, never provider prices.
"""
import json
import sqlite3
import sys
from decimal import Decimal
from time import perf_counter

import polars as pl


def units(size):
    return int((Decimal(size) * Decimal(10) ** 12).to_integral_exact())


def main(path, out=None, since_ms=None):
    started = perf_counter()
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    rows = []
    since = None if since_ms is None else since_ms // 60000 * 60000
    query = "SELECT body FROM evidence WHERE kind='MARKET_OBSERVATION'"
    params = ()
    if since is not None:
        query += " AND event_at >= ?"
        params = (__import__("datetime").datetime.fromtimestamp(since / 1000, __import__("datetime").timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),)
    for (body,) in db.execute(query, params):
        trade = json.loads(body)
        sub = trade.get("sourceTime", "")
        sub = sub.split(".")[1].rstrip("Z") if "." in sub else ""
        rows.append((trade["product"], int(trade["eventMs"]), sub.ljust(9, "0"), int(trade["id"]), float(trade["price"]), units(trade["size"])))
    trades = pl.DataFrame(rows, schema=[("product", pl.Utf8), ("ms", pl.Int64), ("sub", pl.Utf8), ("id", pl.Int64), ("price", pl.Float64), ("units", pl.Int64)], orient="row")
    trades = trades.unique(subset=["product", "id"], keep="first")
    rebuilt = (trades.with_columns((pl.col("ms") // 60000 * 60000).alias("start")).sort(["product", "start", "ms", "sub", "id"])
               .group_by(["product", "start"], maintain_order=True)
               .agg(pl.col("price").first().alias("open"), pl.col("price").max().alias("high"), pl.col("price").min().alias("low"),
                    pl.col("price").last().alias("close"), pl.col("units").sum().alias("units"), pl.len().alias("count"),
                    pl.col("id").min().alias("firstId"), pl.col("id").max().alias("lastId")))
    index = {(row["product"], row["start"]): row for row in rebuilt.iter_rows(named=True)}
    stored = db.execute("""SELECT b.instrument, b.start_ms, e.body FROM sentinel_bar_heads b JOIN evidence e ON e.id=b.evidence_id
      WHERE b.timeframe=60 AND json_extract(e.body,'$.closed')=1 AND b.start_ms >= ?""", (since or 0,)).fetchall()
    matched, missing, mismatches = 0, 0, []
    for product, start, body in stored:
        bar = json.loads(body)
        mine = index.get((product, start))
        if mine is None:
            missing += 1
            continue
        same = (mine["open"] == bar["open"] and mine["close"] == bar["close"] and mine["high"] == bar["high"] and mine["low"] == bar["low"]
                and str(mine["units"]) == str(bar.get("volumeUnits", mine["units"])) and mine["count"] == bar["count"]
                and mine["firstId"] == bar["firstId"] and mine["lastId"] == bar["lastId"])
        if same:
            matched += 1
        else:
            mismatches.append({"product": product, "start": start, "fields": [k for k in ("open", "close", "high", "low", "count", "firstId", "lastId")
                                                                              if mine[k] != bar[k]] + ([] if str(mine["units"]) == str(bar.get("volumeUnits", mine["units"])) else ["volumeUnits"])})
    summary = {"requirement": "T05 Polars independent bar audit; S09 replay cross-check", "polars": pl.__version__,
               "tradesRead": len(rows), "uniqueTrades": trades.height, "storedClosedBars": len(stored), "matched": matched,
               "missingRebuild": missing, "mismatched": len(mismatches), "mismatchFields": sorted({f for m in mismatches for f in m["fields"]}),
               "sinceMs": since, "elapsedSeconds": round(perf_counter() - started, 2)}
    print(json.dumps(summary))
    if mismatches:
        print(json.dumps(mismatches[:5]))
    if out:
        with open(out, "w", encoding="utf-8") as handle:
            json.dump(summary, handle, indent=1)
            handle.write("\n")
    return 0 if not mismatches and not missing else 1


if __name__ == "__main__":
    args = sys.argv[1:]
    since_ms = None
    if "--since-ms" in args:
        i = args.index("--since-ms")
        since_ms = int(args[i + 1])
        args = args[:i] + args[i + 2:]
    sys.exit(main(args[0], args[1] if len(args) > 1 else None, since_ms))
