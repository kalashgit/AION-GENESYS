# Campaign 3 — Scientific research and continuous improvement

**Implementation contract, not evidence of a working learning loop.** [S01–S12 backlog](../campaign/engineering-backlog.json), [master audit](MASTER-ENGINEERING-CAMPAIGN.md), [system tests](END-TO-END-ACCEPTANCE-TESTS.md). Preserve existing lab `oracle_lab`/`campaign` synthetic harness and private `genesis_knowledge` research. Public lab remains synthetic-only; private experiment execution and proprietary evidence stay private.

## 1. Current state matrix

| Requirement | Classification | Evidence / missing gate |
| --- | --- | --- |
| Pinned research skills | Existing and verified (inventory only) |12 SKILL.md on public main, PR1 merged; not runtime scientific capability |
| Skill dependency closure | Implemented only in a draft pull request | lab PR18 adds4 packages/auditor; S11 integration gate |
| Deterministic864 synthetic fixture and passive comparators | Implemented only in a draft pull request | lab PR2 inherited by PR19;43 lab tests locally pass at PR19; not market data |
| Aggregate evidence bridge | Implemented only in a draft pull request | PR7 FounderMetricSummary/1→OracleEvidenceIntake/1, source assertions not independent verification |
| Bounded experiment controller | Implemented only in a draft pull request | PR10 fixed3 cost trials, no model, no new strategies, no real data; S02 generalization |
| Independent liquidation arithmetic | Existing but incomplete (draft) | separate evaluator function uses Decimal but same process/identity and synthetic data; S03 |
| Cross-run receipt journal | Implemented only in a draft pull request | PR19 bounded JSONL, locks/fsync/hash/HMAC and idempotence; not protected external custody, missing durable deployment |
| Chronological/purged fixture evaluation | Implemented only in a draft pull request | GRD dataset/replay, same-account labels, known exposure caveats; S04 |
| Autonomous hypothesis registration and correction | Planned but not implemented | current registration fixed, memory proposal approval false; S01/S02/S06 |
| Sealed independent evaluation | Blocked by external dependency | named custodian/identities/private storage/fresh datasets required; S04/S10 |
| Champion promotion, multiplicity controls, full stress | Planned but not implemented | some existing descriptive bootstrap/cost stress; S05/S07/S08 |
| Reproducible model-to-memory-to-next-version gain | Planned but not implemented | E2E-01/S12; neither repeated fixture nor journal entry proves improvement |

## 2. Scientific firewall and immutable lifecycle

`Hypothesis → Preregistration → Experiment → Independent Evaluation → Failure Investigation → Evidence Memory → New Hypothesis`.

Genesis proposes a bounded template/parameter hypothesis with null, mechanism, endpoint and prior evidence. Registry validates and freezes the full spec **before** output/holdout access. Controller enforces rights/resources and executes immutable candidate in a no-network sandbox. Separate evaluator owns test labels/key, verifies all attempts and economic/intelligence results, and signs receipt. Failure investigator sees only permitted development diagnostics or aggregate held-out receipt. Memory reviewer admits scoped evidence delta; next hypothesis references prior finding. Candidate cannot rewrite registry/evaluator/rights/risk or self-promote. Negative/aborted/invalid outcomes are first-class.

Job states: QUEUED→ADMITTED→RUNNING→EVALUATING→COMPLETE, with FAILED/CANCELLED/BLOCKED/EFFECT_UNKNOWN. Registration state and job state differ. A scientifically valid negative result is COMPLETE with negative verdict, not a software crash. Worker crash yields FAILED/partial evidence; missing coverage INVALID; inadequate power INCONCLUSIVE. Scientific verdict and engineering readiness are independent fields.

### Proposed core contracts

* **Hypothesis/1:** ID, author role/model hash, claim/null/mechanism, population/window rule, primary endpoint/direction/minimum relevant effect, bounded candidate template, prior evidence IDs, unknowns.
* **ExperimentSpec/1:** hypothesis hash; code/model/prompt/memory/strategy/cost/risk/simulator/environment hashes; licensed data IDs/checksums/availability assumptions; split and exposure manifests; arms/control/exposure matching; seeds; all metrics and one primary family; trial/access/compute caps; stopping/invalidity rules; preregistration receipt.
* **ExperimentEvent/1:** run/sequence/type/time/principal/input/output hashes/previous hash/idempotency key. Hash chain anchored by independently held receipt; same writer can otherwise rewrite a chain.
* **EvaluationReceipt/1:** spec/input/output/evaluator hashes, checks, metric values/units/denominators/intervals, failed gates, evidence class, independence/custody level, limitations, verdict, reviewer key ID/signature.
* **EvidenceLearningRecord/1:** receipt refs, claim and counterevidence, causal status, valid-negative label, permitted scope/expiry, proposed memory delta, independent approval, `weights_updated:false`.
* **EvidenceBundle/1:** exact reproducible commands, locks, raw/normalized artifact references under rights, every trial/error, access history, receipts, release and approved deltas. Public exports require declassification, not mere removal of API keys.

Amendments create new versions/IDs with exposure at time of amendment. A preregistration after seeing outcomes is EXPLORATORY_POSTHOC and cannot be renamed prospective. Registry rejects mutable filenames as identity unless bound to bytes. Independent signing proves custody/integrity under stated key policy, not that a market model is correct.

## 3. Controller and resource admission

Use private `research_controller` around existing fixed lab interface; no duplicate trading simulator. Tools accept registered artifact IDs, not shell commands. Worker inherits minimal environment, no broker keys/network, read-only code/input mounts, private output sandbox and separate evaluator channel. Launch checks dataset purpose, capability expiry, artifact allowlist and reserved budget before effect. Default1 active job,3 trials,600s wall,300CPU seconds,2GiB worker memory (model process separately budgeted),100MiB outputs. Model calls <=6/12k tokens/task and proposed external paid budget0. Reserve before launch; log actual wall/CPU/RSS/tokens/API/disk/cost/price-table version, with unknown cost marked unknown. Exhaustion cancels, saves partial evidence and stops further proposals.

Outbox/lease handles retries. Effect-unknown evaluator submission reconciles by immutable request ID; never blindly repeat. Queued tasks retain composite release and rights refs; revoked rights cancel before resume. Schedule only after reviewed merge/activation; no background operation enabled by documentation. Scientific controller and GitHub CI scheduling are separate: CI's synthetic schedule cannot imply continuously operating Genesis.

## 4. Chronology, leakage and independent custody

Every example has feature interval, maximum feature availability, label interval, scenario/source/instrument cluster and rights. Split chronological train→validation→sealed test; never randomly shuffle financial time. Preprocessors and feature selection fit only training. Purge training labels overlapping validation/test; embargo at least registered max target horizon where carryover dependence requires it. Warmup may read strictly preceding features, never labels or scored capital. Purging/embargo are justified by intervals/dependence; they do not cure a previously exposed holdout.

Evaluator account/mount alone contains labels and final batch; proposer is tested unable to read it. Same researcher/admin with all credentials is not genuine independent custody: label INDEPENDENCE_NOT_ESTABLISHED until independent reviewer controls access. Return only registered aggregate scores after lock; do not leak per-case final labels/errors to curriculum. Record all accesses, including accidental reads and exports. Burn compromised batch; preserve its outputs exploratory and obtain genuinely fresh authorized evidence. Obscured IDs are necessary but insufficient; fixture IDs previously hinting labels remain disclosed history.

Existing May–October2026 strategy months and inspected synthetic fixtures are exposed diagnostics. “Previously uninspected retrospective” is weaker than secured holdout and becomes exposed when read. The original archive intake's quarantined/future-timestamped claims remain rejected until actual source/time reconciliation; elapsed time never automatically admits them. Existing Binance private backtesting permission does not cover ML training, and Coinbase restrictions remain enforced.

## 5. Simulators, adversaries and economic evaluation

Existing deterministic Decimal portfolio/replay is baseline; versioned extension consumes immutable event prefixes.20/20 matching normalized decisions/fills/equity per same spec verifies reproducibility, **not20 independent samples**. Seeded stress simulates volatility clustering, trend/chop transitions, crash/rebound, gaps, depth withdrawal, quote crosses, latency/partial fills, data outages, shock costs1x/2x/5x and ambiguous OHLC stop/take. Parameter/seed matrix preregistered; preserve failures. Stress efficacy on synthetic markets proves software behavior, not real profitability.

Evaluator independently reconstructs event-level cash, units, fees, residuals, net liquidation, realized/open PnL, completed pairs, drawdown/exposure/turnover, primary endpoints and benchmarks. It verifies source checksums/receipt/rights but does not infer legal truth from a self-attested field. No-trade and passive controls mandatory; full100% passive separately labeled versus100 max entry cap. Fair controls share calendar/warmup/risk/cost/fill/preprocessing; compare exposure and return volatility rather than silently equating nominal start capital. Fixed-action zero-cost decomposition is diagnostic; full-policy altered-cost rerun is a separate comparison. Actual quote/broker measurements and assumed costs remain distinct.

Intelligence evaluator independently scores evidence correctness, calibration, coverage, unseen grouped tasks and regression under frozen prompt/model/memory/tool versions. Blind reviewer rubric supplements deterministic source/constraint checks; an LLM judge cannot alone approve its own challenger. Protected market test labels never enter agent memory or training.

## 6. Multiple testing, power and promotion

Fixed confirmatory family: register candidate/config/seed count, one primary endpoint, minimum relevant effect, alpha0.05, sample/block plan and fixed stop. Use paired block/group bootstrap with block size chosen on development and reported sensitivity;1000 registered draws default. Holm correction across fixed confirmatory candidate family. Adaptive search is exploratory and needs a fresh held-out confirmation batch; alpha-spending/sequential methods require their own preregistered statistical design, not an informal peek rule. Deflated Sharpe/PBO diagnostics are optional only with sufficient suitable trials and assumptions; no magic overfitting cure. Under10 independent blocks means inference not estimable unless justified preregistered alternative. A72h series may give engineering/economic path outcome but weak statistical generalization evidence; no annualized Sharpe certainty.

Champion/challenger gates: technical validity, rights, full failed-trial accounting, independent custody, fresh primary endpoint and calibration/regression checks, cost/risk stress, and reviewed decision. Intelligence primary paired CI>0 with zero critical safety regression; economic research promotion needs positive net utility CI against cash/risk-matched comparator across enough new windows plus drawdown policy. Reduced loss alone does not pass profitability gate. Eligibility can be INCONCLUSIVE. Promotion changes only research champion pointer; never order permission. Any model/prompt/memory/evaluator/risk change binds a new composite release and triggers appropriate regression.

## 7. Failure attribution and learning effectiveness

Classify data, availability, feature, regime, model, entry, exit, costs, risk, software and unidentified failures. Each record lists candidate causes, confounders, discriminating test, evidence and identification status. Known planted synthetic interventions support causal checks; retrospective accounting supports conditional decomposition, not universal causal effect. Missed gains/avoided losses computed only for preregistered feasible alternatives with same capital/decision-time knowledge/liquidity/costs. Hindsight optimal path is an upper bound. Preserve opportunity coverage to prevent abstain-everywhere “intelligence gains.”

Measure learning with fresh frozen comparisons: unchanged baseline versus approved memory delta (same weights/prompt); reasoning/prompt delta (same weights/context); actual adapter (all surroundings fixed); regression suite and negative controls. Store both benefits and new errors. LE founder formulas are separate descriptive scorecards; don't label all version changes training cycles. If no improvement, record null result and new question; no infinite retuning against same final batch.

## 8. Persistence, reproducibility and first slice

Private store retains immutable specs/artifacts/events/accesses/receipts and reviewer-signed head. Lab PR19 is migration input for synthetic receipt history, not the future sole database. No GitHub artifact alone supplies cross-run protected persistence. Retention respects source rights and privacy; tombstone/revoke derived usage and keep permissible hashes/audit rationale, not restricted raw bytes forever.

First complete synthetic loop must include actual Genesis inference, immutably registered proposal, authorized no-network simulation, independent signed evaluation, reviewed evidence memory, frozen-base fresh comparison, Oracle trust display, denied unauthorized execution, restart and independent reproduction. [E2E-01](END-TO-END-ACCEPTANCE-TESTS.md) is mandatory. Later historical/forward confirmation adds evidence classes without changing earlier synthetic history. S12 bundle independently reproduced on clean host; model replay can use captured outputs for deterministic pipeline reproduction while actual inference rerun reports stochastic/hardware tolerances separately. Never claim bitwise reproducible GPU training or future profit from backtest reproducibility.
