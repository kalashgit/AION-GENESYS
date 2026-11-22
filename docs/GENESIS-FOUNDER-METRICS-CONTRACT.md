# GENESIS FOUNDER METRICS — REPORTING CONTRACT / 1

**Authoritative user-authored equations (read November 22, 2026):** https://app.notion.com/p/420f639e2373807f91d0e3a9b7b83fd2?pvs=204
**Shared Google Sheet:** https://docs.google.com/spreadsheets/d/1qZR8Sx0crU_RdrnMrhEA0DbbnnPjGMLm_rbsC6lbukw/edit
**Primary output tab:** `Founder Report`; **exact formulas:** `Notion Equations`; engineering efficiency: `Effectiveness v2`.

After **every completed evaluation**, prepare an aggregate scorecard record and report only the following **concise user-facing headline** (with baseline, period, market and paper/real label):

1. **R_pct:** `((V_end − V_start) / V_start) × 100`. Net portfolio return after modeled costs; show %, previous run, and percentage-point difference. Never conflate percentage points with percentage change.
2. **N_trades:** count completed/filled trades. Current standard **one completed entry+exit round-trip = 1 trade**, not 2 order legs; also preserve entries and exits separately in detailed ledger. Give current number and previous comparison.
3. **LE Option A:** `(M_post − M_pre) / delta_iterations`, with `M = R_pct` by default. Report **percentage points per strategy iteration**; `delta_iterations` counts explicitly comparable consecutive experiments. If no comparable prior scenario, show `N/A`.
4. **LE Option B:** `1 − (Loss_late / Loss_early)`, shown as %. For the current run register, operationalize `Loss = max(0, V_start − V_end)` in the same quote currency, same capital and window. The Notion source does **not** define Loss: retain a documented operational choice, never silently change it. If `Loss_early = 0`, return `N/A`.
5. **Broader LE / efficiency** remains a **separate** user-defined composite: better net results with fewer trades, faster p95 decision latency, less CPU, memory, model calls/tokens and hot-path work. The provisional composite is recorded in `Effectiveness v2`; **NEVER** substitute it for Notion's A/B formulas or claim a percentage with absent measurements.

The user also authored supporting equations for Sharpe, Sortino, maximum drawdown, Calmar, profit factor, expectancy, slippage and turnover. See exact expressions and variable notes in `Notion Equations`. Calculate only with justified return series/trades/inputs; unavailable values `N/A` or `NOT MEASURED`, not zero. Retain detailed metrics, costs, data rights and evidence in the local reports and the organized Google Sheet; **only a small numeric summary in chat** unless requested.

**Current comparison example (October, same frozen strategy, simulated Binance Vision historical research only):**
- Run 1 PR9 vs Run 2 PR10: `R_pct = −5.910440% → −5.910440%` (**0.000000 pp**).
- `N_trades = 144 → 144` (**0** change).
- LE A (R_pct, one run interval): **0.000000 percentage points/iteration**. This is evaluation progress, **not** evidence of actual strategy learning.
- Paper loss magnitude: `59.104401 USDT → 59.104401 USDT`. LE B = **0%** loss reduction.
- Broader efficiency composite = **NOT MEASURED** (no same-hardware p95/CPU/memory/model profiling and no revised strategy).
- True trading performance is negative. No live orders or provider-derived live signals authorized.

**Small machine-readable output** for the terminal and Drive intake: `FounderMetricSummary/1` with `run_id, candidate_version, comparison_run_id, comparable, provider, rights_scope, instrument, quote_currency, period_start_utc, period_end_utc, simulated, starting_equity, ending_equity, net_return_pct, net_return_change_pp, completed_round_trips, trade_count_change, learning_option_A_pp_per_iteration, learning_option_B_fraction, efficiency_composite_pct_or_null, efficiency_evidence, source_report_sha256`. Do not expose vendor raw market prices or trade-level private journals in public Git/CI. Export this summary as a compact local-only file, and keep evidence hashes.

A positive efficiency score is not a declaration of profitable strategy learning: require positive net after costs, appropriate controls, rights and unexposed evidence separately.

**One-line response template:** `Run N (market/window, PAPER): Return X% (Δ Y pp); Trades N (Δ K); Learning A Z pp/iteration; Learning B L% loss reduction; Efficiency E% or N/A.`
