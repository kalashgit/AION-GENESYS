# Three bounded units after PR #1 remediation

Start only after the network, snapshot, upstream-hash and exact-head CI gates pass. These tasks are designed here, not implemented. Preserve the existing chart and unchanged Genesys core; keep source ingestion, research and evaluator responsibilities independent. No inference, credentials, trading, merge or deployment is implicit.

## O1 — Versioned market-event provenance

Scope: one instrument (BTC-USD), Coinbase reference trades, a small TypeScript event module with runtime validation and fixed labeled fixtures. Define MarketObservation/TradeTick/QuoteTick/Candle/DataQualityReport and the minimum evidence-graph IDs. Every event retains provider/instrument/basis, schema version, source time, first-observed time, ingestion time, source event ID/sequence, raw payload hash, quality flags and a canonical hash. Quotes remain distinct from trades; absence of trade activity is distinct from unverified coverage.

Acceptance: positive/negative fixtures; reject invalid prices/bid>ask/missing required provenance; detect duplicate/conflicting IDs without double contribution; preserve out-of-order raw input and corrections; explicit source/clock-quality status; future source/first-observed/ingestion information excluded from an as-of view. No real feed needed to pass the fixture gate, and synthetic fixtures cannot be labeled observed live data. Source/basis labels reach the read-only UI. Typecheck and contract tests must pass on the exact source SHA.

## O2 — Durable immutable capture and replay

Depends on O1. Scope: append-only local SQLite event journal, immutable exported dataset with SHA-256 manifest, pure 15s/60s bars, explicit gaps and late-correction revisions. Record data/aggregator versions, input ordering policy, cut-off and seed. Keep raw records and all previous revisions; never fill an empty price bucket or create quote-derived trade volume. Replay reads a frozen export rather than a changing browser cache.

Acceptance: boundary/UTC/DST, duplicate, shuffled-input, no-event, reconnect/gap, late correction and interrupted-write/restart fixtures; expected OHLC and exactly-once contribution; dataset tampering detected; no future/incomplete bars admitted. Repeat the same frozen replay at least 20/20 times with identical normalized outputs. Assert no model/network/broker calls during replay. Reconcile journal counts with eligible fixture events, without interpreting silence as packet loss. Preserve negative and corrupt-input results.

## O3 — One deterministic strategy/evaluator baseline

Depends on O2. Scope: one versioned completed-bar breakout/trend hypothesis in a bounded declarative DSL, independently calculated EMA20/50 reference features, no-trade plus simple rule comparator, conservative fixed cost/slippage fixture, and a €15 paper-only ledger. No generated code. Add StrategyDefinition/Candidate, ExperimentManifest, DecisionRecord, SimulationOutcome, EvaluationReport and PromotionDecision lineage. The first run is a frozen baseline, not a Genesis improvement claim.

Acceptance: independent numerical indicator fixtures and warm-up policy; reject unsupported operators/symbols; fail closed on missing spread/cost/minimum/notional/precision/freshness; no leverage/negative cash; <=1% planned paper risk (initially €0.15) or NO_TRADE. Cash/fills/fees reconcile in integer minor units or explicit fixed-point precision. Same dataset/strategy/cost/seed yields 20/20 identical fills and decisions, including rejected/no-trade records. Freeze temporal train/validation/untouched-test partitions, attempts and versioned manifests before optimization; evaluator-only access to sealed data. Compare after-cost baseline metrics with explicit uncertainty and undefined profit-factor cases. No promotion or real-execution authority follows.

Only after O3: one controlled failure → one bounded Genesis correction → paired replay → independently custodied unfamiliar-market evaluation. An unchanged, rejected or inconclusive candidate is a valid result. Log every attempt and never reuse a spent holdout as fresh evidence. The Evidence Graph must preserve the original beliefs and append later outcomes instead of rewriting history.
