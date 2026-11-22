# CODEX PR #11 — GENESIS STRATEGY ITERATION + LEARNING EFFECTIVENESS v2

**Implement immediately, not a planning-only reply.** Build the first REAL strategy-correction iteration and measure improved profit-per-effort against the frozen PR10 baseline, with source rights and honest negative results. Target one focused 15–30-minute slice; prioritize working code, evidence and tests. Open a DRAFT stacked PR, no merge, training or deployment.

## Working branch and evidence

- Repository: **kalashgit/AION-GENESYS**.
- **Existing work branch:** `feature/pr11-profit-efficiency-iteration`; created from PR10 exact SHA `c231c15bca83294d20a9833892a0e43fef8094c9`. Stay there; verify SHA/current working tree and concurrent edits first.
- Draft PR target **`feature/pr10-genesis-evaluation-lab`** (PR #10), not main.
- Read `AGENTS.md`, `docs/PR10-EVALUATION-LAB-VERIFICATION.md`, `genesis_knowledge/evaluation_lab/{engine,protocol.json,archives,__main__}.py`, `genesis_knowledge/market_replay/{vision,authorized,portfolio,policy.json}.py`, `terminal/evaluation-feed.js`, tests. **Do not alter the frozen original PR9 portfolio code, PR10 protocol/source hashes, underlying provider rights, the 168 vendor files or the 39 quarantined claims**.
- Existing tests: **216 Python, 37 Node, 33 Chromium** + production build and vendor integrity. All must continue to pass.
- Only **personal non-production Binance Vision BTCUSDT spot historical backtesting** is licensed under the owner's accepted terms. This task does **not** authorize signals or execution in live markets, eToro broker APIs, model training or redistribution. Coinbase AI prohibition remains in force. Raw ZIPs/prices/journals/private curves must stay under ignored `.market-replay/` and out of Drive/Git/CI.

**Founder reporting source of truth:** Read `docs/GENESIS-FOUNDER-METRICS-CONTRACT.md` before preparing any metric output. The owner's exact Notion formulas take precedence for the concise chat summary; the existing weighted engineering efficiency score remains separately labeled.

## EXACT OWNER'S METRIC DEFINITION (REPLACES OLD MISINTERPRETATION)

**Trading effectiveness** = net hypothetical portfolio return after modeled costs, given a fixed identical investment period, capital/risk, product, price basis and evaluation scenario. Higher net return is better, subject to survival/risk gates. Owner stretch objective **+67% net return**, **horizon not yet fixed**; do not claim it was achieved or benchmark short historical windows against an undefined annualization.

**Learning effectiveness** = relative *improvement in delivering the SAME trading task* compared with the preceding strategy version: **MORE after-cost return, FEWER unnecessary filled trades, FASTER decisions, LESS CPU/memory, FEWER model calls/tokens, LESS work per decision, and less engineering overhead while maintaining correct and safe behavior**. Owner stretch target **+95% learning-effectiveness improvement versus last comparable iteration**, NOT "95% of proposed corrections win."

Measure the submetrics separately; output a transparent **diagnostic weighted improvement**, with weights preregistered **before** evaluating candidate outcomes:

```
return_progress   = (new_net_return - old_net_return) / max(abs(old_net_return), 0.01)
entry_reduction   = (old_entries - new_entries) / old_entries
latency_reduction = (old_p95_signal_ms - new_p95_signal_ms) / old_p95_signal_ms
resource_savings  = mean of (old_value - new_value) / old_value across eligible
                    observed CPU-sec-per-10k-bars, peak RSS MB and, where nonzero
                    baseline, model calls / tokens per 10k bars
path_savings      = (old_hotpath_ops_per_10k - new_hotpath_ops_per_10k) / old_hotpath_ops_per_10k

learning_effectiveness_improvement_pct =
  100 * (0.50*return_progress + 0.20*entry_reduction
       + 0.15*latency_reduction + 0.10*resource_savings + 0.05*path_savings)
```

Guard division by zero, missing CPU/memory/latency/ops, incomparable workloads and tiny samples: return `NOT_MEASURED` / `INCOMPARABLE`, NEVER 0 or manufactured 95. This composite is a **provisional engineering score**, not financial return or a calibrated probability. Negative component contributions are allowed; do not cherry-pick best counters or clip away regressions. Count **measured** model calls/tokens of zero as 0; 0/0 is not a savings. Include model calls/token values in report even if 0; never invent LLM strain for a deterministic rule.

**Crucial anti-gaming gate:** cash-only / zero trades, no revised strategy, altered window/costs, simply disabling an expensive process, deleted tests or wrong risk exposure CANNOT count as "successful learning." A composite efficiency gain can be `DIAGNOSTIC_EFFICIENCY_GAIN` when still losing. `VALIDATED_TRADING_LEARNING` additionally requires **positive net after costs**, outperform cash and credible risk-matched/buy-hold/simple baseline, adequate independent/unseen evidence and drawdown/risk limits. Keep validation separate from improvement score.

Existing scorecard, with the new **Effectiveness v2** tab and precommitted column names:
https://docs.google.com/spreadsheets/d/1qZR8Sx0crU_RdrnMrhEA0DbbnnPjGMLm_rbsC6lbukw/edit
**Do not write Google Drive with repo/CI credentials.** Export local-only a small aggregate `scorecard-row.json`/`scorecard-row.csv` compatible with that tab; users can ingest it through connected Drive later. Do not export reconstructable provider prices or full transactions.

## BASELINE FACTS TO PRESERVE

Run 1 PR9 and Run 2 PR10 used the SAME frozen wick rule and October evaluation: **-5.910440%**, **144 completed round trips**, 1000 USDT starting cash, 10% opening allocation, max DD 5.920540%. Return change **0.000000 percentage points**, trade change **0**, so prior learning effectiveness was **NOT MEASURED**, because no revised strategy and no hardware profiling. PR10 improved the evaluator, not the strategy.

PR10 exposed historical outcomes:
- 2026-07 -6.310164%; 2026-08 -5.260377%; 2026-09 -5.599715%; 2026-10 -5.910440%. All are already inspected, so they are **NOT untouched final holdouts**. October is `EXPOSED_DIAGNOSTIC`. Do not relabel them.
- October same-quantity zero-friction gross **-1.622672 USDT**, modeled costs **57.481729 USDT**, net loss **59.104401 USDT**. The main failure is high-churn short holds with weak gross signal. This does not prove which alternative exit would work.
- SMA 10/30 is a **useful reference**, historically less negative than wick, but ALSO LOST after costs: October -3.085288%, cash 0%. Never call it a demonstrated profit strategy.

## P0 — preregister NEW candidate/measurement protocol BEFORE looking at new data

Create isolated `genesis_knowledge/strategy_iterations/` (or similar) with `StrategyIterationProtocol/1` (hash and stable IDs), frozen original candidate, exact comparator and rights/cost/risk models, ordered evaluation calendar, 3 candidate IDs and expected resource counters, trial budget, source/version provenance. Declare all parameters from development-only reasoning and do **not** retrospectively tune them to September/October. Hold the original PR10 protocol unchanged.

Pre-register EXACTLY three modest, understandable alternative strategies based on lessons from the weak gross wick and simpler SMA:
1. **`wick_sma_gate_v1`**: original wick entry accepted only when completed, contiguous SMA10 > SMA30 and last completed close > SMA30; retain baseline exit and fixed allocation.
2. **`wick_cooldown_v1`**: original wick entry plus a fixed **12-bar cooldown after each exit** to test reduced turnover; same original entry/exit otherwise. Count skipped signals and preserve causality.
3. **`sma_hysteresis_v1`**: simple SMA10/30 long/flat with an explicitly predeclared **10 bps close-to-SMA30 hysteresis** and no other adaptive retuning, to test less churn versus SMA baseline. Include minimum warmup and clean exit rules; no future bars.
Values are **hypotheses**, not magic parameters or proof of profit. Use explicit source/parameter hash and reasons; exactly count each trial and comparison. If implementation reveals a parameter cannot be implemented causally, reject/report rather than silently substitute. Do not add a giant indicator zoo or genetic optimizer.

## Owner's Run 3 addition — stronger, simpler external baseline controls (PREREGISTERED BEFORE TESTS)

The founder correctly challenges the premise that the original `genesis_wick` rule deserves to be our default. A simpler SMA already beat its -5.91% October result, but SMA was still net negative; cash (0%) was the best tested October benchmark. Do not claim copy-pasting a public strategy guarantees +1%.

**Read the immutable additional preregistration**
`genesis_knowledge/strategy_iterations/run3_simple_baselines_amendment.json`.
It adds **TWO independent, simple CONTROL strategies** to the original 3 Genesis strategy variants; it does **not replace/alter the original 3** or silently expand the candidate-tuning budget:

- **4h EMA20/EMA50 long/flat:** completely closed 4h aggregated bars, 50-bar warmup; enter only above the EMA50 in EMA20>EMA50 regime; exit after a completed EMA20<=EMA50 signal.
- **4h Donchian 20-high breakout / 10-low exit:** past-only highs/lows from *prior* 4h completed bars; buy only on a new completed-bar close breakout, sell only on a completed-bar close breakdown; no intrabar trigger inference.

**Core implementation rules:** Build complete UTC-aligned 4h candles from exactly 48 consecutive completed 5m source candles; reject partial/gapped buckets, price/volume conflict, or mixed venue/quote. A signal on a 4h close fills no sooner than the NEXT eligible contiguous 5m candle open. Use same 1000 USDT capital, 10% per-entry budget, 1 position long/flat, no leverage, identical 10/5/10 bps modeled costs and 1x/2x/5x stresses. Count real round trips; disallow 4h lookahead (especially using current forming 4h bar, same-bar high/low). Normalize comparison periods to common 4h indicator warmup and compare exact risk/money as controls. Report lower trading frequency, computational effort, CPU and decision latency—do not assume lower is better if net return worsens.

Academic precedent is suggestive, not transferable proof: 2024 study on simple bitcoin trading rules `https://ideas.repec.org/a/eee/reveco/v93y2024ipbp858-874.html`; 2020 breakout/trading-range study `https://dirkgerritsen.nl/uploads/gerritsen_et_al_2020_bitcoin_trading_rules.pdf`. For implementation patterns check open-source Lean `https://github.com/QuantConnect/Lean` (Apache-2.0). Do not install a full new engine, copy incompatible license, import paid data, or replace our existing executable evaluator.

**Report each control side-by-side with genesis_wick, SMA, capped buy-and-hold and cash.** A control that beats Genesis on already observed periods is evidence for another hypothesis, not proof of a new profit-making Genesis ability or independent holdout success. Any control copied INTO Genesis later must have a new registered Genesis version and an unexposed test; do not promote a control retroactively. If both controls lose or are inactive, show the actual outcomes. The goal is genuine positive after-cost edge, not scores manufactured by withholding trades.

## P1 — real strategy changes, no leaked future and truthful portfolio accounting (highest priority)

- Implement new small candidate signal interface that consumes **only completed past bars up to UTC decision cutoff**; reuse existing market observation types, costs, next-contiguous-bar simulated fill accounting and risk constraints **without modifying original source-hash-locked PR9/PR10 modules**. An isolated adapter/execution function is fine if its ledger equivalence is tested against the frozen `genesis_wick` and `sma_10_30` baseline on a synthetic contract fixture; do not assume results match without testing.
- Candidate and frozen controls use **1000 USDT PAPER, max 100 USDT opening budget, unleveraged long/flat, 1 position, completed 5m bars, next contiguous 5m bar open, 10 bps fee/side + 5 bps slippage/side + 10 bps assumed full spread**. Show 1x/2x/5x net sensitivities. Mark all fills `SIMULATED_NOT_ETORO`, spread and slippage unobserved.
- Evaluate the development windows **July/August 2026** using the **existing** local archives after owner terms opt-in. September and October can be separately scored only as **EXPOSED_DIAGNOSTIC / KNOWN OUTCOMES** after the candidate protocol is pinned; never cite a positive October as fresh generalization. No change to the original PR10 exact hashes/results.
- Pre-register one or two untouched-to-this-experiment retrospective **May/June 2026** monthly data challenges **before retrieving** any archive; if the owner terms and permitted official archive access still hold, retrieve at most 2 official ZIP+checksum pairs with `--accept-vision-terms`, keep private. These are **UNINSPECTED_RETROSPECTIVE at preregistration**, NOT secure prospective data. May/June may be used as fresh research challenge and afterwards become exposed. Genuine forward December 2026 remains future, unavailable and protected until later.
- If actual archives cannot be read/downloaded, finish runnable code and report real evaluation blocked; never fabricate positive real metrics with synthetic fixtures. Reuse earlier archive receipts to avoid fresh requests.

## P2 — lightweight performance profiler + efficiency score

Implement reproducible per-candidate process-local telemetry:
- **Wall-clock decision latency** p50 / p95 / max milliseconds per strategy signal, measured by monotonic clock, with warmup and repeated iterations; record system/Python/runtime info. No false deterministic timing assertions. 
- **CPU seconds per 10k processed bars**, peak RSS MB, total decision evaluations, strategy hot-path operation/event counts per 10k, and actual model/LLM calls + tokens per 10k (0 when measured none). Batch throughput bars/s optional; track profiling overhead and warm/cold tests.
- **Engineering complexity** measured as changed non-test source LOC, new production dependencies and algorithmic hot-path operations; changed LOC is **informational**, never rewarded by deleting tests or disabling features.
- Benchmark baseline and candidates **in the same run, machine, input bars, repeat counts, cost/risk and market identities**, alternating candidate order; instrument **signal work separately from replay/accounting** so constant simulator overhead does not hide strategy efficiency. Mark CPU and latency as host-dependent estimates, not cryptographic replay invariants.
- Report all primitive metrics, reference units and comparison window. Compute the exact provisional weighted learning-efficiency delta specified above only when eligible observations exist; report missing fields/nulls and gate statuses explicitly. Never reward zero trading by claiming "infinite" efficiency.
- The user also wants **time to insight / faster results**: record end-to-end research job wall time and time from completed candle observation to first decision in a controlled local simulation, distinct from chart network latency and real broker execution.

## P3 — tests, report, native scorecard feed and decision

- Produce versioned `GenesisEffectivenessFeed/1` local-only compact JSON: candidate/version, source + rights, market window/classification, portfolio net return, entries/exits, max drawdown, gross/cost attribution, benchmark returns, profiling raw numbers, weighted learning efficiency, confidence/evidence state, no-trade and validity explanation. Surface it in the **existing** terminal lab view at iPhone/TV widths; keep existing Coinbase chart and browser paper journal unchanged; no public/LAN endpoint, AI orders or eToro credentials. 
- Produce `docs/PR11-STRATEGY-ITERATION-VERIFICATION.md` with exact metric definitions, Run1↔Run2 truth, Run3 candidate vs frozen same-data comparison, counts/cost stress/compute measures, data rights, attempted hypothesis budget, actual files/CI, and what was/wasn't measured.
- Add **>=16 focused tests**: numerical replay parity for existing strategies; new strategy signal past-only/future perturbation; warmup/gaps; cooldown; SMA hysteresis; next-bar causal fills; same time/risk controls; 1×/2×/5× assumptions; preserve 39 quarantined source claims/168 vendor hashes; no live Binance signals/training; unregistered mutation rejected; known October never clean holdout; 20x hash determinism of decision/results (not timing); raw telemetry units/zero model vs missing; numerical composite weight/denominator/missing checks; no cash-only learning gaming; terminal feed schema/no broker order and 390px/1080p browser tests.
- Do **not** numerically equate "successful correction rate" with the user's learning effectiveness. Validate learning against *new strategy version* and actual investment outcome; retain 95% as an aspiration, not an excuse to invent the result.
- Mandatory regression:
```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr11-grd1-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr11-replay-new
cd terminal && npm test && npm run build && npm run test:browser
```
- **Prioritize:** (1) complete causal strategy variant implementation; (2) honest same-input return/trade comparison; (3) profiling and composite; (4) bounded new-month data; (5) UI polish. If time is short, do not stop at planning or claim unfinished parts.

Commit on `feature/pr11-profit-efficiency-iteration`, open a draft stacked PR targeting PR10's branch, and report exact SHA, tests, CI status, source hashes and numeric measured outcome including negative results. No merging, paid tools, model training, real-time Binance-derived production signals, live orders or automatic changes to active strategies.

**DONE = one actual candidate-versus-frozen-baseline measured experiment with returns + entries + real CPU/latency/model-work measurements on the SAME input, explicit success/failure distinction and a versioned Scorecard feed.** New strategies are hypotheses until evaluated, not "learning" simply because code changed.
