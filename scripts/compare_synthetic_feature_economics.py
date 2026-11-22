"""Execute complete 15-world Genesis synthetic feature-economic comparison.

Exactly 15 registered DEVELOPMENT worlds, both indicator backends, two
predeclared strategies, 1x/2x/5x complete modeled costs. Full detailed
world receipts are persisted as CI artifact, no dataset/user/screenshot exports.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from research_math.backend_economic_comparison import run_development_campaign

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",required=True,type=Path)
    args=parser.parse_args()
    report=run_development_campaign(include_stress=True)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,indent=2,sort_keys=True)+"\n",encoding="utf8")
    print("ACTUAL_SYNTHETIC_DEV_WORLDS",report["worlds"])
    print("MODEL_TRAINED",report["model_trained"])
    print("SEALED_HOLDOUT_EXPOSED",report["holdout_exposed"])
    for name,s in sorted(report["summary"].items()):
        print("WORLD_METRICS",name,
              "mean_net_pct",s["mean_net_return_pct"],
              "cash_mean_pct",s["cash_mean_return_pct"],
              "capped_passive_mean_pct",s["capped_passive_mean_return_pct"],
              "excess_vs_passive_pp",s["mean_excess_vs_capped_passive_pct_points"],
              "worlds_beating_passive",s["worlds_beating_capped_passive"],
              "worst_net_pct",s["worst_net_return_pct"],
              "best_net_pct",s["best_net_return_pct"],
              "plus_5_worlds",s["worlds_at_plus_5pct"],
              "trades",s["completed_round_trips"],
              "max_dd_pct",s["max_drawdown_pct_worst"],
              "expectancy_dollars",s["mean_expectancy_dollars_defined_only_on_traded_worlds"])
    print("CASH_AND_CAPPED_PASSIVE_EVALUATED; FEES_MODELED_ONLY")
    print("TECHNICAL_COMPARISON_ONLY; NO_AUTONOMOUS_LEARNING; NO_BROKER_ORDERS")

if __name__=="__main__":
    main()
