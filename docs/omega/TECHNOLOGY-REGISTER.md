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
| [FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) | Evaluate fundamental ratios and earnings context; no adopted pin | MIT per scout. Data licensing is separate. | For OIB, compare ratio definitions and publication-aware EDGAR inputs with independent calculations. | DISCOVERED |
| [Polars](https://github.com/pola-rs/polars) | Evaluate aggregation and point-in-time preparation; no adopted pin | MIT per scout. | SQLite indexed projection currently serves live reads. Measure a real throughput or as-of bottleneck before adoption. | DEFERRED |
| [CCXT](https://github.com/ccxt/ccxt) | Optional secondary exchange adapter; no adopted pin | MIT per scout. Provider rights are separate. | The primary broker adapter and native Coinbase adapter serve distinct price bases. Review another source only against a coverage need and verified rights. | DEFERRED |
| [Lightweight Charts](https://github.com/tradingview/lightweight-charts) | Evaluate chart performance and overlays; no adopted pin | Apache-2.0 per scout. Check attribution at adoption. | Canonical Canvas renders provisional candle data and overlays. A comparative phone and TV benchmark is outstanding. | DISCOVERED |
| [Pydantic AI](https://github.com/pydantic/pydantic-ai) | Evaluate typed investigation contracts; no adopted pin | MIT per scout. Model costs and rights are separate. | Current OIB uses deterministic local evidence contracts. Identify and test any validation gap before adding an inference dependency. | DEFERRED |
| [Backtrader MCP](https://github.com/cloudQuant/backtrader-mcp) | Isolated research. Server `ad6312a11c2fe7ff9a4c3fcfcfab5037a951b58c`, runtime `3c967ed61be184c0099ba5bef55d4bed09ad0b4a` | Server MIT per scout. The pinned Backtrader runtime is research-isolated. | `scripts/setup_backtrader_mcp.py`. Local Codex configuration enables stdio. The configured transport passed initialize, tools/list, doctor and catalog retrieval (1,155 entries). FEAT02 remains frozen. | TESTED |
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

The analysis response enumerates all 61 pinned TA-Lib functions, their engine
IDs, names, canonical aliases and actual lookbacks. Each function's nonzero
detections can mark the corresponding closed candle in the chart. The
original signed library output is preserved as a pattern code. Direction,
context and reliability are uncalibrated.

Genesis implements Inside Bar, Outside Bar, Four-Price Doji, NR4, NR7 and
three-candle Fair Value Gap. The detector uses strict containment, equal
OHLC for Four-Price Doji, and strict range comparison for NR4 and NR7.
Implementation and function guards are in `scripts/terminal_market_analysis.py`.

Pending guide variants include Tweezer Top and Bottom (a venue-aware
equality tolerance), opening-only marubozu and pin-bar variants (body/wick
ratios and trend context), matching high, descending hawk, tower and ladder
top, dumpling and fry pan, squeeze and multi-line Sakata variants,
fakey and liquidity sweep, volume climax and Heikin-Ashi. Structural and
harmonic families require frozen swing identification and ratio tolerances.
Session opening and gap patterns need the venue's session contract. Renko,
Kagi, range and point-and-figure bars need separate transformed-bar
definitions. These families remain incomplete.

Install the locked analysis packages in a dedicated Python 3.12 virtual
environment and provide its interpreter with `GENESIS_ANALYSIS_PYTHON`.
Removing that setting disables the analysis worker while the canonical
chart continues to display its source data. Roll back the application
using a checkout at the prior verified SHA and a separate compatible store.
