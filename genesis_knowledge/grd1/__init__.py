"""GRD-1: offline synthetic research contracts, splitting and advisory evaluation."""
from .contracts import GRD1Error, MarketBar, FutureOutcome, ResearchHypothesis, DatasetManifest, parse_record
from .dataset import import_jsonl, split_dataset, feature_view, verify_export

__all__ = ["GRD1Error", "MarketBar", "FutureOutcome", "ResearchHypothesis", "DatasetManifest",
           "parse_record", "import_jsonl", "split_dataset", "feature_view", "verify_export"]
