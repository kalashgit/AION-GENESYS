# Campaign 4 — Infrastructure, integration and autonomous operations

**Proposed local-first implementation.** [I01–I12 tasks](../campaign/engineering-backlog.json), [audit](MASTER-ENGINEERING-CAMPAIGN.md), [dependency graph](ENGINEERING-DEPENDENCY-GRAPH.md). No infrastructure provisioning/paid costs/deployment/merge occurs in this planning PR.

## 1. Existing versus missing

| Component | Classification | Evidence and gap |
| --- | --- | --- |
| Private integrated main | Planned but not implemented | main README only; all13 application PRs draft/unmerged |
| Existing terminal/worker isolation | Implemented only in a draft pull request | local-access.js/Vite/genesys-server: loopback, peer/Host/Origin checks, bounded subprocess; LAN auth still missing |
| Python/Node/browser/CI primitives | Implemented only in a draft pull request | existing workflows/locks/tests, source integrity; complete current candidate needs I01 full suite |
| Versioned legacy adapters | Existing but incomplete (draft) | request/review v2, founder metric/evidence intake v1, synthetic campaign v1; new shared schema/custody needed |
| Persistent protected research store | Planned but not implemented | local JSONL/SQLite primitives, lab PR19 synthetic journal; no independently operated custody/backup |
| Source rights checks | Existing but incomplete (draft) | profile gates/explicit denials; signed purpose/expiry/retention/revocation framework needed |
| Model runtime | Blocked by external dependency | wrapper code available, actual checkpoint/license/hardware/approved endpoint not confirmed |
| Langfuse | Planned but not implemented | public integration guide only; SDK/endpoint/privacy/budget gate |
| Bounded scheduling | Existing but incomplete (draft) | synthetic10min3-trial workflow declared, unmerged/default schedule inactive; no durable model scheduler |
| Independent risk, observability, recovery | Planned but not implemented | I08–I10/O08 |
| iPhone/TV actual device gate | Blocked by external dependency | devices/gateway/manual acceptance; emulation not proof |
| Founder full-system dashboards/readiness | Planned but not implemented | existing local reports incomplete full loop; I11/I12 |

## 2. Topology and security boundaries

```mermaid
flowchart LR
  U[Founder / engineer] --> UI[Existing Oracle Canvas terminal]
  UI --> GW[Loopback authenticated local research gateway]
  GW --> P[Genesis research proposer / durable runner]
  P --> M[Approved local model process]
  P --> REG[Immutable registry + private evidence store]
  REG --> W[Sandbox experiment worker]
  W --> E[Independent evaluator / label custody]
  E --> REG
  REG --> MEM[Reviewed evidence memory projection]
  MEM --> P
  REG --> V[Signed read-only dashboard projection]
  V --> UI
  D[Licensed market capture / quality] --> W
  D --> R[Deterministic risk governor]
  W --> R
  R --> PAPER[Paper fill + accounting]
  PAPER --> E
  P -. denied .-> B[Broker order authority absent]
```

These are proposed boundaries over existing modules; not all services already exist. Deploy as existing Node terminal/gateway and modular Python processes, separate non-root OS identities for proposer/worker/evaluator/risk, private file mounts and loopback sockets. Single host initially; evaluator key and final labels reviewer-owned. No shell tool for model, no broker secret mount, no public lab read of private datasets. Agents cooperate via immutable scoped artifacts, not shared mutable prompts. Optional remote inference/telemetry needs approved endpoint/rights/export policy; no assumed external network access in deterministic worker.

Default local gateway preserves existing Host/Origin/peer protections and bounded worker protocol. LAN/device mode is a separate authenticated reverse-proxy configuration with TLS, short session expiry/CSRF, operator versus read-only permissions and no public Vite binding. UI and worker cannot bypass risk through alternate endpoints. A schema validates shape; policy validates authority; independently signed receipt validates custody—not interchangeable controls.

## 3. Contracts and storage

New `contracts/v1/` schemas bound256KiB envelopes, unknown fields/versions rejected, duplicate keys rejected, finite scalar checks, bounded arrays. Integer UTCms safe across JS/Python; decimal-string money with fixed declared quantum. Canonical compact JSON with sorted keys and no NaN is versioned; UTF-8 normalization not silently changed; common golden vectors cover Unicode, decimal and signed envelope hashes. Existing OracleGenesysRequest/2 numeric snapshot hash projection uses its own explicit typed IEEE754 scheme; **do not silently rehash legacy snapshots using new JSON rules**. Migration adapters preserve original hashes and classify trust downgrade.

SQLite WAL metadata on private encrypted existing disk, single writer; FTS5 and indexes for source/domain/time/experiment/status; private CAS artifact paths `sha256/ab/cdef...` written temp→fsync→atomic rename before transaction reference. Bound metadata/queue/output sizes. Transactions include event+outbox, unique request/idempotency keys and expected-version compare-and-swap. Encrypted backups and strict permissions; filenames/paths are implementation-owned, never accepted from model. When actual concurrent writer needs exceed one process or volume/latency SLO fails, benchmark PostgreSQL as migration ADR; no cloud DB prerequisite.

| Table/projection | Primary identity / essential columns | Write authority |
| --- | --- | --- |
| artifacts | sha256 PK, media_type,size,relative_path,rights_id,created,retention | approved importer/worker; immutable bytes |
| hypotheses | id PK, content_hash UNIQUE, proposer,scope,created | registry only |
| experiments | id PK,spec_hash UNIQUE,hypothesis_id,exposure_hash,state | registry immutable spec + event transitions |
| events | (run_id,sequence) PK,event_id UNIQUE,type,payload_hash,prev_hash,actor | serialized writer |
| outbox | effect_key PK,request_hash,status,downstream_receipt | runner, transaction with checkpoint |
| checkpoints | (task_id,version) PK,node,release_hash,state_hash,lease_epoch | runner CAS |
| accesses | id,principal,artifact,scope,purpose,time,result | policy/evaluator append-only |
| rights | id/version PK,source,purposes,license_hash,reviewer,expiry,revocation | human reviewed custodian |
| evaluations | receipt_hash PK,spec_hash,evaluator_sha,verdict,key_id,signature | evaluator, append-only |
| memory_events | id,base_snapshot,delta_hash,receipt,reviewer,state | reviewed memory gate |
| risk_events | sequence,policy_hash,latch_epoch,portfolio_revision,decision | risk process only |
| scorecard/FTS views | rebuildable projections | deterministic projection builder |

Evidence append-only is an application/role policy, not immunity to host admin. Anchor ledger head/signature with independent reviewer custody; HMAC with same writer is integrity check, not independent authorship. Hashes don't establish licensed origin. SQL schema migrations are versioned, backup first, new writers reject old schema; rollback readers must support both or remain read-only. Revoked/deleted rights invalidate projections and stop new derived use; retain only legally permissible audit metadata.

## 4. Model and agent runtime

G01 probes actual CPU/RAM/GPU/disk/runtime/checkpoint digest/license; no model download or paid GPU assumed. Existing LocalOllamaAdapter loops only local and uses contractor schema; research wrapper adds new schema outside vendor. Single-flight inference, bounded request/output/timeout/retry and token telemetry. Small model is candidate baseline, not a performance promise. vLLM/hosted APIs evaluated only if measured need/resources justify them; model API availability alone does not prove trained intelligence.

Durable runner stores explicit states/artifact IDs and pending effects. Tool dispatcher checks principal/scope/expiry/revocation/purpose/budget before each effect, including resume/retry. Read evidence, propose hypothesis, submit registered experiment, read permitted aggregate receipt only. No evaluator data access, broker routes, shell commands, arbitrary file/network paths or source self-approval. Prompt injection can cause bad proposals but cannot create capabilities. Cancellation persists and revokes future effects; worker kill leaves partial evidence and reconciliation state.

## 5. Langfuse and observability

Implement optional observer outside vendor. Pin SDK after current official [Python SDK](https://langfuse.com/docs/observability/sdk/python/overview) compatibility check with actual server. Existing design guide not proof endpoint configured. Trace task/run/node/model/tool/experiment/evaluator receipt, prompt/model/version hashes, actual token counts/latency/error/budget. Default export metadata/redacted summaries only; no broker credentials/raw private market series/final test labels/hidden reasoning. Allowlisted fields and planted secret canary tests mandatory. Dataset versions contain scenario hashes and rights-cleared inputs; evaluator private labels not generally visible. Deterministic scorers versioned, no LLM judge sole gate.

Bounded private outbox10MiB, best-effort telemetry; financial evidence journal is durable and never dropped with telemetry. Export outages can't block risk. Target<=5% research latency overhead, record drops/backlog. Prove actual sent/retrieved spans on an existing approved endpoint or mark remote acceptance blocked. No Langfuse cloud purchase or assumption its account tools authorize spending.

Monitor source freshness/clock drift/gaps, risk denial/latch, worker lease/queue/latency, model validity/tokens, evaluator signature/lag, receipt corruption, disk/RAM, budget reservations versus actual, CI/release state and backup age.5s heartbeat plus immediate fault event. Alerts are local operator inbox initially; email/Slack messages require separate explicit instruction. Critical fault blocks new risk within1s, degraded services expose known state. Deduplicate alert storms and persist counts; operator ack/reset not model self-repair.

## 6. CI/CD, scheduled autonomy and supply chain

Keep source-manifest integrity mandatory, upstream168 files unchanged. Python3.12/Node24 plus exact tested patch+dependency locks; core/model/orchestration/training dependencies isolated. Pin action commits, read-only token, persist-credentials=false, timeout and concurrency. No privileged untrusted PR code, poisoned cache trust or unrestricted artifact download/extraction. Source archive digest verification required in addition to Git ref; current PR13 pinned public tarball not cryptographically verified by archive digest. SBOM/license review/secret scan and dependency changes reviewed. Ordinary PR CI uses synthetic fixtures and zero secret/network/provider/training requirements.

Pipeline tiers: docs/backlog/schema links; core units/vendor hash; Python↔JS contracts; simulator/risk integration and adversarial fixtures; browser/build; optional actual-model smoke on approved runner; evaluator-custody check; physical device/manual gates; full release candidate E2E/restore. Paths filtering cannot waive full candidate gate. Report exact head, counts/skips, artifact checksums, permissions and environment. A test pass proves its test, not complete-system readiness. No workflow/deploy enabled from this documentation branch.

Scheduler default one active job, three trials,600s wall/300CPU seconds/12k model tokens, queue100 entries, operator decision queue3. Reserve and reconcile resource budgets, paid cap0. Hardware model memory budget measured before launch; use killable isolated processes and bounded output. Schedule daily synthetic job only after approved integration/activation, not from unmerged PR schedule. Unknown external effect holds reservation until reconciled; lease expiry alone not proof no effect. Pause cancels pending admissions, preserves active effects/partial evidence and handoff. Never start unbounded recursive research just because a new negative result exists.

## 7. Deployment, recovery and disaster recovery

Composite ReleaseManifest binds code/tree, contract schemas, environment, model/tokenizer/adapter, prompt/planner/router, memory snapshot, rights/policy, strategy/risk/cost/simulator and evaluator hashes. Rollback is a specific release and compatible state migration, not “git reset main.” Staging only in initial implementation; future production deploy/merge separate founder action with full receipts.

Local crash: acknowledged metadata RPO0 via fsync/atomic transaction; no duplicated logical effect; recover<=60s worker lease or15min operator recovery target. Disaster backup: proposed daily encrypted SQLite online backup+CAS manifest (7daily/4weekly), separate private existing storage; RPO<=24h and RTO<=15min **only once rehearsed**, storage availability unknown. Backup frequency must increase if acceptable disaster loss is lower. Verify weekly restore and key recovery; independent reviewer ensures final label custody isn't leaked into proposer backup. Key loss fails closed; revoke/rotate with receipt lineage.

Recovery commands to implement: pause→snapshot logs/checkpoint→verify source/store/receipt→reconcile unknown effects/portfolio→restore into new directory→replay verified suffix→recheck rights/policy/model release→operator resume. Corruption never “fixed” by truncating bad evidence silently. Risk latch persists; on startup deny until portfolio reconciles. Full disk halts admission at70% proposed watermark and preserves evidence capacity; do not delete licensed raw data ad hoc to keep trading. Network outage shows stale, no new exposure, keep position and uncertainty visible. Evaluator outage blocks promotion, not provenance records. Failed release pins prior reviewed read-only/paper version and retains incident.

Founder dashboard I11 separates engineering/integration, intelligence, science and economics with evidence and blocked states. Exact milestones/issues are [backlog](../campaign/engineering-backlog.json), not promises. I12 independent assessment can pass software readiness while failing +5% economics; neither grants live-order authority.

Rendered proposed architecture: [SVG](../campaign/diagrams/proposed-system.svg), [editable DOT source](../campaign/diagrams/proposed-system.dot).
