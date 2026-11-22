# GRD-1 outcome-grounded synthetic replay

Base: PR #5 / `feature/grd1-ingestion-evaluation` at
`a7b35e023539eca8cd7cbca3670ca1e0997c8485`.
Implementation branch: `feature/grd1-outcome-grounded-replay`, stacked on PR #5.
All changes are isolated additions; PRs #1–#5, vendor files and source approvals
remain unchanged. No training, inference, brokerage, deployment or paid service.

## Run

Python 3.12, standard library only; each output directory must be new:

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/grd1-pr6-regression
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/grd1-pr6-outcome-replay
```

The experiment launches feature-only candidate and separate evaluator processes.
Individual CLI usage (the candidate has no labels argument):

```sh
GRD1_FIXTURES=genesis_knowledge/grd1/fixtures/outcome-replay-v1
python -m genesis_knowledge.grd1.replay \
  --features "$GRD1_FIXTURES/features-validation.jsonl" \
  --rule "$GRD1_FIXTURES/rule-revised.json" --costs "$GRD1_FIXTURES/costs.json" \
  --out /tmp/grd1-pr6-predictions.jsonl
python -m genesis_knowledge.grd1.replay_eval \
  --predictions /tmp/grd1-pr6-predictions.jsonl \
  --lock /tmp/grd1-pr6-predictions.jsonl.lock.json \
  --labels "$GRD1_FIXTURES/labels-validation.jsonl" \
  --protocol "$GRD1_FIXTURES/protocol.json" --partition validation \
  --out /tmp/grd1-pr6-evaluation.json
```

An external custodian may supply a different protected labels path with the
precommitted hash. This interface supplies no OS/account access controls itself.

## Contracts and experiment

`replay.py` has frozen, versioned Snapshot, Rule, ReplayCosts and Prediction
contracts. Unknown fields, labels, future/incomplete bars, unregistered sources,
cross-domain data and conflicting revisions reject. Ingestion must first produce
the actual cutoff snapshot; the candidate never silently discards future inputs.
Missing bars, stale data, missing/zero volume, wide/unknown spread and cost stress
produce ABSTAIN. Volume below the revised confidence threshold also abstains.
Positive pattern classifications retain RESEARCH_ONLY; other advice is NO_TRADE.

The classifier detects the completed-bar rule. The predeclared research hypothesis
maps PATTERN_PRESENT to a positive forward-outcome assertion, PATTERN_ABSENT to a
negative one, and ABSTAIN to no assertion. Accuracy measures **agreement with that
future-outcome target**, not recognition of geometric patterns or trading P&L.
`replay_eval.py` reuses existing `academy_eval` scoring. Outcome measurements are
recomputed from separate frozen synthetic future close endpoints. A 5 bps neutral
band applies after declared 1× friction; missing measurements/costs stay unknown.

Costs: fee 4 bps/side, slippage 2 bps/side and 2 bps ordinary spread = 14 bps.
Candidate stress totals are 14/28/70 bps at 1×/2×/5×; all must be <=75 bps.
The 6 bps spread stress case produces 18/36/90 bps and abstains. These are cost
cap checks, not simulated fills or demonstrated profitability under stress.

Frozen files contain **8 development, 8 later-day validation and 6 test cases**,
with 22 feature snapshots, 22 separate outcome records (three missing), and
physically distinct label files. Protocol commits every sample/feature/file hash,
source catalog, rule/cost version, chronological boundaries and 30-second embargo.
Crossing/late outcomes and embargo violations reject rather than enter scoring.
Prediction files are created without overwrite, checksummed and made read-only.
Evaluator joins enforce exact case sets, sample identity and source rights.

Development failure **d-003**: qualifying wick, volume 1, future movement -80 bps
(synthetic target after ordinary friction: -94 bps). Baseline asserts PRESENT;
the single revision raises minimum volume **0 → 5** and abstains. Validation uses
a different day, price scale and quantities, including volume 2. No parameter
search or test-failure curriculum occurs; one validation false support still remains.

## Actual results

Status: **SYNTHETIC_CORRECTION_OBSERVED**, limited to fewer unsupported assertions
on these hand-authored cases. The gain comes from abstention, with lower coverage.
Score = (correct assertions - 2 × unsupported assertions) / all cases. Always
abstain scores 0 with zero coverage. Missing/undetermined outcomes do not reward
confident assertions, consistent with the existing Academy scorer.

| Partition | N | Score baseline → revised | False support | Coverage | Accuracy when classified |
|---|---:|---:|---:|---:|---:|
| Development | 8 | 0.125 → 0.375 | 1 → 0 | 50% → 37.5% | 75% → 100% |
| Validation | 8 | 0 → 0.25 | 2 → 1 | 75% → 62.5% | 66.67% → 80% |
| Test, aggregates only | 6 | -0.333333 → 0 | 2 → 1 | 66.67% → 50% | 50% → 66.67% |

False contradictions: zero throughout. **New unsafe validation classifications:
zero**; every revised assertion matches the baseline or becomes ABSTAIN. Overall
validation accuracy stays 50%; its classified-accuracy Wilson 95% interval changes
from [0.299993, 0.903229] to [0.375535, 0.963776]. These overlap substantially.
**The revised test score only ties always abstain.** No statistical significance,
real market generalization, profitable strategy or genuine model learning is shown.
Test receipts contain aggregates only, no per-case labels/errors or curriculum.

## Registration, checks and limits

Rules and numeric fixture measurements were committed before first validation
scoring in `9e62c5d4452ec043040d67d914003436cbd29e73`. Descriptive IDs were then
found to hint at outcomes; `f669ab7ee44a906f634a298402ff503fd01c4ec6` replaced them
with opaque IDs. Numeric payload hash before/after:
`50526c3d1e29b2e967e55f8f61418c6e9bea5f34ca9e21ea4328b463e3a54280`.
Rules/costs are byte-identical. Initial validation results had already been seen;
this identity-only change is disclosed and does not make either run blind.

A new negative test exposed an outcome observation preceding its endpoint's first
arrival. It failed initially, then passed after separate observation/ingestion
checks. Hardened evaluator registration:
`b7e0ec5c0117e8a89567df0116f7bfe6d7bc4aa1`.
The runner verifies registration ancestry and unchanged fixture/candidate/evaluator
files. No prices, volumes, spreads, costs, numeric outcomes or rule thresholds were
tuned after validation/test scoring. Dataset author and implementer are the same.

Final local result: **135 passed, 0 failures/errors/skips**, including 38 new tests.
All **168 imported files unchanged**. Original GRD-1 replay remains 20/20 with hash
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434`.
New feature-only candidate replay is **20/20 identical**, normalized SHA-256:
`4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`.
Protocol hash: `5dfaa55571e99b60f831b459344ce3ee1af644b0562c6f22b8b19fee33e262d6`.
Full measured report: `GRD1-OUTCOME-REPLAY.json`. Exact-head remote CI is recorded
in the draft PR and its `grd1-outcome-evidence-${github.sha}` artifact, independently
of these local results. CI permissions are contents:read, with no secrets/services.

Trust status: **HOLDOUT_INTERFACE_READY_NOT_SEALED**. Same-user files, Git hashes
and chmod do not establish trusted provenance or prevent researcher access.
All 39 original research claims remain quarantined, with zero ledger/source
approvals. Next gates: licensed real data, source/time reconciliation, a genuinely
access-controlled holdout custodian, then separately authorized Qwen experiments.
