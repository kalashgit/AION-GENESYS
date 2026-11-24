# Genesis +5% synthetic mathematics and falsification ledger

**Status: diagnostic implementation, not profitable results or real model learning.** Base: verified I03 SHA 348ec8c96a873ef94bf048502bba5a43be4edbac. External I04 custody remains BLOCKED.

## Source hierarchy

- Founder challenge: 72 hours, 864 consecutive completed five-minute bars, $1,000 initial cash, $100 maximum per new position, one long/flat, no leverage; original-capital target +$50 net. See campaign master and O14 issue #60.
- Notion GENESIS TERMINAL MATH PROOFING 1 and 2 prescribe G0–G3 quarantine, costs, walk-forward, multiple-testing, stress and holdout, but their illustrative bar-return code does not correctly account for a 10%-capped deployed position.
- Founder metric contract: portfolio net return, completed entry-exit round trips, learning A/B separate. The previously published October result is -5.910440%, 144 trips with no observed learning improvement.
- Public Oracle Lab registered trial is an 864-bar passive 10%-capped synthetic cost diagnostic, not evidence that a Genesis intelligence model reached the target.

## Capital identity and exact threshold

Starting wealth E0=1000, target end wealth >=1050. For all-in entry notional B <=100, fee f = factor*10/10000 per side and adverse execution price a = factor*(5 slippage + 5 half spread)/10000:

- Entry quantity q = B/(entry_mid*(1+a)*(1+f)).
- Cash decreases by B, not by portfolio wealth.
- Closed-trade sale proceeds = q*exit_mid*(1-a)*(1-f).
- Trade PnL = B*[(exit_mid/entry_mid)*((1-a)*(1-f))/((1+a)*(1+f))-1].
- Exact break-even gross move = ((1+a)*(1+f))/((1-a)*(1-f))-1.
- Break-even price move is 0.4008012% at 1x, 0.8032096% at 2x, 2.0201510% at 5x. The historical 40/80/200bps approximation differs slightly.

If n full-size closed trades have the same return and there is no open position or overlap, required gross price move:
r_required = (1+50/(n*B))*((1+a)*(1+f))/((1-a)*(1-f))-1.

At n=144, B=100, 1x costs, r_required = **0.749415%** per trade; at lower actual B the hurdle is higher. This formula is illustrative, not a replacement for the actual cash/quantity ledger.

A return of 5% on the $100 position is approximately **0.5% of the $1000 portfolio**, before costs. The Notion illustrative expression position*asset_return implicitly treats the position as 100% of portfolio wealth, which is incompatible with our rules unless weighted by true position value. A signal shift by one bar does not cure this economic denominator error.

## Mathematical impossibility checks

No causal strategy can guarantee +5% across every synthetic world. In a zero-edge martingale world with nonzero friction and bounded positions, positive-turnover expected PnL is negative under the model assumptions. Conveniently programming a predictive synthetic signal creates a demonstration environment, not proof of generalization. Preserve separate honest no-edge negative controls, regime shocks and cost stress, even when the target fails.

Require a registration of the confirmatory world distribution before training/tuning. In that distribution a set of 15 sampled worlds must be IID or have an explicitly registered dependence adjustment. Holdout seeds/labels inaccessible to candidate developer. Use separate adverse/null calibration cases without secretly dropping them from or adding them to the confirmation population. Include a cost-constrained clairvoyant upper bound only as an explicitly **non-causal feasibility bound**, not a strategy result.

## Replication and stability

The founder's observed replication gate is >=10 successes in exactly 15 unseen synthetic worlds. At 10/15, the one-sided exact binomial 95% confidence lower bound for the common IID success probability is **0.422556**. That does not scientifically establish true success probability >=2/3.

A separate stronger 95% stability gate requiring lower confidence bound >2/3 would require >=14 successes in 15 IID worlds (13/15 gives ~0.636558, 14/15 ~0.720604). These are **two different gates**, not a changed founder goal. Correlated seeds/regime fixtures invalidate naive binomial confidence; report NOT_ESTIMABLE and effective independent blocks instead of claiming IID. A local self-reported SHA does not prove a holdout was sealed.

## Engineering order with falsifiable outputs

**M0 — Mathematics guard and adversarial unit tests (this branch).** Independent stdlib Decimal account: real cash, <=100 entry cost, one position, no leverage, next-open execution, open-position marked to exit at end, exactly 864 contiguous UTC five-minute bars, completed trades separate. Compute fixed-intent 1x/2x/5x, analytical threshold, prefix invariance and IID-conditional binomial lower bounds; always label test output LOCAL_SYNTHETIC_RECOMPUTED_UNVERIFIED_CUSTODY. Reject missing bars, missing rights, stale timestamps, overlapping positions, NaNs, over-budget orders, duplicate world inputs and unregistered cost factors.

**M1 — O07/S03/O08 evaluator quality.** Integrate this math as an independent checking invariant inside the actual simulator, not a self-certifying substitute. Add tick/lot precision, liquidity, price impact, partial fills, stop gap handling, realized/unrealized PnL, risk and separate reviewer signatures. I04 outside reviewer-owned evidence custody is still blocked. No operator/model can bypass risk or move the holdout.

**M2 — Genesis learning falsification.** Once permitted genuine inference is configured, compare locked unchanged Genesis baseline, non-learning deterministic control, candidate without memory adjustment, and candidate with approved corrective memory change, with the same causal observations and exogenous worlds. Freeze 3 strategy families and at most 12 total parameter configs per preregistered study. Count every attempted parameter/seed; no post-OOS tuning. Compute LE-A/LE-B only from compatible genuine iterations, never from identical replay of unchanged parameters. Do not mock a model and call that learning.

**M3 — Temporal and economic validity.** Fit features/scalers/regime thresholds on strictly past prefixes. Rolling/expanding walk-forward with purge/embargo >= label horizon; maintain stitched OOS equity. All costs include 1x, 2x, 5x stress, compare against cash, 10%-capped passive and 100%-passive (informational separate-exposure). Enforce positive conservative net utility before trade, min event count only for inferential precision (do NOT force bad trades in no-edge worlds). Track paired gains, drawdown, cash exposure, sample multiplicity, Holm correction, null false-positive rate and every adverse result.

**M4 — Reviewer sealed 15-world run.** Registration freezes code/model/strategy/risk/generator and final 15 independent holdout worlds. Evaluator-only labels/keys, one access per world, tamper-evident receipts including all failures, identical original capital and costs. Distinguish observed >=10/15, statistically stable if assumptions hold, and independently validated learning attribution. None of these are currently achieved or proved by M0.

## Corrections to Notion illustrative proof before integrating

1. Replace portfolio return = binary_position * price_return with a full cash/quantity/executable liquidation ledger.
2. A final one-bar signal shift alone is not enough: feature construction and normalization must be point-in-time, with future perturbation and prefixes.
3. Ineligible-trade rejection must retain the actual result and explicit rejection status; never silently substitute zero return.
4. An arbitrary minimum 10–20 trades is a precision/quality threshold, not a reason to force churn. A valid no-trade policy returns 0%.
5. An open position is not a completed round trip but is counted at conservative end liquidation in the final portfolio; report both.
6. A self-hashed result is not an independent scientific receipt. I04 custody signature isolation needs an independently held reviewer key.

## Reproduction, boundaries, and status

Run: python -m unittest discover -s tests/research_math -v
Run: python -m compileall -q research_math

M0 uses owned synthetic fixtures only; no network, model download, external data, training, transaction or cost. Its simplified constant-cost ledger explicitly **does not** model instrument-specific volume impact, min-lot size, funding, token tax, or all price-path complexities; those are M1 dependencies. Read-only evidence statuses may not be upgraded.

After an exact SHA passes tests, mark only MATH_DIAGNOSTIC_TESTED, never 5PCT_ACHIEVED, MODEL_LEARNING_VERIFIED, SEALED_HOLDOUT_PASS or LIVE_APPROVED.

Related: private campaign issues #16 #17 #28 #33 #34 #36 #42 #48 #50 #51 #59 #60; public Lab campaign registration.
