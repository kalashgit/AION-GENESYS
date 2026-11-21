# Genesis Universal Knowledge: foundation v0.1

**Status: working data-model code + reference corpora, not an autonomous learner, source crawler, or profitable strategy.**
This module is deliberately independent of the TradeFlow application, the Oracle chart hot path, and `vendor/genesys/`.

## Verified source corpus

- `seeds/marketflow-patterns.json`: **100 user-authored MARKETFLOW pattern records**, each with geometry, typical textbook bias, contextual checks, and failure mode. Source: [MARKETFLOW Pattern Catalog](https://docs.google.com/spreadsheets/d/16YV6tQDuZ-cYdd9paOHhyxLt1eWhFuWDxGLZcNCl56M/edit). These are **descriptive ideas, not proven edge or labeled winning trades**.
- `seeds/strategy-families.json`: **12 strategy families** from the [MARKETFLOW Strategy Playbook](https://docs.google.com/document/d/16Vfuk9WpAEyNjuz-XCjKh2GI9-UBWRshoLYfiGCHkVI/edit); precise executable rules and market performance remain unverified.
- `seeds/trader-casebook.json`: **12 historical/trader research leads** (names, reading metadata, approaches to investigate). Neither historical returns nor ongoing positions are verified. Not a ranked performance table.
- `seeds/source-register.json`: 16 user-owned and official reference URLs, each with domain, rights and review status. External references are REFERENCE_ONLY until terms/license and ingestion rights are reviewed.

The other MARKETFLOW books, journal and documents remain in Drive; this project references them instead of bulk copying material or prematurely creating training labels. The imported 100 pattern rows are user-authored Drive data, and their original source URL is retained.

## Current code

`registry.py` implements `KnowledgeLedger`: single-writer append-only JSONL events, a hash chain, source registration, unverified hypothesis/evidence notes, as-of lexical retrieval and nonexecuting fetch proposals. Every source/note is domain-scoped. `core` knowledge may be shared; private `oracle` evidence cannot be retrieved as `tradeflow` or `northline` knowledge. The immutable hash chain can detect incidental edits if its tip is anchored elsewhere; it **is not tamper-proof** against a privileged file editor who rewrites the chain.

The ledger is an initial research primitive. **It has no automatic background fetch, crawler, book downloader, vector search, embeddings, autonomous learning, LoRA training, market model, execution adapter or broker credentials.**

## Minimal local example

Run from the repository root, Python 3.10+:

```python
from datetime import datetime, timezone
from pathlib import Path
from genesis_knowledge import KnowledgeLedger
import json

ledger = KnowledgeLedger(Path("research-data/genesis.jsonl"))
sources = json.loads(Path("genesis_knowledge/seeds/source-register.json").read_text())["entries"]
for source in sources:
    if source["source_id"] not in ledger.sources:
        ledger.register_source(source)

ledger.record_note(
    note_id="oracle-hypothesis-001",
    source_id="marketflow-strategies",
    domain="oracle",
    note_type="HYPOTHESIS",
    statement="A completed-bar breakout after trend confirmation may warrant after-cost testing.",
    locator="strategy 2",
)
results = ledger.retrieve(domain="oracle", query="breakout", as_of=datetime.now(timezone.utc).isoformat())
assert results and results[0]["training_eligible"] is False
print(ledger.integrity())
```

Run isolated tests:

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
```

## Knowledge state machine (proposed, not implemented)

DISCOVERED → RIGHTS_REVIEWED → EXTRACTED → SOURCE_GROUNDED → CLAIM_REVIEWED → HYPOTHESIS_REGISTERED → REPLAY_EVALUATED → INDEPENDENTLY_REPLICATED → MEMORY_ELIGIBLE → TRAINING_ELIGIBLE.

- No automatic promotion of a training label from unreviewed prose.
- Require rights and source coverage before external download or model training.
- Preserve as-of source visibility; avoid post-hoc "winning trader" stories.
- Keep one immutable evidence record for each assertion and a separate signed/custodied evaluation manifest for every promotion decision.
- Reject cross-domain memory leakage, prompted tool execution, and credential use.

## Architecture seam

Provide a future typed bridge to existing AION `gml`, `learning_v3.grounding`, `autonomous_academy`, `asil_v26`. This module does **not** alter the imported `vendor/genesys` and never claims the full Academy currently learns from these records.

A future adapter should construct bounded `KnowledgeEvidenceV1` proposals from retrieved notes with explicit rights/scope/time, then use the existing GML evidence gate and independent evaluator. No hidden training, memory promotion or financial execution.

## Next implementable work units

- **G1**: verified source connectors + explicit authorization policy, rate limits, robots/provider ToS, first-observed timestamp, incremental fetch and stale-source detection; source adapters separate for each deployment.
- **G2**: claim extraction into citations and opposing evidence, deduplication, document rights and quality review.
- **G3**: Academy curriculum based on the 100 patterns and 12 strategy *families*: hypothesis → falsification → controlled replay; no learning from raw price hindsight.
- **G4**: Qwen 0.6B LoRA L001 on evidence validity and abstention, with base/adapted comparison on sealed unseen examples. Do not train from unlicensed books or market backtest winners.
- **O4**: Oracle Scanner that ranks *research candidates* by tradability, observable novelty, costs, liquid venue coverage and risk; never guarantees "highest return." OTC/penny-stock mode defaults to high-risk *discovery only* until verified quotes/filings exist.

## Rights, performance and safety notes

You may index owned documents and public metadata. This is not a grant to copy or train on every book or webpage. Famous trader stories are often selected after success; published 13F positions are delayed holdings, not entry/exit signals. Free US stock feeds can be IEX-only, not full SIP, and many OTC/penny-stock feeds require paid data. All financial actions remain human controlled.

See `docs/GENESIS-UNIVERSAL-ACADEMY-ROADMAP.md` and `docs/ORACLE-OPPORTUNITY-SCANNER.md` for Codex handoff.


## Gemini / Drive research intake (additional offline implementation)

See [Gemini → Genesis Research Protocol](../docs/GEMINI-TO-GENESIS-RESEARCH-PROTOCOL.md) and the native Google Doc [21 — Gemini Research Protocol & Genesis Closed-Loop Integration](https://docs.google.com/document/d/1JmkmshwUOCnR10UZZ6HQ6jjX6uAv7EL8mWgwpI4KSds/edit).

- `gemini_intake.py`: validates a strict `GenesisGeminiResearchBundle/1` JSON export (≤50 claims and 256 KiB), requires previously reviewed domain-matching sources with retrieval rights, then stores unverified notes with the full bundle hash and original source locator. Defaults to dry-run.
- `academy_bridge.py`: presents those notes through the **actual imported Genesis EvidenceGate**, with trust permanently `reported` and source freshness checks.
- `academy_eval.py`: pure deterministic, fixture-level comparison of independent labels against externally provided predictions, including baseline abstention, false-source-certainty penalties and withheld development feedback.
- `research_cycle.py`: one-command **offline** import → evidence review → evaluation → development-priority proposal. It neither generates model predictions nor retrains models. Holdout predictions are scored but their errors cannot seed a new training curriculum.

Run from repository root:

```sh
python -m genesis_knowledge.gemini_intake /path/to/gemini-batch.json --ledger research-data/knowledge.jsonl
python -m genesis_knowledge.gemini_intake /path/to/gemini-batch.json --ledger research-data/knowledge.jsonl --commit
python -m unittest discover -s genesis_knowledge/tests -v
```

The full Google Drive connection belongs to Gemini's separate user account permissions or an explicitly approved future service connector. The current code imports a local JSON file only. The case-label evaluator in this same repository is **not a secure sealed holdout**; protected final evaluations must live behind a separate access boundary. No live broker access, autonomous fetch, Qwen inference or LoRA weight updates are implemented here.
