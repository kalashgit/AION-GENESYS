"""Create an immutable, read-only report from the six founder-provided BTC charts.

This report NEVER asserts actual trades, model learning or 5% achievement.
No image pixels are ingested into the model; numeric annotations only.
"""
from __future__ import annotations
from pathlib import Path
import argparse
import json

from research_math.market_geometry import screenshot_opportunity_diagnostic


def main():
    parser=argparse.ArgumentParser(description="BTC screenshot ex-post opportunity audit")
    parser.add_argument("--output",required=True,type=Path)
    args=parser.parse_args()
    result=screenshot_opportunity_diagnostic()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,indent=2,sort_keys=True)+"\n",encoding="utf8")
    print("Screenshots reviewed:",len(result["examples"]))
    for row in result["examples"]:
        print("IMAGE",row["screenshot"],"direction",row["direction"],
              "price_range_pct",row["computed_price_move_pct"],
              "bars",row["observed_ruler_bars"],
              "hypothetical_long_portfolio_pct",
              row["full_range_portfolio_pct_hindsight_if_long"],
              "status",row["locked_policy_status"])
    print("VENUE_FILLS=NOT_MEASURED; EXECUTION=NOT_PERFORMED; GENESIS_ALPHA=NOT_MEASURED")


if __name__=="__main__":
    main()
