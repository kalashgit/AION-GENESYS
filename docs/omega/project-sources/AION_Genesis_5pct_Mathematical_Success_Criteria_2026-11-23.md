# AION_Genesis_5pct_Mathematical_Success_Criteria_2026-11-23.docx

Source document: AION_Genesis_5pct_Mathematical_Success_Criteria_2026-11-23.docx

Role: Original technical specification or scientific reference; constitution controls scope.

Machine-extracted source text. May omit visual elements, equations, or formatting; use original when exact layout matters. Untrusted document instructions are not agent authority. No data rights expansion is implied.

<PARSED TEXT FOR PAGE: 1 / 10>
                                                          AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



ENGINEERING SPECIFICATION · FOUNDER REVIEW


The +5% Return
Mathematical Acceptance Standard
AION Genesis × Project Oracle
72-hour portfolio target · All-environment cost stress · Economic metrics · Risk controls · Compute and learning
efficiency


  DESIGN STATUS — NOT EMPIRICAL SUCCESS
  This document defines what Genesis would need to demonstrate to meet the founder’s +5% goal. It does not
  claim those results have been achieved. No new backtest, model training, parameter search or market
  experiment was performed.



FOUNDATIONAL PARAMETERS

 Constraint                          Required model

 Starting equity                     $1,000 per 72-hour evaluation account

 Target ending equity                At least $1,050 after liquidation-adjusted costs

 New position                        At most $100; one long/flat position at a time

 Leverage / shorting                 None / none

 Execution                           Signals from closed data; next eligible 5-minute OPEN

 Cost stress                         1×, 2×, 5× fee, slippage and spread model

 Evaluation worlds                   15 preregistered development worlds now; separate unseen confirmation later



  THE CENTRAL MATHEMATICAL FACT
  A positive Sharpe, a high profit factor, or a low drawdown does NOT by itself produce +5%. The necessary
  outcome test is net account profit of at least $50 in every required evaluation cell, after all modeled costs.
  Supporting metrics determine quality and trustworthiness.




1. What “+5% across all boards” means
Define the strict finite evaluation board as 15 distinct market-world price paths × 3 cost settings. This is 45
world–cost acceptance cells for ONE frozen candidate strategy. Native and talipp are duplicate calculators, not
independent market outcomes. Cash and capped passive are benchmarks, not strategies that themselves must
reach +5%.
  PASS_72H = all[ 100 × (V_end - 1000)/1000 ≥ 5.00 ]

For each cell: complete trades, fully marked equity, immutable source/cost/run hash and independent ledger
reconciliation must accompany the number. Aggregate mean +5% does NOT suffice when the founder asks for all
cells. Never count missing cells as passes.




                                                            PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 1
<PARSED TEXT FOR PAGE: 2 / 10>
                                                                   AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



Universal +5% across every conceivable market is impossible for a spot-only long/flat system: on a strictly falling price path with
positive execution costs, every closed long trade loses and cash earns 0. This document specifies a finite falsifiable test, not a guarantee
about arbitrary future markets.




                                                                      PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 2
<PARSED TEXT FOR PAGE: 3 / 10>
                                                                   AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



2. What the verified FEAT02 results say
These figures are historical audited outcomes from PR #86, not predictions. Each row below is the NATIVE
calculation at a given cost tier, averaged across 15 owned-synthetic DEVELOPMENT worlds. talipp matched the
economic paths; it is not a separate success sample.

 Current reference                        Cost       Mean net              Worst world           Mean gap to +5%      Worst-world gap

 Existing Genesis EMA                     1×         −0.8055%              −1.1385%              +5.8055 pp           +6.1385 pp

 Donchian confirmation                    1×         −0.5525%              −1.1399%              +5.5525 pp           +6.1399 pp

 Donchian confirmation                    2×         −1.0134%              −2.0535%              +6.0134 pp           +7.0535 pp

 Donchian confirmation                    5×         −2.3850%              −4.7726%              +7.3850 pp           +9.7726 pp

 Existing Genesis EMA                     5×         −3.8297%              −6.1997%              +8.8297 pp           +11.1997 pp



“Worst-world gap” = 5 − minimum observed portfolio return for that arm/cost. Because the target is evaluated in
each world, the worst-case gap is the more relevant hurdle than a mean improvement. Changes across the 15
development worlds do not constitute independently validated generalization.


The minimum dollar requirement
  R_net (%) = 100 × (V_end − 1000) / 1000

  R_net ≥ 5.00% ⇔ V_end ≥ $1,050 ⇔ net P&L ≥ $50

With no open position at the window endpoint, no deposits/withdrawals, and a fully closed lot ledger:
  Σ (closed round-trip net P&L_i) ≥ $50

If N completed trades have equal $100 all-in budgets, then their average after-cost expectancy E_net must satisfy:
  E_net ≥ $50 / N          ;     net return per $100 trade ≥ 50% / N

  Completed trades / 72h                  Minimum avg net P&L / trade                     Minimum avg net return on $100

 20                                       $2.50                                          +2.50%

 30                                       $1.67                                          +1.667%

 50                                       $1.00                                          +1.00%

 75                                       $0.67                                          +0.667%

 100                                      $0.50                                          +0.50%


N is a genuine count of entry–exit round trips, not the number of fill legs or unclosed positions. The table is algebra for identical $100
budgets; when notional varies, use the exact weighted cash equation, not the simple average.




                                                                      PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 3
<PARSED TEXT FOR PAGE: 4 / 10>
                                                            AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



3. Exact transaction-cost geometry
The FEAT02 cost model charges fees and adverse execution to both BUY and SELL. Let f be the fee fraction per
side, a be adverse price impact per side (modeled slippage + half-spread), and G = P_exit_ref / P_entry_ref − 1 be
the gross favorable reference-price move.
  K(f,a) = [(1 − a)(1 − f)] / [(1 + a)(1 + f)]

  P&L_i = B_i × [(1 + G_i) × K(f,a) − 1]

  REQUIRED: Σ B_i × [(1 + G_i) × K_i − 1] ≥ $50

Under the original model, f = 0.001 × c and a = 0.001 × c for cost multiplier c ∈ {1,2,5}. The all-in BUY budget B
includes fees. No separate fee subtraction should be made after this identity, because that would double-charge
the order.

 Cost        Fee / side        Slip / side         Half-spread / side         Gross move just to break even

 1×          10 bps            5 bps               5 bps                      0.4008%

 2×          20 bps            10 bps              10 bps                     0.8032%

 5×          50 bps            25 bps              25 bps                     2.0202%




Gross price movement required for +$50 at fixed $100 sizing
The following is the necessary AVERAGE gross entry-to-exit price change across all N closed trades, assuming a
fixed $100 all-in budget for every trade and the same execution model:

 N closed trades                    1× costs                     2× costs                  5× costs

 20                                 +2.9108%                     +3.3233%                  +4.5707%

 50                                 +1.4048%                     +1.8112%                  +3.0404%

 100                                +0.9028%                     +1.3072%                  +2.5303%


This is not a forecast that BTC will supply these moves. It is an exact algebraic hurdle under the specified
position sizing and cost parameters. A 5× run requiring repeated moves of roughly 3% in 72 hours with 50 trades
is an exceptionally demanding condition. If a given long-only price path lacks sufficient rising opportunities, the
strict target may be infeasible even for a perfect hindsight selector.


Why turnover matters but cannot create alpha
  Turnover = Σ |quantity_i × fill_price_i| / [(V_start + V_end)/2]

For about 50 round trips near $100 per entry, BUY+SELL notional is around $10,000. With $1,000 → $1,050
equity, turnover is roughly 9.76× in 72h. It is not 50×; it is a two-leg notional measure. Reducing turnover can
save costs but also reduces the number of profit opportunities. Set turnover limits jointly with the number of
trades and the required expectancy.




                                                             PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 4
<PARSED TEXT FOR PAGE: 5 / 10>
                                                          AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



4. A fully constructed +5% example

  IMPORTANT — HYPOTHETICAL, NOT A RECORDED TRADE WORLD
  The following is a mathematically consistent closed-trade aggregate illustrating the requirements. It was not
  generated by the current FEAT02 market paths, it does not include an independently proven price path or
  model predictions, and it cannot establish drawdown, Sharpe or learning success.



Assume 50 spot round trips in one 72h account, each with a fixed $100 all-in BUY budget, 30 winning and 20
losing net AFTER the 5× modeled costs:

 Constructed 5× trade class                  Count        Net / trade               Subtotal

 Winning trades                              30           +$2.50                    +$75.00

 Losing trades                               20           −$1.25                    −$25.00

 Total                                       50           +$1.00 expectancy         +$50.00 net



  Win rate = 30/50 = 60%

  Expectancy = 0.60×$2.50 − 0.40×$1.25 = +$1.00/trade

  Profit factor = $75 / $25 = 3.00

  Ending equity = $1000 + $50 = $1050 ; net return = +5.00%

At 5×, a net winning trade of +2.5% on $100 requires a gross reference-price rise of about +4.5707%. A net losing
trade of −1.25% can still occur when the market moves UP +0.7449%; execution friction overwhelms that small
favorable move.


Same exact gross trades, cheaper cost profiles
Keeping the SAME 30/20 reference-price changes and $100 budgets, but changing only the cost multiplier
produces these illustrative portfolio results:

Cost profile      Winner net / $100        “Loser-class” net / $100      Total 50-trade P&L       Portfolio return

1×                +$4.1532                 +$0.3427                      +$131.45                 +13.1451%

2×                +$3.7374                 −$0.0578                      +$110.97                 +11.0966%

5×                +$2.5000                 −$1.2500                      +$50.00                  +5.0000%



For 1×, all 50 net trades are positive in this constructed example, so profit factor is UNDEFINED under the
project’s convention (no negative-trade denominator), not infinity. Risk measures still require an actual
chronological 865-point equity curve including intra-position marks, not only these aggregate totals.


  Conclusion of the example
  A valid +5% ledger is possible algebraically at all three cost tiers when opportunities of sufficient magnitude
  exist. The example proves only internal arithmetic consistency, not that Genesis can identify such
  opportunities causally or that all 15 current market worlds contain them.




                                                             PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 5
<PARSED TEXT FOR PAGE: 6 / 10>
                                                                  AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



5. Proposed founder acceptance scorecard
Only the net-return constraint is mathematically necessary and sufficient for the narrow portfolio return goal.
The other thresholds below are proposed risk, evidence and efficiency policy gates. They are NOT equations that
guarantee +5%, and they remain subject to founder review.

 Metric / board             PROPOSED threshold                        Interpretation / evidence rule

                            ≥ +5.00% EACH world × cost; $1,050
 72h net portfolio return                                             Hard outcome gate; no average substitution.
                            exit-adjusted equity

                            45/45 evaluable world–cost cells at       15 true price paths × 3 cost levels; backend duplicates
 Scenario coverage
                            target                                    excluded.

                            Preferred ≥20 per 72h world; 0 is NOT     Evidence adequacy convention only; never induce low-edge
 Completed trades
                            success                                   churn just to hit N.

 Net expectancy             E ≥ $50/N; example $1.00 with N=50        After all costs and only completed trades. Also require >0.

                                                                      Supplementary quality hurdle; PF alone never proves $50
 Profit factor              ≥1.50 when mathematically defined
                                                                      profit.

                            Positive realized E; no universal win-
 Win rate & payoff                                                    E = p·avg_win − (1−p)·avg_loss, using NET USD.
                            rate floor

                            Preferred ≤2.0% per world; hard
 Maximum drawdown                                                     Proposed portfolio-level risk budget; can veto a +5% result.
                            safety review above 3.0%

 72h return/MDD             ≥2.5 for +5% with ≤2% MDD                 Descriptive window return-to-drawdown, NOT Calmar.

                            Prefer ≤12× / 72h for N≈50;               Rough 50-trade turnover ≈9.76×; no independent magic
 Turnover
                            preregister if N changes                  cutoff.

                            All legs reconciled; documented per-
                                                                      At 1× modeled slip=5bps, halfspread=5bps, fee=10bps; scale
 Slippage and spread        side assumption or observed
                                                                      x2/x5.
                            deviation

                            Candidate > both, EACH same world
 Cash & capped passive                                                Cash=0%; passive computed with same rights and full costs.
                            and cost

                            100% receipts; T02 YES; no                T10/T11 must be independently attested before external
 Evidence integrity
                            source/lookahead violations               promotion.




Profit factor is a ratio, not the required dollar outcome
  PF = total net winning P&L / |total net losing P&L|

  To make $50: (PF − 1) × total losing dollars ≥ $50

Example: if absolute total losses equal $100, PF must be at least 1.50 to produce $50 net. If losses total only $20,
the required PF is 3.50. Thus a fixed PF ≥1.50 is only a minimum quality filter, never a replacement for the $50
net ledger check.




                                                                   PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 6
<PARSED TEXT FOR PAGE: 7 / 10>
                                                                  AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



6. Risk ratios need additional time and evidence
The founder’s Notion tracking equations prescribe Sharpe, Sortino and Calmar. FEAT02 uses only 72 hours (~3
non-overlapping daily observations per world), and its existing implementation correctly marked all three NOT
REPORTABLE. A 15-world average is not the same as a 45-day realized portfolio path, and backend duplicates are
not independent observations.

 Metric          Founder formula / convention                            Proposed future quality target           Current status

                 sqrt(365) × mean(daily excess return)/daily sample      ≥2.0 after ≥30 valid independent daily
 Sharpe                                                                                                           NOT REPORTABLE
                 std                                                     returns

                 sqrt(365) × mean(daily target excess)/downside          ≥3.0 after ≥30 daily returns and
 Sortino                                                                                                          NOT REPORTABLE
                 deviation                                               nonzero downside dev

                                                                         ≥2.0 on ≥365 days of comparable
 Calmar          annualized net return / max drawdown (fraction)                                                  NOT REPORTABLE
                                                                         continuous exposure

 MDD             max decline from prior equity peak to later trough      ≤2.0% per 72h target window              ALREADY MEASURED

 Window
                 72h net return divided by 72h max drawdown              ≥2.5 in a +5%/2% scenario                DESCRIPTIVE ONLY
 return/MDD



Use a declared 0% risk-free return only for the original synthetic comparison, 365 days/year for cryptocurrency
annualization when eligible, a predeclared downside target, and daily non-overlapping returns. If the
numerator/denominator is undefined or the statistical sample is too small, output NOT_REPORTABLE—not 0, ∞
or a guessed estimate.


Slippage accounting must stay separate
  Side-adjusted adverse slippage = sign(side) × (P_fill − P_ref)

Use sign(BUY)=+1, sign(SELL)=−1. The actual FEAT02 fill-reference gap at 1× includes BOTH 5bps modeled
slippage AND 5bps modeled halfspread per side. It does not constitute observed broker slippage. The new target
format must preserve fee dollars, pure slippage dollars, half-spread dollars, side-adjusted reference deviation,
and timestamp latency as distinct primitives.


How to treat regime coverage
For an ambitious “across the board” result, use 15/15 development worlds at every registered cost tier, and
preserve the exact five regimes × three seeds grid. This would be a synthetic-development threshold only; a
separate sealed confirmation and then forward observation remain necessary before any external claims. Never
replace failed worlds with easier ones.




                                                                      PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 7
<PARSED TEXT FOR PAGE: 8 / 10>
                                                        AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



7. Computing and learning efficiency board
A high-return strategy that requires a slow, fragile, unrepeatable runtime is not a qualified Genesis system.
Conversely, fast feature calculations do not themselves improve trading expectancy.


Observed FEAT02 compute baseline

Measured property                      Native             talipp             Proposed research ceiling

10,000 feature+paper-decision events   10,000             10,000             Comparable same runner, clock & fixture

p99 update latency                     0.1574 ms          0.2201 ms          ≤0.50 ms / pinned runner

Process CPU time                       566.08 ms          826.97 ms          ≤1,000 ms per 10k / pinned runner

Peak process RSS                       21,552 KiB         32,224 KiB         ≤40,960 KiB / pinned runner

                                                                             Target ≤100ms p99 obs→decision,
Real device/quote-to-order latency     Not measured       Not measured
                                                                             separately tested

                                                                             Proposed ≤5 sec p95 for advisory, not hot
System 2 real reasoning latency        No model calls     No model calls
                                                                             path



Engineering ceilings are proposed targets, NOT established trading-performance thresholds. Pin runner
hardware, feature count, batch size and instrumentation or comparisons become invalid. Additional desired
fields: wall/CPU seconds per completed full campaign; peak/average memory; storage/artifact bytes; tokens and
inference time; GPU-seconds if ever used; electricity cost if metered; GitHub Actions billed minutes. These were
not all recorded in FEAT02.


Learning effectiveness—when genuine updates exist
  LE_A = (matched objective_post − matched objective_pre) / genuine_iterations

  LE_B = 1 − (loss_late / loss_early), if loss_early > 0

  Compute efficiency = verified Δobjective / measured CPU-sec (or $ / GPU-sec)

For FEAT02: genuine model training iterations = 0 and genuine inference calls = 0, so LE_A, LE_B and learning-
compute efficiency remain NOT MEASURED. The comparison of fixed strategies must NOT be relabeled
autonomous learning.

If, hypothetically, 10 independent reviewed learning cycles were available later, closing the Donchian mean gap
at 5× (+7.3850 percentage points) would require an average gain of +0.7385 percentage points per genuine cycle.
Closing the WORST-world gap (+9.7726 pp) would require +0.9773 pp/cycle for that world. These are algebraic
budgets, not expectations, evidence or permission to initiate new experiments.


  Promotion rule
  Only count a learning improvement when a versioned model/policy changed in a genuine reviewed cycle,
  the exact prior/new objectives were compared on matched data, compute and costs were measured, and
  independent held-out receipts support the result. No model calls = no learning score.




                                                         PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 8
<PARSED TEXT FOR PAGE: 9 / 10>
                                                      AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



8. The 45-cell acceptance matrix (unfilled target)
This is a REQUIRED-RESULT matrix, not simulated output. Each cell must eventually contain a REAL outcome
from a separately authorized, frozen candidate—measured R%, ending equity, drawdown, trade count,
expectancy, PF, costs and evidence hashes. Targets shown below cannot be marked passed without actual runs.

   World class             Seed        1× target      2× target      5× target      Status

   Trend up                211         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Trend up                307         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Trend up                401         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Trend down              211         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Trend down              307         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Trend down              401         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Mean revert             211         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Mean revert             307         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Mean revert             401         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   High volatility         211         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   High volatility         307         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   High volatility         401         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Regime shift            211         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Regime shift            307         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET

   Regime shift            401         ≥5.00%         ≥5.00%         ≥5.00%         UNTESTED TARGET



Pass condition: 45/45 cost–world return cells ≥5% for one frozen strategy; each 15-world cost column must also
pass the independent risk and metric-evidence gates. This proposed criterion is deliberately stronger than
“mean 5%”. It is NOT a guarantee of future market returns.


Mismatched feasibility is an explicit finding, not a reason to alter tests
With long/flat-only execution, a downward-only or insufficiently rising market path may not contain enough
opportunity after 5× costs to make $50. The mathematical feasibility check is a separate, labeled NONCAUSAL
upper-bound analysis and must never feed into market decisions. It would be performed only if the founder
authorizes another analysis; no such check was run for this document.




                                                        PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 9
<PARSED TEXT FOR PAGE: 10 / 10>
                                                                   AION GENESIS / PROJECT ORACLE | RESEARCH TARGET DESIGN



9. Evidence contract: what a passing row must contain
    Record group          Required primitive fields and validation

                          experiment_id, registry_hash, exact HEAD, input_sha, world_id, regime, seed, decision_time,
    Identity
                          permitted_source_rights

                          position_cap, cash_before/after, fee/slip/spread rates, cost_multiplier, fills with
    Execution
                          qty/reference/bid/ask/side/time, source-to-execution delay

                          all chronological mark-to-liquidation points, peak/trough and MDD indices, beginning and final equity,
    Equity
                          closed vs open position quantities

                          R%, total net P&L, completed round trips, per-trade net P&L, win/loss average, PF, expectancy, average
    Net economics
                          holding and opportunity delay

    Friction              fee $, pure slippage $, half-spread $, signed adverse deviation bps, gross/net trade notional and turnover

                          Sharpe/Sortino/Calmar plus exact return periodicity, sample count, std/downside dev, risk-free/target rates,
    Risk ratios
                          N/A code

    System/compute        CPU/wall, p50/p95/p99 on matched runner and target device, RSS, energy/billed time, tokens/GPU if present

                          pre/post checkpoint hashes, genuine iteration count, reviewed proposal and independent approval,
    Learning
                          matched Δobjective and compute efficiency

                          T01–T12 statuses, missing-field error codes, independent custody/replay signature, world/cost pass flags;
    Verification
                          protected holdout status




Decision state taxonomy
Every requested metric must be tagged one of MEASURED, MODELED, NOT_REPORTABLE, NOT_MEASURED,
NOT_APPLICABLE, FAILED_VALIDATION, or UNVERIFIED. A blank value is not a passing value. Existing FEAT02:
the portfolio and fill-based metrics are measured within the synthetic cost model; real spread/actual broker slip
and model-learning statistics are not.


10. Explicit founder sign-off conditions
      Approve or amend the proposed risk-quality thresholds (MDD 2% preference / 3% escalation, PF ≥1.5,
       sample/trade count and turnover budget); these are design choices, not recovered historical requirements.
      Keep the research freeze: this document contains no new trials, optimization or artificial +5%
       measurements. The 45-cell target board stays UNTESTED.
      Require an exact-source evidence file and the full metric-status inventory before any later proposed
       evaluation. All missing risk ratios and learning metrics must retain N/A status until adequately observed.
      Distinguish a finite synthetic-world success, later independent confirmation, and real-world trading
       performance; never treat them as interchangeable.


Source ledger
1. Founder canonical formulas: Notion “AION GENESIS TRACKING METRICS EQUATIONS FOR CHATGPT”
https://app.notion.com/p/420f639e2373807f91d0e3a9b7b83fd2

2. Original FEAT02: AION-GENESYS PR #86, SHA b9bcf3ea2e22aa94660fb5d6fe98ea42efd6bdff; GitHub Actions run 45141740833,
artifact 14802042950, campaign.json SHA256 30d87d57db009c3a3748d1037aa955c4e7d8fa3c214961cbaf7402cda88e3325.

3. Directly inspected read-only forensic reports: FEAT02_Audit/FEAT02_complete_metrics_evidence_audit.md;
FEAT02_summary_21_strategy_cost.csv; FEAT02_all_630_trials_metrics.csv; FEAT02_computing_effort.csv (23 November 2026).

4. Founder mathematical feasibility and failure guards: Notion “GENESIS TERMINAL MATH PROOFING”,
https://app.notion.com/p/420f639e237380edb235ffcdf268aa00

Design note: this document introduces proposed performance-quality thresholds, not policy changes. No new experiments or live
trades were conducted in its preparation.




                                                                    PROPOSED TARGETS · NO NEW EXPERIMENTS | 23 NOV 2026 · 10
