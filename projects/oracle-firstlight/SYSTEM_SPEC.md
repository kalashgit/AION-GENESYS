# FL-001 — FIRSTLIGHT system architecture and executable design contract

**Decision:** Build a *single-purpose breakout-onset observer* for spot BTC/USD, ETH/USD and SOL/USD. It must answer: **"Did a previously compressed price range just begin expanding directionally, and what trustworthy evidence did Oracle possess at that instant?"** Cost evidence is an independent annotation, not proof of future return.

**Status:** Proposed design, not deployed implementation. All numeric examples below are candidate research parameters, NOT calibrated thresholds or measured performance.

## 1. The phenomenon: compression → directional expansion

A FIRSTLIGHT event exists only if a prior, fully observable range satisfies a pre-registered compression criterion and a later **newly received** eligible observation first crosses its frozen upper or lower boundary. A later event-time trade can revise structure, but cannot move `first_detected_at` backwards.

- **Compression context:** complete, source-quality-eligible 1-minute bars. Candidate reference: trailing 30-bar range width and robust true-range statistics compared with a causal earlier baseline; require adequate lookback. Freeze definitions before test. No future candles or today-corrected historical state in as-known-then replay.
- **Provisional onset:** first eligible 15-second trade-derived observation outside the frozen boundary by a versioned tick/volatility buffer. If trade-side information is not native and verified, do not infer aggressive buy/sell direction from price alone.
- **Sustained confirmation:** later eligible 1-minute close remains outside the frozen boundary and a versioned dwell/persistence rule is met. Confirmation requires coverage/reconciliation evidence, not elapsed time alone. 5-minute context may contradict, not backdate.
- **Failure:** if price re-enters the range before confirmation, mark `FAILED_BREAKOUT`; if source coverage becomes unknown, mark `DATA_UNVERIFIED`, not `CONFIRMED`. A genuine opposite breakout is a separately linked episode.
- **Economic disclosure:** calculate the observed current account-specific broker round-trip hurdle if a permitted, authenticated read-only quote, fee schedule and size contract exist. Never label `TRADABLE`, `BUY`, `SELL` or `PROFITABLE`.

The first research hypothesis is **earlier detection at the same false-alert burden and non-inferior recall** compared with frozen price-only baselines. No predictive or profitability claim is assumed.

## 2. Minimal deterministic architecture

```text
Approved spot trade source (initially one authorized venue)
   -> venue-specific adapter + rights-by-purpose registry
   -> append-only raw receipt journal (where retention permitted)
   -> transport sequence + trade coverage / gap reconciliation
   -> as-known-then event-time bar engine (15s provisional, 1m/5m closed)
   -> frozen compression boundary registry
   -> FIRSTLIGHT onset detector + durable episode state machine
   -> transactional alert intent / idempotent outbox
   -> authenticated read API / resumable event stream
   -> iPhone Radar + TV marker, both from the same server state

Optional separate, non-blocking enrichments:
   (A) independently verified L2 persistence/price-translation diagnostic
   (B) authenticated read-only broker quote + fee hurdle
   (C) rights-cleared Genesis explanation after a material transition

None of (A), (B), (C) may invent or rewrite the primary observation.
```

A modular monolith with a **single authoritative writer** is the first deployment target. SQLite WAL can serve a single-host prototype if durability, backup and crash semantics pass; use PostgreSQL if multiple writers or remote reliability requirements justify it. Do not introduce Kafka/Flink, distributed agents or GPU inference without measured necessity.

## 3. Evidence contracts

`SourceReceiptV1` (journal record):
```json
{
  "schema": "firstlight.source-receipt.v1",
  "receipt_id": "opaque",
  "provider": "COINBASE_EXCHANGE",
  "venue": "COINBASE_EXCHANGE",
  "instrument": "BTC-USD",
  "market_type": "SPOT",
  "price_basis": "TRADE_LAST",
  "channel": "matches",
  "provider_sequence": null,
  "provider_trade_id": null,
  "provider_event_at": "UTC ISO timestamp",
  "received_at": "UTC ISO timestamp",
  "durable_at": "UTC ISO timestamp",
  "connection_id": "opaque",
  "payload_sha256": "hex",
  "source_contract_version": "version",
  "rights_profile_id": "version",
  "reconciliation_state": "UNVERIFIED"
}
```

Transport sequence and trade-ID continuity are distinct; neither can be assumed from a heartbeat alone. Every venue adapter must document channel-specific snapshot, sequence, checksum and repair rules. A source `HEALTHY` label requires independently satisfied criteria; an adapter-supplied boolean is not proof.

`FirstlightEpisodeV1` (read API object):
```json
{
  "schema": "firstlight.episode.v1",
  "episode_id": "stable opaque ID",
  "revision": 1,
  "instrument": "BTC-USD",
  "venue": "COINBASE_EXCHANGE",
  "direction": "UP",
  "state": "PROVISIONAL",
  "compression_window_id": "frozen boundary ID",
  "first_evidence_event_at": "UTC ISO timestamp",
  "first_detected_at": "UTC ISO timestamp",
  "last_changed_at": "UTC ISO timestamp",
  "confirmed_at": null,
  "source_quality": "LIVE_UNVERIFIED",
  "detector_version": "FL-001-v0",
  "evidence_ids": ["opaque receipt ID"],
  "contradictions": [],
  "related_episode_ids": [],
  "cost_status": "COST_UNKNOWN",
  "broker_hurdle_bps": null,
  "expected_return_pct": null,
  "trade_authority": false
}
```

Inception is recorded once, with a stable ID derived from a durable first-qualifying decision and frozen boundary. Corrections append revisions; no silent overwrite. Distinguish provider event time, local receipt time, durable journal time, detector decision time and alert dispatch time. Process-local monotonic duration is not comparable across restarts.

## 4. State machine and alerts

`UNOBSERVED -> COMPRESSION_ELIGIBLE -> PROVISIONAL -> CONFIRMED_OBSERVATION -> RESOLVING -> CLOSED`

Exceptions: `DATA_UNVERIFIED`, `FAILED_BREAKOUT`, `INVALIDATED`, `BLOCKED_RIGHTS`, `STALE`. Reversal: close or invalidate original, create a new linked opposing episode. Each transition stores source IDs, version, as-of, cause and source-quality state.

One alert per **meaningful episode transition**, not per timeframe or each new tick. A transactional outbox stores idempotency keys. Notification provider acceptance is not device delivery. Reconnect by authoritative snapshot + durable cursor; if cursor invalid, resnapshot.

## 5. Cost evidence: never confuse observed move with an achievable exit

For broker entry ask `A`, buy fee `fb`, entry slippage allowance `sb`, sell fee `fs` and future exit slippage allowance `ss`, a simplified proportional fee-on-notional model gives:

`required_future_bid = A*(1+fb)*(1+sb)/((1-fs)*(1-ss))`

The **current** broker bid may be used to express the size of this hurdle relative to today's market; it is NOT the future exit bid. If bid/ask prices already encode spread, do not add spread a second time. Fee base, minimum charges, rounding, account tier, quote size, instrument type and venue/account identity must be versioned. For a different broker fee mechanism, use a different explicitly tested calculation contract.

Statuses: `COST_UNKNOWN`, `COST_MODEL_ONLY`, `ACCOUNT_QUOTE_AND_FEE_MEASURED`, `BROKER_STALE`, `BROKER_RIGHTS_BLOCKED`. Even measured cost does not imply a future trade is fillable or profitable. Preserve the $1,000/$100 FEAT02 research context only as a clearly labeled scenario, not as a restriction on observing markets.

## 6. Optional book evidence, not a second scanner

If later admitted, L2 must be reconstructed from venue-specific deltas with checksum/sequence checks where supported. Compare **mid-relative**, **frozen absolute-price** and **fixed-size slippage** coordinates; require persistence across a predeclared horizon. A 35% change in a moving ±20-bps window is not enough. Label `DISPLAYED_LIQUIDITY`, never hidden liquidity or actual execution. Missing venue coverage lowers confidence in *coverage*, not a fabricated numeric win probability.

## 7. Rights, security and Genesis

- Record permitted purposes separately: observation, retention, derived features, local display, external distribution, AI inference, training and transfer.
- The supplied founder note states Coinbase approval exists. Until exact authorization scope is attached and verified, **do not assume it covers Genesis AI inference or derived-data redistribution**. Coinbase [Market Data Terms](https://www.coinbase.com/legal/market_data) restrict AI/ML uses absent appropriate written consent.
- Rights checks are enforced by a server-side policy registry, not caller-supplied `rights_ok`.
- No exchange or broker credentials in GitHub, browser bundles, logs, model prompts or research exports. Broker keys, if eventually authorized, must be genuinely read-only.
- Genesis is optional and asynchronous. Only rights-cleared evidence bundles may reach it. Every claim must cite an existing evidence ID; unsupported causality and forecast probabilities are rejected. No model-driven detector mutation.
- All external text is untrusted data; it cannot override policy or source truth.

## 8. UI and APIs

Read-only routes (all authenticated): `GET /v1/firstlight/health`, `GET /v1/firstlight/sources`, `GET /v1/firstlight/episodes`, `GET /v1/firstlight/episodes/{id}`, `GET /v1/firstlight/stream`, `POST /v1/firstlight/alerts/{id}/ack`. No order or brokerage execution endpoint.

An iPhone/TV card must show: instrument, venue, `PROVISIONAL` vs `CONFIRMED`, frozen range and breakout direction, first actual detection time, data integrity and gaps, revision history, last material change, cost provenance/status, uncertainty and link to exact evidence. Never render a green expected-return or win-probability badge without a separately validated forecasting contract.

## 9. Development sequence

- **P0 — offline contract:** isolated source schemas, pure detector and state-machine tests, frozen baseline and synthetic adversarial replay; no network.
- **P1 — source truth:** approved read-only BTC/USD feed, immutable permitted receipts, source-gap recovery, versioned bars, persistent episodes, restart tests and 72-hour soak.
- **P2 — prospective scientific pilot:** frozen BTC/ETH/SOL onset detector against #89/#92 and trivial baselines; untouched chronological periods, blinded event labels and alert-burden-matched comparisons.
- **P3 — founder delivery:** authenticated read-only broker quote/fee context, mobile/TV read interfaces and real-device receipt tests. Only add L2 corroboration if its incremental utility beats its cost.
- **P4 — optional rights-cleared Genesis investigation:** evidence-bound explanations, independent citation/abstention evaluation, no trading or auto-learning.

No live claims, paid data purchases, new strategy experiments, merge or production deployment without separate founder authorization and evidence.
