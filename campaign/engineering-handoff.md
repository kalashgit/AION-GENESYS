# Engineering handoff — AION Genesis × Project Oracle

Campaign `AION-GENESIS-ORACLE-2026-11-22`; review draft, planning deliverable only. Start with [master](../docs/MASTER-ENGINEERING-CAMPAIGN.md), then [backlog](engineering-backlog.json), [source audit](source-audit.json), [DAG](../docs/ENGINEERING-DEPENDENCY-GRAPH.md) and [acceptance contract](../docs/END-TO-END-ACCEPTANCE-TESTS.md). Generated task IDs/issue URLs are authoritative; existing lab A–H parent issues remain context. No duplicate replacement trading system.

## Immediate next implementation milestone

**I01, P0: source lineage and canonical isolated review candidate.** Check all refs still match audit; read relevant AGENTS/playbook. Inspect private PR1–13, public PR2/7/10/18/19/9 and original research contracts/handoffs. Prove ancestry, inspect lab PR10/19 divergence, preserve vendor168-file integrity and frozen research pins. Run full candidate Python/Node/browser/build/security suite, retain failed/skipped checks and exact-SHA receipts. Do not merge; produce `campaign/integration-lock.json` and `docs/INTEGRATION-READINESS.md` for review. Then I02–I05 and S01 establish reproducibility/contracts/custody/rights/registry.

Implementation branches must start from reviewed source candidate, **not this documentation-only main-based branch**. The master plan links exact staged source SHAs; its presence does not make staged application integrated. If any audited head moved, append new audit and compare changes before trusting source locks. No production mutation.

## Checks actually run during planning audit

* Private PR13 `20b37fc73d315659b56a0f281bdc8e7dd752e564`: Python3.12.14, Node24.22.3;246 genesis_knowledge unittests pass;168 imported source/test hashes unchanged;3 Node lab-feed contract tests pass.
* Lab PR19 `6aca909f06b21f846957a0a30d454208492c1974`:43 tests pass.
* Lab PR18 `85802def4eda4cd531dc8e7721fd37d332aa7ff5`: actual `python scripts/check_skill_dependencies.py` reports16 skills,0 missing/mismatched. Baseline12 skills has missing companion refs. The auditor checks declared local names/dependencies; it does not yet test cycles/path escape or methodological quality (S11 extension).
* GitHub API metadata verified current PR states and exact-head recent run successes listed in master/audit. No complete PR13 browser/build/vendor-core re-run or physical/provider/model run was claimed by these narrow checks. Historical returns are committed report evidence, not newly reproduced from original raw captures.

## Scope and source-preservation decisions

Existing runtime planner/EvidenceGate/model adapters and memory primitives preserved; wrappers outside vendor. Keep existing Canvas/Vite terminal and disabled broker proxy. Fixed historical replay/source locks never mutated to improve a score. New modular local state-machine orchestration evaluated against optional LangGraph adapter under fault/overhead/license gates. SQLite/CAS first, no compulsory new cloud/database/vector infrastructure. Independent evaluator/risk authority outside model. Raw private/rights-restricted data never posted in public lab/issues.

## Milestone estimates and staffing

50 task packages, 184–356 total engineer-days. Each task JSON contains range/uncertainty and actual prerequisites. Founder confirmed the four-engineer, local-first, $0-new-paid-services planning basis during this audit. Independent reviewer appointment remains pending; assign actual owners before publishing calendar dates. Optional actual-weight training can remain BLOCKED while memory/reasoning research proceeds. Default new paid budget0, no broker/demo/live permission. No schedule or model/provider call activated by plan.

## Founder steering and pending decisions

ASAP challenge means first eligible next UTC5m boundary after immutable registration, source/risk/evaluator gates and preregistered warmup;72h/864 consecutive completed intervals. Original retrospective dates unresolved and never invented. Four engineers/local-first/$0 new paid services are confirmed. Confirm actual model/checkpoint/hardware and any already-approved endpoint allowance, named evaluator/key custodian, allowed dataset purposes/training/retention, existing Langfuse endpoint/privacy, actual devices/gateway, proposed2% daily loss/5% drawdown limits before affected operations. eToro official API/jurisdiction/demo terms optional external blocker. Any merge/deploy/paid training/live order needs separate explicit approval of concrete result.

## Failure/rollback and resumability

This planning branch changes documentation/campaign manifests only; rollback closes draft PR or reverts planning commit, without altering source stack/issues' implementation state. Implementation tasks specify their own rollback. Never delete failed trials/history. On blocked work leave exact task/release/state, evidence, unknown effects, remaining budget and next permissible step. New engineer must resume using artifacts, not conversation memory.

## Claim discipline and closure

Every task starts TODO/Planned, even where an audited primitive exists. Acceptance closes issue only with its13-field contract and independent evidence. Full system requires E2E-01 nine assertions plus failure/device/rights/forward/recovery gates; unit success cannot substitute. Memory, reasoning procedure and neural weight updates separately measured. Economic failure/valid negatives are useful scientific results. Historical backtest success guarantees no future return. Readiness never grants live authority.

GitHub delivery index: [50 linked implementation issues and review milestones](github-tracker.md).

## Planning deliverable verification

Offline `python campaign/validate_plan.py --require-issues`:50 unique tasks, all13 implementation fields present, all dependencies known/acyclic, all9 requested artifacts present and local links resolve. Existing-source path audit: every named source path exists at the relevant audited application/lab/PR18 checkout. GitHub readback:49 private +1 public issue, each with full13-section body, campaign/priority labels and assigned phase milestone; all prerequisite links resolved. Nine private phase milestones and one matching public Phase1 milestone created. This checks planning integrity, not implementation completion. GitHub connector supports issue/branch/commit/PR operations; milestone and label creation used the authenticated GitHub CLI because the connector exposes no creation tool for those metadata types.

PDF review companion generated locally from substantive program documents with rendered proposed architecture; Markdown/backlog/issue bodies remain editable implementation authority. PDF has no new implementation or performance evidence.
