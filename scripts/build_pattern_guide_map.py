"""Builds docs/omega/PATTERN-GUIDE-MAP.json: every named entry of the hashed pattern guide mapped to
registry keys in scripts/terminal_market_analysis.py, or to a named unresolved dependency (S05.01).

Holds entry titles and mapping decisions only; no guide text. Usage:
    python3 scripts/build_pattern_guide_map.py docs/omega/PATTERN-GUIDE-MAP.json
"""
import json
import re
import sys
from pathlib import Path

GUIDE = {"title": "Comprehensive Guide to 100+ Bullish & Bearish Candlestick Patterns",
         "sha256": "ad6ec6e48e0cc9c251337c4ae17cab63fdaf5083b4d5aabdbb8fc56495ca274c"}

GAP = "SESSION_GAP_GATED"        # mapped keys exist but require a verified session/gap basis (crypto is continuous)
VARIANT = "VARIANT_UNDEFINED"    # guide names a variant the guide does not define and the engine does not implement
STRUCT = "CHART_STRUCTURE_DETECTOR_REQUIRED"
HARM = "HARMONIC_PIVOT_DETECTOR_REQUIRED"
ALT = "ALTERNATIVE_CHART_TRANSFORM_UNDEFINED"
DEF = "QUANTITATIVE_DEFINITION_ABSENT"
LOCATION = "LOCATION_QUALIFIER_NOT_EVALUATED"
COMBO = "INDICATOR_COMBINATION_NOT_IMPLEMENTED"
ENGINE = "ENGINE_SPEC_NOT_IMPLEMENTED"
CONV = "PUBLISHED_CONVENTION"     # guide names the pattern without a rule; implemented from a cited published definition (radar/pattern-structures.js)
JS = "radar/pattern-structures.js"

# (part, group, name, candles, type, keys, sign, gap) ; sign +1 bullish, -1 bearish, 0 either; gap = unresolved category
E = []
def add(part, group, rows):
    for row in rows:
        name, candles, kind, keys = row[:4]
        rest = row[4:]
        E.append({"part": part, "group": group, "name": name, "candles": candles, "type": kind,
                  "keys": list(keys), "unresolved": rest[0] if rest else None, "note": rest[1] if len(rest) > 1 else None})

P1, P2, P3, P4, P5, P6, P8 = ("I Bullish", "II Bearish", "III Neutral", "IV Advanced", "V Gap/Harmonic/Alternative",
                              "VI Combos and scan rules", "VIII Engine specification")
add(P1, "Single-candle", [
    ("Hammer", "1", "Reversal", ["CDLHAMMER", "GUIDE_HAMMER_PIN"]),
    ("Inverted Hammer", "1", "Reversal", ["CDLINVERTEDHAMMER"]),
    ("Bullish Marubozu", "1", "Continuation / Reversal", ["CDLMARUBOZU", "GUIDE_MARUBOZU"]),
    ("Bullish Belt Hold", "1", "Reversal", ["CDLBELTHOLD"]),
    ("Dragonfly Doji", "1", "Reversal", ["CDLDRAGONFLYDOJI"]),
    ("Long-Legged Doji (Support)", "1", "Reversal", ["CDLLONGLEGGEDDOJI"], LOCATION, "support location not evaluated"),
    ("Bullish Spinning Top", "1", "Reversal / Neutral", ["CDLSPINNINGTOP"]),
    ("Paper Umbrella", "1", "Reversal", ["CDLHAMMER"]),
    ("Takuri Line", "1", "Reversal", ["CDLTAKURI"]),
    ("White Opening Marubozu", "1", "Continuation", ["OPENING_MARUBOZU"]),
    ("White Closing Marubozu", "1", "Continuation", ["CDLCLOSINGMARUBOZU"]),
    ("Bullish High-Wave Candle", "1", "Reversal", ["CDLHIGHWAVE"]),
])
add(P1, "Two-candle", [
    ("Bullish Engulfing", "2", "Reversal", ["CDLENGULFING", "GUIDE_BULLISH_ENGULFING"]),
    ("Piercing Line", "2", "Reversal", ["CDLPIERCING"]),
    ("Bullish Harami", "2", "Reversal", ["CDLHARAMI"]),
    ("Bullish Harami Cross", "2", "Reversal", ["CDLHARAMICROSS"]),
    ("Tweezer Bottom", "2", "Reversal", ["TWEEZER_BOTTOM"]),
    ("Bullish Kicker", "2", "Reversal", ["CDLKICKING", "CDLKICKINGBYLENGTH"], GAP),
    ("Bullish Counterattack", "2", "Reversal", ["CDLCOUNTERATTACK"]),
    ("Homing Pigeon", "2", "Reversal", ["CDLHOMINGPIGEON"]),
    ("Matching Low", "2", "Reversal", ["CDLMATCHINGLOW"]),
    ("Bullish Separating Lines", "2", "Continuation", ["CDLSEPARATINGLINES"]),
    ("In-Neck (Bullish Variation)", "2", "Reversal / Cont.", ["BULLISH_IN_NECK"], CONV, "TA-Lib CDLINNECK rule mirrored with its default candle settings (radar/guide-conventions.js)"),
    ("Thrusting Line (Bullish)", "2", "Reversal / Cont.", ["BULLISH_THRUSTING"], CONV, "TA-Lib CDLTHRUSTING rule mirrored (radar/guide-conventions.js)"),
    ("Bullish On-Neck (Variation)", "2", "Continuation", ["BULLISH_ON_NECK"], CONV, "TA-Lib CDLONNECK rule mirrored (radar/guide-conventions.js)"),
    ("Bullish Doji Star", "2", "Reversal", ["CDLDOJISTAR"]),
    ("Bullish Tasuki Gap (Upside)", "2", "Continuation", ["CDLTASUKIGAP"], GAP),
    ("Side-by-Side White Lines", "2", "Continuation", ["CDLGAPSIDESIDEWHITE"], GAP),
    ("Concealing Baby Swallow (Start)", "2", "Reversal", ["CONCEALING_BABY_SWALLOW_START"], CONV, "first two candles of CDLCONCEALBABYSWALL, reported as an emerging stage only, never a signal"),
])
add(P1, "Three-candle", [
    ("Morning Star", "3", "Reversal", ["CDLMORNINGSTAR"]),
    ("Morning Doji Star", "3", "Reversal", ["CDLMORNINGDOJISTAR"]),
    ("Three White Soldiers", "3", "Reversal / Cont.", ["CDL3WHITESOLDIERS"]),
    ("Three Inside Up", "3", "Reversal", ["CDL3INSIDE"]),
    ("Three Outside Up", "3", "Reversal", ["CDL3OUTSIDE"]),
    ("Three Stars in the South", "3", "Reversal", ["CDL3STARSINSOUTH"]),
    ("Stick Sandwich", "3", "Reversal", ["CDLSTICKSANDWICH"]),
    ("Unique Three River Bottom", "3", "Reversal", ["CDLUNIQUE3RIVER"]),
    ("Bullish Abandoned Baby", "3", "Reversal", ["CDLABANDONEDBABY"], GAP),
    ("Bullish Tri-Star", "3", "Reversal", ["CDLTRISTAR"]),
    ("Bullish Breakaway (3-Core)", "3", "Reversal", ["BREAKAWAY_THREE_CORE"], CONV, "Genesis: CDLBREAKAWAY without its third and fourth candles; pending review"),
    ("Upside Gap Two Crows (Failure)", "3", "Reversal / Cont.", ["CDLUPSIDEGAP2CROWS"], GAP, "failure reading requires follow-through confirmation"),
    ("Deliberation (Bullish Pause)", "3", "Reversal / Pause", ["CDLSTALLEDPATTERN"]),
    ("Advance Block (Bullish Slowing)", "3", "Reversal / Pause", ["CDLADVANCEBLOCK"]),
    ("Bullish Three-Line Strike", "3", "Reversal", ["CDL3LINESTRIKE"]),
    ("Morning Pin Bar", "3", "Reversal", ["MORNING_PIN_BAR"], CONV, "Nison morning-star structure with the guide pin-bar scan rule"),
])
add(P1, "Four+ candle", [
    ("Rising Three Methods", "5", "Continuation", ["CDLRISEFALL3METHODS"]),
    ("Mat Hold", "5", "Continuation", ["CDLMATHOLD"], GAP),
    ("Bullish Breakaway", "5", "Reversal", ["CDLBREAKAWAY"]),
    ("Concealing Baby Swallow", "4", "Reversal", ["CDLCONCEALBABYSWALL"]),
    ("Ladder Bottom", "5", "Reversal", ["CDLLADDERBOTTOM"]),
    ("Bullish Tower Bottom", "5+", "Reversal", ["TOWER_BOTTOM"], CONV, "Nison; ATR-normalised long and small bodies"),
    ("Upside Tasuki Gap", "3+", "Continuation", ["CDLTASUKIGAP"], GAP),
    ("Upside Gap Three Methods", "3+", "Continuation", ["CDLXSIDEGAP3METHODS"], GAP),
    ("Bullish Dumpling Top (Inverted)", "5+", "Reversal", ["FRY_PAN_BOTTOM"], CONV, "the inverted dumpling top is Nison's fry pan bottom; same detector"),
    ("Fry Pan Bottom", "5+", "Reversal", ["FRY_PAN_BOTTOM"], CONV, "Nison: rounded bottom of small bodies, then a rising window"),
    ("Bullish Slow Uptrend", "4+", "Continuation", ["SLOW_UPTREND"], CONV, "Genesis rule; no published definition located; review required"),
    ("Bullish Vanguard", "4", "Continuation", [], DEF, "no published definition located; a founder or independent definition is required"),
])
add(P2, "Single-candle", [
    ("Hanging Man", "1", "Reversal", ["CDLHANGINGMAN"]),
    ("Shooting Star", "1", "Reversal", ["CDLSHOOTINGSTAR"]),
    ("Bearish Marubozu", "1", "Continuation / Reversal", ["CDLMARUBOZU", "GUIDE_MARUBOZU"]),
    ("Bearish Belt Hold", "1", "Reversal", ["CDLBELTHOLD"]),
    ("Gravestone Doji", "1", "Reversal", ["CDLGRAVESTONEDOJI"]),
    ("Bearish Spinning Top", "1", "Reversal / Neutral", ["CDLSPINNINGTOP"]),
    ("Black Opening Marubozu", "1", "Continuation", ["OPENING_MARUBOZU"]),
    ("Black Closing Marubozu", "1", "Continuation", ["CDLCLOSINGMARUBOZU"]),
    ("Bearish High-Wave Candle", "1", "Reversal", ["CDLHIGHWAVE"]),
    ("Long-Legged Doji (Resistance)", "1", "Reversal", ["CDLLONGLEGGEDDOJI"], LOCATION, "resistance location not evaluated"),
    ("Bearish Pin Bar", "1", "Reversal", ["GUIDE_BEARISH_PIN"]),
])
add(P2, "Two-candle", [
    ("Bearish Engulfing", "2", "Reversal", ["CDLENGULFING"]),
    ("Dark Cloud Cover", "2", "Reversal", ["CDLDARKCLOUDCOVER"]),
    ("Bearish Harami", "2", "Reversal", ["CDLHARAMI"]),
    ("Bearish Harami Cross", "2", "Reversal", ["CDLHARAMICROSS"]),
    ("Tweezer Top", "2", "Reversal", ["TWEEZER_TOP"]),
    ("Bearish Kicker", "2", "Reversal", ["CDLKICKING", "CDLKICKINGBYLENGTH"], GAP),
    ("Bearish Counterattack", "2", "Reversal", ["CDLCOUNTERATTACK"]),
    ("Descending Hawk", "2", "Reversal", ["DESCENDING_HAWK"]),
    ("Matching High", "2", "Reversal", ["MATCHING_HIGH"]),
    ("Bearish Separating Lines", "2", "Continuation", ["CDLSEPARATINGLINES"]),
    ("On-Neck Line", "2", "Continuation", ["CDLONNECK"]),
    ("In-Neck Line", "2", "Continuation", ["CDLINNECK"]),
    ("Thrusting Line", "2", "Continuation", ["CDLTHRUSTING"]),
    ("Bearish Doji Star", "2", "Reversal", ["CDLDOJISTAR"]),
    ("Downside Tasuki Gap", "2", "Continuation", ["CDLTASUKIGAP"], GAP),
    ("Side-by-Side White Lines (Down)", "2", "Continuation", ["CDLGAPSIDESIDEWHITE"], GAP),
])
add(P2, "Three-candle", [
    ("Evening Star", "3", "Reversal", ["CDLEVENINGSTAR"]),
    ("Evening Doji Star", "3", "Reversal", ["CDLEVENINGDOJISTAR"]),
    ("Three Black Crows", "3", "Reversal / Cont.", ["CDL3BLACKCROWS"]),
    ("Three Inside Down", "3", "Reversal", ["CDL3INSIDE"]),
    ("Three Outside Down", "3", "Reversal", ["CDL3OUTSIDE"]),
    ("Identical Three Crows", "3", "Reversal", ["CDLIDENTICAL3CROWS"]),
    ("Upside Gap Two Crows", "3", "Reversal", ["CDLUPSIDEGAP2CROWS"], GAP),
    ("Two Crows", "3", "Reversal", ["CDL2CROWS"]),
    ("Bearish Abandoned Baby", "3", "Reversal", ["CDLABANDONEDBABY"], GAP),
    ("Bearish Tri-Star", "3", "Reversal", ["CDLTRISTAR"]),
    ("Advance Block", "3", "Reversal", ["CDLADVANCEBLOCK"]),
    ("Deliberation (Stalled Pattern)", "3", "Reversal", ["CDLSTALLEDPATTERN"]),
    ("Bearish Three-Line Strike", "3", "Continuation / Rev.", ["CDL3LINESTRIKE"]),
    ("Collapsing Doji Star", "3", "Reversal", ["COLLAPSING_DOJI_STAR"], CONV, "Morris / Bulkowski convention as commonly published; review required"),
])
add(P2, "Four+ candle", [
    ("Falling Three Methods", "5", "Continuation", ["CDLRISEFALL3METHODS"]),
    ("Bearish Breakaway", "5", "Reversal", ["CDLBREAKAWAY"]),
    ("Bearish Mat Hold", "5", "Continuation", ["BEARISH_MAT_HOLD"], GAP),
    ("Ladder Top", "5", "Reversal", ["LADDER_TOP"]),
    ("Bearish Tower Top", "5+", "Reversal", ["TOWER_TOP"], CONV, "Nison; ATR-normalised long and small bodies"),
    ("Downside Gap Three Methods", "3+", "Continuation", ["CDLXSIDEGAP3METHODS"], GAP),
    ("Dumpling Top", "5+", "Reversal", ["DUMPLING_TOP"], CONV, "Nison: rounded top of small bodies, then a falling window"),
    ("Bearish Slow Downtrend", "4+", "Continuation", ["SLOW_DOWNTREND"], CONV, "Genesis rule; no published definition located; review required"),
    ("Three-Gap Downside", "4+", "Continuation", ["THREE_GAP_DOWNSIDE"], CONV, "session instruments only (NYSE calendar); guide continuation type used, Nison reads exhaustion"),
    ("Bearish Concealing Baby Swallow", "4", "Reversal", ["BEARISH_CONCEALING_BABY_SWALLOW"], CONV, "TA-Lib CDLCONCEALBABYSWALL rule mirrored"),
])
add(P3, "Neutral / context", [
    ("Standard Doji", "1", "Neutral", ["CDLDOJI", "GUIDE_DOJI"]),
    ("Rickshaw Man", "1", "Neutral", ["CDLRICKSHAWMAN"]),
    ("Four-Price Doji", "1", "Neutral", ["FOUR_PRICE_DOJI"]),
    ("Inside Bar", "2", "Neutral / Cont.", ["INSIDE_BAR"]),
    ("Outside Bar", "2", "Neutral / Rev.", ["OUTSIDE_BAR"]),
    ("Narrow Range (NR4 / NR7)", "4/7", "Volatility Setup", ["NR4", "NR7"]),
])
add(P4, "Modern price action", [
    ("Fakey (False Breakout) Bar", "3", "Reversal", ["FAKEY"]),
    ("Liquidity Sweep / Stop-Hunt Wick", "1", "Reversal", ["RANGE_SWEEP_WICK"]),
    ("Imbalance / Fair Value Gap (FVG) Candle", "3", "Continuation", ["FVG"]),
])
add(P4, "Rare Japanese / Sakata", [
    ("Squeeze Alert", "3", "Volatility Setup", ["SQUEEZE_ALERT"], CONV, "Nison/Bulkowski: two successive inside bars; no direction"),
    ("Eight / Ten New Price Lines", "8-10", "Reversal", ["NEW_PRICE_LINES"], CONV, "8th and 10th consecutive new bar high (low); the closing-basis variant is not implemented"),
    ("High-Price / Low-Price Gapping Plays", "5+", "Continuation", ["GAPPING_PLAY"], CONV, "Nison; session instruments only (NYSE calendar)"),
])
add(P4, "Volume and bar-type", [
    ("Volume Climax / Exhaustion Bar", "1", "Reversal", ["VOLUME_CLIMAX_REVERSAL"]),
    ("Heikin-Ashi Trend-Continuation Structures", "3+", "Continuation", ["HEIKIN_ASHI_CONTINUATION"]),
])
add(P4, "Macro chart patterns", [
    ("Flags & Pennants", "5+", "Continuation", ["FLAG_PENNANT"], CONV, "ATR-normalised pole and <= 50% retrace consolidation"),
    ("Wedges (Rising & Falling)", "5+", "Reversal", ["RISING_WEDGE", "FALLING_WEDGE"], CONV, "two highs and two lows, converging; completes on a trendline close"),
    ("Double Tops / Double Bottoms", "5+", "Reversal", ["DOUBLE_TOP", "DOUBLE_BOTTOM"], CONV, "completes on a close beyond the intervening pivot"),
    ("Head & Shoulders", "5+", "Reversal", ["HEAD_AND_SHOULDERS", "INVERSE_HEAD_AND_SHOULDERS"], CONV, "completes on a neckline close"),
])
add(P5, "Gap and opening range", [
    ("Breakaway Gap", "1+", "Continuation", ["BREAKAWAY_GAP"], CONV, "Edwards & Magee; session instruments only (NYSE calendar); not applicable to continuous crypto"),
    ("Runaway (Measuring) Gap", "1+", "Continuation", ["RUNAWAY_GAP"], CONV, "Edwards & Magee; session instruments only"),
    ("Exhaustion Gap", "1+", "Reversal", ["EXHAUSTION_GAP"], CONV, "Edwards & Magee; confirmed only by a later fill; session instruments only"),
    ("Island Reversal", "3+", "Reversal", ["ISLAND_REVERSAL"], CONV, "Edwards & Magee; session instruments only"),
    ("Opening Range Breakout (ORB)", "1+", "Continuation", ["OPENING_RANGE_BREAKOUT"], CONV, "Crabel-style 15-minute range on the verified NYSE session open"),
])
add(P5, "Harmonic and geometric", [
    (name, "4-leg" if name == "ABCD Pattern" else "5-point", "Reversal", [key], CONV, "Carney ratio bands +/- 0.03 on confirmed pivots" if key != "CYPHER" else "Oglesbee convention as commonly published")
    for name, key in (("ABCD Pattern", "ABCD"), ("Gartley Pattern", "GARTLEY"), ("Bat Pattern", "BAT"), ("Butterfly Pattern", "BUTTERFLY"),
                      ("Crab Pattern", "CRAB"), ("Cypher Pattern", "CYPHER"), ("Three Drives", "THREE_DRIVES"))
])
add(P5, "Alternative charts", [
    (name, "N/A (Price)", kind, [key], status, note) for name, kind, key, status, note in (
        ("Renko Bricks", "Neutral / Cont.", "RENKO_REVERSAL", CONV, "close-based bricks, 2-box reversal, box = window ATR14 (radar/alternative-charts.js)"),
        ("Kagi Charts", "Neutral / Rev.", "KAGI_SHIFT", CONV, "close-based, reversal = window ATR14; yang/yin shift"),
        ("Range Bars", "Volatility Setup", "RANGE_BAR_ACCELERATION", ALT, "transform implemented on trade sequences only (never approximated from OHLC); live wiring to stored trades pending"),
        ("Point & Figure (P&F)", "Neutral / Rev.", "PNF_BREAKOUT", CONV, "close method, 3-box reversal, box = window ATR14"))
])
add(P5, "Tape-reading and breakout", [
    ("Hook Reversal", "2", "Reversal", [], DEF, "published hook-reversal definitions conflict; a founder or independent choice of definition is required"),
    ("Key Reversal Bar", "1", "Reversal", ["KEY_REVERSAL_BAR"], CONV, "Murphy: new 20-bar extreme closing back beyond the prior close"),
    ("2B Reversal", "2+", "Reversal", ["TWO_B_REVERSAL"], CONV, "Sperandeo: break of the last confirmed pivot failing within 3 bars"),
    ("Cup and Handle", "5+", "Continuation", ["CUP_AND_HANDLE"], CONV, "O'Neil, ATR-normalised; bullish form only"),
    ("Darvas Box (Rectangle)", "5+", "Continuation", ["DARVAS_BOX"], CONV, "Darvas 3-bar hold rules; downside break by the rectangle convention"),
])
add(P6, "Indicator combos", [
    ("RSI Divergence + Reversal Candle", "n/a", "Combo", ["RSI_DIVERGENCE_REVERSAL"]),
    ("Bollinger Band Squeeze + Expansion Bar", "n/a", "Combo", ["BB_SQUEEZE_EXPANSION"], CONV, "guide rule; 'multi-week lows' read as the 60-bar width low (Genesis)"),
    ("VWAP Rejection + Pin Bar (Intraday)", "n/a", "Combo", ["VWAP_PIN_REJECTION"], CONV, "guide combo with the guide pin rule; VWAP anchored to the NYSE regular session for equities (verified), UTC day for crypto (convention)"),
    ("Moving Average Confluence", "n/a", "Combo", ["DAILY_EMA_CONFLUENCE"], VARIANT, "bullish daily EMA50/200 only; bearish and intraday forms absent"),
])
add(P6, "Scan rules", [
    ("Scan: Hammer / Pin Bar", "1", "Scan rule", ["GUIDE_HAMMER_PIN"]),
    ("Scan: Bullish Engulfing", "2", "Scan rule", ["GUIDE_BULLISH_ENGULFING"]),
    ("Scan: Marubozu", "1", "Scan rule", ["GUIDE_MARUBOZU"]),
    ("Scan: Doji", "1", "Scan rule", ["GUIDE_DOJI"]),
    ("Scan: Volume Confirmation", "1", "Scan rule", ["GUIDE_VOLUME_CONFIRMATION"]),
])
add(P8, "Engine specification", [
    ("Multi-timeframe OHLCV ingestion (1m to weekly)", "n/a", "Engine", [], None, "implemented by the Sentinel event-time engine (S04.01), not a registry key"),
    ("ATR14-normalized geometry", "n/a", "Engine", [], None, "implemented in context_for() of the analysis worker"),
    ("Asset-class and session tagging", "n/a", "Engine", [], None, "instrumentProfile() in radar/regime-routing.js: crypto continuous, IEX equities on the verified NYSE calendar, anything unverified keeps gap rules off"),
    ("Composite opportunity score (30/25/20/15/10)", "n/a", "Engine", [], None, "guideScore() in radar/regime-routing.js: last-bar detections only, unmeasured components null, uncalibrated and not a probability; S07 ranking unchanged"),
    ("Regime-adaptive signal routing", "n/a", "Engine", [], None, "routeDetection() in radar/regime-routing.js annotates every detection (prioritized, neutral, suppressed with reason); nothing is deleted"),
    ("Next-candle confirmation, wick + 0.25-0.50 ATR invalidation, 3-5 bar time decay", "n/a", "Engine", [], None, "implemented by setupLifecycle in radar/market-structure.js (0.25 ATR, 3 bars; pattern-extreme basis for multi-bar structures)"),
])


def status(entry):
    if entry["keys"] and entry["unresolved"] is None:
        return "MAPPED"
    if entry["keys"] and entry["unresolved"] == CONV:
        return "MAPPED_CONVENTION"
    if entry["keys"] and entry["unresolved"] == GAP:
        return "MAPPED_SESSION_GATED"
    if entry["keys"]:
        return "MAPPED_PARTIAL"
    if entry["unresolved"] is None:
        return "IMPLEMENTED_OUTSIDE_REGISTRY"
    return "UNRESOLVED"


def structure_keys():
    """Detector keys defined in radar/pattern-structures.js, radar/session-patterns.js, radar/guide-conventions.js and radar/alternative-charts.js."""
    root = Path(__file__).resolve().parents[1]
    source = "".join((root / name).read_text(encoding="utf-8") for name in (JS, "radar/session-patterns.js", "radar/guide-conventions.js", "radar/alternative-charts.js"))
    return sorted(re.findall(r"^  ([A-Z0-9_]+): \{ name: ", source, flags=re.M))


def main(out):
    js_keys = structure_keys()
    for entry in E:
        entry["status"] = status(entry)
    counts = {}
    for entry in E:
        counts[entry["status"]] = counts.get(entry["status"], 0) + 1
    doc = {"schema": "GenesisPatternGuideMap/1", "guide": GUIDE, "requirement": "S05.01",
           "registry_source": "scripts/terminal_market_analysis.py (85 entries at C55) and radar/pattern-structures.js (genesis-pattern-structures/1)",
           "statuses": {"MAPPED": "engine keys implement the named closed-candle geometry",
                        "MAPPED_CONVENTION": "the guide names the entry without a rule; implemented from the cited published definition in radar/pattern-structures.js, definition choice pending independent review",
                        "MAPPED_SESSION_GATED": "engine keys exist but stay gated until a verified session/gap basis applies",
                        "MAPPED_PARTIAL": "keys cover part of the entry; the named qualifier or variant is open",
                        "IMPLEMENTED_OUTSIDE_REGISTRY": "engine capability implemented outside the pattern registry",
                        "UNRESOLVED": "no implementation; the named dependency must be resolved"},
           "caveat": "Mapping is a closed-candle geometric match, not a context-qualified or follow-through-confirmed signal, and carries no calibrated reliability. Independent review is pending.",
           "structureEngineKeys": js_keys, "counts": counts, "entries": E}
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(doc, handle, indent=1, ensure_ascii=False)
        handle.write("\n")
    print(len(E), counts)


if __name__ == "__main__":
    main(sys.argv[1])
