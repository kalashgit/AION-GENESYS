#!/usr/bin/env python3
"""Install/register CloudQuant Backtrader MCP in an isolated, paper-only workspace.

This intentionally performs NO broker actions, cloud upload, model training,
historical-data downloads or private dataset ingestion.

Usage:
  python3 scripts/setup_backtrader_mcp.py --install
  python3 scripts/setup_backtrader_mcp.py --register-codex
  python3 scripts/setup_backtrader_mcp.py --doctor
  python3 scripts/setup_backtrader_mcp.py --print-config

Prerequisites: Python >=3.10,<3.14, git and internet during dependency install.
This script is designed to be run by Codex IN ITS OWN environment. A GitHub
Actions success does not automatically connect another Codex Cloud session.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

UPSTREAM = "https://github.com/cloudQuant/backtrader-mcp.git"
UPSTREAM_SHA = "ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c"
UPSTREAM_RUNTIME_SHA = "3c967ed61be184c0099ba5bef55d4bed09ad0b4a"


def run(command, *, cwd=None, env=None):
    return subprocess.run(command, cwd=cwd, env=env, check=True, text=True)


def paths():
    root = Path(__file__).resolve().parents[1]
    work = root / ".local" / "backtrader-mcp"
    return {
        "root": root,
        "work": work,
        "source": work / "upstream",
        "venv": work / "venv",
        "state": work / "private-state",
        "data": work / "market-data",
        "strategies": work / "generated-strategies",
    }


def executable(venv_root, name):
    return venv_root / ("Scripts" if os.name == "nt" else "bin") / (
        name + ".exe" if os.name == "nt" else name
    )


def environment(p):
    env = os.environ.copy()
    env.update({
        "BACKTRADER_MCP_STATE_ROOT": str(p["state"]),
        "BACKTRADER_MCP_SOURCE_ROOTS": json.dumps(
            {"market_data": str(p["data"])}, separators=(",", ":")
        ),
        "BACKTRADER_MCP_TARGET_ROOTS": json.dumps(
            {"strategies": str(p["strategies"])}, separators=(",", ":")
        ),
        "BACKTRADER_MCP_MAX_RUN_SECONDS": "180",
        "BACKTRADER_MCP_MAX_CONCURRENT_JOBS": "1",
    })
    # Deliberately omit BACKTRADER_MCP_RUNTIMES: official documentation
    # allows verified installed CloudQuant runtime to become the default.
    # Avoid falsely registering a nonexistent runtime source directory.
    return env


def ensure_directories(p):
    for key in ("work", "state", "data", "strategies"):
        p[key].mkdir(parents=True, exist_ok=True)
    if os.name != "nt":
        p["state"].chmod(0o700)
        p["strategies"].chmod(0o700)


def verify_source(p):
    if not (p["source"] / ".git").is_dir():
        if p["source"].exists():
            raise RuntimeError("Refusing pre-existing non-git upstream directory")
        run(["git", "clone", "--no-checkout", UPSTREAM, str(p["source"])])
    # Verify origin is exactly the expected trusted upstream.
    actual = subprocess.check_output(
        ["git", "-C", str(p["source"]), "remote", "get-url", "origin"], text=True
    ).strip()
    if actual.rstrip("/").removesuffix(".git").lower() != UPSTREAM.removesuffix(".git").lower():
        raise RuntimeError(f"Source origin mismatch: {actual}")
    run(["git", "-C", str(p["source"]), "fetch", "--no-tags", "origin", UPSTREAM_SHA])
    run(["git", "-C", str(p["source"]), "checkout", "--detach", UPSTREAM_SHA])
    commit = subprocess.check_output(
        ["git", "-C", str(p["source"]), "rev-parse", "HEAD"], text=True
    ).strip()
    if commit != UPSTREAM_SHA:
        raise RuntimeError("Backtrader MCP source commit mismatch")
    return commit


def install(p):
    if sys.version_info < (3, 10) or sys.version_info >= (3, 14):
        raise RuntimeError("Backtrader MCP supports Python >=3.10,<3.14")
    ensure_directories(p)
    sha = verify_source(p)
    if not executable(p["venv"], "python").exists():
        venv.EnvBuilder(with_pip=True).create(p["venv"])
    pip_python = executable(p["venv"], "python")
    run([str(pip_python), "-m", "pip", "install", "--disable-pip-version-check",
         "-c", str(p["source"] / "constraints" / "requirements-v2.txt"),
         str(p["source"])])
    print("UPSTREAM_MCP_COMMIT", sha)
    print("EXPECTED_CLOUDQUANT_BACKTRADER_COMMIT", UPSTREAM_RUNTIME_SHA)
    return doctor(p)


def doctor(p):
    command = executable(p["venv"], "backtrader-mcp")
    if not command.exists():
        raise RuntimeError("Not installed; run --install first")
    ensure_directories(p)
    result = subprocess.run(
        [str(command), "doctor"], cwd=str(p["root"]),
        env=environment(p), check=True, text=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    print(result.stdout)
    report = json.loads(result.stdout)
    if report.get("status") != "passed":
        raise RuntimeError("Backtrader MCP doctor did not pass")
    # Important: upstream doctor can derive a runtime Git SHA from the
    # surrounding application checkout rather than from wheel metadata.
    # Validate the ACTUAL installed VCS provenance independently instead.
    direct_url_script = (
        "import importlib.metadata as m, json; "
        "d=m.distribution('backtrader'); "
        "print(d.read_text('direct_url.json') or '')"
    )
    metadata_process = subprocess.run(
        [str(executable(p["venv"], "python")), "-c", direct_url_script],
        check=True, text=True, stdout=subprocess.PIPE
    )
    try:
        record = json.loads(metadata_process.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("Backtrader direct_url.json missing or invalid") from exc
    expected_origin = "https://github.com/cloudQuant/backtrader.git"
    url = record.get("url", "").rstrip("/").removesuffix(".git").lower()
    if url != expected_origin.removesuffix(".git").lower():
        raise RuntimeError("Unexpected installed Backtrader source origin")
    actual_runtime_sha = record.get("vcs_info", {}).get("commit_id")
    if actual_runtime_sha != UPSTREAM_RUNTIME_SHA:
        raise RuntimeError(
            "Installed Backtrader commit does not match pinned trusted runtime"
        )
    print("BACKTRADER_RUNTIME_VCS_COMMIT_VERIFIED", actual_runtime_sha)
    print("BACKTRADER_MCP_DOCTOR_PASSED")
    return report


def register_codex(p):
    command = executable(p["venv"], "backtrader-mcp")
    if not command.exists():
        raise RuntimeError("Run --install first")
    if shutil.which("codex") is None:
        raise RuntimeError("No Codex CLI in this environment. Cannot register MCP here.")
    doctor(p)
    env = environment(p)
    args = ["codex", "mcp", "add",
            "--env", f"BACKTRADER_MCP_STATE_ROOT={env['BACKTRADER_MCP_STATE_ROOT']}",
            "--env", f"BACKTRADER_MCP_SOURCE_ROOTS={env['BACKTRADER_MCP_SOURCE_ROOTS']}",
            "--env", f"BACKTRADER_MCP_TARGET_ROOTS={env['BACKTRADER_MCP_TARGET_ROOTS']}",
            "--env", "BACKTRADER_MCP_MAX_RUN_SECONDS=180",
            "--env", "BACKTRADER_MCP_MAX_CONCURRENT_JOBS=1",
            "backtrader", "--", str(command), "serve"]
    # Running this changes the current user's Codex MCP config. User asked
    # for setup; require an explicit --register-codex flag before mutation.
    run(args)
    run(["codex", "mcp", "list", "--json"])
    print("MCP_REGISTERED_IN_CURRENT_CODEX_ENVIRONMENT_ONLY")
    print("RESTART_CODEX_HOST_TO_DISCOVER_TOOLS")


def print_config(p):
    env = environment(p)
    print("# Example host-specific Codex configuration (not automatically active).")
    print("[mcp_servers.backtrader]")
    print(f"command = {json.dumps(str(executable(p['venv'], 'backtrader-mcp')))}")
    print('args = ["serve"]')
    print("startup_timeout_sec = 30")
    print("tool_timeout_sec = 240")
    print("required = false")
    print("[mcp_servers.backtrader.env]")
    for k in ("BACKTRADER_MCP_STATE_ROOT", "BACKTRADER_MCP_SOURCE_ROOTS",
              "BACKTRADER_MCP_TARGET_ROOTS", "BACKTRADER_MCP_MAX_RUN_SECONDS",
              "BACKTRADER_MCP_MAX_CONCURRENT_JOBS"):
        print(f"{k} = {json.dumps(env[k])}")


def main():
    cli = argparse.ArgumentParser()
    modes = cli.add_mutually_exclusive_group(required=True)
    modes.add_argument("--install", action="store_true")
    modes.add_argument("--doctor", action="store_true")
    modes.add_argument("--register-codex", action="store_true")
    modes.add_argument("--print-config", action="store_true")
    args = cli.parse_args()
    p = paths()
    if args.install:
        install(p)
    elif args.doctor:
        doctor(p)
    elif args.register_codex:
        register_codex(p)
    else:
        print_config(p)


if __name__ == "__main__":
    main()
