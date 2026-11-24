"""Run DEVELOPMENT-only feasibility across frozen synthetic regimes; never a holdout."""
from pathlib import Path
import argparse
import json

from research_math.reachability import study_development_worlds

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--output", required=True, type=Path)
    args = p.parse_args()
    result = study_development_worlds()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print("SYNTHETIC_DEVELOPMENT_ONLY; not Genesis model performance")
    print("Worlds:", result["n"])
    print("Causal momentum +5% wins:", result["causal_momentum_wins"])
    print("Clairvoyant +5% theoretically feasible:", result["oracle_feasible_worlds"])
    print("Actual model inference:", result["actual_genesis_model_called"])
    print("Sealed holdout:", False)
    print("Result file:", args.output)

if __name__ == "__main__":
    main()
