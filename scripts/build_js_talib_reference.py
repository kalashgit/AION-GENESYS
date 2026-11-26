"""Builds radar/tests/fixtures/talib-reference.json: TA-Lib reference series for the Genesis JS indicator engine.

Deterministic bars (LCG, seed 11) and the pinned TA-Lib outputs for EMA20/EMA50, ADX/+DI/-DI(14), RSI14, ATR14 and
BBANDS(20, 2, 2). radar/tests/js-talib-parity.test.js recomputes the JS series on the same bars and must agree within
1e-9 relative (constitution 5A C1 target 1e-8). Usage, with the pinned analysis venv (requirements/terminal-analysis.txt):
    python scripts/build_js_talib_reference.py radar/tests/fixtures/talib-reference.json
"""
import json
import math
import sys

import numpy as np
import talib


def bars(n=160, seed=11):
    state, out, close = seed, [], 100.0
    def rnd():
        nonlocal state
        state = (state * 1103515245 + 12345) % 2147483648
        return state / 2147483648
    for i in range(n):
        nxt = close * math.exp((rnd() - 0.5) * 0.02)
        opn = close * (1 + (rnd() - 0.5) * 0.003)
        high = max(opn, nxt) * (1 + rnd() * 0.004)
        low = min(opn, nxt) * (1 - rnd() * 0.004)
        out.append({"start_ts": 1764000000 + i * 60, "interval_seconds": 60, "open": round(opn, 8), "high": round(high, 8),
                    "low": round(low, 8), "close": round(nxt, 8), "volume": round(1 + rnd() * 9, 6)})
        close = nxt
    return out


def series(values):
    return [None if math.isnan(v) else float(f"{v:.15g}") for v in values]


def main(path):
    rows = bars()
    h, l, c = (np.array([row[k] for row in rows], dtype=float) for k in ("high", "low", "close"))
    upper, middle, lower = talib.BBANDS(c, 20, 2, 2, 0)
    doc = {"schema": "GenesisTalibReference/1", "talib": talib.__version__, "numpy": np.__version__, "bars": rows,
           "reference": {"EMA20": series(talib.EMA(c, 20)), "EMA50": series(talib.EMA(c, 50)), "ADX14": series(talib.ADX(h, l, c, 14)),
                         "PLUS_DI14": series(talib.PLUS_DI(h, l, c, 14)), "MINUS_DI14": series(talib.MINUS_DI(h, l, c, 14)),
                         "RSI14": series(talib.RSI(c, 14)), "ATR14": series(talib.ATR(h, l, c, 14)),
                         "BB_UPPER": series(upper), "BB_MIDDLE": series(middle), "BB_LOWER": series(lower)}}
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(doc, handle, separators=(",", ":"))
        handle.write("\n")
    print(path, len(rows), "bars, TA-Lib", talib.__version__)


if __name__ == "__main__":
    main(sys.argv[1])
