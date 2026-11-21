# Project Oracle — Engineering Capability Map and Research Playbook
**Version:** 0.1 · **Status:** engineering policy / reference guide, not implementation evidence.

Purpose: make technical knowledge **portable between ChatGPT, Codex, Claude and human engineers**, without depending on any particular assistant's conversation memory or usage allowance. The model does not retrain itself merely by reading this file; this guide persists the rules and primary documentation so an assistant can load them before each task.

## 1. Current verified state and source-of-truth hierarchy

- Code authority: the exact Git tree under review in `kalashgit/AION-GENESYS`. PR #1 exact-head at `61d7247c5eeb094d1d4a711bd29417b3378aa151` has a green remote GitHub Actions run (https://github.com/kalashgit/AION-GENESYS/actions/runs/44947416960). It remains a **draft**, not merged or deployed at the moment this document was written.
- Design authority: Google Drive Project Oracle (https://drive.google.com/drive/folders/1VWkIpM_Y8NxW285Zp5Co38wtWNb_fCGv), especially documents 03, 06, 11–17.
- Scope of implementation: extracted Genesis core in `vendor/genesys/`, a read-only `oracle/` evidence bridge, and `terminal/` Vite/Canvas interface.
- Prior positive tests prove code integrity and bounded research review—not authenticated live market data, trained model quality, strategy profitability or provider permission.
- Commercial system status: **prototype**. Every outcome must label `SYNTHETIC`, `REPLAY`, `FORWARD_PAPER`, or `REAL` appropriately; current browser data is `UNVERIFIED_REFERENCE` absent trusted first-received records.

## 2. Skills and capabilities to load for each work unit

### A. Software systems, Python and scientific computing
**Skills:** Python 3.12+, typing, dataclasses, JSON schemas, process isolation, libraries, reproducible package builds, async IO, safe subprocesses, telemetry, structured exception handling, SQL transaction semantics.

**Acceptance competence:** inspect existing functions and regression tests; implement pure units with deterministic fixtures; profile and improve without changing semantics; always preserve source and recorded test evidence.

**Canonical tests:** existing `vendor/genesys/tests/` and `tests/`. Optional torch/transformers/peft skips are **not** proof that ML training works.

**Reference:** Python stdlib documentation https://docs.python.org/3/ ; PyTorch https://pytorch.org/docs/stable/index.html ; SQLite https://www.sqlite.org/docs.html

### B. TypeScript, market-data, chart/UI integration
**Skills:** JavaScript/TypeScript, Node 24, Vite, runtime contract validation, WebSocket lifecycle, backoff, deduplication and event-time aggregation, Canvas and KLineChart, remote-control focus, iPhone touch interactions, Playwright.

**Acceptance competence:** use strict provider-labeled `TradeTick`/`QuoteTick`/`Candle` contracts. Treat socket silence as unknown coverage; do not invent bars; late-event updates require revisions. Preserve TV navigation and local access restrictions.

**Source:** `terminal/market-data.js`, `terminal/src.js`, `terminal/local-access.js`, `terminal/tests/` and `docs/SNAPSHOT-IDENTITY.md`.

**Reference:** https://nodejs.org/api/ ; https://www.typescriptlang.org/docs/ ; https://playwright.dev/docs/intro ; https://github.com/klinecharts/KLineChart

### C. LLM architecture and retrieval
**Skills:** constrained structured outputs, local Qwen/Ollama clients, asynchronous request queues, prompt-injection hardening, evidence-linked research summaries, deterministic tool allowlists, eval traces, abort/timeout handling, no agent write privileges.

**Design rule:** Model-generated text is a **proposal**, never an execution instruction. Model memory must not overwrite raw evidence or outcome history. Start with one bounded research process, not a costly swarm of agents.

**References:** https://ollama.com/ ; https://github.com/QwenLM/Qwen3 ; https://docs.vllm.ai/en/latest/ (optional if hardware justifies it); https://sdk.vercel.ai/docs (only if the actual architecture benefits, not a required dependency).

### D. Deep AI development: Qwen 0.6B, LoRA and experiment science
**Skills:** Transformer architecture/tokenization, causal LM loss, data cleaning, held-out evaluation, leakage controls, PyTorch training, PEFT LoRA, TRL SFT, optional preference tuning, checkpoint/adapter metadata, calibration, task-specific error analysis, deterministic seeds and environment capture.

**Primary documentation:**
- https://huggingface.co/docs/peft/main/index
- https://huggingface.co/docs/peft/main/package_reference/lora
- https://huggingface.co/docs/trl/main/sft_trainer
- https://huggingface.co/docs/transformers/main/en/peft
- https://docs.pytorch.org/docs/stable/notes/randomness.html
- https://mlflow.org/docs/latest/ml/tracking (optional local tracker; JSONL manifests suffice initially)

**LoRA L001 — bounded evidence-grounding experiment:**
1. Identify the exact base checkpoint/adapter and model hash. Verify model license, Python dependencies and available hardware/memory before starting training.
2. Freeze an inference-only **base-model baseline** on a task-specific dataset with labels for valid, inconsistent, stale, contradictory and missing evidence.
3. Produce a versioned, de-duplicated dataset with provenance, data-use permissions and `train`/`validation`/`sealed_test` splits grouped by scenario/time-source to avoid near-duplicate leakage. Keep original cases immutable.
4. Define pass/fail metrics **before** tuning: structured-output validity, grounded evidence use, false verification claims, abstention precision/recall, adversarial confusion, held-out generalization and regression against base model. Accuracy alone is insufficient.
5. Train one modest PEFT LoRA adapter with frozen config (rank, alpha, dropout, target modules, precision, max tokens, batch, steps, seed, software versions, device); a dry run comes first.
6. Evaluate both base and adapter under identical decoding, prompts and sealed-test conditions. Report confidence intervals or error bars where meaningful and list every attempted adapter/seed to prevent cherry-picking.
7. Publish report even if the adapter is worse. Retain base model unchanged. No auto-promotion, no autonomous trade or broker action.

**Hardware gate:** No assumption that a GPU, free cloud compute, or an always-on training machine is available. If unavailable, implement static contract tests, dataset builders, dry-run/smoke tests and inference benchmarks; mark GPU training `BLOCKED`. No stealth paid GPU or API purchase.

**Reproducibility nuance:** fixed seeds and algorithms reduce nondeterminism, but cross-hardware/compiler/driver bitwise-identical ML training is not guaranteed. Record actual environment and numerical tolerance. The market **replay** engine separately requires strict 20/20 normalized deterministic outputs.

### E. Market mechanics and risk engineering
**Skills:** orderbook quotes vs trade prices, exchange clocks, symbol mapping, spread/slippage, fees, currency conversion, tick/lot sizes, fee drag on small accounts, market regimes, multiple hypotheses, overfitting, leakage, regime shifts, walk-forward evaluation, causal claims, PnL reconciliation, no-trade baseline, posterior confidence.

**Acceptance:** source and exchange instrument identity stored; Coinbase trade-last and eToro executable bid/ask never conflated; no unauthorized live-order endpoint; paper ledger €15; <=1% planned risk per position when feasible; otherwise `NO_TRADE`.

**Measure:** trade and drawdown after costs; net expectancy, exposure/turnover, false signals, no-trade false positives, parameter stability, untouched market test, holdout usage count.

**Reference:** `docs/NEXT-WORK-UNITS.md` and Drive documents 06/14/15. A positive backtest, even 20/20 reproducible, does not show future profitable returns.

### F. Security, CI, licenses, DevOps
**Skills:** least privilege, Host/Origin/peer checks, browser/worker boundaries, input size and time limits, secret handling, supply chain/SBOM, GitHub Actions pinned commit and artifact hashes, source manifests, reproducible builds, threat modeling, fail-closed modes, rollback.

**Acceptance:** local default stays loopback; eToro relay remains disabled; no AI/broker credentials leak; imported 168 Genesis source files remain hash-identical; report exact CI run and skipped tests; no branch merge/deployment without approval.

**Reference:** `docs/SECURITY-BOUNDARY.md`, `docs/verification.md`, and https://docs.github.com/en/actions

### G. Scientific method and evaluations
**Skills:** falsifiable hypotheses, experimental manifests, sealed test access, negative results, ablation and sensitivity testing, risk-adjusted baseline comparison, proper pre-registration, counterfactuals vs true causal claims, contamination detection and validity limits.

**Acceptance:** `MarketObservation -> Hypothesis -> StrategyVersion -> Experiment -> IndependentEvaluation -> Decision -> Outcome` lineage. Never let the candidate-generating agent inspect final-holdout labels or rewrite evaluation after seeing results. Store evaluator access history, seed, code SHA and dataset hash.

## 3. Engineering workflow and review protocol

For every code request, answer these five questions in artifacts rather than unsupported prose:

1. **What exists?** Exact source files, upstream hashes, branch and current test.
2. **What changes?** One scoped work unit and immutable input/output contract.
3. **How do we know it works?** Negative fixtures, baseline comparisons and measured acceptance tests.
4. **What could fail?** Security/privacy, time ordering, data license, cost, outage, replay contamination, model hallucinations.
5. **What remains unverified?** Hardware, real feed, live market provenance, broker permissions, ML training, model improvement, deployment.

Changes on isolated branches, staged reviews, exact-SHA remote CI when possible. No claim that a GitHub write equates to a tested executable system.

## 4. Prioritized near-term integration steps

**O1 — Market Truth:** schema validation, UTC source/receipt times, trade vs quote basis, data quality, immutable hashes and negative tests.

**O2 — Historical Memory:** SQLite append-only event journal, dataset export/manifests, late revisions, 15s/60s bars, 20/20 deterministic historical replay, no outside calls.

**O3 — First Strategy:** deterministic completed-bar rules, EMA tests, €15 after-cost paper account, no-trade comparator, candidate and evaluator manifests, honest unknowns.

**L001 — Genesis Evidence LoRA (parallel, isolated):** base-vs-adapter evidence validation experiment on permitted synthetic and bounded historical inputs with sealed unfamiliar evaluation. No broker and no auto-promotion.

**I001 — Controlled Research Integration:** Genesis can submit only versioned hypothesis objects; an independent executor evaluates them against frozen data; a risk gate rejects unknowns; UI displays the result as research-only.

Do not substitute a chat agent framework, Vercel deployment, Cloudflare service or paid data provider for the current stable core unless a grounded requirement and measured cost justify a change.

## 5. Metrics and development reporting

Each PR should include machine-readable evidence:
- current source SHA, previous SHA, import manifests;
- build, unit, integration, security and browser test totals with skips/failures;
- replay dataset hash, run count, deterministic output hashes and no-lookahead results;
- L001 model/baseline/config/dataset hashes and sealed evaluation report, when trained;
- estimated and actual resource cost; paid services disabled unless approved;
- explicit `VERIFIED`, `BLOCKED`, or `EXPERIMENTAL` status.

**Oracle's differentiator is not a claim that a neural model understands the market. It is a process that makes proposed decisions falsifiable and preserves the independent evidence that supports or rejects them.**
