"""Print seven screenshot hypothetical economics and fast/slow review responses."""
import json
from research_math.dual_speed_router import founder_ruler_examples


if __name__ == "__main__":
    result=founder_ruler_examples()
    print("EVIDENCE_CLASS: USER_SCREENSHOT_HINDSIGHT_ANNOTATIONS_ONLY")
    print("ETORO STANDARD: 1% fee on BUY + 1% fee on SELL + UNPRICED MARKET SPREAD")
    print("LOWER-COST SYNTHETIC: 10bp fee/side + 5bp slippage/side + 10bp full spread")
    for x in result["examples"]:
        print("FRAME",x["frame_ms"],"MS",x["image"],"DURATION",x["ruler_bars_duration"],
              "RULER_PCT",x["expost_ruler_price_move_pct"],
              "SYNTHETIC_NET_PORTFOLIO_PCT_IF_FULL_RANGE",
              x["synthetic_10_5_10_full_range_portfolio_pct"],
              "ETORO_FEE_ONLY_POSITION_PCT_MAX",
              x["etoro_1pct_each_side_fee_only_upper_position_net_pct"])
    print("ALL_SEVEN_TRADES_EXECUTED=0; PRICED_ETORO_MARKET_SPREAD=UNKNOWN")
    print("FAST_MODEL_LATENCY=NOT_MEASURED; REAL_MODEL_CALLS=0; NO_LIVE_AUTHORITY=TRUE")
    with open("artifacts/dual-speed-seven-screenshots.json","w",encoding="utf8") as f:
        f.write(json.dumps(result,indent=2,sort_keys=True)+"\n")
