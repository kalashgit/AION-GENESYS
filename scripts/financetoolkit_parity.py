"""T04: compute FinanceToolkit ratios for matched fact pairs supplied on stdin (JSON list).

Each item: {"metric": "currentRatio"|"annualNetMargin", "numerator": float, "denominator": float}.
Prints the FinanceToolkit result per item. Uses only the pinned library's model functions; no
FinancialModelingPrep or other network data source is called.
"""
import json
import sys
from importlib.metadata import version

import pandas as pd
from financetoolkit.ratios import liquidity_model, profitability_model

FUNCTIONS = {"currentRatio": liquidity_model.get_current_ratio, "annualNetMargin": profitability_model.get_net_profit_margin}

items = json.load(sys.stdin)
results = []
for item in items:
    value = FUNCTIONS[item["metric"]](pd.Series([item["numerator"]]), pd.Series([item["denominator"]]))
    results.append(float(value.iloc[0]))
print(json.dumps({"financetoolkit": version("financetoolkit"), "results": results}))
