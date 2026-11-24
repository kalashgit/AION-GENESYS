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
    "CDL3BLACKCROWS": ("Three Black Crows",),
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
    "CDLCOUNTERATTACK": ("Bullish Counterattack", "Bearish Counterattack"),
    "CDLSEPARATINGLINES": ("Bullish Separating Lines", "Bearish Separating Lines"),
    "CDLMORNINGSTAR": ("Morning Star",),
    "CDLEVENINGSTAR": ("Evening Star",),
    "CDLHIGHWAVE": ("Bullish High-Wave Candle", "Bearish High-Wave Candle"),
    "CDLHAMMER": ("Hammer", "Paper Umbrella"),
}
# Transform the input to the pinned TA-Lib rule, then restore its original sign.
VARIANTS = {
    "OPENING_MARUBOZU": ("Opening Marubozu", "CDLCLOSINGMARUBOZU", "reverse_body",
                         ("White Opening Marubozu", "Black Opening Marubozu")),
    "MATCHING_HIGH": ("Matching High", "CDLMATCHINGLOW", "reflect", ("Matching High",)),
    "DESCENDING_HAWK": ("Descending Hawk", "CDLHOMINGPIGEON", "reflect", ("Descending Hawk",)),
    "LADDER_TOP": ("Ladder Top", "CDLLADDERBOTTOM", "reflect", ("Ladder Top",)),
    "BEARISH_MAT_HOLD": ("Bearish Mat Hold", "CDLMATHOLD", "reflect", ("Bearish Mat Hold",)),
}
CUSTOM = {
    "INSIDE_BAR": "Inside Bar",
    "OUTSIDE_BAR": "Outside Bar",
    "NR4": "Narrow Range (NR4)",
    "NR7": "Narrow Range (NR7)",
    "FVG": "Fair Value Gap",
    "FOUR_PRICE_DOJI": "Four-Price Doji",
    "GUIDE_HAMMER_PIN": "Guide hammer/pin-bar geometry",
    "GUIDE_BEARISH_PIN": "Bearish pin-bar geometry",
    "GUIDE_BULLISH_ENGULFING": "Guide bullish engulfing",
    "GUIDE_MARUBOZU": "Guide marubozu",
    "GUIDE_DOJI": "Guide doji",
    "GUIDE_VOLUME_CONFIRMATION": "Guide volume confirmation",
    "TWEEZER_BOTTOM": "Exact-low Tweezers Bottom",
    "TWEEZER_TOP": "Exact-high Tweezers Top",
    "FAKEY": "Three-bar Fakey",
    "RANGE_SWEEP_WICK": "Prior-range sweep wick",
    "HEIKIN_ASHI_CONTINUATION": "Heikin-Ashi trend continuation",
    "VOLUME_CLIMAX_REVERSAL": "Volume climax with price rejection",
    "DAILY_EMA_CONFLUENCE": "Bullish reversal at a rising daily EMA",
}

SESSION_GAP_PATTERNS = {
    "CDLABANDONEDBABY", "CDLGAPSIDESIDEWHITE", "CDLKICKING", "CDLKICKINGBYLENGTH",
    "CDLTASUKIGAP", "CDLUPSIDEGAP2CROWS", "CDLXSIDEGAP3METHODS", "CDLMATHOLD",
}


def guide_patterns(ohlcv, index, volume_mean):
    opn, high, low, close, volume = (ohlcv[key][index] for key in ("open", "high", "low", "close", "volume"))
    span = high - low
    body = abs(close - opn)
    lower, upper = min(opn, close) - low, high - max(opn, close)
    matches = []
    if span > 0:
        lower_pin = body > 0 and lower >= 2 * body and upper <= 0.25 * body and close >= low + 0.70 * span
        upper_pin = body > 0 and upper >= 2 * body and lower <= 0.25 * body and close <= high - 0.70 * span
        if lower_pin:
            matches.append(("GUIDE_HAMMER_PIN", 1))
        if upper_pin:
            matches.append(("GUIDE_BEARISH_PIN", -1))
        if index >= 20:
            prior_high = max(ohlcv["high"][index - 20:index])
            prior_low = min(ohlcv["low"][index - 20:index])
            if lower_pin and low < prior_low < close:
                matches.append(("RANGE_SWEEP_WICK", 1))
            if upper_pin and close < prior_high < high:
                matches.append(("RANGE_SWEEP_WICK", -1))
        if body >= 0.90 * span:
            matches.append(("GUIDE_MARUBOZU", 1 if close > opn else -1))
        if body <= 0.05 * span:
            matches.append(("GUIDE_DOJI", 1))
    if index:
        prev_open, prev_close = ohlcv["open"][index - 1], ohlcv["close"][index - 1]
        if prev_close < prev_open and close > opn and opn <= prev_close and close >= prev_open:
            matches.append(("GUIDE_BULLISH_ENGULFING", 1))
        if prev_close < prev_open and close > opn and low == ohlcv["low"][index - 1]:
            matches.append(("TWEEZER_BOTTOM", 1))
        if prev_close > prev_open and close < opn and high == ohlcv["high"][index - 1]:
            matches.append(("TWEEZER_TOP", -1))
    if volume_mean is not None and volume_mean > 0 and volume >= 1.5 * volume_mean:
        matches.append(("GUIDE_VOLUME_CONFIRMATION", 1))
    return matches


def context_for(ohlcv, index, atr, volume_mean):
    close, opn, low, high = (ohlcv[key] for key in ("close", "open", "low", "high"))
    prior_trend = None
    if index >= 6:
        change = close[index - 1] - close[index - 6]
        prior_trend = "UP" if change > 0 else "DOWN" if change < 0 else "FLAT"
    atr_normalized = None
    if np.isfinite(atr[index]) and atr[index] > 0:
        period_atr = atr[index]
        atr_normalized = {
            "body": float(abs(close[index] - opn[index]) / period_atr),
            "upperWick": float((high[index] - max(opn[index], close[index])) / period_atr),
            "lowerWick": float((min(opn[index], close[index]) - low[index]) / period_atr),
            "range": float((high[index] - low[index]) / period_atr),
        }
    return {
        "precedingTrend": prior_trend,
        "atrNormalized": atr_normalized,
        "volumeRatio": float(ohlcv["volume"][index] / volume_mean) if volume_mean is not None and volume_mean > 0 else None,
    }


def custom_patterns(ohlcv, index):
    high, low, close = ohlcv["high"], ohlcv["low"], ohlcv["close"]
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
        mother_high, mother_low = high[index - 2], low[index - 2]
        inside_high, inside_low = high[index - 1], low[index - 1]
        if mother_low < inside_low <= close[index] <= inside_high < mother_high:
            if low[index] < mother_low and high[index] <= mother_high:
                matches.append(("FAKEY", 1))
            elif high[index] > mother_high and low[index] >= mother_low:
                matches.append(("FAKEY", -1))
    return matches


def heikin_ashi_continuations(ohlcv):
    """Mark the third consecutive transformed candle without an opposing wick."""
    opn, high, low, close = (ohlcv[key] for key in ("open", "high", "low", "close"))
    ha_close = opn / 4 + high / 4 + low / 4 + close / 4
    ha_open = opn[0] / 2 + close[0] / 2
    run, previous = 0, 0
    results = {}
    for index, value in enumerate(ha_close):
        direction = 1 if low[index] >= ha_open and value > ha_open else -1 if high[index] <= ha_open and value < ha_open else 0
        run = run + 1 if direction == previous else 1
        if direction and run == 3:
            results[index] = direction
        previous = direction
        ha_open = ha_open / 2 + value / 2
    return results


def analyze(payload):
    if talib.__version__ != "0.6.8" or version("talipp") != "2.7.0":
        raise ValueError("Unexpected analysis library version")
    interval, bars = payload["interval"], payload["bars"]
    market_class = payload.get("marketClass", "CONTINUOUS_CRYPTO")
    if market_class not in {"CONTINUOUS_CRYPTO", "SESSION_VERIFIED", "SESSION_UNVERIFIED"}:
        raise ValueError("Unsupported market session contract")
    if interval not in {15, 60, 300, 900, 3600, 14_400, 21_600, 86_400, 604_800} or not 1 <= len(bars) <= 350:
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

    long_emas = {}
    for period in (50, 200):
        if len(tail) >= period:
            values = talib.EMA(ohlcv["close"], timeperiod=period)
            long_emas[period] = values
            indicators[f"EMA{period}"] = {"real": float(values[-1])}

    atr = talib.ATR(ohlcv["high"], ohlcv["low"], ohlcv["close"], timeperiod=14)
    means = {}
    contexts = {}
    for index in range(max(0, len(tail) - 40), len(tail)):
        volumes = ohlcv["volume"][max(0, index - 19):index + 1]
        known_volume = len(volumes) == 20 and np.all(np.isfinite(volumes) & (volumes >= 0))
        means[index] = float(np.mean(volumes)) if known_volume else None
        contexts[index] = context_for(ohlcv, index, atr, means[index])

    incremental = IncrementalIndicators("talipp")
    stream = []
    for bar in tail:
        values = incremental.push(bar["close"])
        stream.append({"time": bar["start_ts"], **{key: float(value) if value is not None else None
                                                   for key, value in values.items()}})

    patterns = []
    registry = []
    morning_stars = set()
    standard = talib.get_function_groups()["Pattern Recognition"]
    transformed = {
        "reflect": {"open": -ohlcv["open"], "high": -ohlcv["low"], "low": -ohlcv["high"], "close": -ohlcv["close"]},
        "reverse_body": {**ohlcv, "open": ohlcv["close"], "close": ohlcv["open"]},
    }
    for key in (*standard, *VARIANTS):
        variant = VARIANTS.get(key)
        base = variant[1] if variant else key
        func = abstract.Function(base)
        name = variant[0] if variant else func.info["display_name"]
        aliases = variant[3] if variant else ALIASES.get(key, ())
        enabled = market_class == "SESSION_VERIFIED" or base not in SESSION_GAP_PATTERNS
        rule = {"key": key, "name": name, "guideAliases": aliases,
                "engine": "TA-Lib", "lookback": func.lookback, "eligible": enabled}
        if variant:
            rule.update(baseRule=base, transform=variant[2])
        registry.append(rule)
        if not enabled or len(tail) <= func.lookback:
            continue
        scores = -func(transformed[variant[2]]) if variant else func(ohlcv)
        for index in range(max(func.lookback, len(tail) - 40), len(tail)):
            if scores[index]:
                if key == "CDLMORNINGSTAR" and scores[index] > 0:
                    morning_stars.add(index)
                patterns.append({"key": key, "name": name, "time": tail[index]["start_ts"],
                                 "value": int(scores[index]), "engine": "TA-Lib", "context": contexts[index]})
    heikin_ashi = heikin_ashi_continuations(ohlcv)
    for index in range(max(0, len(tail) - 40), len(tail)):
        matches = [*custom_patterns(ohlcv, index), *guide_patterns(ohlcv, index, means[index])]
        local = dict(matches)
        evidence = {}
        if index in heikin_ashi:
            matches.append(("HEIKIN_ASHI_CONTINUATION", heikin_ashi[index]))
        pin = local.get("GUIDE_HAMMER_PIN") or local.get("GUIDE_BEARISH_PIN")
        if pin and index >= 20:
            previous_volume = ohlcv["volume"][index - 20:index]
            current_volume = ohlcv["volume"][index]
            if np.isfinite(current_volume) and np.all(np.isfinite(previous_volume) & (previous_volume >= 0)):
                mean = float(previous_volume.mean())
                if mean > 0 and current_volume >= 2 * mean:
                    matches.append(("VOLUME_CLIMAX_REVERSAL", pin))
                    evidence["VOLUME_CLIMAX_REVERSAL"] = {"priorVolumeRatio": float(current_volume / mean)}
        if interval == 86_400 and (local.get("GUIDE_BULLISH_ENGULFING") or index in morning_stars):
            periods = [period for period, values in long_emas.items() if index >= period and values[index] > values[index - 1]
                       and ohlcv["low"][index] <= values[index] <= ohlcv["high"][index]]
            if periods:
                matches.append(("DAILY_EMA_CONFLUENCE", 1))
                evidence["DAILY_EMA_CONFLUENCE"] = {"emaPeriods": periods}
        for key, value in matches:
            patterns.append({"key": key, "name": CUSTOM[key], "time": tail[index]["start_ts"],
                             "value": value, "engine": "Genesis", "context": {**contexts[index], **evidence.get(key, {})}})
    contracts = {
        "HEIKIN_ASHI_CONTINUATION": {"lookback": 2, "priceTransform": "HEIKIN_ASHI"},
        "VOLUME_CLIMAX_REVERSAL": {"lookback": 20, "requiresVolume": True, "relativeVolumeMinimum": 2},
        "DAILY_EMA_CONFLUENCE": {"lookback": 50, "eligible": interval == 86_400, "intervalSeconds": 86_400},
    }
    registry.extend({"key": key, "name": name, "guideAliases": (), "engine": "Genesis", **contracts.get(key, {})}
                    for key, name in CUSTOM.items())
    patterns.sort(key=lambda item: (-item["time"], item["key"]))
    prior = tail[-21:-1]
    structure = {"priorHigh": max(bar["high"] for bar in prior) if len(prior) == 20 else None,
                 "priorLow": min(bar["low"] for bar in prior) if len(prior) == 20 else None}
    return {"schema": "GenesisMarketAnalysis/1", "asOfBar": tail[-1]["start_ts"], "candlesUsed": len(tail),
            "taLibVersion": talib.__version__, "talippVersion": version("talipp"), "intervalSeconds": interval,
            "marketClass": market_class,
            "volumeAvailable": has_volume, "indicators": indicators, "structure": structure,
            "incremental": stream[-80:], "patterns": patterns, "registry": registry}


if __name__ == "__main__":
    payload = json.load(sys.stdin)
    print(json.dumps(analyze(payload), allow_nan=False, separators=(",", ":")))
