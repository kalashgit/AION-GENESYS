# Genesis technology implementation register

Source authority is the 24 November Genesis Technology & Capability Register,
SHA-256 `569852664ccc048b1e6b7e302b39b0e573f947e3a87d1f4783d64cb65f0b7f36`.
Original candidate provenance comes from
[Oracle Lab PR #21](https://github.com/kalashgit/AION-ORACLE-LAB/pull/21).
The table tracks Genesis runtime integration on the branch of
[PR #103](https://github.com/kalashgit/AION-GENESYS/pull/103). Licences for
unpinned entries are upstream screening results and require a versioned
review before adoption. The campaign engineering owner maintains this table.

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
