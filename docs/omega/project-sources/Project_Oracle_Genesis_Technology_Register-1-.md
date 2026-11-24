# Project_Oracle_Genesis_Technology_Register(1).docx

Source document: Project_Oracle_Genesis_Technology_Register(1).docx

Role: Original technical specification or scientific reference; constitution controls scope.

Machine-extracted source text. May omit visual elements, equations, or formatting; use original when exact layout matters. Untrusted document instructions are not agent authority. No data rights expansion is implied.

<PARSED TEXT FOR PAGE: 1 / 5>
AION GENESIS / PROJECT ORACLE
FOUNDATION REFERENCE / VERSION 1.0


Genesis Technology
& Capability Register
PROJECT ORACLE Ω⁵ • Sentinel × Oracle Intelligence Bureau × Genesis Terminal
24 November 2026 | Private project reference | Historical technology recovery audit

Purpose
Preserve every technology identified in the preceding ChatGPT audit and the original MCPmarket/GitHub scout.
This is the standing reference for selecting, recovering and verifying dependencies in the existing Genesis Terminal.
It is not a claim that every candidate has been installed, approved or connected.

Product mandate
A personal, read-only trading intelligence terminal: eToro market observations, mathematical pattern recognition,
multi-timeframe analysis and source-linked market investigations. The founder makes all trading decisions. Zero
additional spending; no autonomous order execution, broker writes, market-data model training or new strategy
experiments. Preserve existing work and the FEAT02 freeze.

Audit baseline
The current Radar candidate PR #101 was built independently from README-only main. Its checked package
manifest and tree do not contain TA-Lib, talipp, Langfuse, Backtrader MCP or the 16 imported Oracle Lab skills.
Earlier branches contain useful source and tests; this is a consolidation problem as well as a missing-dependency
problem.
Radar MVP — PR #101
Original scout — Oracle Lab PR #21
Current integration campaign — Issue #102

Reading the register
Recover = compatible earlier implementation exists. Implement = selected for the current product. Evaluate =
assess a concrete gap before adoption. Defer/reference = retain for future or research use, not an immediate
install. Discovery and successful isolated tests do not establish terminal connectivity.




                                                                            Technology register • 24 November 2026 | 1
<PARSED TEXT FOR PAGE: 2 / 5>
AION GENESIS / PROJECT ORACLE

01 / Priority product technologies
The first eight entries are candidates for the immediate intelligence product or its supporting infrastructure.
Adoption must fit the existing application rather than trigger another rewrite.

 Technology / source       Role in Oracle                         Status and intended action

                                                                  IMPLEMENT. BSD-3-Clause. Not installed in #101.
                           Candlestick recognition; trend,
                                                                  Pin a compatible official implementation; map CDL
 TA-Lib                    momentum, volatility and volume
                                                                  outputs to the pattern registry and verify warm-
                           indicators.
                                                                  up/context.

                                                                  RECOVER. MIT; v2.7.0 pinned in #83. Synthetic
                           Incremental indicators and multi-
 talipp                                                           SMA5/EMA5 adapter tested; no live Radar
                           timeframe features.
                                                                  integration. Native backend remained default.

                                                                  EVALUATE / CONNECT IF AVAILABLE. MCPmarket
                           Investigation traces, evaluations,     skill accessible; actual project and trace receipt
 Langfuse
                           prompt/version observability.          unverified. Local traces first; no paid service or
                                                                  restricted telemetry.

                                                                  EVALUATE. MIT per scout. Discovery only; use
                           Corporate financial ratios, earnings
 FinanceToolkit                                                   permitted inputs and verified definitions, not as an
                           and fundamental context for OIB.
                                                                  execution-accounting substitute.

                                                                  EVALUATE IF NEEDED. MIT per scout. Discovery
                           Efficient aggregation and point-in-
 Polars                                                           only; adopt only for measured data-processing
                           time data preparation.
                                                                  bottlenecks.

                                                                  DEFER / EVALUATE. MIT per scout. Discovery only;
                           Optional secondary crypto-exchange
 CCXT                                                             eToro remains primary. Does not confer eToro
                           read-only adapters.
                                                                  access or data permissions.

                                                                  EVALUATE. Apache-2.0 per scout. Discovery only;
                           Responsive market charts,
 Lightweight Charts                                               compare with existing Canvas UI on phone/TV
                           annotations and overlays.
                                                                  before replacing.

                                                                  EVALUATE IF NEEDED. MIT per scout. Discovery
                           Typed reasoning and validated tool
 Pydantic AI                                                      only; reuse existing contracts where sufficient, no
                           contracts.
                                                                  paid model dependency.




                                                                             Technology register • 24 November 2026 | 2
<PARSED TEXT FOR PAGE: 3 / 5>
AION GENESIS / PROJECT ORACLE

02 / Research and workflow candidates
Preserve these technologies as explicit references. Do not activate research engines, trading bots or strategy
experiments merely because they appear in this register.

 Technology / source      Role in Oracle                         Status and intended action

                                                                 STAGED / TESTED. MIT per scout. #87 pinned
                          Independent offline backtest and       installer and doctor CI passed; actual Codex-host
 Backtrader MCP
                          accounting checks.                     registration unverified. Research only; freeze
                                                                 remains.

                          Persistent research workflows and      EVALUATE IF NEEDED. MIT per scout. Discovery
 LangGraph
                          checkpoints.                           only; use existing state machine if sufficient.

                                                                 DEFER. MIT per scout. Discovery only; requires
                          Latency, order-book queue and fill
 hftbacktest                                                     eligible L2/L3 inputs. Not needed for pattern
                          simulation.
                                                                 observation MVP.

                                                                 DEFER. Apache-2.0 per scout. Experimental
                          Streaming indicators via
 Wickra                                                          candidate; compare numerical parity and
                          Rust/WASM/Python/JS.
                                                                 dependency safety.

                          Independent fill, portfolio and risk   REFERENCE. Apache-2.0 per scout. No import
 QuantConnect LEAN
                          accounting.                            established; avoid a full framework rewrite.

                                                                 DEFER. Discovery only; hosted access, rights and
                          Read-only chart and OHLC
 TraderWAI Charts                                                fees unverified. Distinguish from write-capable
                          inspection.
                                                                 trading tools.

                                                                 DEFER. MIT per scout. Discovery only; existing
 Repo Radar               Repository scoring and discovery.
                                                                 GitHub tools cover much of this need.

                          Pluggable market-data provider         REFERENCE. Discovery only; no verified broker-
 Market Data MCP
                          architecture.                          grade feed, authorization or integration.




                                                                            Technology register • 24 November 2026 | 3
<PARSED TEXT FOR PAGE: 4 / 5>
AION GENESIS / PROJECT ORACLE

03 / Held candidates & existing assets
 Technology / source      Role in Oracle                        Status and intended action

                                                                HOLD. LGPL-3.0 per scout; review obligations before
 NautilusTrader           Event-driven system architecture.
                                                                reuse. No live terminal adoption established.

                          Independent research control          HOLD. GPL-3.0 per scout; separate research only.
 Freqtrade
                          framework.                            Not established in Radar; no new experiments.

                          Independent lightweight               REFERENCE. AGPL-3.0 per scout; review licence
 Backtesting.py
                          backtesting.                          obligations. No Radar integration.

                                                                HOLD. Scout recorded NOASSERTION and additional
 VectorBT                 Vectorized quantitative analysis.     commercial-use terms to review. No adoption
                                                                established.


Existing Oracle components to recover
Oracle Lab skills (16 roots, 55 files) — Imported in #65; present in #92, missing from #101. Restore compatible
AGENTS.md, skill manifest and integrity checks.
Sentinel V4 candidate — PR #92: source-aware provisional observation core and synthetic tests. Reconcile rather
than recreate; not a complete live scanner.
Verified integration foundation — PR #68: earlier Lab-to-terminal integration and regression evidence. Recover
compatible parts without blind merging.
Durable evidence store — PR #72: local persistent evidence infrastructure; external scientific custody remains
blocked.

Primary feed and knowledge references
eToro is the primary read-only market-data candidate. Use the comprehensive candlestick guide and the seven-
source pattern reference collection as knowledge inputs. TA-Lib covers supported technical formations; custom
detectors remain necessary for unsupported harmonic, chart-structure and microstructure patterns.




                                                                           Technology register • 24 November 2026 | 4
<PARSED TEXT FOR PAGE: 5 / 5>
AION GENESIS / PROJECT ORACLE

04 / Integration verification protocol
Maintain this register in the repository alongside Issue #102. Each technology must be traceable to actual code and
evidence. No candidate may silently disappear from the register; retain rejected and deferred entries with reasons.

Required record for each technology
   Technology and source URL; original commitment or discovery reference; assigned product component.
   Pinned upstream version/commit, licence and dependency review; source path and integration branch.
   Status: DISCOVERED, APPROVED, STAGED, TESTED, CONNECTED, DEFERRED, REJECTED or BLOCKED.
   Exact-head test/CI receipt, runtime import or adapter path, end-to-end UI/feature evidence, known
    limitations.
   Next action, owner, date and rollback procedure. Keep previous negative results.

Acceptance gates
STAGED requires actual committed integration source. TESTED requires reproducible verification at the claimed
commit; state fixture/live coverage explicitly. CONNECTED requires the technology to participate in the actual
Genesis Terminal feature path with end-to-end evidence. A skill, catalogue listing, isolated CI or proposed issue is
not sufficient.

Evidence and provenance
Oracle Lab PR #21 — Original 23 Nov technology scout: 14 GitHub candidates and 6 MCPmarket entries. Langfuse
appears in both groups; TA-Lib was added later. Scout licences are screening metadata, not a fresh legal review.
talipp #83 / exact-head CI — Pinned v2.7.0; source commit f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5.
Isolated software tests, not profitability evidence.
Backtrader #87 / exact-head CI — Offline bootstrap and doctor passed. Codex MCP handshake remains unverified.
Integration #68 / exact-head CI — Earlier application and skill integration evidence.
TA-Lib directive — Selected dependency; not yet installed in current Radar.
Recovery directive — Canonical engineering instruction to consolidate these capabilities.
Snapshot scope: the 20 entries in the preceding ChatGPT table, plus existing project capabilities. Status reflects the
24 November audit, not a continuous live inventory. Update after each integration checkpoint.




                                                                             Technology register • 24 November 2026 | 5
