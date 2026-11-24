"""T21: record each held/reference upstream's exact HEAD commit and LICENSE identity (read-only).

Usage: python3 scripts/upstream_licence_check.py <work dir outside the repo> [out.json]
Shallow, blob-filtered, sparse clones fetch only licence files (and, for LEAN, the named
accounting sources). Records the commit, licence file hash and its first non-empty line.
This is an identity record, not a legal opinion.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

UPSTREAMS = {
    "T11": ("https://github.com/nkaz001/hftbacktest.git", ["LICENSE"]),
    "T13": ("https://github.com/QuantConnect/Lean.git", ["LICENSE", "Common/Orders/Fills/FillModel.cs", "Common/Orders/Fees/FeeModel.cs"]),
    "T14": ("https://github.com/leonardo-mazzitelli/traderwai-charts.git", ["LICENSE", "README.md"]),
    "T15": ("https://github.com/javiermorron/repo-radar-mcp.git", ["LICENSE", "README.md"]),
    "T17": ("https://github.com/nautechsystems/nautilus_trader.git", ["LICENSE"]),
    "T18": ("https://github.com/freqtrade/freqtrade.git", ["LICENSE"]),
    "T19": ("https://github.com/kernc/backtesting.py.git", ["LICENSE.md"]),
    "T20": ("https://github.com/polakowo/vectorbt.git", ["LICENSE.md"]),
}


def git(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True, timeout=180).stdout.strip()


def main(work, out):
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    result = {}
    for gate, (url, files) in UPSTREAMS.items():
        target = work / gate
        entry = {"repository": url}
        try:
            if not target.exists():
                git("clone", "--depth", "1", "--filter=blob:none", "--sparse", url, str(target))
            git("sparse-checkout", "set", "--no-cone", *files, cwd=target)
            entry["headCommit"] = git("rev-parse", "HEAD", cwd=target)
            entry["files"] = {}
            for name in files:
                path = target / name
                if path.exists():
                    text = path.read_text(encoding="utf-8", errors="replace")
                    first = next((line.strip() for line in text.splitlines() if line.strip()), "")
                    entry["files"][name] = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "firstLine": first[:120], "bytes": path.stat().st_size}
                else:
                    entry["files"][name] = None
        except subprocess.CalledProcessError as error:
            entry["error"] = (error.stderr or "").strip()[-200:]
        except subprocess.TimeoutExpired:
            entry["error"] = "timeout"
        result[gate] = entry
        print(gate, entry.get("headCommit", entry.get("error")), {k: (v or {}).get("firstLine") for k, v in entry.get("files", {}).items()})
    with open(out, "w", encoding="utf-8") as handle:
        json.dump({"method": "Shallow sparse clone of licence files at upstream HEAD; identity record only, not legal advice", "upstreams": result}, handle, indent=1)
        handle.write("\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "docs/omega/benchmarks/upstream-licences.json")
