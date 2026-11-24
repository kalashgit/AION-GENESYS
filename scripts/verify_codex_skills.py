#!/usr/bin/env python3
"""Offline verification of locally imported pinned Oracle Lab Codex instructions."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs" / "oracle-codex-skills-manifest.json"
NAME = re.compile(r"(?m)^name:\s*([a-zA-Z0-9_-]+)\s*$")
DEPENDENCY = re.compile(r"(?m)^dependencies:\s*\[([^\]]*)\]\s*$")

def git_blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()

def validate() -> tuple[int, list[str]]:
    issues = []
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    files = manifest["files"]
    source_paths = set()
    root = ROOT.resolve()
    for item in files:
        path = item["path"]
        if path in source_paths:
            issues.append(f"Duplicate source path: {path}")
        source_paths.add(path)
        file = ROOT / path
        if file.is_symlink() or not file.is_file() or root not in file.resolve().parents:
            issues.append(f"Missing or unsafe file: {path}")
            continue
        actual = git_blob_sha(file.read_bytes())
        if actual != item["git_blob_sha1"]:
            issues.append(f"Source SHA changed: {path}")
    names = {}
    for doc in (ROOT / ".agents" / "skills").glob("*/SKILL.md"):
        content = doc.read_text(encoding="utf-8")
        frontmatter = content.split("---", 2)[1] if content.startswith("---") else ""
        name = NAME.search(frontmatter)
        if not name:
            issues.append(f"Missing frontmatter name: {doc}")
            continue
        if name.group(1) != doc.parent.name or name.group(1) in names:
            issues.append(f"Invalid duplicate/directory name: {doc}")
        names[name.group(1)] = frontmatter
    expected = set(manifest["skills"])
    if expected != set(names):
        issues.append(f"Skill set mismatch: missing {sorted(expected-set(names))}, extras {sorted(set(names)-expected)}")
    if len(files) != manifest["source_file_count"] or len(names) != manifest["skill_count"]:
        issues.append("Manifest count mismatch")
    for skill, frontmatter in names.items():
        dependency = DEPENDENCY.search(frontmatter)
        if dependency:
            for text in dependency.group(1).split(","):
                dep = text.strip().strip("'\"")
                if dep:
                    normalized = dep if dep.startswith("ml4t-") else f"ml4t-{dep}"
                    if normalized not in expected:
                        issues.append(f"Missing dependency: {skill} -> {normalized}")
    return len(names), issues

if __name__ == "__main__":
    try:
        n, errors = validate()
    except (OSError, ValueError, KeyError) as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    for message in errors:
        print("ERROR:", message, file=sys.stderr)
    print(f"Oracle Lab Codex skill verification: {n} skills, {len(errors)} errors")
    sys.exit(bool(errors))
