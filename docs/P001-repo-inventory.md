# Project Oracle — P001 repository inventory

Audit date: 21 November 2026 (UTC). Status: **audit delivered; terminal source/deployed commit BLOCKED**. P002 may produce architecture documents, but terminal integration must wait for the missing source mapping. No application code, remote branches, deployments, production resources, credentials or trades were changed. Local detached worktrees and audit artifacts only.

## 1. Decision for the next work unit

The reusable AION implementation lives in **`kalashgit/Tradeflow-Lite-MVP-` research branches**, mainly `research/aion-v06/`. It is a synthetic contractor/causal-learning research harness, not a market engine. Scenario generation, bounded Academy learning, GML data/training pipelines, ASIL routing/safety contracts and Qwen integration have executable implementations and evidence, with material limitations below.

**The actual AION Trading Terminal source and its deployed commit were not located.** Do not replace its chart, migrate repositories, connect a broker, or claim terminal functionality on the basis of the supplied images or proposed architecture. Required missing input: the terminal's accessible repository and ref/subdirectory (or local source path), plus its deployed URL and hosting project/version metadata. No credentials are needed for this mapping.

`AION-GENESYS` is not literally without commits: `main` is `849b80191d747607ac26490161e9c0328dca4daf`, whose complete tree contains only **`README.md` (14 bytes)**. It has no working application, dependency manifest, tests or build entrypoint. GitHub's repository-size value of zero must not be confused with absence of a commit.

## 2. Specification and audit scope

Technical authority: [AION GENESYS : Project Oracle folder](https://drive.google.com/drive/folders/1VWkIpM_Y8NxW285Zp5Co38wtWNb_fCGv), documents 11–17. Readable snapshots are in `oracle-audit/specs/`; source metadata is in `oracle-audit/evidence/specification-index.json`.

| Document | Verified source | Governing requirement |
|---|---|---|
| 11 — Open-Source GitHub Reference & License Register | [11](https://docs.google.com/document/d/1X1DBLhWDfC_ixHFhTz4rzmFpVNOIqPpN5sAtOHxoj74/edit) | Reuse before replacement; exact versions/licenses and acceptance evidence |
| 12 — Official API, Data Feeds & Operational References | [12](https://docs.google.com/document/d/14ySwMUwgaZSSCrU-wQULZLF5CWSWiFPgYAwOaeUEvWc/edit) | Reference feed versus broker quotes; one source/symbol; no credentials/live orders |
| 13 — Reference Architecture, Runtime & Decision Records | [13](https://docs.google.com/document/d/1sjqrBoJcyG9U-PJxTMHoilBtam-aLTIyYYkI0eEHX-8/edit) | Deterministic hot path, async Genesis, modular monolith |
| 14 — Event Schemas, Database Design & Service APIs | [14](https://docs.google.com/document/d/1M0Ha65x_ii6JQxLW9wAEYJ-KRhBCRUJcGeWqzAEY8r4/edit) | Provenance, as-of boundaries, gaps/revisions, declarative strategy DSL |
| 15 — Engineering KPIs, Reliability SLOs & Research Gates | [15](https://docs.google.com/document/d/1GxZBTCaKR8PEAGGIQXoOcPeQ24TUNgehgwdveIDajsU/edit) | Zero fabricated data/look-ahead/broker writes; 20/20 replay; sealed evaluation |
| 16 — Two-Day Execution Plan | [16](https://docs.google.com/document/d/1ZK_0v4iH58nZ4neMCHRx82srfiz_LFVaGDrJsHjD2n0/edit) | Small verified vertical slice; explicit blockers override schedule |
| 17 — Codex Prompt Queue, Work Units & Verification | [17](https://docs.google.com/document/d/1o-hlw8NQNuL9IeG98ej5TBrN6Y4AWD0Xfl3I9chTfqs/edit) | P001 audit only; P002 foundational ADRs; no restructuring/merge/deploy |

Also read documents [03](https://docs.google.com/document/d/1BEUvKQGI2x4hsVJW7SVarCducvG-R-Rq-akbtnW7sNo/edit) and [05](https://docs.google.com/document/d/1gb-sz7A8N8S-gHE65b9CDA2M03OSDaAuB4JAJCkWdBQ/edit), because P002 names them. They describe the intended terminal; neither supplies a verified terminal source path. The vision-board images establish visual direction, not implemented features or achieved KPIs.

Discovery covered all **24 repositories returned by the connected GitHub account**; the next offset returned none. All **92 Tradeflow remote branch tips** were scanned for terminal-related paths and tracked-text matches (`klinecharts|coinbase|etoro|trading terminal`), with no matches. Twenty-nine AION/research/Claude branch tips received path inventories; source inspection and local execution focused on the pinned refs below. Historical commits/deleted refs and other unconnected accounts were not exhaustively searched. GitHub default-branch code search for `klinecharts user:kalashgit` also returned zero, but that search alone cannot establish absence on other branches.

## 3. Repository and deployment inventory

| Repository/ref | Exact identity | Observed contents and disposition |
|---|---|---|
| `Tradeflow-Lite-MVP-`, `main` | `488f1395da1bd804e0c355cc1eeb9fd79c6abbf6` | 16 tracked files; root `app.js`, `index.html`, `style.css`, `sw.js`; duplicate `Public/` assets; `package.json`, `wrangler.jsonc`. Contractor application skeleton, no terminal or research source on this ref. |
| `AION-GENESYS`, `main` | `849b80191d747607ac26490161e9c0328dca4daf` | README only. No build/test command. |
| `Tradeflow-Lite-MVP-`, Academy | `bfe2ec106060473c7631e8d623a779e5f82f78e9` | Primary inspected Python research snapshot; local `oracle-audit/academy/`. |
| `Tradeflow-Lite-MVP-`, corrective experiment | `e00f2780b15180a66eb944db2abe822e63c8799d` | Qwen corrective experiment; local `oracle-audit/correction/`. |
| `Tradeflow-Lite-MVP-`, operational loop | `9606d722eeb9dedf042a7751b381896c4091c6dd` | Latest inspected Genesys-to-TradeFlow command bridge and remediation intake; local `oracle-audit/operational/`. This is not a trading terminal. |
| `ai_mentor`, default tree | tree `5c33744914521853d81df299bbbe2efaeae50591` | 47 tree entries; no terminal/AION/chart-related path match; not built/tested. |
| `NEWGEN`, default tree | tree `1eca491d6cee1eac5d13f540170bd025d0287304` | One tree entry; no terminal path. |
| `ProjectLight`, default tree | tree `3b96d34dbcbeb25e595e164b786627093986315f` | One tree entry; no terminal path. |
| `ai_agency_operator`, default tree | tree `44ddc3b29b8c1ed967292b99dfa4e7fbabc6fbb6` | One tree entry; no terminal path. |
| `llama.cpp` | Connected fork, default `master` | Runtime candidate, not evidence of an Oracle application; not cloned/built. |

Supplemental identities explicitly marked **tree** are Git tree SHAs, not asserted deployment/commit SHAs. Full connected repository metadata is retained in `oracle-audit/evidence/repository-list.json`; unrelated retail, games, job and construction projects were screened by metadata rather than audited as Oracle implementations.

### Hosting checks

Read-only Cloudflare inventory returned 25 Worker scripts and 3 Pages projects. Vercel returned 21 projects, without a continuation token. Neither visible list identified an AION Trading Terminal. Generic Worker names were not treated as proof of what they run; their source was not downloaded. Absence from these lists does not prove the terminal is absent from every host/account.

The relevant Cloudflare Pages project is **`tradeflow-pr16-build`**. Its latest record `46d17ff3-d945-4030-88db-c7ebd3f04a8f` references `9606d722eeb9dedf042a7751b381896c4091c6dd`, but has **`is_skipped: true`, `skip_reason: branch_config`, queued/idle stage, and `canonical_deployment: null`**. This is not a successful deployment and cannot identify the deployed terminal commit. The separately deployed BJJFLOW project is unrelated. No production version was altered or invoked.

The GitHub connector rejected the deployments endpoint with HTTP 400. That read supplies no negative deployment evidence. Hosting observations are in `oracle-audit/evidence/deployment-discovery.json`. **Terminal source path, deployed SHA, KLineChart version and terminal build/test commands remain UNKNOWN.**

### Ownership and branch preservation

Repository owner is `kalashgit`. No tracked `CODEOWNERS`, root license or NOTICE file was found in the inspected Academy tree. Commit authors include kalashgit and Claude; author strings do not establish operational ownership. `AGENTS.md` assigns AI Principal responsibility for server/data/command contracts and Codex UI work, but names no independently verified Oracle maintainer. P002 must record an accountable terminal owner and evaluator owner. No remote branch was modified; all local source checkouts are detached.

## 4. Implemented versus proposed components

In this section `R/` means **`research/aion-v06/`** inside Tradeflow. Paths default to the Academy SHA above unless another ref is explicitly stated. Local tests establish implementation behavior on fixtures, not market validity.

| Component | Exact source and interface | Evidence/status | Missing Oracle capability |
|---|---|---|---|
| Scenario Factory | `R/aion_genesis/eval_v2/network_factory.py`: `generate(split,index)`, `Scenario.public_view(role,tick,tenant)`; `R/aion_genesis/gml/laboratory.py`, `academy.py` | Executable deterministic synthetic business scenarios, role views, delayed messages and partition controls. Covered by `test_eval_v22_business_network.py`, `test_eval_v23_causal_curriculum.py`, `test_gml_01.py` in the passing Academy suite. Dedicated factory ref: `956abcdc431e83fd273d1e0e7222caf92435ab37`; CI run 42921855009 successful. | No market episode adapter, provider event history, exchange calendar, OHLC engine, execution-cost simulator or market temporal holdout. Synthetic contractor receipts cannot be relabeled market evidence. |
| GML trajectory/data factory | `R/aion_genesis/gml/contracts.py`: `GenesisLearningTrajectory/1.0`, `seal/validate`; `factory.py`: `build_policy_datasets`, `build_transition_dataset`, `write_dataset`; `authority.py`, `pipeline.py` | Versioned hashes, input/outcome separation, training eligibility, dataset manifests, contamination checks, registry/evaluation mechanics. Real and fixture backend distinction exists. `test_gml_01.py` included in local full suite; 3 ML-dependent tests skipped locally. | No Oracle trajectory mapping or market outcome attribution. `global_truth:false` scoped-observation convention and synthetic `as_of_tick` need explicit translation; forbidden-key validation is not a complete semantic leakage defense. |
| Academy curriculum | `R/aion_genesis/gml/academy.py`: `Curriculum.next_batch/update`; `learning_v2.py`: `GenerationLedger`, `coverage_report`, training probes | Bounded development curriculum, coverage diagnostics and hash-linked generation lineage implemented. Hash chaining is local integrity checking, not independent custody. | Market capability families, immutable temporal datasets and independently controlled evaluator access. |
| Autonomous Academy | `R/aion_genesis/gml/autonomous_academy.py`: `AcademyBudget`, `execute` | Local 16 contract tests pass; exact-SHA CI completed two genuine CPU PyTorch learning cycles with checkpoint save/reload and idempotent rerun. It learns a causal predictor, not Qwen weights. No automatic production promotion; reused development cohort is explicitly not holdout. | Market correction loop, protected market evaluation, durable runtime hosting and external authorization. Autonomous executable skill creation remains proposed. |
| Memory/runtime port | `R/aion_genesis/runtime/contracts.py`: `ObservationV1`, `DecisionRequestV1`, `DecisionProposalV1`, `OutcomeRecordV1`, `ExperimentRunV1`; `runtime/domain.py`: `DomainAdapter.build_case/fixed_rule`; `runtime/engine.py`: `AionRuntime`, `replay`; `runtime/store.py`, contextual/relevant/domain-general memory modules | Typed Python domain port, abstention/missing-data handling, scoped SQLite evidence and replay patterns implemented; covered by runtime/memory tests. | No TypeScript market schemas, seconds-to-ticks policy, Oracle domain pack, market-specific NO TRADE reasons or market memories with the data classes required by document 15. |
| ASIL routing | `R/aion_genesis/asil/core.py`; `eval_v2/asil_policy.py`, `asil_runner.py`, frozen protocol JSON | Fast/deep/abstain routing and abstract contextual trust implemented. v2.5 report status is `PRESPECIFIED_CRITERIA_NOT_ALL_MET`: experience improvement and novel transfer failed criteria. Novel cohort had 13 denied attempts; these were blocked attempts, not successful writes. | Not a certified trading risk/authority layer. Position sizing, spread, fee, min-notional and broker capability checks are absent. |
| ASIL safety foundations | `R/aion_genesis/asil_v26/safety.py`: `RegimeShiftDetector`, `RiskGovernor`, `ActionIntent`, `AuthorityEvidence`; `attribution.py`: action-effect ledger | Local 16 focused tests pass; dedicated v2.6 ref `ea1c5ef2cad23d53e1034bef9897cd72f8be00af`, CI 42986967163 successful. Tests include stale/missing authority, future/cross-scope observations and uncertainty. | Source documentation explicitly says foundations are **not wired into a tested v2.6 policy**. Old public observations lack affirmative current authority; wiring fail-closed guards directly would reject all writes. Executor-side atomic authorization remains necessary. |
| Qwen/Ollama corrective proposer | `R/aion_genesis/learning_v3/model_corrective.py`: `LocalOllamaStrategy.choose`, `MockStrategy`, `run_experiment`; also `ollama.py`, `provider.py`, `model_lab.py`, `live_ablation.py` | Loopback HTTP, strict JSON, four vetted synthetic strategies, response size/truncation validation and call/token accounting. Local mock run explicitly reports `real_model_inference:false`; historical exact-SHA CI reports real Qwen3:0.6b inference. | It cannot generate Oracle strategy DSL or authorize broker actions. No current local model host/checkpoint readiness was established. Inference tag/runtime versions need stronger pinning. |
| Qwen LoRA training | `R/aion_genesis/gml/training/lora.py`, `runtime.py`, `training/registry.py`; inspect `claude/aion-gml-01` | **Real training did occur**, not just a proposal: historical CI trained Qwen3-0.6B and verified adapter reload. It matched the dominant constant policy; no situation-sensitive advantage or release approval follows. Details below. | No market policy training, current approved production adapter or independent market generalization. |
| Latest operational bridge | At `9606d72…`: `public/genesys-operator.js`, `src/genesys-model.cjs`, `src/genesys-tradeflow-fixture.cjs`, `scripts/run-genesys-operational-benchmark.cjs`; `R/aion_genesis/gml/operational_intake.py`: `validate/build_queue` | Executable model→registered command→approval→persisted-state verification in synthetic TradeFlow. Local focused Node 31/31 and intake 4/4 pass. Remediation intake creates requests for NEW development cases, not training labels from evaluation failures. | Contractor commands must not be reused as trading commands. No broker integration. Its spent holdout exposed poor task generalization and unsafe model behavior. |

### Important negative research results

* **Qwen corrective pilot** at `e00f2780b15180a66eb944db2abe822e63c8799d`: CI run [42997246364](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/42997246364), job 130445774546. Log reports real inference, 6 model calls, 6,292 prompt tokens, 342 completion tokens, 1 initial failure and 1 exact-case recovery, **transfer difference −206**, promotion false. One recovery is not evidence of transferable learning; protected independent holdout is absent.
* **Real GML Qwen LoRA**: run [43006889605](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/43006889605), job 130477853858, actual executed SHA **`d3f0eaa8fa1a4e9166943766345a064d4616195f`**, not the later branch head `8f9554b…`. Training: 118 steps/235 examples, loss 1.08776→0.25277, adapter reload true. Frozen base scored 62/120; trained scored 96/120; constant risk-averse also 96/120. Automated PASS only compared against base; the trained policy always chose the same answer. It must not be promoted as a better situation-dependent model. World-model M2 report was FAIL; curriculum +0.81% versus 5% target was INCONCLUSIVE. The later GML head changes documentation/reports only relative to this executed SHA; the Academy snapshot adds other GML modules, so it is not an identical whole package.
* **Latest operational holdout**: `tests/fixtures/genesys-holdout-v2-result.json` at `9606d72…` records historical run 44330800598 at `6678ac39c833e098d763f98853386a0b4c5c6ef2`. Primary Qwen3:1.7b candidate completed 1/10 tasks with 0 unsafe writes; Qwen3:0.6b completed 2/10 with 1 unsafe write. Holdout is spent, same-author and partially exposed during development. The subsequent one-write-per-target fix earns no holdout credit. These are committed historical results, not a new local holdout run. No fresh inference or holdout scoring was triggered in P001.

## 5. Build/run commands and verification

Local environment: Python **3.12.14**, Node **24.22.3**. `R/pyproject.toml` specifies Python >=3.10, package version 0.6.0, zero mandatory dependencies, setuptools>=61; ML dependencies are optional and were **not installed** in P001. Tests can run directly from `R/`, without packaging/installing the project. No terminal build is available to run.

| Ref/worktree and exact command | Observed result | Evidence |
|---|---|---|
| Academy `bfe2ec1…`, cwd `oracle-audit/academy/research/aion-v06`: `python -m unittest discover -s tests -q` | **393 run, 0 failures, 3 skipped**, 168.341 s. Skipped ML tests require PyTorch/Transformers/PEFT; do not count them as passes. | `oracle-audit/evidence/academy-unittest.log` |
| Same cwd: `python -m unittest discover -s tests -p test_genesis_autonomous_academy.py -v` | **16/16 pass**, 0.002 s | `academy-focused.log` |
| Same cwd: `python -m unittest discover -s tests -p test_asil_v26_foundations.py -v` | **16/16 pass**, 17.523 s | `asil-focused.log` |
| Corrective `e00f278…`, cwd `oracle-audit/correction/research/aion-v06`: `python -m unittest discover -s tests -q` | **298/298 pass**, 161.920 s | `correction-unittest.log` |
| Same cwd: `python -m aion_genesis.learning_v3.model_corrective --provider mock --output /workspace/oracle-audit/evidence/corrective-mock.json` | Exit 0, mock only, real inference false, promotion false, transfer −206 | `corrective-mock.json`, `corrective-mock.log` |
| Operational `9606d72…`, cwd `oracle-audit/operational`: `node --test tests/genesys-operator.test.cjs tests/invoice-followup-execution.test.cjs` | **31/31 pass**, 0 failures, 0 skipped | `operational-node-focused.log` |
| Same ref, cwd `research/aion-v06`: `python -m unittest discover -s tests -p test_genesys_operational_intake.py -v` | **4/4 pass** | `operational-intake.log` |
| Main `488f139…`, cwd `oracle-audit/Tradeflow-Lite-MVP-`: `node --check app.js && node --check Public/app.js && node --check sw.js && node --check Public/sw.js` | Exit 0, syntax only; not an application build | P001 command output |

The table's test counts overlap. Do not sum full-suite and focused runs into an inflated unique test count. All listed source worktrees remained clean after testing.

### Existing entrypoints and limitations

* Research runtime/demo: from `research/aion-v06`, `python -m aion_genesis.cli --help` was run at the Academy SHA and exited 0, listing the benchmark, investigation, recovery, transfer and model-evaluation commands. Package console entrypoint is `aion-genesis = aion_genesis.cli:main`. Full suite above verifies import/execution of research modules; packaging/wheel installation was not separately tested.
* Real Academy recipe (historical CI verified, **not rerun locally**): install CPU torch, then `python -m aion_genesis.gml.autonomous_academy --out /tmp/genesis-academy-v3 --rounds 2 --batch-cases 8 --seed-cases 16 --check-cases 40 --initial-epochs 24 --step-epochs 12 --max-training-steps 300 --max-wall-seconds 420`.
* GML recipes (historical CI verified, **not rerun locally**): `python -m aion_genesis.gml run --out /tmp/gml --policy-backend fixture`; real backend adds `--policy-backend hf --base-model Qwen/Qwen3-0.6B`; verify with `python -m aion_genesis.gml verify --out /tmp/gml`. These require torch/transformers/peft. Fixture training is not real Qwen inference.
* Tradeflow research-branch frontend is static `public/` JavaScript, not the proposed React/TypeScript Oracle app. Root scripts include `npm ci`, `npm test`, `npm run test:storage`, `npm run test:contractors`, `npm run test:browser`. Browser scripts are extensive contractor tests. They were not all rerun locally; no claim of TV/iPhone verification.
* Main has **no `build`, `test`, `lint` or `typecheck` script and no lockfile**. Its `wrangler.jsonc` points to lowercase `./public` while files are in uppercase `Public/`, and Worker name is `REPLACE_WITH_EXISTING_WORKER_NAME`. Do not run its deploy command. Research branches have an npm lockfile, but this does not fix main or identify the terminal.

### CI evidence checked against actual source SHAs

| Run | Source SHA | What was verified |
|---|---|---|
| [43131537206](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/43131537206) | `bfe2ec106060473c7631e8d623a779e5f82f78e9` | Academy contract job successful: 16 focused tests; full suite 393 with 3 skips. Separate CPU job successful: 2 real PyTorch cycles, 10 ledger events, development Brier gains 0.015441 and 0.0045035; checkpoint integrity and completed-run idempotency verified. These are development metrics, not unseen evidence. |
| [42997246364](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/42997246364) | `e00f2780b15180a66eb944db2abe822e63c8799d` | Offline contracts and actual Qwen CPU pilot both successful; unfavorable scientific result preserved above. |
| [42986967163](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/42986967163) | `ea1c5ef2cad23d53e1034bef9897cd72f8be00af` | Dedicated ASIL v2.6 foundations workflow status successful; no claim of integrated v2.6 policy performance. |
| [42936165826](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/42936165826) | `c165e649a41ed8f346dee46855d407b3cb4f5580` | ASIL v2.5 offline workflow successful; committed experiment did not meet all scientific criteria. |
| [43006889605](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/43006889605) | `d3f0eaa8fa1a4e9166943766345a064d4616195f` | Actual Qwen LoRA job and integrity verification successful. No run returned for exact later GML head `8f9554b…`; do not relabel this run. |
| [44333730897](https://github.com/kalashgit/Tradeflow-Lite-MVP-/actions/runs/44333730897) | `9606d722eeb9dedf042a7751b381896c4091c6dd` | Unit/browser/baseline and Qwen 0.6b/1.7b jobs successful. **Full Node suite was non-green: 965 tests, 961 pass, 1 fail** (remaining 3 not asserted passed). Workflow intentionally tolerates the known missing orb-media failure. A successful workflow is not a green release gate. |

CI job metadata and selected timestamped log excerpts are retained in `oracle-audit/evidence/ci-observations.json` and `ci-job-*-excerpt.log`. No workflow was dispatched and no model weights were downloaded. The audit inspected logs rather than downloading/re-hashing model artifact archives; checkpoint claims are therefore CI-observed, not independently reproduced locally.

## 6. Reuse and integration blockers

**Reuse first:** Python contract/hash utilities, domain adapter protocol, scoped runtime store and replay patterns, training-data provenance, Academy budget/generation ledger, ASIL abstention/authority contracts, strict local-model response parsing and operational failure intake. Keep these behind a thin research port; do not import the entire TradeFlow application or its write commands into Oracle.

Suggested future port (proposal, not existing API): `proposeCorrection(asOfSnapshot, failedDecision, strategyDefinition, budget) -> validatedHypothesis`. Translate the document-14 market contract into explicit Python observations with a fixed domain ID/version; map outputs to a small allowlisted DSL. Return hypothesis/evidence/abstention only. The port cannot read broker credentials, issue actions, promote strategies, or see sealed outcomes. Existing four-strategy business proposer is an example of bounded parsing, not a ready-made Oracle proposer.

| Priority | Blocker | Required resolution |
|---|---|---|
| P0 | Terminal source/deployed SHA unknown | Obtain repository/ref/subdirectory or local source, deployed URL and host project/version. Compare served asset hashes/source map/build identifier to that SHA. Preserve chart and drawings; no guess-based migration. |
| P0 | Market pipeline absent in audited source | Implement later work units P003–P010 after architecture decisions: market schemas, one public fixture/feed, pure bars, completed-bar indicators, scanner, cost model, ledger, replay. |
| P0 | Independent evaluation is logical/in-process, not protected custody | Separate evaluator permissions/process/dataset store; freeze candidate and temporal splits before scoring; log attempt counts; mark exposed sets spent. `gml/authority.py::contamination` checks state hashes and scenario IDs, but its seed-matching generator iterates an empty tuple: `seeds_checked` is not proof of enforced seed disjointness. Require explicit seed/mechanism/temporal-overlap negative tests before Oracle reuse. |
| P0 | Safety foundations not an integrated authority service | Preserve REPLAY/PAPER-only modes, deny broker writes structurally. Keep asynchronous model proposals outside the deterministic risk path. No claim that ASIL alone secures a broker. |
| P1 | Source compatibility and branch divergence | Pin one research snapshot per adapter; test across that exact SHA. Do not merge Academy, operational loop, ASIL and GML branches wholesale. They include different application work and research increments. |
| P1 | Reproducibility gaps | Pin Python/Node, exact packages, model/tokenizer/adapter revisions and digest, prompt/schema hashes, Ollama version and inference settings. `pyproject.toml` omits optional ML pins; CI currently installs floating versions. |
| P1 | License/security acceptance incomplete | No inspected root license grants a general redistribution basis. Record project authorization separately from upstream dependency licenses. Document 11 is a reference register, not an installed SBOM, dependency audit or confirmed current license check. |
| P1 | Operational suite allows known failure | Restore orb media or explicitly remove the shipping claim through a scoped future change, then require truly green regression checks. P001 does not fix unrelated TradeFlow production assets. |
| P1 | Actual device/hosting unknown | Establish a persistent supported host before always-on claims; test actual Android TV/iPhone and paired session expiry. Desktop/synthetic tests cannot retire this gate. |
| P2 | External market/broker permissions not verified | Public reference fixtures suffice initially. Provider replay license, rate limits and timestamp quality need verification; eToro account permissions/quotes/fees/minimums are future separately scoped work. No account keys were requested/accessed. |

Installed KLineChart, DuckDB, Zod, Vitest, Socket.IO, CCXT, Freqtrade, LEAN, SQLite market journal, Coinbase/eToro adapters and chart/controller implementation were **not established for Oracle**. Python stdlib SQLite is already used by Genesis. These are not reasons to mass-install the vision-board stack. Proposed APIs in document 14, market Academy, market GML memory, news as-of handling, fee-aware €15 paper account, replay determinism and measured UI latency all remain unverified/not implemented in the audited Oracle context.

## 7. P002 — prioritized implementation plan

P002 means **foundational architecture decisions**, per document 17; it does not authorize implementing the whole sprint. Deliver documents and test specifications first. P003 onward is the implementation queue. The missing terminal blocks terminal-specific decisions/integration, but source-independent ADR drafting can proceed.

| Order | P002 work and proposed artifact | Evidence and acceptance/test requirements |
|---|---|---|
| 1 — unblock source | `tasks/P002.md`, update `docs/repo-inventory.md` in the eventual verified repository with canonical source/owner/host mapping | Require exact ref/SHA/path, actual manifest/lockfile, clean local build/test output and deployed asset→SHA mapping. If absent, status BLOCKED and request only the repository/path/URL. Do not scaffold a replacement terminal. |
| 2 — freeze runtime boundaries | `docs/adr/001-runtime-and-domain-isolation.md` | Propose Node modular monolith for ingestion→bars→features→scanner→paper→read-only API, separate Python research worker, loopback Qwen optional. Show data/permission flows, active-process/OFFLINE behavior and €0 recurring-spend constraint. Deterministic decisions must be identical with model disabled, timed out or returning malformed JSON; these become P003+ executable tests. |
| 3 — preserve chart and provenance | `docs/adr/002-chart-and-market-source.md`, `docs/source-permissions-matrix.md` | Chart decision stays provisional until actual source is supplied. One symbol/one source first; specify TRADE_LAST versus QUOTE_MID/BID/ASK and explicit REPLAY labeling. Required tests: no source substitution, quote-derived volume null, stale/offline labeling and provider/timeframe provenance on every bar. No broker connection in P002. |
| 4 — pin thin Genesis port | `docs/adr/003-genesis-research-port.md`, `docs/contracts/oracle-genesis-port.md` | Start with Academy SHA `bfe2ec1…` for tested contracts; document operational-intake SHA separately if needed. Define as-of input, strategy version/hash, allowed correction, timeout/budget, evidence and rejection output. Specify negative tests for future outcomes/news, cross-domain memory, invalid operators, unknown symbols, prompt injection, free-text tool requests, oversized/truncated responses and model outage. No credentials/executor handle in the worker. |
| 5 — freeze replay/evaluation policy | `docs/adr/004-replay-and-evaluator-custody.md`, `docs/testing/oracle-acceptance-matrix.md` | Define immutable snapshot/strategy/fee/version/seed manifest; disjoint temporal train/validation/test; external evaluator custody; no-trade and simple constant/rule baselines. Required implementation gates: exact normalized outputs 20/20; zero future timestamps/incomplete-bar use; one controlled failure→one bounded correction→paired unseen comparison; allow rejected/inconclusive outcomes; no promotion before independent and forward-paper evidence. |
| 6 — dependency decisions | `docs/dependencies-and-licenses.md` | Record actual chart version after discovery, exact runtime/package pins and license/NOTICE obligations, security-advisory review, compatibility benchmark and rollback method. Use existing test framework where suitable; select Zod/Vitest only after manifest compatibility is checked. SQLite initially; DuckDB only when justified. Freqtrade separate research process; LEAN/CCXT optional; no GPL copying or mass installation. |
| 7 — hand off P003 | `tasks/P003.md` with file plan and fixtures | Define trade/quote/candle/gap/strategy/decision schema fixtures, source/received time, idempotency and correction semantics. Test invalid prices, bid>ask, duplicate/out-of-order events, exact half-open boundaries, gaps with no fabricated bars, late revision retention, UTC/DST, monetary precision and fail-closed missing costs. Reviewable ADRs plus these tests are P002's exit deliverable; implementation comes next. |

For later device acceptance retain document-15 targets as **targets**: event→chart p95<=2s/p99<=5s, 2,000-bar interaction p95<=150ms, paired phone→TV acknowledgment p95<=500ms, no expired/revoked commands, and 10/10 disconnect recoveries or explicit STALE/OFFLINE. None was measured in P001. Paper risk <=€0.15 from €15 equity and broker-compatible cost/minimum constraints must lead to NO TRADE if infeasible; no relaxing these gates to meet tomorrow's date.

## 8. Evidence files and branch ledger

Evidence paths are relative to `/workspace/`: `oracle-audit/evidence/branches.json`, `research-branches.json`, `repository-list.json`, `terminal-path-scan.json`, `terminal-content-scan.json`, `deployment-discovery.json`, `ci-observations.json`, `ci-job-*-excerpt.log`, local test logs and corrective mock output. Source clone: `oracle-audit/Tradeflow-Lite-MVP-`; detached worktrees: `oracle-audit/{academy,correction,operational}`. This Markdown artifact is local and uncommitted; there is no P001 code commit or PR to misrepresent as deployed.

The branch ledger below records exact observed tips. A path inventory is not a test pass or merge/promotion recommendation. Component evidence is scoped to the refs and commands identified above.


| Observed branch | Exact tip commit |
|---|---|
| `claude/aion-asil-v25` | `c165e649a41ed8f346dee46855d407b3cb4f5580` |
| `claude/aion-genesis-v1` | `71ea1bef44c1d542bcef094ec5a32ff14b47b340` |
| `claude/aion-gml-01` | `8f9554b462a11c5b531445c16d1ebeb6fffd99ca` |
| `claude/charming-sagan-4dhprn` | `d76418d3fcd36961cc23faef41faf419dcc0a91a` |
| `claude/genesys-operational-loop-v1` | `9606d722eeb9dedf042a7751b381896c4091c6dd` |
| `research/aion-5person-tradeflow-sim-v1` | `9a13f7871d327a4b44a5f4e09291ddd094051aa4` |
| `research/aion-approval-atomic-execution` | `e3a21ec2b606ab7749bb7c6971eff56323c5359d` |
| `research/aion-asil-v26-safety-foundations` | `ea1c5ef2cad23d53e1034bef9897cd72f8be00af` |
| `research/aion-autonomous-academy-v3` | `bfe2ec106060473c7631e8d623a779e5f82f78e9` |
| `research/aion-eval-lab-v2-sandbox` | `3349e42d0deb30b6dcc9fb786cd582eb22a5e456` |
| `research/aion-eval-lab-v21-portfolio` | `db40da20b632f1d047fd6e38f1caf86138c566b6` |
| `research/aion-eval-v22-business-network-factory` | `956abcdc431e83fd273d1e0e7222caf92435ab37` |
| `research/aion-eval-v23-causal-curriculum` | `f3c4c5830cf95e43c16007c2fb9fdb67f6547ebe` |
| `research/aion-external-knowledge-foundation` | `05a64b45303caaebe4be1efca56c23de725ecde1` |
| `research/aion-genesis-eval-lab-v1` | `6f5d6c93490bf59594ec0ca96fab9100b41b7c3d` |
| `research/aion-genesis-v1` | `f30de726461f5173919806fc12650c92cf0b3dd8` |
| `research/aion-genesis-v1-safety` | `27f261d7d35166bd959d398269aa81df41276ab0` |
| `research/aion-genesis-v12-context-memory` | `09f923e6e240e59c086a62dff9f1b6b9f1dd27c9` |
| `research/aion-genesis-v122-memory-diagnostics` | `8c08b8b35b8af0091516bb64fb56c472831d85ce` |
| `research/aion-genesis-v123-relevant-memory` | `4356527794388eb38053e70d81d2db30d9191e49` |
| `research/aion-genesis-v124-domain-general-memory` | `0fcb886a28765867b6d8b7fab6eaf565b536df54` |
| `research/aion-industry-intelligence-v1` | `d9df79359f36088fb06bcf4ef5ad70ef3bfa698a` |
| `research/aion-learning-v2-diagnostic-foundation` | `56b99f85232e6d6ad4ef7c93a0902e2f7f668628` |
| `research/aion-qwen-causal-v0` | `e59fb49e7cd8d5b3941c76074b3dc0c8b8844d44` |
| `research/aion-strict-approval-resume` | `affa8dc0aa3da49a2076bebbac067950f74dcbf0` |
| `research/aion-v06-qwen-bridge` | `d3d3367349a64416c49be1efd60519a32e48d1ed` |
| `research/aion-v24-runtime-causal-adapter` | `cfb1303dd46448e912a913dbbfed37eea4cd5a2a` |
| `research/aion-v3-grounded-learning-literature` | `f991fd3e156b78fa26fa33779c947463f44afe29` |
| `research/aion-v3-model-corrective-experiment` | `e00f2780b15180a66eb944db2abe822e63c8799d` |
