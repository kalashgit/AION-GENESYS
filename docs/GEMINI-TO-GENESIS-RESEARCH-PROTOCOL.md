# Gemini → Genesis: research handoff protocol
**Status:** human-operated research input; Gemini is not a trusted evaluator or training authority.

## 1. Purpose
Use Gemini's user-enabled Google Drive access to expand the research library. Then submit bounded, cited claims to the **Genesis offline research intake**. Treat every generated claim as an unverified research proposal, whether it comes from Gemini, a paper, a book, or another assistant.

Research can be shared across Oracle, TradeFlow, and future Genesis deployments only when source rights, tenancy and publication-time boundaries allow. Each deployment gets its own domain; reusable neutral research lives in the `core` scope only after review.

## 2. Where research lives
- [AION Genesis research index](https://docs.google.com/document/d/13TNgbTkGn-KeJt5g4FC-Y4Kvngp5zbSDRw4zYB-HE6o/edit)
- [Oracle project index](https://docs.google.com/document/d/1LaCxrclGhLQU3pB1FJ-9wYDmU4thLY2tO29ngGWbQ6U/edit)
- [Genesis Academy architecture](https://docs.google.com/document/d/1BDRZ8Z22X4TIGC2dG6HaUmQvGWBXn5ptwYv_gjrRQic/edit)
- [Trader & strategist casebook](https://docs.google.com/document/d/1_7NQd-Ip3UXZIjp4UVopSQEHX8s_OCI7QaUV2u_AvcU/edit)
- [Existing MARKETFLOW academy](https://drive.google.com/drive/folders/1HsdZKVoVyWcO2_zfFYNF-5VL1fJW9Dyp)
- Code and approved source IDs: `genesis_knowledge/seeds/source-register.json`.

**Do not overwrite canonical documents without review.** Create research drafts with an update log. Cite exact sources and distinguish first observed date from publication date and trade/holdings as-of date. Tag sources `REFERENCE_ONLY` until usage rights are verified.

## 3. Copy-paste Gemini research instruction

> You are a research analyst for AION Genesis, an evidence-driven AI research and decision-support laboratory. Work from my connected Google Drive collection, beginning with the Genesis and Project Oracle indexes. Read the existing trading Academy, pattern catalog, strategy playbook, historical trader casebook, and research/evaluation standards.
>
> Your first assignment is a **source-first, critical and reproducible research expansion**, not trading advice. Research historical traders, systematic strategists, volatility/momentum/mean-reversion research, order execution, market microstructure, walk-forward validation, deceptive backtests and penny-stock/manipulation risks.
>
> Create a separate Google Doc called **Genesis Research Batch 001 — Source & Claim Register**, with: original source URL, title, author, exact publication time (unknown if not verified), precise section/page reference, claimed method, falsifiable mechanism, applicable instrument/timeframe, contradictory findings, data/license permissions, first date the information would have been available in a historical test, and status UNVERIFIED/CONTESTED/SUPPORTED-BY-REPLICATION.
>
> Analyze our existing 100 pattern entries and 12 strategy families as *hypotheses*, not proven profits. Treat book narratives, self-reported returns and famous traders' interviews as selectively reported evidence unless an independently audited performance record exists. Do not reproduce long copyrighted passages, download paywalled books or invent missing trades. Public SEC 13F positions are delayed holdings, not realtime scalping entries; microcap promotions are manipulation-risk indicators.
>
> For 10 selected hypotheses, produce: strongest supporting argument, strongest opposing explanation, precise trigger and invalidation, minimum credible data, after-cost falsification experiment, best no-trade alternative, and conditions where the hypothesis should be rejected.
>
> At the end, create a **Gemini Research Bundle 001** section using the exact machine-readable schema below. Include only source IDs already found in our approved source register. For new sources, propose a separate review queue entry; do not assign yourself rights, source verification or training approval. If a source cannot be confirmed, mark it unknown and do not fabricate the citation.
>
> Keep all Gemini-generated claims tagged as UNVERIFIED until a separate Genesis evaluation confirms them. Do not modify brokerage accounts, execute trades, request private passwords, upload secrets or initiate paid services. Update the index only with links to completed draft research and a clear status note.

## 4. Machine-readable bundle contract

Local file must be UTF-8 JSON, maximum 256 KiB, containing 1–50 claims. Exact keys:

```json
{
  "schema": "GenesisGeminiResearchBundle/1",
  "bundle_id": "batch001",
  "domain": "oracle",
  "created_at": "2026-11-21T20:00:00Z",
  "producer": "Gemini",
  "research_question": "Which historical breakout hypotheses survive after-cost tests?",
  "claims": [
    {
      "claim_id": "hyp1",
      "source_id": "marketflow-strategies",
      "source_locator": "Strategy 2 — Donchian / prior-high breakout",
      "published_at": null,
      "kind": "HYPOTHESIS",
      "claim": "Prior-high breakouts may show conditional continuation under adequate liquidity.",
      "counterargument": "Ranges, wide spreads and selection bias can reverse apparent advantage.",
      "falsification_test": "Run a preregistered completed-bar replay, conservative costs and unseen-market holdout versus cash."
    }
  ]
}
```

The timestamp above is **illustrative**, not a claim that Gemini already generated research. In real use, `created_at` is the actual UTC generation time; `published_at: null` if genuinely unknown. Source ID must be in the curated repository registry and marked REVIEWED plus RETRIEVAL_ALLOWED or TRAINING_ALLOWED (the latter is never inferred).

Do not invent a SOURCE_REGISTERED event or a VERIFIED label in the Gemini payload.

## 5. Import + evaluate (no API credentials)

Run from the repository root:

```sh
python -m genesis_knowledge.gemini_intake research-batch-001.json \
  --ledger research-data/knowledge.jsonl

# After verifying dry-run and the source IDs:
python -m genesis_knowledge.gemini_intake research-batch-001.json \
  --ledger research-data/knowledge.jsonl --commit

# Optional one-command research loop (fixture evaluation only):
python -m genesis_knowledge.research_cycle research-batch-001.json \
  --ledger research-data/knowledge.jsonl --commit \
  --cases dev-cases.json --predictions model-predictions.json \
  --partition validation --model-id Qwen3-0.6B-base \
  --experiment-id L001-development --report research-data/latest-cycle.json
```

The CLI does **not** connect to Gemini or Drive. Export approved research content to local JSON, or have ChatGPT review a connected Google Doc and author a validated export in a later implementation session. Gemini's consumer Drive permission is not a server-to-server API credential for Oracle.

## 6. Evaluation and operating limits

The initial loop is: **Gemini bundle → source-rights gate → unverified evidence ledger → existing Genesis v3 EvidenceGate → optional deterministic sandbox evaluator → development-only curriculum proposal**.

It is not yet a LoRA trainer, crawler, timed daemon, independent sealed-holdout service, profitable trading system or autonomous agent. The evaluator accepts independently labeled sandbox fixtures and model predictions; labels must never be supplied to the candidate model. A held-out fixture in the same repository is only an engineering smoke test—not a genuinely sealed market evaluation.

Next phases: authorized incremental source fetcher, independent citation verification, protected evaluation worker, GML Academy curriculum adapter, LoRA baseline/adapter evaluation, bounded locally scheduled runs with pause/rollback, later paper-only Oracle integration. No direct live brokerage orders without separate human authorization.

## 7. Resource budget and observability

Default offline local scripts, standard-library-only Python, explicit user-triggered import, maximum 50 claims per batch, domain-specific quotas, no new paid API calls. Measure source-document count, accepted/rejected claims, contradiction rate, hallucinated citations, observed coverage, evaluation correctness and per-run time/cost. A failed experiment is a valid result and must remain in the audit trail.

**Promotion is never implicit:** source retrieval ≠ knowledge verification ≠ evaluator success ≠ LoRA training ≠ broker authorization.
