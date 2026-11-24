"""Bounded deterministic technical indicators for closed Terminal candles."""

from importlib.metadata import version
import json
import math
import sys

import numpy as np
import talib
from talib import abstract

from genesis_knowledge.market_replay.upstream_indicators import IncrementalIndicators


INDICATORS = (
    "SMA", "EMA", "BBANDS", "TEMA", "WMA", "KAMA", "ADX", "PLUS_DI", "MINUS_DI",
    "RSI", "MOM", "ROC", "MACD", "STOCH", "STOCHRSI", "CCI", "WILLR",
    "ATR", "NATR", "TRANGE", "SAR", "STDDEV", "OBV", "AD", "ADOSC", "MFI",
)
VOLUME_INDICATORS = {"OBV", "AD", "ADOSC", "MFI"}
ALIASES = {
    "CDLENGULFING": ("Bullish Engulfing", "Bearish Engulfing"),
    "CDL3WHITESOLDIERS": ("Three White Soldiers",),
    "CDL3INSIDE": ("Three Inside Up", "Three Inside Down"),
    "CDL3OUTSIDE": ("Three Outside Up", "Three Outside Down"),
    "CDL3LINESTRIKE": ("Bullish Three-Line Strike", "Bearish Three-Line Strike"),
    "CDLRISEFALL3METHODS": ("Rising Three Methods", "Falling Three Methods"),
    "CDLUNIQUE3RIVER": ("Unique Three River Bottom",),
    "CDLSTALLEDPATTERN": ("Deliberation",),
    "CDLDOJI": ("Standard Doji",),
    "CDLDOJISTAR": ("Bullish Doji Star", "Bearish Doji Star"),
    "CDLHARAMI": ("Bullish Harami", "Bearish Harami"),
    "CDLHARAMICROSS": ("Bullish Harami Cross", "Bearish Harami Cross"),
    "CDLMARUBOZU": ("Bullish Marubozu", "Bearish Marubozu"),
    "CDLCLOSINGMARUBOZU": ("White Closing Marubozu", "Black Closing Marubozu"),
    "CDLSPINNINGTOP": ("Bullish Spinning Top", "Bearish Spinning Top"),
    "CDLTAKURI": ("Takuri Line",),
    "CDLXSIDEGAP3METHODS": ("Upside Gap Three Methods", "Downside Gap Three Methods"),
    "CDLINNECK": ("In-Neck", "In-Neck Line"),
    "CDLONNECK": ("On-Neck Line",),
    "CDLLONGLINE": ("Long Line Candle",),
    "CDLPIERCING": ("Piercing Line",),
}
CUSTOM = {
    "INSIDE_BAR": "Inside Bar",
    "OUTSIDE_BAR": "Outside Bar",
    "NR4": "Narrow Range (NR4)",
    "NR7": "Narrow Range (NR7)",
    "FVG": "Fair Value Gap",
    "FOUR_PRICE_DOJI": "Four-Price Doji",
}


def custom_patterns(ohlcv, index):
    high, low = ohlcv["high"], ohlcv["low"]
    matches = []
    if high[index] == low[index]:
        matches.append(("FOUR_PRICE_DOJI", 1))
    if index >= 1:
        if high[index] < high[index - 1] and low[index] > low[index - 1]:
            matches.append(("INSIDE_BAR", 1))
        if high[index] > high[index - 1] and low[index] < low[index - 1]:
            matches.append(("OUTSIDE_BAR", 1))
    for period in (4, 7):
        if index + 1 >= period:
            window = slice(index + 1 - period, index + 1)
            ranges = high[window] - low[window]
            if ranges[-1] < np.min(ranges[:-1]):
                matches.append((f"NR{period}", 1))
    if index >= 2:
        if low[index] > high[index - 2]:
            matches.append(("FVG", 1))
        elif high[index] < low[index - 2]:
            matches.append(("FVG", -1))
    return matches


def analyze(payload):
    if talib.__version__ != "0.6.8" or version("talipp") != "2.7.0":
        raise ValueError("Unexpected analysis library version")
    interval, bars = payload["interval"], payload["bars"]
    if interval not in {15, 60, 300, 900, 3600, 14_400, 86_400, 604_800} or not 1 <= len(bars) <= 350:
        raise ValueError("Invalid analysis bounds")
    tail = []
    previous = None
    for bar in bars:
        start = bar["start_ts"]
        if type(start) is not int or previous is not None and start <= previous:
            raise ValueError("Invalid candle ordering")
        if previous is not None and start - previous != interval:
            tail = []
        prices = [bar[key] for key in ("open", "high", "low", "close")]
        if not all(type(value) in (float, int) and math.isfinite(value) and value > 0 for value in prices):
            raise ValueError("Invalid price")
        opn, high, low, close = prices
        if low > min(opn, close) or high < max(opn, close):
            raise ValueError("Invalid OHLC")
        tail.append(bar)
        previous = start

    fields = ("open", "high", "low", "close", "volume")
    ohlcv = {key: np.asarray([bar.get(key) for bar in tail], dtype=np.float64) for key in fields}
    has_volume = bool(np.all(np.isfinite(ohlcv["volume"]) & (ohlcv["volume"] >= 0)))
    indicators = {}
    for name in INDICATORS:
        func = abstract.Function(name)
        if len(tail) <= func.lookback or name in VOLUME_INDICATORS and not has_volume:
            continue
        results = func(ohlcv)
        if len(func.output_names) == 1:
            results = [results]
        indicators[name] = {
            field: float(values[-1]) for field, values in zip(func.output_names, results, strict=True)
            if np.isfinite(values[-1])
        }

    incremental = IncrementalIndicators("talipp")
    stream = []
    for bar in tail:
        values = incremental.push(bar["close"])
        stream.append({"time": bar["start_ts"], **{key: float(value) if value is not None else None
                                                   for key, value in values.items()}})

    patterns = []
    registry = []
    for key in talib.get_function_groups()["Pattern Recognition"]:
        func = abstract.Function(key)
        name = func.info["display_name"]
        registry.append({"key": key, "name": name, "guideAliases": ALIASES.get(key, ()),
                         "engine": "TA-Lib", "lookback": func.lookback})
        if len(tail) <= func.lookback:
            continue
        scores = func(ohlcv)
        for index in range(max(func.lookback, len(tail) - 40), len(tail)):
            if scores[index]:
                patterns.append({"key": key, "name": name, "time": tail[index]["start_ts"],
                                 "value": int(scores[index]), "engine": "TA-Lib"})
    for index in range(max(0, len(tail) - 40), len(tail)):
        for key, value in custom_patterns(ohlcv, index):
            patterns.append({"key": key, "name": CUSTOM[key], "time": tail[index]["start_ts"],
                             "value": value, "engine": "Genesis"})
    registry.extend({"key": key, "name": name, "guideAliases": (), "engine": "Genesis"} for key, name in CUSTOM.items())
    patterns.sort(key=lambda item: (-item["time"], item["key"]))
    prior = tail[-21:-1]
    structure = {"priorHigh": max(bar["high"] for bar in prior) if len(prior) == 20 else None,
                 "priorLow": min(bar["low"] for bar in prior) if len(prior) == 20 else None}
    return {"schema": "GenesisMarketAnalysis/1", "asOfBar": tail[-1]["start_ts"], "candlesUsed": len(tail),
            "taLibVersion": talib.__version__, "talippVersion": version("talipp"), "intervalSeconds": interval,
            "volumeAvailable": has_volume, "indicators": indicators, "structure": structure,
            "incremental": stream[-80:], "patterns": patterns, "registry": registry}


if __name__ == "__main__":
    payload = json.load(sys.stdin)
    print(json.dumps(analyze(payload), allow_nan=False, separators=(",", ":")))
