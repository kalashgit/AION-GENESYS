# GRD-1 ingestion and advisory evaluation — 2026-11-22

Implemented on `feature/grd1-ingestion-evaluation`, stacked on PR #4's
`feature/genesis-research-intake` at `bff69020df7139b3e67130c7879cd9d1c0a0738f`.
PR #4 was rechecked against GitHub before implementation and again before delivery.
No changes to its branch, TradeFlow, `vendor/genesys`, terminal or broker routes.

## Executable evidence

From repository root, Python 3.12, no dependency installation required:

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/grd1-new-export
```

The export path must not already exist. After original archive intake, local tests:
**97 passed, 0 failures, 0 errors, 0 skips** (40 inherited + 44 GRD-1 + 13 archive
tests). Extraction: **168 unchanged files**,
upstream `9606d722eeb9dedf042a7751b381896c4091c6dd`. The socket-disabled
integration test runs the complete demo and all 20 replays offline.

The frozen fixture has 50 input records: **44 accepted** (24 bars, 19 future
outcomes, one hypothesis), **six quarantined**, zero duplicate copies.
Train/validation/test: **5 / 4 / 6 cases**; four cases excluded by outcome-window
purging and 30-second embargo. Advisory results: **13 NO_TRADE, 2 RESEARCH_ONLY**.
Explicit synthetic cost assumptions: 4 bps fee per side, 2 bps slippage per side,
and declared spread (2 bps on ordinary fixture bars): 14 bps round trip.
Unknown/excessive costs, stale/unavailable bars, missing volume, mixed identities,
missing coverage and inadequate source evidence fail closed.

Frozen input SHA-256:
`50e0cb49f17fa1031b9c4de2428914a1920eb1a1431053f7067f0d26494b9663`

Dataset manifest SHA-256:
`23b8f8569f9c146ee9e9869c8c0cabdde085c307f9823e5ed069e9ffc6b4786f`

Normalized manifest + advisory/evaluation output SHA-256, **20/20 identical**:
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434`

This is deterministic synthetic ingestion and advisory replay, **not a completed
financial trading backtest**. Academy scores remain 0, equal to always abstain.
No strategy-profitability assertion is made. Gross outcome labels are explicitly
arbitrary synthetic labels, not observed historical returns or simulated fills.

## Implemented contracts and policies

- Frozen versioned dataclasses with strict runtime parsing, decimal strings,
  UTC timestamps, required provenance and per-record content hashes.
- Distinct market-bar, future-outcome, bounded hypothesis and dataset-manifest
  records. A completed bar needs close, first-observed and ingestion times at or
  before decision cutoff. Later revisions cannot rewrite earlier feature views.
- JSONL importer preserves original bytes and original quarantined JSONL;
  original timestamp strings are retained. Timestamp contradictions quarantine
  with explicit reasons; no silent timestamp reconciliation or source approvals.
- Exact duplicates deduplicate. Conflicting record IDs, bar identities/revisions
  or one-metric outcomes for the same decision quarantine all conflicting records.
  Different revisions require different IDs. Equal-time ordering is deterministic.
- Half-open chronological partitions, conservative outcome-window purging,
  label-availability checks and configurable embargo at both sides of boundaries.
  Features and labels export into separate files. Test labels never feed curriculum.
- Standalone export contains original input, accepted records, quarantine,
  split files and source-register/configuration hashes. Manifest verifies all
  dataset files; content hashes detect corruption, not trusted external custody.
- Downside sweep/reclaim: close below/above logic uses the previous three lows;
  lower wick must be at least twice the larger of body or declared minimum body.
  The actual trigger is low below previous level **and close back above it**.
- Existing `academy_bridge` uses the imported Genesis EvidenceGate with reported
  trust; the note stays unverified. Existing `academy_eval` scores abstention with
  explicit no-trade comparator. No core rewriting, training or inference.

## Provenance and remaining gaps

The original delivery at `4502e37e334fafc8404b5df8c55bebd27cb06971` used only
synthetic data because the archive was then unavailable. The user subsequently
supplied it. [Original archive intake](GRD1-ARCHIVE-INTAKE.md) records extraction of
29 documents, 28 actual bundles, 39 actual claims and 50 bibliography entries.
All 39 claims remain quarantined under the existing atomic-bundle rules because
of timestamps and unregistered citations; none entered the knowledge ledger.
The six `trader-casebook-20` entries in the synthetic demo remain explicitly
synthetic sentinels, separate from the six actual claims now preserved in
`genesis_knowledge/seeds/grd1-archive-001/`. The source remains unregistered.

All prices/labels are owned artificial test values. Existing approved catalog IDs
are design references only, not evidence that their documents contain these
prices, and do not authorize actual exchange data. Version 1 deliberately refuses
historical/live/authenticated market-data claims. Missing values stay null; quote
updates cannot manufacture trade volume. No Parquet dependency was introduced.

Chronological label isolation is **experimental, same-process, not sealed by
permissions**. The researcher can access repository fixtures. No claim of genuine
independent unfamiliar-market evaluation, Qwen readiness, learning, profitable
strategy, paper fills or real-data permission is warranted. Next gates: obtain and
reconcile original archive/source IDs and timestamps; independently authorize and
validate historical data; establish evaluator custody; then preregister a bounded
baseline/model experiment. Do not turn test-set mistakes into training examples.

Local validation is distinct from CI. `.github/workflows/grd1-ci.yml` runs the
tests, integrity check and demo on the exact pushed SHA. It uploads logs and all
exports as `grd1-evidence-${github.sha}`. Its final remote status and exact commit
are recorded in the stacked PR and delivery report; no remote success is implied
by the local results above. CI uses read-only repository permissions, no secrets,
no model services or deployments. New recurring/API spending: **€0**.

Rollback: close the draft stacked PR and discard only this isolated branch.
Everything remains unmerged and undeployed; no financial action is authorized.
