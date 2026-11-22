# I01 — Genesis × Oracle source integration readiness (isolated candidate)

**Date 2026-11-22 · Current stage: REVIEW CANDIDATE / awaiting exact-head CI + independent reviewer.**
**Purpose:** execute [master campaign PR #63](https://github.com/kalashgit/AION-GENESYS/pull/63) [I01 issue #14](https://github.com/kalashgit/AION-GENESYS/issues/14). This file reflects checked repository heads and graph ancestry at registration, not a production-ready release. No merging into default branches or trading.

## A. Exact source and compatible parent candidates

- Application `kalashgit/AION-GENESYS` **README-only** main: `849b80191d747607ac26490161e9c0328dca4daf`.
- Original application [PR #13](https://github.com/kalashgit/AION-GENESYS/pull/13) implementation source: `20b37fc73d315659b56a0f281bdc8e7dd752e564`. Live GitHub `compare_commits` confirms all 13 stacked application original PR branches are linear, exact parent-reference SHAs frozen in [IntegrationLock/1](../campaign/integration-lock.json), behind=0 for each chronological edge.
- [PR #65](https://github.com/kalashgit/AION-GENESYS/pull/65) **pinned 16 Oracle Lab Codex skills** extends PR13 at `de2c5bcf4f53035fcdce9c4bed316c899908af71`. Original imported 55 files were compared 55/55 source Git blobs; exact-head [source integrity](https://github.com/kalashgit/AION-GENESYS/actions/runs/45067249674) and [dependency audit](https://github.com/kalashgit/AION-GENESYS/actions/runs/45067249946) succeeded. Sources are instructions + supporting reference/license files, not actual trained models, independent evaluators or enhanced market edge.
- This **disposable I01 branch** starts from PR65 source, not planning PR63. Files added under `campaign/`, `docs/`, `scripts/`, `tests/i01/`, `.github/workflows/`. Existing terminal, Oracle, Genesis knowledge and 168 original `vendor/genesys` files remain untouched; CI verifies the latter and exact GIT ancestry.
- Long-term founder terminal design in [PR #64](https://github.com/kalashgit/AION-GENESYS/pull/64) is a **docs-only side branch** based on PR63. It is NOT application integration evidence; integrate its reviewed specifications later by targeted documentation, not blind merging its unrelated `main` base.
- New private `AION-GENESIS-LAB` exists but is empty; independent scientific custody is NOT established by its creation.

## B. Public lab adjacency, skill ownership and active divergence

| Public lab ref | Exact GitHub commit | Integration status |
| --- | --- | --- |
| `main` | `3cddc2cb402030f4b0f8dc92ca034c97e0c5cb7a` | 12 imported research skill baseline, without PR18's four dependency completions |
| `engineering/complete-ml4t-skill-dependencies` (PR18) | `85802def4eda4cd531dc8e7721fd37d332aa7ff5` | Instructions imported *byte-identically* into PR65, not lab runtime |
| `research/closed-loop-harness-v0` (PR2) | `b4bb5330f68683e7f063f1f8c44fef88b6c5e5ac` | Synthetic scientific work, not application payload |
| `research/research-evidence-bridge-v1` (PR7) | `6eabd0ab46c52c31099a4a4867a912d064ffc079` | Stacked on PR2; interface compatibility still requires exact-version test |
| `campaign/full-system-research-v1` (PR10) | `1a504471faf0fb92e3ffd71cb96fdf0baef7d50b` | Current experimental campaign controller, not a licensed market engine |
| `campaign/persistent-evidence-v1` (PR19) | `6aca909f06b21f846957a0a30d454208492c1974` | GitHub compare shows **ahead=1, behind=1** against current PR10 head; difference includes `campaign/HANDOFF.md`. **DO NOT merge as if it contains latest PR10 handoff; reconcile separate public candidate/worktree.** |

Source read/ancestry are proven; **combining** current PR10+PR19+PR18, testing all external rights and evaluator independence are separate open tasks. The original application terminal workflow downloads lab commit `42588ff6bc4e06306ef4fda29e97451254f44987`; it is NOT the current PR10/19 head. Existing synthetic Python↔JavaScript report compatibility is therefore *narrow, pinned-to-old-lab*, not current-lab/current-real-market integration.

## C. Task-scoped imported Codex skill pilot

The I01 probe reads four relevant pinned on-disk skills through `scripts/verify_i01_integration.py` and records SHA256 and byte counts: `harness-engineering`, `agent-architecture`, `ml4t-agent-tool-contracts`, `ml4t-registry-system`. Reason: source-lineage/source-harness checks, typed tool permission boundaries and immutable receipts.

**Crucial limit**: a script reading skill files confirms *discoverability and reference integrity*, not that **Codex the model** consulted or complied with them. That latter acceptance requires a Codex session's actual audit trace showing relevant SKILL reads before an I01 code change plus a comparison with/without that guidance on the same bounded task. No such Codex session is claimed here. Do not fabricate a Codex usage metric.

Skills are third-party instruction references below the root `AGENTS.md` project policy. Do **not** run imported `eval-driven-dev/resources/setup.sh` (package auto-update/install/server startup). The source's MIT/Apache-2.0/NOTICE are retained.

## D. Task acceptance and original regression matrix

| Requirement | Execution command / evidence | Current verdict at registration |
| --- | --- | --- |
| Exact source graph + changed-head invalidation | `python scripts/verify_i01_integration.py --remote`; GitHub API source-ref SHA compare | **PENDING new I01 CI**; earlier GitHub compare confirmed 14 application ancestry edges; stale-ref negative tests included |
| I01 hostile lock unit tests | `python -m unittest discover -s tests/i01 -v` | PENDING new I01 CI (7 tests intended) |
| Pinned 16 skills + 55 original blob IDs | `python scripts/verify_codex_skills.py` + `python scripts/check_skill_dependencies.py` | **PASSED PR65 head**; rerun I01 head |
| 168 original imported Genesys files | `python scripts/verify-extraction.py`; `python scripts/run-check.py source` | PENDING new I01 CI; original source pins unchanged |
| Original Oracle/advisory test | `python scripts/run-check.py oracle` | PENDING new I01 CI; historical expected 11 tests |
| Original Genesys Python core | `python scripts/run-check.py core` | PENDING new I01 CI; original expected 393 cases/3 optional skips |
| Genesis knowledge and evidence regression | `python -m unittest discover -s genesis_knowledge/tests -q` | PENDING new I01 CI; bounded previous audit 246 tests |
| Read-only lab JavaScript adapter | `node --test terminal/tests/lab-campaign-feed.test.js` | PENDING new I01 CI; 3 lab-specific tests previously passed |
| Terminal pinned dependency installation/build | `python scripts/run-check.py install` and `build` | PENDING new I01 CI |
| Current terminal Node suite | `npm test` (run in `terminal/`) | **INITIAL I01 run verified 43 Node tests passed, zero failures/skips**; old CI runner incorrectly required 23 (PR1 count). Updated strict I01 harness expectation to 43; re-run exact head |
| Actual head Chromium UI regression | `npx playwright install --with-deps chromium` followed by `python scripts/run-check.py browser` | **INITIAL I01 Chromium run executed 35 tests with zero execution failures/flakies/skips**, but original count gate expected 23 and rejected; strict I01 harness expectation now 35; re-run exact head |
| Current Oracle Lab PR10+PR19+PR18 combined full suite | Separate public worktree and compatibility matrix | **NOT PERFORMED**; incompatible handoff must be reviewed |
| Human Codex skill-use trace | Verified actual Codex transcript with relevant on-repo file reads and independent review | **NOT MEASURED** (static probe is not model evidence) |
| Independent hardware/device/model/provider tests | Actual iPhone/TV, Qwen/Ollama/model runtime, licensed read-only feed, authenticated LAN, independent scientific evaluator | **BLOCKED / OUT OF I01 EXTERNAL CONDITIONS**; mocked tests don't override |

I01 CI owns three jobs—source+skills, backend, terminal browser—and uploads exact SHA-named 7-day artifacts; failures and skipped steps are retained in GitHub. Commands run on hosted CI, no broker connectivity, no training, no trading. Actual billed GitHub minutes and public package-download bytes are *not measured*.

## E. Compatibility and authority decisions

- `OracleGenesysRequest/2`, `OracleEvidenceIntake/1` and local terminal `CampaignFeed` are staged contracts; original Python receipt ↔ existing JS converter tests are limited to a pinned synthetic source, not trust verified independent evaluation.
- GitHub blobs/SHA/CI source checks establish *byte identity* and reproducible source lineage, **not** model learning, venue data rights, or broker API readiness.
- `vendor/genesys` core should remain frozen; new wrappers and models outside vendor, without sweeping dependency/package upgrades.
- No application workflow, terminal or model has a live broker authority. I01 has no mode-changing tools.
- Stale or moved PR heads fail I01 source lock; update evidence with a separate reviewed amend-commit, not silently accept a new source.
- Research public lab remains synthetic/public-safe; private captures, Qwen checkpoints, evaluator keys and user accounts cannot move into the public lab by an I01 integration.
- Separate CI pass and merged-release check before any future PR may be promoted to application base.

## F. Proposed safe integration and rollback order

1. Keep original draft application PR1–13 immutable pending review. Use this I01 disposable candidate on PR65 head, run exact-head full app CI and skill/source tests.
2. Reconcile public lab PR10/PR19 divergence and PR18 skill-only branch in a separate *public-safe* worktree; preserve original refs and run lab tests before proposing new lab integration.
3. Inspect source + security + scientific gates; an independent reviewer approves application candidate/recommended PR progression and any necessary targeted cherry-picks. No automatic 13-PR merge.
4. If approved, review PR65 imported skill package against reviewed application candidate. Later handoff PR64's architecture plan separately.
5. Rollback I01 by closing draft candidate PR or resetting only disposable branch after preserving GitHub evidence. Original PRs, `main`, imported source and locked model/economic artifacts stay unchanged.

## G. Issue closure rule

**I01 is not complete merely because source audit/docs exist or CI checks pass.** Required completion: precise HEAD SHA and tree evidence, full candidate check receipts and failed/skipped inventory, source and lab merge implications reviewed, original vendor integrity maintained, actual Codex skill-use evidence OR clearly marked independent unverified separate criterion, proposed reviewer-authorized merge order and rollback. An independent reviewer must sign acceptance. Downstream intelligence, actual learning, data-rights verification, physical device and +5% returns are NOT implied.

## H. First exact-head CI triage (retain negative history)

[PR66 run #45068101593](https://github.com/kalashgit/AION-GENESYS/actions/runs/45068101593), candidate SHA `1da962daa4fb18a80611218798c022e17e22d06a`: source/skill/vendored-file integrity and seven hostile I01 tests PASSED. Original Chromium playwright command exited **0** with **35 tests, 0 skipped, 0 flaky/unexpected** (the native runner then **failed** its hard-coded inherited 23-test count). The same run's `npm test` finished successfully with **43 tests, 0 failed/skipped**, versus old 23 fixed PR1 cases. This is a **test-count drift in CI acceptance, not evidence that browser assertions failed**; root cause identified via actual job log. The failed first-run gate and source SHA are preserved rather than reinterpreted as green.

The isolated I01 candidate updates only `scripts/run-check.py` strict expected counts from 23/23 to **43/35** and changes the I01 workflow's Node step to use this existing runner for a structured receipt. It does **not remove/skip tests**, soften fail-on-unexpected behavior, modify vendor or modify terminal application code. The current candidate must run full exact-head CI again to qualify. Other backend results and final reviewer state remain separate evidence gates.
