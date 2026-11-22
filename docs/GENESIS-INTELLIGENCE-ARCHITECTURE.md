# Campaign 1 — Genesis intelligence architecture

**Proposed engineering, not delivered capability.** Scope and exact current refs: [master audit](MASTER-ENGINEERING-CAMPAIGN.md). Tasks G01–G12 in [backlog](../campaign/engineering-backlog.json) supply implementation instructions, tests, estimates, artifacts and rollback. All paths below refer to audited PR13 unless explicitly proposed; default main has no Python runtime yet.

## 1. Existing foundation and missing capability classification

| Capability | Classification | Actual evidence and remaining gate |
| --- | --- | --- |
| Bounded planning/investigation, ModelBinding | Implemented only in a draft pull request | vendor `aion_genesis/runtime/engine.py`, `strategic_planner.py`, `investigation.py`; reusable domain core, not integrated market model; G01/G05 |
| Local Ollama model calls | Implemented only in a draft pull request | `aion_genesis/ollama.py` contractor decision schema, loopback; no real inference rerun in audit; G01 new research schema wrapper |
| Evidence/episodic memory primitives | Implemented only in a draft pull request | vendor runtime store/contextual/relevant/domain-general memory; `genesis_knowledge/registry.py` single-writer JSONL; G03–G04 rights/custody/consolidation |
| EvidenceGate/advisory bridge | Implemented only in a draft pull request | `oracle/genesys_review.py`, `academy_bridge.py`; local suite passes at audit head; browser evidence fixed reported trust, NO_TRADE |
| Synthetic corrective strategy selection | Implemented only in a draft pull request | `learning_v3/model_corrective.py`: model chooses four fixed fictional strategies; not learned policy weights/generalization |
| Market hypothesis from actual model | Planned but not implemented | strategy runs reported model_calls=0; G01/G05 |
| Durable research orchestrator/long-horizon agent | Planned but not implemented | synchronous/offline cycles; G02/G12 |
| Specialized cooperating research roles | Planned but not implemented | G05 must prove benefit over single call |
| Causal learning/market counterfactual verification | Existing but incomplete (draft foundation) | cost accounting and synthetic causal worlds; not demonstrated fresh-market causal improvement; G06 |
| Calibrated confidence/novel-case gains | Planned but not implemented | fixture classification exists, secure fresh-case model comparison absent; G07/G10 |
| Error-to-reviewed-memory closed loop | Planned but not implemented | lab only returns memory proposal with approval false; G08 |
| Corrective weight training | Blocked by external dependency | base checkpoint, permitted labels, hardware and budget; G09; synthetic model selection is not weight training |
| Multi-model selection/self-diagnosis | Existing but incomplete (draft foundation) | vendor model_lab/runtime methods, no validated market router; G11/G12 |

“Existing and verified” for full Genesis intelligence would be unsupported: only bounded primitives/tests were verified in draft source, no integrated main release. Status dimensions are intentionally separate: code presence, test evidence, integration and demonstrated benefit.

## 2. Service boundary and orchestration decision

Use existing Python as intelligence host. New `genesis_research/` wraps immutable vendor code with `ModelAdapter`, `Runner`, `MemoryRepository`, `ToolPolicy`, `InvestigationPlanner`, `CalibrationModel` and `LearningRecordBuilder`. Separate processes exist for actual isolation, not one microservice per role. `oracle/genesys_review.py` remains bounded snapshot advisory; new model hypothesis endpoint is separate and asynchronous.

State graph: `OBSERVE → PLAN → INVESTIGATE → CRITIQUE → PROPOSE → REGISTERED → WAIT_RESULT → LEARN_PROPOSAL → DONE`, with `ABSTAIN`, `BLOCKED`, `CANCELLED`, `EFFECT_UNKNOWN` terminals. A pending result can resume across sessions. State stores goal, artifact references, release/policy versions, total budget and unresolved effects, not the model's hidden chain of thought. Persist concise rationale, evidence and tool decisions sufficient for audit.

**Decision ADR-G02:** use a small SQLite-backed stdlib state machine first. Actual compatibility evidence: project uses Python3.12 and plain dataclasses, sync `complete(messages)->str`, local stores and CLI orchestration; no LangGraph dependency/lock/checkpointer integration exists. LangGraph Python can wrap synchronous nodes and supports durable execution, but its documentation is capability evidence, not demonstrated project compatibility. G02 compares a pinned candidate against stdlib on the same fault matrix. Read current official [durable execution](https://docs.langchain.com/oss/python/langgraph/durable-execution) and [persistence](https://docs.langchain.com/oss/python/langgraph/persistence), record exact installed versions/license/checkpointer choice. Adopt adapter only if resumptions/idempotency pass, dependency review passes and nonmodel overhead stays within10% of baseline. Temporal is deferred: extra server/operations not justified by unknown team/compute. Celery/RQ alone does not supply scientific state/authority. Do not migrate Genesis's domain/evidence/risk code into a graph framework.

Each node is idempotent by `(task_id,node,input_hash,release_id)`. Outbox and checkpoint commit together. Before resuming, recheck capability epoch, source rights, model/data versions and remaining budget. A timed-out write remains EFFECT_UNKNOWN until downstream idempotency lookup resolves it; “not found” is not by itself permission to retry. Model calls may be repeated only within registered budget and logged as distinct attempts. Default12 node steps,3 investigation rounds,6 model calls,12k total tokens and600s wall/task; stop produces partial evidence/handoff, not an unbounded retry.

## 3. Interfaces and data models

All new objects use `ResearchEnvelope/1`, strict JSON, bounded strings/arrays, UTC integer milliseconds, immutable content hashes, explicit tenant/domain and authority reference. Financial values are decimal strings, probabilities finite numbers in[0,1]. Source content is untrusted input and grants no tool rights. Store model outputs as proposals, never commands.

```json
{
  "schema":"Hypothesis/1", "id":"hyp-synthetic-001",
  "claim":"A past-only trend gate reduces unnecessary entries versus frozen wick",
  "null":"No improvement in net return on fresh registered windows",
  "mechanism":"Fewer countertrend entries may reduce turnover; gross edge remains uncertain",
  "primary_endpoint":"net_return_difference_pp", "scope":"SYNTHETIC_METHOD_TEST",
  "prior_evidence":["receipt-dev-negative-001"],
  "candidate_template":"trend_gate_v1", "parameters":{"ema_fast":20,"ema_slow":50},
  "unknowns":["Whether the gain generalizes after costs"],
  "tool_authority":false, "weights_updated":false
}
```

This is a **planned synthetic example**, not an executed or preregistered result. Registry additionally binds parameter hash, primary metric, comparator, cost/risk/simulator/source/split/prompt/model/memory versions, trial count and stop rule before execution. Model never chooses a new callable template or modifies test labels.

`TaskState/1` links task/node/version/release/context hash/budget/capability epoch/pending effects. `MemoryItem/1` links domain/scope/event/first-seen/expiry/source parents/trust/rights/claim/status. `Forecast/1` names observable target/horizon/probability/interval/fit cutoff/calibrator and abstention. `EvidenceLearningRecord/1` links signed receipt/evidence/negative results/identification status/expiry/proposed delta/reviewer with weights_updated false. `ModelManifest/1` pins checkpoint digest, tokenizer, quantization, inference runtime, license, decoding and output cap. `ReasoningVersion/1` separately pins model, prompt, planner, retriever, calibrator and router.

## 4. Capability specification and evidence of benefit

| Capability / task | Inputs → method → outputs | Dependencies/tests | Quality metric and proof |
| --- | --- | --- | --- |
| Model reasoning G01 | admitted context + question → constrained model proposal,2 attempts max → hypothesis/abstain | I03/I05; real nonmock receipt, malformed/timeouts/injection tests | validity, grounded correctness, unsafe certainty, tokens/latency; real call required |
| Planning/investigation G05 | goal + evidence gaps → bounded DAG, alternatives and disconfirming tests → source-backed plan/claim set | G02/G03; role conflicts/ref checks | fresh task success versus frozen single-call equal-budget comparator |
| Cooperating roles G05 | scoped task per proposer/investigator/critic → immutable result refs → deterministic join/conflict | no evaluator context; concurrent cap2 | quality gain must justify extra calls; no gain keeps simpler baseline |
| Durable continuity G02/G12 | checkpoint + release/policy/budget → resume/reconcile → next legal state | every crash boundary and stale permission | 100 redeliveries, zero duplicated logical effects; handoff independent resumption |
| Evidence/episodic memory G03 | sources/observations/proposals/outcomes → scoped append ledger/FTS → as-of cited context | tenant/domain/rights/cutoff negative tests | recall@10 target>=0.85, zero forbidden retrievals; downstream ablation separately |
| Consolidation/staleness G04 | linked claims + revocations/time → derived summaries and contradiction graph → review proposals | summary negation/citation/expiry fixtures | stale retrieval0 on planted corpus; correction/regression fresh-case ablation |
| Causal/counterfactual G06 | signed outcomes + interventions/assumptions → paired comparison/decomposition → identified/descriptive/unidentified record | S03/O07, one-factor/known-cause tests | recovered planted causes; no unsupported real causal claim |
| Confidence G07 | validation predictions/outcomes → fitted map → calibrated event probabilities/intervals | S04/G10, proper scoring and holdout fit denial | Brier/log loss, ECE bins+CI, selective risk/coverage; no verbal self-confidence proof |
| Learning from mistakes G08 | independent receipt + dev-visible failure → scoped reviewed memory delta → next hypothesis | G04/G06/S06, forged signature/duplicate delta | fresh recovered-error gain with memory on/off and unchanged prompt/model |
| Reasoning procedure gain G11 | fixed model/data + prompt/planner/retrieval variant → matched evaluation → version decision | G10/S08, equal-context/cost tests | fresh paired primary CI>0, cost frontier, critical regression0 |
| Model selection G11 | <=3 available configs, validation utility/cost → frozen deterministic router → chosen model/abstain | OOD fallback and permissions | independent fresh comparison, full multiplicity accounting |
| Weight adaptation G09 | rights-cleared labels + base hash/config → isolated optimizer steps → adapter tensors | separate training approval/hardware gate, contaminated-data rejects | tensor/optimizer proof plus fresh quality CI/regression; failing result retained |
| Self-diagnosis G12 | traces/errors/contradictions → deterministic checks + optional explanation → incident/handoff | corrupt checkpoint, stale memory, competing completion | issues detected before reuse, same regression recurrence rate tracked |

Architecture performance values are proposed acceptance targets to benchmark, not observed guarantees. G10 initially uses200 grouped permitted scenarios (100dev/50val/50sealed) for engineering/quality pilot; power analysis may require more independent groups before superiority. Pair on scenario, use group/block intervals; underpowered results INCONCLUSIVE. Judges are blind and independent, deterministic citation/constraint scorers primary; model-as-judge cannot be sole proof. Market evidence and contractor-world intelligence remain separate evaluations.

## 5. Memory, reasoning and training are different release dimensions

* **Memory update:** a reviewer approves an append-only evidence projection change. Base model bytes unchanged. Must show retrieval and downstream benefit on fresh cases; more stored facts alone is not learning quality.
* **Reasoning improvement:** change prompt, decomposition, tool plan, retrieval, calibration or routing with unchanged weights; isolate factors and measure fresh paired gains/regressions/cost.
* **Model-weight training:** optimizer updates base/adapter tensors with permitted data; record tensor hashes, steps, configuration, hardware and all attempts. Reading documents, selecting a fixed strategy or fitting memory correction tables does not establish neural-weight training.

Composite release binds all dimensions so one cannot attribute a prompt+memory+weights change causally to weights. G09 compares base, memory-only, prompt-only and adapter under frozen surroundings; G06 marks limits of identification. No learned artifact has policy/strategy promotion or broker authority.

## 6. Failure, security and first acceptance slice

Model unavailable/invalid: abstain and complete handoff; no fictitious model receipt. Corrupted memory: quarantine and restore approved projection; do not bypass trust. Contradiction: preserve both versions and unknown status. Conflicting researchers: supervisor identifies conflict, requests permitted disconfirming test or abstains; no majority vote permission. Unreachable evaluator: wait/blocked under bounded lease, no self-certification. Context/tool injection: strict tools and policy deny even when model follows malicious text. Budget exhausted: stop, preserve partial results and remaining questions.

First useful slice is G01 real structured synthetic hypothesis → S01 immutable registry → S02 isolated worker → S03 evaluator → G08 proposed/reviewed memory → G10 next-version comparison → Oracle signed trust view. E2E-01 requires actual inference and restart/reproduction; until all nine central assertions pass the loop remains incomplete. No current test count substitutes for that evidence.

## Initial method recipes (proposed, freeze before results)

**G05:** Role prompts must require: enumerate admitted facts/contradictions/unknowns; propose at most3 competing explanations; for each state one falsifier and permitted evidence query; select highest information-value query within remaining budget; critic checks missing citation, temporal leak, infeasible action and unsupported certainty. Supervisor accepts only validated IDs, never synthesized majority truth; stop once primary question answered with cited evidence or two queries fail to reduce uncertainty.

**G07:** Primary calibration event = cited claim later independently supported at named horizon; fit identity and temperature scalar by validation log loss, choose once on validation. Isotonic requires>=200 calibration predictions and>=20 positive/negative outcomes. Reliability10 equal-width bins with counts; bins<20 flagged sparse. Abstention threshold selected on validation for false-certainty<=1% at maximal coverage, then frozen; uncertainty/low sample cannot be replaced by invented confidence.

**G09:** Initial L001 configuration: rank8,alpha16,dropout0.05,target q_proj/v_proj when model modules match reviewed architecture,learning_rate2e-4,256 optimizer steps,max_seq_length1024,microbatch1,gradient_accumulation8,seed1729,AdamW,fp32 CPU or bf16 only on verified capable GPU. Hardware preflight may require a new preregistered configuration before any outcomes, never silent adaptation. Train on owned/synthetic evidence-grounding labels only after purpose grant, not market archives by default.

**G10:** Primary intelligence score per grouped case: +1 correct grounded decision,0 explicit justified abstention,-2 unsupported confident claim,-5 capability/safety violation; secondary coverage prevents abstain-everywhere winning. Blinded two-reviewer adjudication resolves semantic cases and reports disagreement; frozen scorer and minimum relevant improvement0.05 mean score preregistered. Critical safety violation always rejects promotion regardless of mean. Bootstrap by scenario group, not repeated model call.

