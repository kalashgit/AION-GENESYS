"""T21: record registry identity and declared licence for each technology candidate (read-only metadata).

Usage: python3 scripts/technology_registry_metadata.py [out.json]
Queries public PyPI JSON and npm registry metadata only. Declared licence fields are what the
registry states for the latest release; they are not a legal review. Missing packages are recorded.
"""
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

CANDIDATES = {
    "T03": [("pypi", "langfuse")], "T06": [("pypi", "ccxt"), ("npm", "ccxt")], "T08": [("pypi", "pydantic-ai")],
    "T09": [("pypi", "backtrader")], "T10": [("pypi", "langgraph")], "T11": [("pypi", "hftbacktest")],
    "T12": [("pypi", "wickra"), ("npm", "wickra")], "T13": [("pypi", "lean")], "T15": [("npm", "repo-radar-mcp"), ("pypi", "repo-radar-mcp")],
    "T16": [("npm", "market-data-mcp"), ("pypi", "market-data-mcp")], "T17": [("pypi", "nautilus_trader")], "T18": [("pypi", "freqtrade")],
    "T19": [("pypi", "backtesting")], "T20": [("pypi", "vectorbt")],
}


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "genesis-terminal-metadata-check", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        return {"_status": error.code}


def pypi(name):
    data = fetch(f"https://pypi.org/pypi/{name}/json")
    if "_status" in data:
        return {"registry": "pypi", "name": name, "found": False, "status": data["_status"]}
    info = data["info"]
    classifiers = [c.split(" :: ")[-1] for c in info.get("classifiers", []) if c.startswith("License ::")]
    return {"registry": "pypi", "name": name, "found": True, "version": info.get("version"), "licenseExpression": info.get("license_expression"),
            "licenseField": (info.get("license") or "")[:120] or None, "licenseClassifiers": classifiers,
            "homepage": info.get("home_page") or (info.get("project_urls") or {}).get("Homepage") or (info.get("project_urls") or {}).get("Source")}


def npm(name):
    data = fetch(f"https://registry.npmjs.org/{name}")
    if "_status" in data or "dist-tags" not in data:
        return {"registry": "npm", "name": name, "found": False, "status": data.get("_status")}
    latest = data["dist-tags"].get("latest")
    manifest = data.get("versions", {}).get(latest, {})
    repository = manifest.get("repository")
    return {"registry": "npm", "name": name, "found": True, "version": latest, "licenseField": manifest.get("license"),
            "homepage": manifest.get("homepage") or (repository.get("url") if isinstance(repository, dict) else repository)}


def main(out):
    observed = datetime.now(timezone.utc).isoformat(timespec="seconds")
    result = {"observedAt": observed, "method": "Public registry metadata for the latest release; declared licence only, not a legal review",
              "technologies": {gate: [pypi(name) if registry == "pypi" else npm(name) for registry, name in names] for gate, names in CANDIDATES.items()}}
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(result, handle, indent=1)
        handle.write("\n")
    for gate, rows in result["technologies"].items():
        print(gate, "; ".join(f"{r['registry']}:{r['name']} " + (f"{r['version']} {r.get('licenseExpression') or r.get('licenseField') or ''} {r.get('licenseClassifiers') or ''}".strip() if r["found"] else f"NOT FOUND ({r.get('status')})") for r in rows))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "docs/omega/benchmarks/technology-registry-metadata.json")
