# GENESIS TRUTH ENGINE — Notion metrics → atomic truths → learning

Version: research V1, synthetic development only.
Source of canonical equations: https://app.notion.com/p/420f639e2373807f91d0e3a9b7b83fd2
Source for mathematical failure gates: https://app.notion.com/p/420f639e237380edb235ffcdf268aa00 and https://app.notion.com/p/420f639e2373802c99fcfa468d072738
Code: research_math/metric_dependency_graph.v1.json, research_math/metric_graph.py, research_math/metric_truths.py.
Historical ai_mentor links appearing in the Notion page belong to a deleted repository; the canonical laboratory is AION-ORACLE-LAB, but application research belongs to the private AION-GENESYS.

## 1. Exact founder objective and logical separation

Given V_start=1000, one $100 new long/flat position and no leverage, the original 864 completed five-minute-bar target is V_end>=1050 after all costs. The necessary and sufficient mechanical statement is R_pct=100*(V_end−V_start)/V_start>=5%. Sharpe, Sortino, PF, MDD, Calmar, turnover and slippage are NOT alternate arithmetic routes that automatically guarantee +5%; they are economic, risk and consistency diagnostics. Higher Sharpe or lower MDD can coexist with a net return smaller than 5%.

All final metrics must be reconstructed from the same original-capital cash+quantity equity ledger. If T denotes completed entry→exit round trips, and E is average NET PnL on those trades, then sum(closed net PnL)=T*E. Under no outside cash flows:

 V_end = V_start + T*E + U_open,liquidation.

U_open,liquidation is the net liquidation value minus cost basis of the still-open holding (or 0 if flat). Therefore R>=5 iff T*E + U_open,liquidation >=50. If all positions are flat, T=144 requires E>=50/144 = 0.3472222222 quote units per completed trade. This is the **exact objective bridge** and not a recommendation to force T=144 trades.

E = p_win*avg_win−p_loss*avg_loss, with averages computed on net closed trade PnL; breakeven trades contribute zero. PF = n_win*avg_win/(n_loss*avg_loss) when losers exist. PF>1 establishes positive total closed PnL but not +$50 by itself. If no losers, PF is undefined, not infinity. If no completed trades, E is undefined, not proof of success.

## 2. Notion metrics, microscopic primitives and polarity

| Metric | Canonical Notion equation | Required primitives | Polarity |
| --- | --- | --- | --- |
| Return R_pct | 100*(V_end−V_start)/V_start | starting and exit-adjusted ending equity | higher; direct +5% condition |
| Trade count T | completed entry→exit round trips | paired fill/position journal | context; forcing more trades is wrong |
| Sharpe | mean(R_p−R_f)/std(R_p−R_f)*sqrt(N) | daily R_p, same-period R_f, sigma of excess | higher conditionally; zero/insufficient sigma = N/A |
| Sortino | mean(R_p−R_target)/downside_dev*sqrt(N) | daily returns, target, downside samples | higher conditionally; no downside dev = N/A |
| MDD | max t1<=t2 [V(t1)−V(t2)]/V(t1) | chronological equity peaks and later troughs | lower |
| Calmar | annualized return / MDD | R_ann, peak/trough drawdown | higher conditionally; zero MDD N/A |
| Profit factor PF | total winning PnL/abs(total losing PnL) | individual completed net trade PnLs | higher conditionally |
| Expectancy E | p_win*avg_win−p_loss*avg_loss | n_win,n_loss,T,avg_win,avg_loss | higher net per trade |
| Slippage | P_fill_i−P_ref_i | actual or modeled side, reference/fill price | lower **adverse** after BUY=+ and SELL=− |
| Turnover | sum(abs(q_i)*P_fill_i)/[(V_start+V_end)/2] | all fill quantities/prices and equity | conditional, depends on opportunity costs |
| LE_A | (M_post−M_pre)/delta_iterations | matched metric, genuine iterations | higher only if attributable; N/A if no genuine iteration |
| LE_B | 1−Loss_late/Loss_early | comparable loss magnitude before/after | higher only if early loss>0 |

Explicit operational choices beyond the canonical source: std of daily excess returns is SAMPLE n−1; downside_dev is sqrt(mean(min(R_p−R_target,0)^2)) over all daily observations; 365-day crypto daily annualization and daily riskfree=0 unless registered otherwise; minimum 30 daily returns to display risk ratios is a proposed reliability gate, NOT a Notion equation. For a 72h study, CAGR=(V_end/V_start)^(365/days)−1 is an unstable descriptive transform. Calmar is withheld in the new decoder until >=30 days and positive MDD. Fractional MDD and CAGR must use consistent units in any ratio. Never annualize mixed 5m and daily samples.

Slippage from P_fill−P_ref must be side signed. If P_ref is mid, its deviation includes halfspread and slippage; the separate fee, spread and slippage must each be charged exactly once in the economic ledger. Notion turnover uses P_fill, while current original replay turnover uses reference open, a source mismatch requiring explicit reconciliation.

## 3. Three-valued simple truths and evidence

The executable new engine emits YES / NO / UNKNOWN. Missing source, undefined denominator, too few observations, missing risk policy or missing reviewer receipts => UNKNOWN, NEVER YES.

 T01: net R_pct >= 5 (direct target).
 T02: when flat at end, net sum of closed PnL equals V_end−V_start (exact ledger identity).
 T03: net E > 0; T=0 -> UNKNOWN.
 T04: PF > 1; PF undefined -> UNKNOWN.
 T05: MDD <= preregistered maximum (missing threshold -> UNKNOWN).
 T06: signed fill/reference deviation <= specified budget (missing spec -> UNKNOWN).
 T07: turnover <= preregistered budget (missing budget -> UNKNOWN).
 T08/T09: Sharpe and Sortino > 0 when statistically reportable, else UNKNOWN.
 T10: each feature, fit and decision timestamp is causally ordered (requires independent audit).
 T11: outcome came from reviewer-controlled external source/holdout (I04 custody currently BLOCKED).
 T12: actual model inference and causal error correction occurred (NOT MEASURED).
 Additional: positive equity, 864 complete bars, single $100 long/flat exposure, no unauthorized training, no future-event observation.

These are not universally monotone controls: lowering turnover can reduce both fees and profitable opportunities; lowering risk can reduce both drawdown and return; PF can rise while return falls; reducing volatility can increase Sharpe only with appropriate mean. Thus polarity is LOCAL / CONDITIONAL and the top-level return always needs independent recomputation.

An observed truth is an invariant when mechanically implied by an audited cash ledger, timestamp or permission rule. A statement such as "raising minimum entry edge should improve performance" is an unproven **hypothesis**, not an invariant, and needs a causal paired experiment.

## 4. What actually exists in Genesis, source-read on the verified staging stack

- strategy_iterations/signals.py implements deterministic completed-bar wick, SMA, EMA, Donchian and cooldown decisions. Signal.model_calls=0. It has no proven real market Genesis inference or learned forecasting.
- strategy_iterations/replay.py outputs units, cash, modeled journal prices, after-cost equity, turnover, max_drawdown_pct and equity_curve; entries and exits occur at next bar assumed open. These are simulated, not venue fills. Its turnover numerator uses reference open prices, which differs from the canonical Notion fill-price numerator.
- evaluation_lab/engine.py independently audits event chronology, cost components, completed trade net PnL, daily returns, regimes and cost stress. It can provide primitives for a new full metric report after source/custody checks.
- genesis_knowledge/research_cycle.py explicitly records model_inference=False and actual_model_training=False, with unverified development curriculum and no automatic promotion.
- vendor learning_v3/model_corrective.py concerns a separate synthetic electrical-contractor world. Its existence is NOT proof that a market Genesis model has learned financial truths.
- I03 contract compatibility passed. I04 evidence-store SOFTWARE passed but actual independent reviewer-owned custody, key and isolation remain externally blocked.

This PR creates a mathematical decoder and graph, NOT an existing end-to-end market inference pathway. The code will not call Qwen, use unapproved data, modify memory, train weights, sign trade orders or promote models.

## 5. Teach Genesis with one variable, not wishful ratios

For each development example, register:
 truth_id, exact predicate, primitive provenance hashes and units;
 as-of feature cutoffs and signed decision timestamp;
 model checkpoint SHA, prompt/memory revision and prediction (YES/NO/ABSTAIN);
 observed outcome time and independent arithmetic result;
 candidate strategy+cost+seed hashes; intervention and all frozen controls;
 paired net portfolio return, benchmark delta, drawdown and risk.

First one-factor test: vary only the expected *gross* entry-edge threshold. Fix generator, exogenous prices, data rights, model, simulation cost, maximum size, parameter search budget and random seed; compare baseline vs intervention. It will legitimately change which trades occur, not magically change market prices. Report changes in turnover, missed winning trades, cost drag and final NET equity; negative results remain retained. Do not confuse a shifted correlated metric with causal improvement.

Once single-variable effects exist, pre-register a 2x2 factorial with two factors A and B. Compute the interaction I_AB=Y11−Y10−Y01+Y00, where every Y is the exact same net portfolio outcome in the same synthetic world. Freeze factor counts and account for multiple comparisons. Changes to risk/cost/source rights remain outside any candidate's authority.

On correct after-outcome development labels, feedback becomes only a reviewed **correction proposal**. It cannot directly mutate Genesis or access holdout truths. Future approved genuine model iteration must compare (1) frozen deterministic benchmark, (2) authentic Genesis before, (3) Genesis after an independently approved memory correction, and (4) memory reset, on paired NEW development cases; report both factual mistake recovery and economic objective delta. Weight updates need separate permission and actual optimizer/checkpoint receipts.

## 6. From chosen synthetic world to stable market-like tests

Step A: transparent, chosen DEVELOPMENT generator with explicit predictable mechanism and independent no-edge/null controls. A synthetic designed to be learnable can demonstrate the pipeline, but not stable alpha. Preserve all failures and count costs on every attempt.

Step B: freeze mechanism, tune candidate on development only. Run point-in-time 864-bar episodes, $1000 balance, $100 max new notional, one long/flat, fee10bps+slip5bps per side+fullspread10bps. Economic objective is after-cost >=$50, not a ratio target.

Step C: expose new development regimes and independent stress (volatility, trending vs mean-reverting, sudden changes, spread/liquidity shocks) and compare equal risk. Do not read final holdout or change its generator after checking outcomes.

Step D: independent reviewer-owned sealed confirmation only after registry/risk/inference/learning gates; run 15 worlds exactly once. Founder empirical >=10/15 each >=5% remains; an additional IID-only 95% lower-bound >2/3 stability standard requires >=14/15, but IID MUST be justified. Generalization to different market or distribution remains unmeasured until independently tested.

The preceding SA01 development fixture set produced 0/15 +5% wins for one causal momentum control and 9/15 feasibility with future knowledge; that exercise is diagnostic and not an independently calibrated confirmatory world distribution. Do not silently choose easier worlds because this result failed.

## 7. Acceptance and next integration

This PR's only claim is reproducible metric arithmetic, dependency graph and developer-only correction proposal:
- 88 graph nodes with canonical metrics, recursively grounded leaves, no missing/cyclic edges, explicit type/polarity/source.
- Unit/adversarial checks for R, PF, expectancy, peak-to-trough MDD, turnover, side-signed deviations, insufficient daily sample, no-trade/zero-denominator, NaN, cash reconciliation and protected-label denial.
- Versioned module emits decimal strings, unknowns and explicitly no promoter authority, not false proof of learning.
- No modifications to frozen vendor168 files or existing runtime, no external data, model weights, GPU, live trade or spend.

Next MTRUTH-02: attach an independently checked adapter from original StrategyIterationLedger/1 + StrategyFailureAudit/1 and I03 ResearchEnvelope into this decoder; attach per-primitive source event hashes and verify all costs without double-counting. Next MTRUTH-03: genuine model truth prediction + approved development correction receipt. Next MTRUTH-04: ex-ante 1-factor/2x2 experiments and untouched reviewer sealed evaluation.

Current status: SOFTWARE CONTRACT WORK, not stable 5% success, not an authenticated learning effect, not independent scientific evaluation.
