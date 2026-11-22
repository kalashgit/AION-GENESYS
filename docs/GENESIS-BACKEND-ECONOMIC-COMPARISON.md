# Genesis FEAT01 — full-cost native versus talipp synthetic strategy comparison

2026-11-23. Preregistered research (not an autonomously learned strategy). 15 FIXED DEVELOPMENT worlds, five regimes (trend up/down, mean-revert, high-volatility impulse, regime shift), three seeds [11,29,47], 72h/864 complete 5m candles (4320 complete 1m bars each). Source is OWNED_SYNTHETIC; no real BTC, sealed holdout, external data or model training.

**Research question:** talipp differs from TA-Lib. It is an incremental SMA/EMA calculation library. A different calculator of the SAME mathematical features should not create predictive alpha if both return the same values. A *different strategy rule* may alter trades. Compare both controlled factors separately.

**Preregistered comparisons:**
- Two feature backends: native stdlib (default) vs MIT talipp 2.7.0 at exact upstream SHA f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5.
- Two different decision rules: (1) breakout_only = completed 5m close above prior twenty closed-bar highs by 10bps, green bar. (2) breakout_ema_confirmed = same plus 5m EMA5 greater than SMA5 at completed bar.
- Three cost factors: 1x/2x/5x original 10bps fee each side, 5bps slippage each side, 10bps full spread.
- Exactly 15x2x2x3=180 world/cost/backend/strategy outcomes. All candidates see the SAME generator prices/seed/clock and use original independent Decimal math ledger.
- Original $1,000 account, $100 new position max, long/flat, no leverage, next five-minute OPEN fill, six five-minute candle hold, complete exit before final candle.
- Produce completed round trips, net portfolio return, per-trade expectancy, win rate, avg win/loss, PF when defined, cash-ledger reconciled trade profits, cost component, turnover and MDD. For just 72 hours, Sharpe/Sortino/Calmar are N/A rather than spurious annualizations.
- Native/talipp same-rule paired decisions, PnL, drawdown MUST match exactly; otherwise do not classify numerical discrepancy as an alpha win.
- Original-cash no-trade (0%) and 10%-capped passive BTC long at next eligible open are now independently evaluated on the exact same bars/costs, without changing either preregistered candidate's decisions. The report includes world-by-world and mean excess return versus capped passive.
- Report all negative/zero outcomes and every experiment. No retrospective selection or use of sealed 15 confirmation worlds.

**Engineering code:** research_math/backend_economic_comparison.py, tests/research_math/test_backend_economic_comparison.py, scripts/compare_synthetic_feature_economics.py, .github/workflows/genesis-backend-economic-compare.yml. Run all research regression tests and full 180-case economic replay under exact SHA, upload a reproducible JSON report.

**MCP separation:** User reports Langfuse and Backtrader MCP available. This experiment makes no requests to either, because their project-level execution/data access is not exposed here. In later slices, Langfuse can track genuine slow-model traces (never independent custody) and Backtrader may independently cross-check an OFFLINE ledger under identical rules. Neither is required for this reproducible math run. User has not connected FinanceToolkit or TraderWAI; neither is needed for canonical financial equations, and external chart data must not be assumed licensed.

**Decision rule:** Keep native as default unless talipp demonstrates a measurable improvement in numerical correctness, maintainability or CPU/operations. If an indicator filter changes net PnL, report it as *strategy* effect, not *backend* effect; evaluate in new independent worlds before claiming generalization. This study does not test a genuine Genesis model, real eToro fees, live broker execution, approved new training dataset or stable 5% performance. No merges to production without review.
