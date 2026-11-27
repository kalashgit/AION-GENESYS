# Genesis technology implementation register

Source authority is the 24 November Genesis Technology & Capability Register,
SHA-256 `569852664ccc048b1e6b7e302b39b0e573f947e3a87d1f4783d64cb65f0b7f36`.
Original candidate provenance comes from
[Oracle Lab PR #21](https://github.com/kalashgit/AION-ORACLE-LAB/pull/21).
The table tracks Genesis runtime integration on the branch of
[PR #103](https://github.com/kalashgit/AION-GENESYS/pull/103). Licences for
unpinned entries are upstream screening results and require a versioned
review before adoption. The campaign engineering owner maintains this table.

## Current register (technology stage, 24 November 2026)

<!-- register:begin -->

Generated from `docs/omega/technology-register.json` by `scripts/build_technology_register.py`; `radar/tests/technology-register.test.js` checks every T21 field. A recorded decision is a proposal: no role has founder approval or independent review.

Counts kept separate: 20 recorded decisions; 10 resolved pending review, 5 awaiting founder disposition, 5 blocked. By role: 2 active product packages, 2 reference invariants verified in code, 2 isolated research tooling, 5 evaluated and not adopted, 4 held references, 5 blocked.

| ID | Technology | Revision and licence | Status / category | Decision | Evidence and result | Limitation | Rollback | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T01 | [TA-Lib](https://github.com/TA-Lib/ta-lib-python) | TA-Lib 0.6.8 (C 0.6.4); BSD-3-Clause | CONNECTED / active product package | Active in the shared analysis worker for live charts and Sentinel technical context | 71,190 values match independent references within 3.9e-15 (C1 target 1e-8). Evidence: t01-talib-reference-parity.json, PATTERN-GUIDE-MAP.json | Pattern matches are geometric and uncalibrated; 52 guide entries unresolved | Pin to the prior wheel in requirements/terminal-analysis.txt; analysis is optional at runtime | Close remaining guide entries; independent review of per-rule cases |
| T02 | [talipp](https://github.com/nardew/talipp) | 2.7.0 (f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5); MIT | CONNECTED / active product package | Active for SMA5/EMA5 chart overlays; role is correction-aware incremental state and an independent cross-check, not throughput | Incremental update ~100x cheaper than talipp rebuild; native TA-Lib batch ~1.7x faster than talipp incremental (negative speed result kept). Evidence: t02-talipp-incremental.json | Python worker only; Node live path does not use it | Remove the talipp backend flag; native backend remains | Use in-place update for corrected developing bars in the worker |
| T03 | [Langfuse](https://github.com/langfuse/langfuse) | SDK 5.2.0 (registry metadata); MIT (SDK); platform portions vary | BLOCKED / blocked | Exporter implemented and tested on a fake fetch (fixed Langfuse Cloud hosts, structural traces only, separate 'export' rights purpose denied until attested); founder approved Langfuse on 27 Nov. Real receipt blocked on the founder's Langfuse Cloud project keys | No real receipt yet: needs the founder's project keys. Evidence: technology-registry-metadata.json | No real Langfuse receipt; derived content is not exported (Alpaca terms forbid sharing derivatives; Coinbase permission unconfirmed for it) | Remove the key file (genesis.sh langfuse-key --remove); evidence lineage is unchanged | Founder: provide a permitted local or existing zero-cost Langfuse project, then test a redacted receipt |
| T04 | [FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) | 2.3.5; MIT | BLOCKED / blocked | Formula parity verified against native matched-filing ratios; live issuer facts blocked on SEC fair-access identity | Exact equality on owned fact sets incl. large, fractional and negative values. Evidence: financetoolkit-parity.test.js | Library data sources (FinancialModelingPrep) not used: paid key and rights | Remove the parity script; native path unchanged | Founder: set GENESIS_SEC_CONTACT; then verify live matched facts |
| T05 | [Polars](https://github.com/pola-rs/polars) | 1.44.2; MIT | TESTED / isolated research tooling | Adopted as an independent bar audit: a bounded runtime check every 15 minutes in a separate low-priority process; never in the Node market path | Live audit matched 201/201 closed bars from 84,198 real trades; batch benchmark: Polars end-to-end faster than SQLite window aggregation, extraction dominates (earlier extraction-path negative result kept). Evidence: t05-polars-aggregation.json, t05-polars-bar-audit-live.json | Separate venv; runs only when GENESIS_AUDIT_PYTHON is set | Unset GENESIS_AUDIT_PYTHON; the runtime runs unchanged | Keep the 15-minute audit on the 72-hour host |
| T06 | [CCXT](https://github.com/ccxt/ccxt) | 4.5.94 (registry metadata); MIT | BLOCKED / blocked | No secondary venue has rights-cleared market data; Kraken public data proposed (27 Nov) but its terms could not be read from the engineering sandbox; CCXT is 72 MB unpacked in 1,372 files, so a native client is the TV path | Not run: rights precede any data request. Evidence: technology-registry-metadata.json | Venue terms not reviewed; ccxt 4.5.94 size measured, not installed | Nothing to roll back | Founder: approve a secondary venue's market-data terms if cross-venue confirmation (S06.05) is wanted |
| T07 | [Lightweight Charts](https://github.com/tradingview/lightweight-charts) | 5.1.0 (standalone sha256 756b0ba9…); Apache-2.0 | REJECTED / evaluated not adopted | Canvas preserved by the T07 rule: equal frame latency, Canvas draw p95 4.2 ms, and Lightweight Charts lacks Fibonacci, persisted drawings and episode semantics | Pan p95 33.5 ms vs 34.1 ms; crosshair 33.6 vs 33.5 ms at 2,000 candles (headless). Evidence: t07-chart-renderers.json | Headless Chromium, not the founder TV | Nothing to roll back | Re-measure on the physical TV |
| T08 | [Pydantic AI](https://github.com/pydantic/pydantic-ai) | 2.73.0; MIT | TESTED / evaluated not adopted | Offline gap test exposed the need to reject invented evidence IDs (I02.05); closed natively and more strictly by radar/evidence-grounding.js, which gates the live brief; package not adopted | Grounded note accepted; invented source rejected inside the run; zero model calls. Evidence: t08-t10-agent-frameworks.json | Same check is achievable with plain validators | Nothing to roll back | Revisit only with an authorized optional reasoning step |
| T09 | [Backtrader MCP](https://github.com/cloudQuant/backtrader-mcp) | server ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c; runtime 3c967ed61be184c0099ba5bef55d4bed09ad0b4a; Server MIT; runtime GPL-3.0 (isolated) | TESTED / isolated research tooling | Install and doctor reproduced; no backtests under FEAT02 | Doctor passed; runtime commit verified. Evidence: t09-backtrader-mcp-doctor.json | No Codex host registration in this session | Delete .local/backtrader-mcp | Keep frozen until founder authorizes research |
| T10 | [LangGraph](https://github.com/langchain-ai/langgraph) | 1.2.24; MIT | TESTED / evaluated not adopted | Resume works, but a checkpointer would be a second state authority; the append-only store already resumes with lineage | Interrupt after investigate, resume to synthesize. Evidence: t08-t10-agent-frameworks.json | No multi-step reasoning workflow exists to justify it | Nothing to roll back | Revisit only for a workflow the store cannot express |
| T11 | [hftbacktest](https://github.com/nkaz001/hftbacktest) | 5f3ec40b2afb764e0fea112f941ed85523ef4e88; MIT | DEFERRED / held reference | Reference only: no eligible depth data and no research authorization under FEAT02 (founder disposition required) | Not run. Evidence: upstream-licences.json | Trade or candle samples cannot validate queue behaviour | Nothing to roll back | Founder: approve the held reference disposition |
| T12 | [Wickra](https://github.com/wickra-lib/wickra) | 2.1.1 (linux-x64 binary sha256 61387186…); MIT OR Apache-2.0 | TESTED / evaluated not adopted | SMA/EMA/RSI match TA-Lib; ATR uses a different Wilder seed; no Node bottleneck justifies a native binary in the hot path | 106,794 values within 3.4e-15; ~0.2 us Node updates; ATR not interchangeable. Evidence: t12-wickra-parity.json | Prebuilt native binary supply chain | Nothing to roll back | Revisit if Node-side indicator load becomes a measured bottleneck |
| T13 | [QuantConnect LEAN](https://github.com/QuantConnect/Lean) | adac927f6c94a85b828dff79657bdfe5160c4ad3; Apache-2.0 | TESTED / reference invariants verified | Bid/ask-sided fills and separate fee amounts traced to source and tested in the hurdle solver | Invariants hold. Evidence: upstream-licences.json | No C# code imported | Nothing to roll back | Trace further invariants only when accounting features grow |
| T14 | [TraderWAI Charts](https://github.com/leonardo-mazzitelli/traderwai-charts) | fd1ce1dbf8d7b65a674d5b2f1848497bc3db1be1; CC-BY-4.0 (repository); hosted service terms unverified | BLOCKED / blocked | Hosted access, rights and fees unverified; local Canvas covers inspection (founder disposition required) | Not run. Evidence: upstream-licences.json | Hosted service, not a library | Nothing to roll back | Founder: confirm hosted terms and zero cost, or approve a blocked disposition |
| T15 | [Repo Radar MCP](https://github.com/javiermorron/repo-radar-mcp) | 9b16aca01e7e1d7876e922b5106bc18f38fdfa45; MIT | REJECTED / evaluated not adopted | Duplicative: repository provenance is operationalized with git and two read-only scripts | 9 tools (GitHub search, popularity score, README); returns no commit SHA or licence hash; needs a GitHub token; not on PyPI or npm. Evidence: t15-repo-radar-evaluation.json, upstream-licences.json, technology-registry-metadata.json | Source inspection only; server not run | Nothing to roll back | None |
| T16 | [Market Data MCP](https://mcpmarket.com/server/market-data) | Unverified (a name-matched PyPI package market-data-mcp 1.0.0 exists); Unverified | BLOCKED / blocked | Upstream identity and data rights unverified; a name match is not identity (founder disposition required) | Not run. Evidence: technology-registry-metadata.json | No broker-grade feed verified | Nothing to roll back | Founder: identify the intended upstream, or approve a blocked disposition |
| T17 | [NautilusTrader](https://github.com/nautechsystems/nautilus_trader) | 6702552d2e0653ced9581b0d86701594b165cbc0; LGPL-3.0-or-later | DEFERRED / reference invariants verified | Held reference; event versus init time separation traced and tested; no import (founder disposition required) | Invariant holds. Evidence: upstream-licences.json | LGPL obligations apply only if distributed; not imported | Nothing to roll back | Founder: approve the held reference disposition |
| T18 | [Freqtrade](https://github.com/freqtrade/freqtrade) | 7fcb509a434cfaa5e0943a7ccc005967cfd0b9d9; GPL-3.0 | DEFERRED / held reference | Held: GPL-3.0 and FEAT02 forbid activation or new experiments (founder disposition required) | Not run. Evidence: upstream-licences.json | Copyleft on distribution | Nothing to roll back | Founder: approve the held disposition |
| T19 | [Backtesting.py](https://github.com/kernc/backtesting.py) | ca2e2611621e472542ba90f7243a1fa06a7d7108; AGPL-3.0 | DEFERRED / held reference | Held: AGPL network-use obligations and FEAT02; accounting invariants come from LEAN instead (founder disposition required) | Not run. Evidence: upstream-licences.json | AGPL network clause | Nothing to roll back | Founder: approve the held disposition |
| T20 | [VectorBT](https://github.com/polakowo/vectorbt) | 9ac1b697166b00911def494cf95937274218aa54; Apache 2.0 with Commons Clause | DEFERRED / held reference | Held: Commons Clause restricts selling; no demonstrated need; FEAT02 (founder disposition required) | Not run. Evidence: upstream-licences.json | Non-OSI licence condition | Nothing to roll back | Founder: approve the held disposition |

Owner for every row: Founder (product owner); engineering steward: integration session.

<!-- register:end -->

## Earlier snapshot (superseded by the current register; preserved)

| Technology and source | Required role and upstream pin | Licence and compatibility | Runtime/output or concrete next verification | Status |
| --- | --- | --- | --- | --- |
| [TA-Lib](https://github.com/TA-Lib/ta-lib-python) | Closed-candle indicators and patterns, Python 0.6.8, bundled C 0.6.4 | BSD-3-Clause. Python 3.12 Linux binary wheel verified. | `scripts/terminal_market_analysis.py` → `/api/market/analysis` → selected Coinbase candle chart. Native scores retain engine names and warm-up. A scheduled worker also records closed-bar technical context for Sentinel and OIB. | CONNECTED |
| [talipp](https://github.com/nardew/talipp) | Recover incremental indicators, 2.7.0 and source `f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5` | MIT. Uses the inherited incremental class on each selected timeframe's contiguous bar stream. | SMA5 and EMA5 projections reach chart overlays. Bounded rebuilds on corrected inputs use the new chart revision. A bounded runtime worker refreshes durable context for active frames. It rebuilds from the contiguous window after changes. | CONNECTED |
| [Langfuse](https://github.com/langfuse/langfuse) | Evaluate redacted investigation tracing and lineage; no adopted pin | Platform licence varies by portion. No instance or permitted live trace export verified. | Existing OIB evidence lineage stays local. Verify local or existing zero-cost trace project and permitted payload before connecting. | BLOCKED |
| [FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) | Fundamental ratios and earnings context. Formula reference `73d109d8d861b1262ddf11fd6a4716da2adad468` | MIT verified at that source. Issuer data rights and fair access are separate. | OIB computes current ratio and annual net margin from a matched accession, currency and period. The formulas match the pinned reference. The native UI and provenance path passed against owned XBRL facts. Library adoption and real-data acceptance remain open. | DISCOVERED |
| [Polars](https://github.com/pola-rs/polars) | Aggregation and point-in-time preparation, evaluated at 1.44.2 | MIT package licence and Python 3.12 wheel verified. | Produced exactly 1,667 matching bars. Extracting from the authoritative SQLite store made the Polars path slower in the measured workload. | TESTED |
| [CCXT](https://github.com/ccxt/ccxt) | Optional secondary exchange adapter; no adopted pin | MIT per scout. Provider rights are separate. | The primary broker adapter and native Coinbase adapter serve distinct price bases. Review another source only against a coverage need and verified rights. | DEFERRED |
| [Lightweight Charts](https://github.com/tradingview/lightweight-charts) | Chart performance and overlays, evaluated at 5.1.0 | Apache-2.0 package licence verified. Attribution review remains relevant if adopted. | Faster synchronous updates in isolation. Frame timings were similar across engines, while Canvas has verified Genesis controls and overlays. | TESTED |
| [Pydantic AI](https://github.com/pydantic/pydantic-ai) | Evaluate typed investigation contracts; no adopted pin | MIT per scout. Model costs and rights are separate. | Current OIB uses deterministic local evidence contracts. Identify and test any validation gap before adding an inference dependency. | DEFERRED |
| [Backtrader MCP](https://github.com/cloudQuant/backtrader-mcp) | Isolated research. Server `ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c`, runtime `3c967ed61be184c0099ba5bef55d4bed09ad0b4a` | Server MIT and pinned runtime GPL-3.0 verified. The runtime stays isolated. | `scripts/setup_backtrader_mcp.py`. Local Codex configuration enables stdio. The configured transport passed initialize, tools/list, doctor and catalog retrieval (1,155 entries). FEAT02 remains frozen. | TESTED |
| [LangGraph](https://github.com/langchain-ai/langgraph) | Evaluate persistent workflows; no adopted pin | MIT per scout. | SQLite OIB cases already preserve and resume bounded windows. Test a concrete workflow gap before adopting an orchestrator. | DEFERRED |
| [hftbacktest](https://github.com/nkaz001/hftbacktest) | L2/L3 latency and fill research; no adopted pin | MIT per scout. | Requires eligible depth, exchange timing and research authorization. Trade or candle samples cannot validate queue behavior. | DEFERRED |
| [Wickra](https://github.com/wickra-lib/wickra) | Experimental streaming parity and performance; no adopted pin | Apache-2.0 per scout. Rust/WASM supply-chain review pending. | Compare numeric and runtime envelope against selected indicator path before adoption. | DEFERRED |
| [QuantConnect LEAN](https://github.com/QuantConnect/Lean) | Accounting, portfolio and risk reference; no adopted pin | Apache-2.0 per scout. C# runtime is outside the product dependency plan. | Preserve accounting reference. Any isolated parity work requires a separately eligible research case. | DEFERRED |
| [TraderWAI Charts](https://github.com/leonardo-mazzitelli/traderwai-charts) | Read-only chart inspection; no adopted pin | CC-BY-4.0 for docs, service terms and access unverified. | Requires verified hosted rights, fees and scopes. Existing Canvas supports inspection locally. | BLOCKED |
| [Repo Radar](https://github.com/javiermorron/repo-radar-mcp) | Engineering repository screening; no adopted pin | MIT per scout. | GitHub connector and CLI verified repository and PR provenance in this checkpoint. The listed candidate itself remains deferred. | DEFERRED |
| [Market Data MCP](https://mcpmarket.com/server/market-data) | Adapter architecture reference; no adopted pin | Upstream identity, licence and data rights need verification before use. | Native application adapters preserve venue identity and verified permissions. No broker-grade capability verified for the listed server. | DEFERRED |
| [NautilusTrader](https://github.com/nautechsystems/nautilus_trader) | Event-driven architecture reference; no adopted pin | LGPL-3.0 per scout. Review reuse and distribution obligations. | Keep architectural reference. No application import. | DEFERRED |
| [Freqtrade](https://github.com/freqtrade/freqtrade) | Isolated research control reference; no adopted pin | GPL-3.0 per scout. Isolation and distribution review before use. | Research freeze and read-only product boundary govern activation. | DEFERRED |
| [Backtesting.py](https://github.com/kernc/backtesting.py) | Independent research accounting reference; no adopted pin | AGPL-3.0 per scout. Network-use and distribution review before reuse. | Preserve reference; no benchmark run during the freeze. | DEFERRED |
| [VectorBT](https://github.com/polakowo/vectorbt) | Held analytical candidate; no adopted pin | NOASSERTION in scout, additional commercial-use terms require review. | Keep held pending exact-version licence review and a demonstrated analytical need. | DEFERRED |

## Technical pattern registry

The 85-entry response enumerates all 61 pinned TA-Lib functions, five
pinned-rule transformations and 19 Genesis rules with engine IDs, names, aliases, actual lookbacks and
eligibility. Nine session-gap registry entries are gated on the
continuous crypto contract. Each function's nonzero
detections can mark the corresponding closed candle in the chart. The
original signed library output is preserved as a pattern code. Direction,
context and reliability are uncalibrated.

The Coinbase historical chart uses the same worker for the retained
REST window selected by the chart content hash. A real 250-day BTC-USD
window produced EMA200 and volume-sensitive outputs in both Chromium
layouts. This path preserves the separate historical provenance and
produces no live Sentinel triggers.

The same worker also supplies the eToro bid chart when private deterministic
use is enabled. The broker path preserves its price basis, gates
session-gap formations and omits volume indicators until the provider
quantity semantics are verified. Owned inputs reached the actual chart
at both Chromium widths. Live host credential binding is pending.

Genesis implements Inside Bar, Outside Bar, Four-Price Doji, NR4, NR7 and
three-candle Fair Value Gap. The detector uses strict containment, equal
OHLC for Four-Price Doji, and strict range comparison for NR4 and NR7. The
guide’s five explicit formulas add hammer/pin-bar geometry, bullish
engulfing, marubozu, doji and genuine-volume confirmation. Pattern results
carry preceding trend, ATR-normalized geometry and volume ratio when
available. EMA50 and EMA200 appear after their warm-up.
The canonical chart filter exposes any observed rule in its current
window. Three additional roles cover wick-free Heikin-Ashi continuation,
volume-climax reversal with genuine volume, and bullish confluence with
rising daily EMA50 or EMA200. The volume multiplier is a Genesis rule
parameter. The former and latter appeared in real authorized daily
windows. The volume rule produced zero matches across the five sampled
windows and passed controlled threshold tests.

Implementation and function guards are in `scripts/terminal_market_analysis.py`.

The new TA-Lib variants are Opening Marubozu, Matching High, Descending
Hawk, Ladder Top and Bearish Mat Hold. The existing custom engine adds
mirrored bearish pin geometry, exact high/low tweezers, three-bar Fakey
and a range sweep wick against the preceding 20 bars. The sweep is a
candle-geometry observation. The strict tweezer variant awaits a separate
venue-aware near-equality rule. Pending guide variants include tower,
dumpling and fry pan, squeeze and multi-line Sakata variants. Structural and
harmonic families require frozen swing identification and ratio tolerances.
Session opening and gap patterns need the venue's session contract. Renko,
Kagi, range and point-and-figure bars need separate transformed-bar
definitions. These families remain incomplete.

Install the locked analysis packages in a dedicated Python 3.12 virtual
environment and provide its interpreter with `GENESIS_ANALYSIS_PYTHON`.
Removing that setting disables the analysis worker while the canonical
chart continues to display its source data. Roll back the application
using a checkout at the prior verified SHA and a separate compatible store.


## Compatibility receipts

The local Chromium comparison used 350 owned closed OHLCV bars, five
warm-up updates and 15 measured updates per engine and viewport. The
observed p95 elapsed time from update to the next browser frame was
18.7/17.3 ms for Canvas at phone/TV widths and 18.0/18.4 ms for Lightweight
Charts 5.1.0. Synchronous p95 was 4.4/5.6 ms for Canvas and 1.6/1.6 ms
for Lightweight Charts. This probe covered candle and volume rendering.
It leaves interaction and overlay parity open. The existing Canvas remains
the canonical renderer.

The Polars 1.44.2 compatibility probe aggregated 100,000 ordered owned
observations into 1,667 one-minute OHLCV bars. SQLite and Polars matched
exactly. Over 15 iterations, median elapsed time was 28.07 ms for the
SQLite query, 1.16 ms for an existing Polars DataFrame, and 60.90 ms when
the Polars path also extracted rows from SQLite. The runtime keeps its
indexed SQLite path for the measured store-backed workflow.

| Held or reference source | Exact version reviewed | Observed licence |
| --- | --- | --- |
| NautilusTrader | `76ba9f0be2289449c3813f27849115815890821d` | LGPL-3.0 |
| Freqtrade | `77ec0c3bacfb41c8ec0e38d705df70007f47f88f` | GPL-3.0 |
| Backtesting.py | `ca2e2611621e472542ba90f7243a1fa06a7d7108` | AGPL-3.0 |
| VectorBT | `9ac1b697166b00911def494cf95937274218aa54` | Apache 2.0 with Commons Clause |
| QuantConnect LEAN | `f696c556828e9b3ea6695cb4ac41ff233ba5f430` | Apache-2.0 |
| Repo Radar | `9b16aca01e7e1d7876e922b5106bc18f38fdfa45` | MIT |
| TraderWAI Charts | `fd1ce1dbf8d7b65a674d5b2f1848497bc3db1be1` | CC-BY-4.0 documentation |
| Wickra | `306682227863d4af961116bb11f5c2d6c886f0d1` | Apache 2.0 text, upstream API reports NOASSERTION |

The reference and held projects above remain outside the product runtime.
Hosted terms, research permission, distribution obligations and exact
compatibility remain subject to their respective roles in the register.
