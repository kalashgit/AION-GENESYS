"""Builds docs/omega/technology-register.json: the T21 record for every T01-T20 technology.

Usage: python3 scripts/build_technology_register.py
Fields follow constitution T21 and register section 04. Statuses use the register vocabulary:
DISCOVERED, APPROVED, STAGED, TESTED, CONNECTED, DEFERRED, REJECTED, BLOCKED. Categories keep the
constitution's separate counts. Dispositions marked founderApprovalRequired are proposals only.
"""
import json

B = "docs/omega/benchmarks/"
OWNER = "Founder (product owner); engineering steward: integration session"
R = []


def add(gate, name, source, revision, licence, role, status, category, decision, path, evidence, result, tests, limitation, rollback, next_action, approval=False):
    R.append({"gate": gate, "name": name, "source": source, "upstreamRevision": revision, "licence": licence, "purpose": role, "status": status,
              "category": category, "decision": decision, "integrationPath": path, "evidence": evidence, "benchmarkOrNegativeResult": result,
              "testReceipt": tests, "limitation": limitation, "owner": OWNER, "rollback": rollback, "nextAction": next_action,
              "founderApprovalRequired": approval})


add("T01", "TA-Lib", "https://github.com/TA-Lib/ta-lib-python", "TA-Lib 0.6.8 (C 0.6.4)", "BSD-3-Clause", "Closed-bar indicators, CDL mappings, warmup and parity",
    "CONNECTED", "ACTIVE_PRODUCT_PACKAGE", "Active in the shared analysis worker for live charts and Sentinel technical context",
    "scripts/terminal_market_analysis.py -> radar/technical-analysis.js -> /api/market/analysis and TECHNICAL_OBSERVATION evidence",
    [B + "t01-talib-reference-parity.json", "docs/omega/PATTERN-GUIDE-MAP.json"], "71,190 values match independent references within 3.9e-15 (C1 target 1e-8)",
    ["tests/terminal_analysis/test_talib_reference_parity.py", "tests/terminal_analysis/test_terminal_market_analysis.py", "tests/terminal_analysis/test_pattern_guide_map.py"],
    "Pattern matches are geometric and uncalibrated; 52 guide entries unresolved", "Pin to the prior wheel in requirements/terminal-analysis.txt; analysis is optional at runtime",
    "Close remaining guide entries; independent review of per-rule cases")
add("T02", "talipp", "https://github.com/nardew/talipp", "2.7.0 (f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5)", "MIT", "Incremental indicators, bounded state, correction rebuild",
    "CONNECTED", "ACTIVE_PRODUCT_PACKAGE", "Active for SMA5/EMA5 chart overlays; role is correction-aware incremental state and an independent cross-check, not throughput",
    "genesis_knowledge/market_replay/upstream_indicators.py -> scripts/terminal_market_analysis.py -> radar/technical-analysis.js -> terminal/radar-app.js SMA5/EMA5 overlay", [B + "t02-talipp-incremental.json"],
    "Incremental update ~100x cheaper than talipp rebuild; native TA-Lib batch ~1.7x faster than talipp incremental (negative speed result kept)",
    ["tests/terminal_analysis/test_talipp_incremental.py"], "Python worker only; Node live path does not use it", "Remove the talipp backend flag; native backend remains",
    "Use in-place update for corrected developing bars in the worker")
add("T03", "Langfuse", "https://github.com/langfuse/langfuse", "SDK 5.2.0 (registry metadata)", "MIT (SDK); platform portions vary", "Redacted investigation traces and lineage",
    "BLOCKED", "BLOCKED", "Exporter implemented and tested on a fake fetch (fixed Langfuse Cloud hosts, structural traces only, separate 'export' rights purpose denied until attested); founder approved Langfuse on 27 Nov. Real receipt blocked on the founder's Langfuse Cloud project keys",
    "radar/investigation-trace.js -> /api/trace (local); radar/langfuse-export.js sends structural traces only while 'export' is attested; genesis.sh langfuse-key, attest-export, langfuse-test", [B + "technology-registry-metadata.json"],
    "No real receipt yet: needs the founder's project keys", ["radar/tests/investigation-trace.test.js", "radar/tests/langfuse-export.test.js"], "No real Langfuse receipt; derived content is not exported (Alpaca terms forbid sharing derivatives; Coinbase permission unconfirmed for it)", "Remove the key file (genesis.sh langfuse-key --remove); evidence lineage is unchanged",
    "Founder: provide a permitted local or existing zero-cost Langfuse project, then test a redacted receipt")
add("T04", "FinanceToolkit", "https://github.com/JerBouma/FinanceToolkit", "2.3.5", "MIT", "Fundamental ratios for OIB with provenance",
    "BLOCKED", "BLOCKED", "Formula parity verified against native matched-filing ratios; live issuer facts blocked on SEC fair-access identity",
    "radar/company-fundamentals.js (native) cross-checked by scripts/financetoolkit_parity.py", ["radar/tests/financetoolkit-parity.test.js"],
    "Exact equality on owned fact sets incl. large, fractional and negative values", ["radar/tests/financetoolkit-parity.test.js", "radar/tests/live-intelligence.test.js"],
    "Library data sources (FinancialModelingPrep) not used: paid key and rights", "Remove the parity script; native path unchanged",
    "Founder: set GENESIS_SEC_CONTACT; then verify live matched facts")
add("T05", "Polars", "https://github.com/pola-rs/polars", "1.44.2", "MIT", "Batch and columnar work where measurably advantageous",
    "TESTED", "ISOLATED_RESEARCH_TOOLING", "Adopted as an independent bar audit: a bounded runtime check every 15 minutes in a separate low-priority process; never in the Node market path",
    "radar/bar-audit.js -> scripts/audit_bars_polars.py --since-ms (read-only) -> BAR_AUDIT evidence -> /api/audit/bars -> Sources card", [B + "t05-polars-aggregation.json", B + "t05-polars-bar-audit-live.json"],
    "Live audit matched 201/201 closed bars from 84,198 real trades; batch benchmark: Polars end-to-end faster than SQLite window aggregation, extraction dominates (earlier extraction-path negative result kept)",
    ["radar/tests/polars-audit.test.js", "radar/tests/bar-audit.test.js"], "Separate venv; runs only when GENESIS_AUDIT_PYTHON is set", "Unset GENESIS_AUDIT_PYTHON; the runtime runs unchanged", "Keep the 15-minute audit on the 72-hour host")
add("T06", "CCXT", "https://github.com/ccxt/ccxt", "4.5.94 (registry metadata)", "MIT", "Secondary venue coverage with rights",
    "BLOCKED", "BLOCKED", "No secondary venue has rights-cleared market data; Kraken public data proposed (27 Nov) but its terms could not be read from the engineering sandbox; CCXT is 72 MB unpacked in 1,372 files, so a native client is the TV path", "None (not installed)",
    [B + "technology-registry-metadata.json"], "Not run: rights precede any data request", [], "Venue terms not reviewed; ccxt 4.5.94 size measured, not installed", "Nothing to roll back",
    "Founder: approve a secondary venue's market-data terms if cross-venue confirmation (S06.05) is wanted")
add("T07", "Lightweight Charts", "https://github.com/tradingview/lightweight-charts", "5.1.0 (standalone sha256 756b0ba9…)", "Apache-2.0", "Chart performance and parity evaluation",
    "REJECTED", "EVALUATED_NOT_ADOPTED", "Canvas preserved by the T07 rule: equal frame latency, Canvas draw p95 4.2 ms, and Lightweight Charts lacks Fibonacci, persisted drawings and episode semantics",
    "Benchmark only (.local/bench-lwc)", [B + "t07-chart-renderers.json"], "Pan p95 33.5 ms vs 34.1 ms; crosshair 33.6 vs 33.5 ms at 2,000 candles (headless)",
    ["scripts/benchmark_chart_renderers.mjs"], "Headless Chromium, not the founder TV", "Nothing to roll back", "Re-measure on the physical TV")
add("T08", "Pydantic AI", "https://github.com/pydantic/pydantic-ai", "2.73.0", "MIT", "Typed reasoning and evidence-validation contracts",
    "TESTED", "EVALUATED_NOT_ADOPTED", "Offline gap test exposed the need to reject invented evidence IDs (I02.05); closed natively and more strictly by radar/evidence-grounding.js, which gates the live brief; package not adopted",
    "Evaluation only (.local/agents-eval)", [B + "t08-t10-agent-frameworks.json"], "Grounded note accepted; invented source rejected inside the run; zero model calls",
    ["scripts/evaluate_agent_frameworks.py"], "Same check is achievable with plain validators", "Nothing to roll back", "Revisit only with an authorized optional reasoning step")
add("T09", "Backtrader MCP", "https://github.com/cloudQuant/backtrader-mcp", "server ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c; runtime 3c967ed61be184c0099ba5bef55d4bed09ad0b4a",
    "Server MIT; runtime GPL-3.0 (isolated)", "Isolated research tooling availability", "TESTED", "ISOLATED_RESEARCH_TOOLING",
    "Install and doctor reproduced; no backtests under FEAT02", "scripts/setup_backtrader_mcp.py (.local/backtrader-mcp)", [B + "t09-backtrader-mcp-doctor.json"],
    "Doctor passed; runtime commit verified", ["scripts/setup_backtrader_mcp.py --doctor"], "No Codex host registration in this session", "Delete .local/backtrader-mcp",
    "Keep frozen until founder authorizes research")
add("T10", "LangGraph", "https://github.com/langchain-ai/langgraph", "1.2.24", "MIT", "Durable investigation workflow evaluation",
    "TESTED", "EVALUATED_NOT_ADOPTED", "Resume works, but a checkpointer would be a second state authority; the append-only store already resumes with lineage",
    "Evaluation only (.local/agents-eval)", [B + "t08-t10-agent-frameworks.json"], "Interrupt after investigate, resume to synthesize", ["scripts/evaluate_agent_frameworks.py"],
    "No multi-step reasoning workflow exists to justify it", "Nothing to roll back", "Revisit only for a workflow the store cannot express")
add("T11", "hftbacktest", "https://github.com/nkaz001/hftbacktest", "5f3ec40b2afb764e0fea112f941ed85523ef4e88", "MIT", "L2/L3 latency and fill research reference",
    "DEFERRED", "HELD_REFERENCE", "Reference only: no eligible depth data and no research authorization under FEAT02", "None", [B + "upstream-licences.json"],
    "Not run", [], "Trade or candle samples cannot validate queue behaviour", "Nothing to roll back", "Founder: approve the held reference disposition", approval=True)
add("T12", "Wickra", "https://github.com/wickra-lib/wickra", "2.1.1 (linux-x64 binary sha256 61387186…)", "MIT OR Apache-2.0", "Streaming indicator parity and performance",
    "TESTED", "EVALUATED_NOT_ADOPTED", "SMA/EMA/RSI match TA-Lib; ATR uses a different Wilder seed; no Node bottleneck justifies a native binary in the hot path",
    "Evaluation only (.local/bench-wickra)", [B + "t12-wickra-parity.json"], "106,794 values within 3.4e-15; ~0.2 us Node updates; ATR not interchangeable",
    ["scripts/benchmark_wickra_parity.mjs"], "Prebuilt native binary supply chain", "Nothing to roll back", "Revisit if Node-side indicator load becomes a measured bottleneck")
add("T13", "QuantConnect LEAN", "https://github.com/QuantConnect/Lean", "adac927f6c94a85b828dff79657bdfe5160c4ad3", "Apache-2.0", "Accounting and fill reference invariants",
    "TESTED", "REFERENCE_INVARIANTS_VERIFIED", "Bid/ask-sided fills and separate fee amounts traced to source and tested in the hurdle solver", "radar/net-hurdle.js",
    [B + "upstream-licences.json"], "Invariants hold", ["radar/tests/reference-invariants.test.js", "radar/tests/net-hurdle.test.js"], "No C# code imported", "Nothing to roll back",
    "Trace further invariants only when accounting features grow")
add("T14", "TraderWAI Charts", "https://github.com/leonardo-mazzitelli/traderwai-charts", "fd1ce1dbf8d7b65a674d5b2f1848497bc3db1be1", "CC-BY-4.0 (repository); hosted service terms unverified",
    "Read-only hosted chart inspection", "BLOCKED", "BLOCKED", "Hosted access, rights and fees unverified; local Canvas covers inspection", "None", [B + "upstream-licences.json"],
    "Not run", [], "Hosted service, not a library", "Nothing to roll back", "Founder: confirm hosted terms and zero cost, or approve a blocked disposition", approval=True)
add("T15", "Repo Radar MCP", "https://github.com/javiermorron/repo-radar-mcp", "9b16aca01e7e1d7876e922b5106bc18f38fdfa45", "MIT", "Engineering repository provenance",
    "REJECTED", "EVALUATED_NOT_ADOPTED", "Duplicative: repository provenance is operationalized with git and two read-only scripts", "scripts/upstream_licence_check.py, scripts/technology_registry_metadata.py",
    [B + "t15-repo-radar-evaluation.json", B + "upstream-licences.json", B + "technology-registry-metadata.json"],
    "9 tools (GitHub search, popularity score, README); returns no commit SHA or licence hash; needs a GitHub token; not on PyPI or npm",
    ["scripts/evaluate_repo_radar.py", "scripts/upstream_licence_check.py"], "Source inspection only; server not run",
    "Nothing to roll back", "None")
add("T16", "Market Data MCP", "https://mcpmarket.com/server/market-data", "Unverified (a name-matched PyPI package market-data-mcp 1.0.0 exists)", "Unverified",
    "Authorized distinct market data, if any", "BLOCKED", "BLOCKED", "Upstream identity and data rights unverified; a name match is not identity", "None",
    [B + "technology-registry-metadata.json"], "Not run", [], "No broker-grade feed verified", "Nothing to roll back", "Founder: identify the intended upstream, or approve a blocked disposition", approval=True)
add("T17", "NautilusTrader", "https://github.com/nautechsystems/nautilus_trader", "6702552d2e0653ced9581b0d86701594b165cbc0", "LGPL-3.0-or-later",
    "Event-driven architecture reference", "DEFERRED", "REFERENCE_INVARIANTS_VERIFIED", "Held reference; event versus init time separation traced and tested; no import",
    "radar/sentinel-live.js", [B + "upstream-licences.json"], "Invariant holds", ["radar/tests/reference-invariants.test.js"], "LGPL obligations apply only if distributed; not imported",
    "Nothing to roll back", "Founder: approve the held reference disposition", approval=True)
add("T18", "Freqtrade", "https://github.com/freqtrade/freqtrade", "7fcb509a434cfaa5e0943a7ccc005967cfd0b9d9", "GPL-3.0", "Isolated research control reference",
    "DEFERRED", "HELD_REFERENCE", "Held: GPL-3.0 and FEAT02 forbid activation or new experiments", "None", [B + "upstream-licences.json"], "Not run", [],
    "Copyleft on distribution", "Nothing to roll back", "Founder: approve the held disposition", approval=True)
add("T19", "Backtesting.py", "https://github.com/kernc/backtesting.py", "ca2e2611621e472542ba90f7243a1fa06a7d7108", "AGPL-3.0", "Independent accounting reference",
    "DEFERRED", "HELD_REFERENCE", "Held: AGPL network-use obligations and FEAT02; accounting invariants come from LEAN instead", "None", [B + "upstream-licences.json"], "Not run", [],
    "AGPL network clause", "Nothing to roll back", "Founder: approve the held disposition", approval=True)
add("T20", "VectorBT", "https://github.com/polakowo/vectorbt", "9ac1b697166b00911def494cf95937274218aa54", "Apache 2.0 with Commons Clause", "Vectorized analysis candidate",
    "DEFERRED", "HELD_REFERENCE", "Held: Commons Clause restricts selling; no demonstrated need; FEAT02", "None", [B + "upstream-licences.json"], "Not run", [],
    "Non-OSI licence condition", "Nothing to roll back", "Founder: approve the held disposition", approval=True)

# Founder dispositions recorded from the founder's own chat instruction (27 Nov 2026): a recorded approval, not an independent review.
FOUNDER_DISPOSITIONS = {gate: {"at": "2026-11-27", "decision": "ACCEPTED_NOT_ADOPTED",
    "statement": "Founder instruction: remove the technologies that duplicate native implementations, as long as Genesis develops its own AI that is actively used.",
    "condition": "The native modules (genesis-synthesis, evidence grounding, regime routing, pattern outcomes) stay active and tested; reopen if one is retired.",
    "independentReview": "pending"} for gate in ("T07", "T08", "T10", "T12", "T15")}
for item in R:
    if item["gate"] in FOUNDER_DISPOSITIONS:
        item["founderDisposition"] = FOUNDER_DISPOSITIONS[item["gate"]]

categories = {}
for item in R:
    categories[item["category"]] = categories.get(item["category"], 0) + 1
doc = {"schema": "GenesisTechnologyRegister/1", "source": "Genesis Technology & Capability Register v1.0 (sha256 56985266…) and constitution T01-T21",
       "statusVocabulary": ["DISCOVERED", "APPROVED", "STAGED", "TESTED", "CONNECTED", "DEFERRED", "REJECTED", "BLOCKED"],
       "counts": {"recordedDecisions": len(R),
                  "resolvedPendingIndependentReview": sum(1 for r in R if r["status"] != "BLOCKED" and not r["founderApprovalRequired"]),
                  "awaitingFounderDisposition": sum(1 for r in R if r["status"] != "BLOCKED" and r["founderApprovalRequired"]),
                  "blockedOnExternalDependency": sum(1 for r in R if r["status"] == "BLOCKED"),
                  "activeProductPackages": sum(1 for r in R if r["category"] == "ACTIVE_PRODUCT_PACKAGE"),
                  "referenceInvariantsVerified": sum(1 for r in R if r["category"] == "REFERENCE_INVARIANTS_VERIFIED"),
                  "isolatedResearchTooling": sum(1 for r in R if r["category"] == "ISOLATED_RESEARCH_TOOLING"),
                  "evaluatedNotAdopted": sum(1 for r in R if r["category"] == "EVALUATED_NOT_ADOPTED"),
                  "heldReference": sum(1 for r in R if r["category"] == "HELD_REFERENCE"),
                  "blocked": sum(1 for r in R if r["category"] == "BLOCKED"),
                  "founderDispositionsRecorded": sum(1 for r in R if r.get("founderDisposition"))},
       "note": "A recorded decision is not founder approval or independent review; no role is reviewed, so none counts as a passed gate. Held, blocked and not-adopted roles are distinct from active packages; none is counted as running.",
       "technologies": R}
with open("docs/omega/technology-register.json", "w", encoding="utf-8") as handle:
    json.dump(doc, handle, indent=1, ensure_ascii=False)
    handle.write("\n")
md_path = "docs/omega/TECHNOLOGY-REGISTER.md"
with open(md_path, encoding="utf-8") as handle:
    page = handle.read()
begin, end = "<!-- register:begin -->", "<!-- register:end -->"
cell = lambda value: (", ".join(value) if isinstance(value, list) else str(value)).replace("|", "/")
c = doc["counts"]
lines = [begin, "",
         "Generated from `docs/omega/technology-register.json` by `scripts/build_technology_register.py`; "
         "`radar/tests/technology-register.test.js` checks every T21 field. A recorded decision is a proposal: "
         "no role has founder approval or independent review.", "",
         f"Counts kept separate: {c['recordedDecisions']} recorded decisions; {c['resolvedPendingIndependentReview']} resolved pending review, "
         f"{c['awaitingFounderDisposition']} awaiting founder disposition, {c['blockedOnExternalDependency']} blocked. By role: "
         f"{c['activeProductPackages']} active product packages, {c['referenceInvariantsVerified']} reference invariants verified in code, "
         f"{c['isolatedResearchTooling']} isolated research tooling, {c['evaluatedNotAdopted']} evaluated and not adopted, "
         f"{c['heldReference']} held references, {c['blocked']} blocked.", "",
         "| ID | Technology | Revision and licence | Status / category | Decision | Evidence and result | Limitation | Rollback | Next action |",
         "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
for item in R:
    lines.append(f"| {item['gate']} | [{item['name']}]({item['source']}) | {cell(item['upstreamRevision'])}; {cell(item['licence'])} | "
                 f"{item['status']} / {item['category'].replace('_', ' ').lower()} | {cell(item['decision'])}"
                 f"{' (founder disposition required)' if item['founderApprovalRequired'] else ''} | {cell(item['benchmarkOrNegativeResult'])}. "
                 f"Evidence: {cell([e.split('/')[-1] for e in item['evidence']])} | {cell(item['limitation'])} | {cell(item['rollback'])} | {cell(item['nextAction'])} |")
lines += ["", f"Owner for every row: {OWNER}.", "", end]
start, stop = page.index(begin), page.index(end) + len(end)
with open(md_path, "w", encoding="utf-8") as handle:
    handle.write(page[:start] + "\n".join(lines) + page[stop:])
print(json.dumps(doc["counts"]))
