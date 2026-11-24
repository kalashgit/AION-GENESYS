"""T15: compare Repo Radar MCP's functions with the provenance the technology register needs (read-only, offline).

Usage: python3 -I scripts/evaluate_repo_radar.py <repo-radar-mcp clone> [out.json]
Reads the pinned clone's source only; never runs the server, never uses a GitHub token.
"""
import ast
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

NEEDED = {"exactUpstreamCommit": r"(^|_)(sha|commit|oid)($|_)", "licenceFileHash": r"(sha256|hash|digest)"}


def main(clone, out):
    root = Path(clone)
    head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, check=True, capture_output=True, text=True).stdout.strip()
    package = root / "src" / "repo_radar_mcp"
    files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(package.glob("*.py"))}
    server = ast.parse((package / "server.py").read_text(encoding="utf-8-sig"))
    tools = [node.name for node in server.body if isinstance(node, ast.FunctionDef)
             and any(isinstance(d, ast.Call) and getattr(d.func, "attr", "") == "tool" for d in node.decorator_list)]
    models = (package / "models.py").read_text(encoding="utf-8-sig")
    client = (package / "github_client.py").read_text(encoding="utf-8-sig")
    fields = sorted({node.value for node in ast.walk(ast.parse(models)) if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.value.isidentifier()})
    provides = {need: any(re.search(pattern, field, re.I) for field in fields) or bool(re.search(pattern, client, re.I))
                for need, pattern in NEEDED.items()}
    result = {
        "requirement": "T15 Repo Radar: distinct engineering provenance function versus existing tools",
        "upstream": {"repository": "https://github.com/javiermorron/repo-radar-mcp", "headCommit": head, "sourceSha256": files},
        "tools": tools,
        "returnedFields": fields,
        "needsGithubToken": "GITHUB_TOKEN" in client,
        "registerNeeds": provides,
        "existingTools": {
            "exactUpstreamCommit": "scripts/upstream_licence_check.py (git clone at HEAD; commit recorded)",
            "licenceFileHash": "scripts/upstream_licence_check.py (SHA-256 of the licence file)",
            "declaredRegistryLicence": "scripts/technology_registry_metadata.py (PyPI/npm declared licence and version)",
        },
        "decision": "NOT_ADOPTED",
        "reason": "Its functions are GitHub search, popularity scoring (stars, forks, recency, SPDX id, issues) and README fetch. It returns no commit SHA or licence file hash, so it cannot pin provenance; it would also need a GitHub token, which this project may not repurpose. Pinned provenance is already produced by the two read-only scripts.",
        "limitations": ["Source inspection only; the server was not run", "Popularity scores are not provenance"],
    }
    Path(out).write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(json.dumps({"tools": len(tools), "registerNeeds": provides, "needsGithubToken": result["needsGithubToken"]}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "docs/omega/benchmarks/t15-repo-radar-evaluation.json")
