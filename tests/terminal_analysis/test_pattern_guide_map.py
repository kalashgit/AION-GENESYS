from importlib.util import find_spec
import json
from pathlib import Path
import unittest

if find_spec("talib") and find_spec("talipp"):
    from scripts.terminal_market_analysis import analyze, SESSION_GAP_PATTERNS
else:
    analyze = None

MAP = json.loads((Path(__file__).resolve().parents[2] / "docs/omega/PATTERN-GUIDE-MAP.json").read_text(encoding="utf-8"))


class PatternGuideMapContractTest(unittest.TestCase):
    def test_every_entry_is_mapped_or_names_a_dependency(self):
        self.assertEqual(MAP["guide"]["sha256"], "ad6ec6e48e0cc9c251337c4ae17cab63fdaf5083b4d5aabdbb8fc56495ca274c")
        names = [entry["name"] for entry in MAP["entries"]]
        self.assertEqual(len(names), len(set(names)))
        for entry in MAP["entries"]:
            if entry["status"] == "UNRESOLVED":
                self.assertFalse(entry["keys"], entry["name"])
                self.assertTrue(entry["unresolved"], entry["name"])
            elif entry["status"] != "IMPLEMENTED_OUTSIDE_REGISTRY":
                self.assertTrue(entry["keys"], entry["name"])
        counts = {}
        for entry in MAP["entries"]:
            counts[entry["status"]] = counts.get(entry["status"], 0) + 1
        self.assertEqual(counts, MAP["counts"])

    def test_structure_engine_keys_match_the_js_detectors(self):
        root = Path(__file__).resolve().parents[2]
        source = "".join((root / name).read_text(encoding="utf-8") for name in ("radar/pattern-structures.js", "radar/session-patterns.js", "radar/guide-conventions.js", "radar/alternative-charts.js"))
        import re
        self.assertEqual(sorted(re.findall(r"^  ([A-Z0-9_]+): \{ name: ", source, flags=re.M)), MAP["structureEngineKeys"])
        js = set(MAP["structureEngineKeys"])
        for entry in MAP["entries"]:
            if entry["status"] == "MAPPED_CONVENTION":
                self.assertTrue(set(entry["keys"]) <= js, entry["name"])
                self.assertTrue(entry["note"], entry["name"])


@unittest.skipUnless(analyze, "Terminal analysis packages are optional")
class PatternGuideMapRegistryTest(unittest.TestCase):
    def test_mapped_keys_exist_in_the_pinned_registry_and_gating_is_consistent(self):
        bars = [dict(start_ts=i * 60, open=100 + i % 3, high=102 + i % 3, low=99 + i % 3, close=101 + i % 3, volume=1.0)
                for i in range(60)]
        registry = {entry["key"]: entry for entry in analyze(dict(interval=60, bars=bars))["registry"]}
        gated = SESSION_GAP_PATTERNS | {"BEARISH_MAT_HOLD"}
        for entry in MAP["entries"]:
            for key in entry["keys"]:
                if key in MAP["structureEngineKeys"]:
                    continue  # implemented by radar/pattern-structures.js, checked above
                self.assertIn(key, registry, f"{entry['name']} maps to unknown key {key}")
            if entry["status"] == "MAPPED_SESSION_GATED":
                self.assertTrue(set(entry["keys"]) & gated, entry["name"])
            if entry["status"] == "MAPPED":
                self.assertFalse(set(entry["keys"]) & gated, f"{entry['name']} uses a gated key but is not marked gated")


if __name__ == "__main__":
    unittest.main()
