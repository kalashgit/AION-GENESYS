# Backtrader MCP setup for AION Genesis (Codex)

Status: staged installer, NOT automatically connected to the user's Codex cloud session.

Upstream source: https://github.com/cloudQuant/backtrader-mcp
Official host setup: https://cloudquant.github.io/backtrader-mcp/getting-started/hosts/
Source pin: ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c (verified on upstream master).
Approved runtime: cloudQuant/backtrader commit 3c967ed61be184c0099ba5bef55d4bed09ad0b4a.

## Setup within the actual Codex terminal/environment

Use a Codex task running in a checkout of this GitHub repository. Execute:

    python3 scripts/setup_backtrader_mcp.py --install
    python3 scripts/setup_backtrader_mcp.py --doctor
    python3 scripts/setup_backtrader_mcp.py --register-codex

The installer requires Python 3.10–3.13, git and network for the initial installation. It isolates upstream in a version-pinned .local/backtrader-mcp/upstream checkout and Python venv, without modifying system Python. Only the explicit --register-codex command changes the user's Codex MCP configuration. It verifies the local runtime with the official read-only doctor and registers a stdio server named backtrader using environment-specific absolute paths.

By default the setup uses **only owned synthetic CSV** in .local/backtrader-mcp/market-data, private WAL state in .local/backtrader-mcp/private-state, and approved strategy drafts in .local/backtrader-mcp/generated-strategies. The local directory is gitignored. One concurrent run, 180-second maximum strategy runtime. No live execution/broker or third-party feed. The runtime root environment variable is omitted so the product can verify the installed pinned CloudQuant distribution automatically, as its upstream README supports.

If the Codex CLI is not accessible or the cloud environment does not allow local stdio MCP, --register-codex explicitly reports an error. Cloud task environments may be ephemeral: installing in one does not ensure another task has the same MCP setup. Do not mark the service connected until discovery succeeds IN THE TARGET CODEX HOST.

Use python3 scripts/setup_backtrader_mcp.py --print-config to print a host-specific absolute-path Codex configuration if registration via CLI is not available. Never commit the generated paths or secrets.

## First safe validation

After registration, inspect codex mcp list --json and restart the Codex host to load the server. Then ask the host:

"Use only the backtrader MCP server. Call doctor, then get_catalog_snapshot. Return doctor.status, default runtime module_file, version, commit and snapshot.extensions.entry_count. Do not create a draft, write files or start a run."

Expected: doctor.status=passed, trusted runtime and a catalog snapshot with approximately 1155 entries. A GitHub Actions installer smoke check is not proof of host tool discovery.

## Genesis FEAT02 cross-engine task

If the MCP really connects, compare the SAME owned-synthetic 864 complete 5m bars, registered signals, starting $1,000, capped $100 spot long position, next-open entries and exits, no leverage, 10 bps fee per side + 5 bps slippage per side + full 10 bps spread, and x1/x2/x5 stress against the existing independent MATH-01 Decimal ledger. Preserve input hash, simulator version, exact costs, all losses, fill timestamps, completed trades, net return, maximum drawdown, turnover, PF and expectancy. Model any Backtrader engine discrepancies transparently; never adjust results silently to match.

Official MCP server documentation describes an offline-only, bounded-subprocess research tool with typed tools, immutable CSV datasets and no broker interface. Treat input strategy drafts as untrusted and require reviewer approval. The open-source license is not a license to feed commercial data or train on restricted sources. Do not install finance tools, vendor price feeds or enable live trades.

Related: https://github.com/kalashgit/AION-GENESYS/issues/85
