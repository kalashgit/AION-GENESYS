# CODEX PR #10 — GENESIS EVALUATION LAB v2: REAL-MARKET FAILURE ANALYSIS + WALK-FORWARD TESTING

**Execute implementation, not another report.** Goal: transform the existing single-window backtest into an adversarial, reproducible **strategy research testing factory**. Prioritize the first working analysis + multi-window evaluation vertical slice in one 15–30-minute development session; do not pretend the entire longer roadmap will finish in that time.

## Existing branch, frozen baseline and truth

Repository: `kalashgit/AION-GENESYS`.
**Work on EXISTING branch:** `feature/pr10-genesis-evaluation-lab`, created from PR #9 exact head `8319e2433b2049c9981f9fcb60eb78c638f1b0dd`. Verify head/working tree and any concurrent changes first. Open a DRAFT stacked PR targeting `feature/pr9-binance-vision-personal-backtest`, not main. Never merge or deploy.

Read `AGENTS.md`, `docs/PR9-BINANCE-VISION-RESEARCH.md`, `genesis_knowledge/market_replay/{vision,authorized,portfolio,policy.json}.py`, `genesis_knowledge/grd1/{dataset,replay,replay_eval}.py`, `genesis_knowledge/tests/test_binance_vision.py`, existing `terminal/authorized-feed.js` / UI and existing test commands. Preserve rights and all inherited tests and 168 vendor-source hashes.

**Observed first REAL personal, non-production Binance BTCUSDT spot research experiment:**
- 8,928 verified actual five-minute candles (October 2026); later 3,572-bar evaluation window; official ZIP checksum checked; 20/20 reproducible outputs. Data/private trades remain in ignored `.market-replay/`, NOT Git.
- At 1× *assumed* friction: Genesis wick **-5.910440%**, 144 entries+exits, final **940.895599 USDT** of 1,000 USDT paper capital, max drawdown **5.920540%**; SMA 10/30 **-3.085288%**; 10%-capped buy-and-hold **-0.590565%**; cash **0%**. 142/144 closed Genesis trades are nonpositive net.
- Model-charged costs **57.481729 USDT** vs total net paper loss **59.104401 USDT**. This is evidence of high cost sensitivity, NOT yet a mathematically proven gross-vs-net causal attribution. Actual spread/fills were **NOT** observed. Fixed wick geometry (3-bar previous-low sweep, wick/body ratio 2, minimum body .01, min volume 5), forced exit after 3 bars, and 10/5/10 bps fee/slippage/full spread assumptions. DO NOT change the rule in this PR simply to improve October.
- **CRITICAL:** October's outcome has already been inspected by humans and the developer: `EXPOSED_DIAGNOSTIC` / `KNOWN_OUTCOME`, never again call October an untouched final holdout. One observed window, not market generalization, not a profitable strategy, not a sealed evaluator.

## Product outcome

Testing must tell the owner **whether the system works, why it fails, how strong the evidence is, and what change might help** without outcome leakage or manufactured alpha. Test **strategy, sequence quality, cost sensitivity, holding/exits, market regime, risk, portfolio mechanics and confidence**, then feed versioned research results into the existing TV/iPhone terminal. This is the testing infrastructure for Genesis Master Intelligence, NOT a broker order router or model-training job.

**Closed loop:** hypothesis registered -> locked experiments -> point-in-time decisions -> execution simulation -> real historical outcomes -> failure attribution -> development-only correction proposal -> out-of-sample challenge -> promote to paper-shadow observation OR reject -> new research. Adaptive rules are versioned and require a new evaluation; test outcomes never silently rewrite production decisions.

## P0: pre-register comparison plan and tests BEFORE investigating new prices

Write a compact machine-readable `EvaluationLabProtocol/1` specifying:
- Rule/variant hashes, candidate source-code hashes, strategy version, simulator version, data source/rights profile, markets/currencies, initial 1000 USDT paper, 10% maximum opening allocation, unleveraged long/flat, fill model (next contiguous bar open), fee 10 bps/side, slippage 5 bps/side, spread full 10 bps **assumed only**, stress levels 0× **DIAGNOSTIC COUNTERFACTUAL**, 1×, 2×, 5×. Never treat 0× as executable.
- Fixed research calendar, split boundaries, warmup and purges/embargo as needed, terminal/report metadata, scorer version, test registration time, dataset hash, versioned control-plane rights and embargo. Do not invent historical first-observed timestamps.
- Strict distinct labels `EXPOSED_DIAGNOSTIC`, `DEVELOPMENT`, `VALIDATION`, `RESERVED_HOLDOUT` and `UNSEEN_FORWARD`. Those indicate what was genuinely available to the researcher; a label alone does not seal data.
- A registry of experiment IDs, data-read events and hypothesis/parameter proposal provenance. A candidate must not access evaluation labels or mutate its own promotion authority.

## P1: forensic cost/performance decomposition (highest priority)

Build small new isolated `genesis_knowledge/evaluation_lab/` modules wrapping the existing frozen replay instead of overwriting PR9 metrics or changing its historical receipts. Make a CLI:
`python -m genesis_knowledge.evaluation_lab diagnose --capture .market-replay/pr9-binance-oct2026 --out .market-replay/pr10-diagnostic-001 --accept-vision-terms`
(Adjust argument names only if necessary; document exact commands.)

Use **the previously fetched October ZIP locally**, with official checksum re-verification and existing license opt-in. No provider request is necessary for this phase.

Compute and verify from individual ledger events, not from report summaries alone:
- Trade-by-trade entry decision UTC, next-fill UTC, close and time-in-market, price/bar IDs, reason and rule hash; transaction costs split explicitly by entry/exit fee, modeled half-spread and slippage, realized/unrealized P&L, gross hypothetical zero-friction comparison, cumulative equity and peak-to-trough drawdown.
- Aggregate gross vs net by exposure, number of round trips, cost per trade, win/loss distribution, average/median return, average gain/loss, win percentage, payoff ratio, expectancy per trade, profit factor, break-even round-trip cost, turnover, loss streaks, and position/risk utilization. If insufficient information, output null + cause; never create fictitious Sharpe or price fills.
- Compare frozen Genesis, SMA, capped buy-and-hold and cash under identical capital and time windows. Add **risk-normalized/equal-exposure comparators**, rather than relying only on raw portfolio return from radically different entry counts. Report annualized/time-normalized metrics only when defensible and with assumptions prominently labeled.
- Decompose losses into gross signal behavior vs execution assumptions; use exact zero-friction counterfactual **on identical locked signals** and another simulation recomputing decisions under different costs if gates depend on costs. Keep these two types separate. Never claim all loss is fees merely because cost total is close to drawdown.
- Segment returns/trade quality by time-of-day UTC, session, volatility quantiles, directional trend/range, realized volatility and volume liquidity bands. All **regime labels must use only completed past bars at decision time**. Mark small sample bins and unavailable intrabar MFE/MAE data honestly; OHLC alone cannot prove stop-fill order.
- Provide clear practical question: does the current forced three-bar exit, turnover or lack of regime filters explain failure? Answer only as a falsifiable diagnostic, not automatic tuned rules.

## P2: real multi-regime testing (bounded scope, no cherry-picked dates)

Generalize **existing Binance Vision** importer to validate a bounded allowlist of **monthly spot BTCUSDT 5m archives**, using actual official checksum, correct 2025+ microsecond timestamps, UTC, provenance, gap checks, license opt-in, no redistribution, private ignored outputs, no live signals/order authority. Do not weaken PR9 frozen October capture.

- Lock month selection before downloading or scoring. Initial proposed research months: **July, August, September 2026** for exploratory multi-regime analysis; October 2026 stays **EXPOSED_DIAGNOSTIC**. Do not claim earlier months became a forward-prospective holdout just because previously unseen.
- If some archive is unavailable, skip with reason; do NOT replace it with invented candles. Bound to at most **3 new monthly archives / checksum requests** in this work unit and no paid API/services. Existing owner acceptance of Binance Vision dataset terms is known, but enforce explicit `--accept-vision-terms` for any personal-research fetch/evaluation.
- Each new downloaded archive must independently pass official checksum and private provenance requirements. Do not write actual vendor prices, trade journals, reconstructable derived tables or private data to Git/CI artifacts.
- Define reproducible multi-window deterministic walk-forward folds, with overlapping outcomes purged and embargo at boundaries, warmups and complete bars; repeated 20× outputs match on each locked input. Distinguish development/research and validation. Do not use *any* month/month outcomes to retune the **original frozen Genesis rule** during the baseline audit.
- Reserve a genuinely later, unseen forward period for a separately frozen candidate only when available (e.g. a future Nov 2026 daily/monthly span, with a separate protocol and clean access history); neither old October nor newly inspected earlier months can regain untouched status. The system should enforce holdout access logging, but same-user filesystem access does not establish a sealed evaluator.

**Timebox fallback:** implement forensic diagnosis + test harness FIRST; then multi-archive parser/folds, and only then optional bounded real fetches. Report exactly what was executed instead of claiming the whole factory is complete.

## P3: robust candidate evaluation and hard promotion gates

Implement a versioned `GenesisStrategyEvaluation/2` report and a promotion decision:
- Each strategy version separately reports **after-cost results** under 1×/2×/5× friction, cash/equal-cap buy-and-hold/SMA comparisons, gross diagnostic, trade count, exposure/drawdown, per-fold summaries, regime tables, and data-quality/rights status.
- Include paired baseline-relative returns, small sample flags and **block-bootstrap confidence intervals** (e.g. day-block resampling with fixed random seed) where adequately sampled; label dependence, method, seed, number of blocks, CI and limitations. Do not use ordinary per-bar IID confidence intervals for serially dependent prices. No bogus probability-of-profit or Sharpe without enough data.
- Track **multiple-testing budget**: every tried rule/threshold/lookback/exit counts as a tested hypothesis. Fix variants and scoring criteria from development folds only; keep validation separate and no reuse of inspected test results as fresh evidence.
- Provide explicit statuses `DATA_INVALID`, `INSUFFICIENT_EVIDENCE`, `FAILED_AFTER_COSTS`, `DIAGNOSTIC_ONLY`, `RESEARCH_CANDIDATE`, `PAPER_SHADOW_ELIGIBLE`. Default to no promotion.
- Initial preregistered graduation gate (modifiable **only via new protocol**, not after results): data/rights/provenance valid; no lookahead; consistent 20/20; net positive at declared 1× and 2× costs on genuinely unseen evaluation folds; outperform no-trade and risk-matched comparison; no severe drawdown/intraday exposure breach; sample sizes and uncertainty reported; zero use of non-production Vision-derived signals for live trading. When uncertainty/power is inadequate, output `INSUFFICIENT_EVIDENCE`, not 'passed'.
- Separate **hypothesis improvement** from **profitable performance** and from **real-money execution approval**. No Qwen, LoRA, model training, eToro orders or API credentials in this PR. This research's Binance data and derived strategies remain `PERSONAL_NONPRODUCTION_BACKTEST_ONLY` regardless of metrics.

## P4: terminal reports, tests and deliverables

Add **read-only local JSON** diagnostic feed to the existing `GenesisPaperFeed/2` or a strictly versioned `GenesisEvaluationFeed/1` view. Do not replace the live chart. At 390px iPhone and 1080p TV show **research source / rights / time span**, no live quote, headline after-cost return vs cash and equal-risk buy-hold, cost attribution, trade histogram, equity/drawdown, strongest/weakest regime, uncertainty and promotion status. No broker orders, no public deployment, no insecure LAN exposure. Historical data remains private; feed imported via existing local file chooser.

Implement **>=18 focused tests**, including:
- 0× cost explicitly diagnostic, never executable; exact fees/slippage/spread attribution reconciles ledger.
- Orders only after completed signal and contiguous next open; no fabricated fills across gaps.
- No return inflation from missing costs or free infinite leverage; portfolio accounting conservation.
- Same strategy/signal across alternative friction counterfactuals only when frozen-signal mode declared.
- Regime classifier decisions invariant under future-bar mutation.
- Strategy-failure root cause and outlier attribution reproducible; segmentation sums reconcile total.
- Dataset archive official checksum and period/identity/currency; month-boundary UTC and microsecond timestamps.
- October marked exposed; attempts to reclassify as untouched final holdout rejected.
- Fold purging/embargo, label isolation, preregistered options, holdout-read logging and failed attempt to use test mistakes in a development curriculum.
- Hypothesis trials counted and no unregistered rule mutation.
- Fixed-seed block-bootstrap deterministic and honest insufficiency notices.
- Resampling and costs do not self-grant source rights or bypass Coinbase AI prohibition.
- 20/20 replay hash equivalence; versioned feed rejects corrupt/unlicensed/live-order hints; terminal browser viewport/paper account unchanged.

Required regression commands:
```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr10-grd1-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr10-outcome-new
cd terminal && npm test && npm run build && npm run test:browser
```

Write **`docs/PR10-EVALUATION-LAB-VERIFICATION.md`** with honest actual results, one exact reproduced October diagnostic, which extra periods were/weren't fetched, sample/experiment counts, comparison fairness, test names/counts, hashes, ignored private paths, explicit failure findings and current limitations. Open draft PR stacked on PR9, report exact head commit, CI result and any uncompleted scope; no merge.

**Definition of done:** for the first time, Genesis can explain in reproducible, trade-grounded terms *what happened* in real historical research, why performance changes with costs/market regimes, how it compares to risk-matched alternatives, and how to evaluate future changes without contaminating an unseen holdout. Strong negative findings are valid outputs; do not engineer a positive result.

**EXECUTE. Return working code + test evidence. Do not write another Codex prompt.**
