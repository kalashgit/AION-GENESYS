# MARKETSCAN-02 V2 — Oracle Market Intelligence Engine: corrective engineering specification

**Status:** DESIGN / HARDENING ORDER ONLY. No claims that this document implements a live service, connected provider, new CI coverage or profitability.  
**Date:** 2026-11-23.  
**Canonical implementation:** private kalashgit/AION-GENESYS. **Independent research:** kalashgit/AION-ORACLE-LAB.  
**Parent:** Issue #90; MARKETSCAN-01 draft PR #89 at 7417240de02f03d44a2a79e0829f6437a074c1c8.  
**Safety boundary:** Preserve FEAT02 PR #86 freeze; no orders, trade advice, autonomous execution, training, return testing, protected holdout access, paid provider/hosting upgrades, production merges or secret exposure.

## 1. Executive decision

The old agent proposed an appropriate first proof of a causal price-move detector but left crucial production questions unresolved. **Do not extend the synthetic observer into a service by merely adding a WebSocket and UI.** Build a strict, source-verified intelligence pipeline whose primary object is a durable, versioned **market episode**. An episode represents a bounded *observed* development, not a predicted trade or a claimed 5% return.

The new design has two distinct operating lanes:
- **Fast observation lane:** incremental market ingress, quality controls, provisional movement and closed-bar structures. Deterministic, bounded, no LLM dependency. Provisional intrabar views are labeled as such and cannot masquerade as verified closed-bar signals.
- **Investigation lane:** prioritize interesting, verified episodes, trace exact features, compare relevant assets and ask Genesis to produce evidence-linked hypotheses only when content rights permit. Genesis may abstain. Never let language-model output mutate source data, episode history or data-health gates.

Work on a **server** that continues running after the iPhone browser sleeps. The iPhone and TV are read-only, authenticated clients. Nothing here establishes investable edge.

## 2. Findings: verified repository shortcomings and mandated corrections

| ID | Evidence at PR #89 head | Failure mode / disadvantage | Remediation / test |
|---|---|---|---|
| R01 | opportunity-scanner.js accepts caller-provided finalized=true and received_ms after bar end | A source can be asserted complete without source-coverage proof | Only ingestion/quality service may assign finality grade; refuse unverified candidate promotion. Adversarial fabricated-finality fixture |
| R02 | sourceStatus uses last candle **receipt** age | A delayed old bar re-received now can appear CURRENT | Check event-time sourceEnd, arrival latency, WS heartbeat, data coverage and provider freshness separately; replay delay fixture |
| R03 | both trough-to-close UP and peak-to-close DOWN may exceed threshold | Contradictory notifications for same lookback | Distinguish observed displacement facts from a unique **directional structure state**; retain both measurements but choose no single directional thesis unless supported; conflict fixture |
| R04 | eventId includes timeframe, direction and rolling anchor timestamp | New low or 5m/1h frame creates duplicate swing alerts | Immutable episode UUID created at first qualified observation; observations are children; deterministic join/split policy with evidence |
| R05 | collected first alert time uses a candle's received_ms | Offline backfill can be reported as if the user was notified then | Store immutable candle firstSeenAt, actual detector evaluatedAt and actual alert enqueuedAt / deliveredAt separately |
| R06 | market-data.js closedCandles() marks past buckets finalized by elapsed time; mergeHistory() marks fetched candles finalized unconditionally | Clock-passed != feed-complete; history may be incomplete | The terminal chart remains browser-reference only. Server pipeline tracks closure, provider reconciliation and residual uncertainty independently |
| R07 | default 2% threshold and broad lookback | Asset/regime bias, late alerts and selection of large hindsight trends | Multi-factor **observational** criteria: normalized move, compression/expansion, prior-range structure, observable volume and data quality; feature explanations, not optimized alpha |
| R08 | browser src.js only maintains a finite in-memory seenTrades Set and localStorage chart candles; heartbeat is not used as coverage proof | Browser sleep, restart and missed trades can corrupt continuity | Continuous server collector, persistent source cursors, gap ledger, idempotent reconcile, durable writer and replay |
| R09 | scanner rejects every missing crypto candle; closed-bar observation contract assumes contiguous fixed intervals | Quiet/no-trade interval and actual outage can be confused | Empty bucket is UNKNOWN until venue evidence; never insert zero-volume bars as proof without source evidence. Differentiate quiet, market suspended, data gap |
| R10 | tests include only limited causality checks: historical test asserts sourceEnd, not all outputs | Future dependence and correction regressions may be missed | Prefix invariance + randomized future perturbation + exact event-time replay including late/corrected bars; CI artifacts |
| R11 | no persistent outbox, live adapter, mobile radar or TV integration in PR #89 | There is no always-on scanner despite an engineering issue | Build real 3-market vertical slice with store, API, alerts and device proof; do not claim production from docs/tests |
| R12 | issue #90 specifies latency after "verified finality" but does not operationally define the clock / eligible denominator | Impossible-to-audit SLO | Specify watermark/quality gate, ingestion-time clock, eligible event denominator and excluded degraded periods; publish numbers and unavailable states |
| R13 | provider sources are asymmetrical; equities IEX is not SIP, SPX is not SPY, and Coinbase last is not eToro executable quote | Invalid cross-venue comparisons and apparent opportunities | Explicit venue, feed, basis, currency, session, adjusted/unadjusted identity; never substitute |
| R14 | Genesis deep-investigation is broadly described but not threat-modelled | Hallucinated catalysts, confidential feed leakage, unbounded AI spend | Evidence-only structured input with per-purpose rights gate, bounded queues and spend caps, quote provenance, abstention and human review |
| R15 | issue asks for "one episode" but contains no strict identity/split/invalidation algorithm | Opposite movements can be merged, or historical reprocessing can rewrite episode identity | Implement stable ID, membership predicates, lifecycle and correction-only revisions below; invariant tests |
| R16 | a green software-only Actions workflow may be mistaken for real market proof | Synthetic tests reported as live operational readiness | Release evidence matrix: SOFTWARE_ONLY, REPLAY_VERIFIED, LIVE_CONNECTED, LIVE_QUALITY_VERIFIED, UI_VERIFIED, BLOCKED separately. A failure cannot be reclassified as success |

## 3. Target system topology

Coinbase Exchange public/read-only WebSocket for **BTC-USD, ETH-USD and SOL-USD**, with bounded official REST history/reconciliation, is the first actual adapter. Verify product availability and precise channel semantics against official documentation and actual receipts at implementation time.

Source adapters (each instrument/venue/feed/price-basis distinct)
  -> raw-receipt envelope (timestamps, channel, trade ID, sequence, source hash)
  -> per-instrument idempotent normalization and gap ledger
  -> append-only receipt/event store; ordered replay
  -> deterministic 1m source/reconciliation + 5m and 1h aggregators
  -> coverage / late-update / finality / revision evaluator
  -> causal feature + multi-timeframe structure engine
  -> durable episode ledger and novelty/prioritization
  -> transactional alert outbox
  -> authenticated read-only API + server-sent events
  -> iPhone radar / TV wallboard + chart drilldown
  -> evidence projection / rights filter -> Genesis investigator -> reviewable explanation

Use the existing terminal as the UI integration point, but keep browser chart caches, browser reference candles, paper trading and FEAT02 research isolated. If source integrity is bad, fast and deep lanes must abstain or mark the material degraded.

Equity/ETF adapters for NVDA, AAPL, TSLA and SPY are **DISABLED** until source scope and entitlements exist; model US sessions/holidays/DST/halts and unadjusted versus corporate-action-adjusted series. SPX remains **BLOCKED** until a licensed **index** source exists; it is neither SPY nor a tradable ticker. Other markets are a future adapter interface, not asserted coverage.

## 4. Immutable contracts and clocks

The critical invariant is that data **never silently becomes more certain because time passed**.

**Raw receipt envelope:** schema_version, provider, venue, connection_id, product_id, asset_class, currency, price_basis, channel, provider_event_at UTC (nullable), received_at UTC, received_monotonic_ns (for internal duration only), product_sequence (nullable), trade_id (nullable), payload_hash, entitlement_profile_id, source_semantics_version. Preserve exact original evidence only within authorized retention. Never store API credentials.

**Normalized event:** event_id = provider/venue/channel/product/unique-source-key where available, raw_receipt_link, event_at, first_received_at, canonicalized price/size, validation status, duplicate_of, chronology issue, normalization version. Repeated events are idempotent. Explicit fallback ID rules for missing vendor IDs.

**Bar:** immutable logical key = venue + feed + product + price_basis + timeframe + bucket_start. Revision ID assigned append-only; OHLCV, event coverage summary, earliest receipt, latest revision, source time range, reconciliation run, trade-id/sequence range where valid, anomaly flags. 5m and 1h must be recomputed from the correct same-source lower-granularity evidence. Do not infer intrabar order from OHLC.

**Quality is multi-dimensional**, not a single LIVE badge:
- transport: CONNECTING / CONNECTED / DISCONNECTED / ERROR
- event freshness: FRESH / DELAYED / STALE / UNKNOWN
- coverage: UNCHECKED / CONTIGUOUS_OBSERVED / RECONCILED / GAP / UNKNOWN
- bar state: OPEN / TIME_CLOSED_UNVERIFIED / RECONCILED / CORRECTED / REJECTED
- entitlement: FOUNDER_ASSERTED / REVIEWED_ALLOWED_FOR_PURPOSE / RESTRICTED / UNKNOWN
- UI source availability: LIVE_VERIFIED / CONNECTED_UNVERIFIED / BLOCKED / DISABLED
A REST match improves reconciliation but cannot alone prove exchange-complete history if the source itself warns history may be incomplete. Declare a defensible **source-specific** proof of coverage, or expose UNKNOWN; never claim "authoritative" without proof.

Record independent clocks: source_event_at, first_received_at, bar_end_at, watermark_reached_at, quality_eligible_at, detected_at (actual service execution), alert_enqueued_at, delivered_at/acknowledged_at. Old records imported from history are flagged **BACKFILLED_NOT_LIVE_DETECTION** even if first received now. Store event-time and processing-time decisions for replay.

**Causality:** Every detection at cutoff T may depend only on evidence received and eligible by T. Replay with exact receipt ordering, not only candle open timestamps. Corrections append new bar revisions and episode corrections but never overwrite prior firstSeenAt or historical delivered alerts. Use deterministic tie-breakers for identical timestamps.

## 5. Exact market-episode model

An episode is an evolving, traceable observation, not a trade, implied alpha or AI forecast.

Fields: episode_uuid (assigned once in a durable transaction), venue/feed/product/basis, direction, first_detected_at, start_anchor_bar, last_observed_at, state, strength descriptors, structure features, invalidation_rule, quality grade, latest_revision, source observation IDs, other timeframe memberships, related theme IDs, closure reason. A revision must refer back to its original episode UUID.

Lifecycle: WATCHING -> DEVELOPING -> CONFIRMED_OBSERVATION -> INVALIDATED, EXPIRED or DATA_STALE; DATA_STALE can recover to prior defensible state with recovery evidence. WATCHING is a factual early-watch state, not a forecast. CONFIRMED_OBSERVATION means verified observed structure, **not confirmed future success**.

**Membership policy:**
1. Same provider + venue + product + feed + price basis is required. Different venues are independent observations even if instrument names match.
2. Same dominant direction, overlapping eligible time extent, compatible structure anchor and an explicit bounded no-signal gap are required for *the same* directional episode.
3. A new price extreme/5m-to-1h alignment **updates** an existing episode; it never replaces its ID. Underlying observations stay linked and retain their own frame and timestamps.
4. A genuine invalidation, opposite-side break beyond defined structural boundary, material event-time gap, changed price basis or disjoint swing **closes** the old episode and allows a new ID, rather than retroactively rewriting an earlier episode.
5. UP and DOWN displacement measurements can coexist as factual context; neither alone creates simultaneously "bullish" and "bearish" actionable episodes.
6. Cross-asset relationships get a separate **theme/group** object (e.g. correlated crypto risk movement); never combine BTC and ETH into one market episode or count them as statistically independent proof.
7. Replay + crash + idempotent update yields the same persistent UUID and original first-detected timestamp. Deterministic IDs for ingest events; allocated, persisted IDs for canonical episode identity.

The first implementation should write explicit **merge reasons** and **split reasons** into the ledger. Test direction flips, overlapping 5m/1h structures, gaps, late-corrected bars, duplicate replay, reconnect and noisy repeated extrema.

## 6. Structure intelligence without pretending prediction

Build deterministic feature families in this order:
1. Prior-period high/low break, failed break and retest, with **confirmed closes** distinct from intrabar touches.
2. Directional trend/structure (higher highs/lows etc.) with invalidation boundaries; do not label a correction reversal prematurely.
3. Volatility-normalized displacement (ATR / realized volatility with declared warmup, zero-division gates), compression then expansion, observable momentum slowing.
4. Volume relative to comparable *eligible* same-feed periods. Missing/incomparable volume -> INSUFFICIENT_DATA. Spread/depth only if independently available under authorized data and source semantics.
5. Multi-timeframe agreement/conflict: 5m and 1h remain distinct evidence members, not two independent opportunities.
6. Cross-asset context: contemporaneous observed co-movement, divergences and funding/ETF/index themes only when data is available. Correlation is not causation or a leading-signal probability.

**Prioritization is for human attention**, not profit. Proposed transparent priority dimensions: source-quality gate (hard), novelty since prior alert, verified structure development, volatility context, recency and cross-asset crowding penalty. Expose each component, policy version and why the user saw it. Avoid a black-box "confidence 92%" or predicted P&L. No tuning against returns under FEAT02 freeze. Separate watch thresholds, user filters and invalidation reasons from research strategy parameters.

Optional low-latency **provisional** preview can show current trade movement, explicitly marked INTRABAR_UNVERIFIED; do not promote it to the verified 5m/1h bar lane without quality checks. Fifteen-second bars require source granular events: never subdivide longer candles to synthesize them.

## 7. Genesis investigation protocol

Genesis consumes a bounded **EvidencePacket**, never an unrestricted provider dump or live socket:
- episode UUID and revision, source/purpose/rights descriptor and permitted derived facts
- cutoff and clocks, exact feature values and their computation/version, structure invalidation, contradictions, quality, related episodes
- explicit unavailable market / news / catalyst fields
- references and expiration policy for any permitted evidence

Genesis can answer: "what happened?", "how unusual within the observed source?", "what would invalidate this classification?", "what other observed assets moved concurrently?", and "what evidence is missing?". It **cannot** say what caused a move without independently sourced evidence; cannot turn explanatory language into automatically placed orders; cannot claim win rate, prediction, +5% portfolio viability or causal learning. Structured output carries CLAIM -> EVIDENCE IDs and INSUFFICIENT_DATA / CONFLICTED / REVIEW_REQUIRED abstentions. Persist prompt/output version and evidence hash, not disallowed raw licensed data. Model calls are opt-in/capped/rights-gated and decoupled from ingestion.

## 8. Durable alerts, user controls and UX

Transactional outbox: episode_change committed in same database transaction as alert intent; dedupe key = user + channel + episode_uuid + change_type + episode_revision. Outbox supports queued / attempted / delivered-when-provider-confirms / failed / acknowledged states, bounded retry, cooldown, severity, suppression reason. Acknowledge that "exactly once" push notification delivery is not generally provable across client crashes; guarantee **idempotent emission state** where controllable and audit attempts. Never alert on stale or unverified state except a distinct "data incident" warning.

**iPhone Radar:** vertically prioritized episode cards, freshness/coverage badges, alert age, source basis, observed % (explicitly not a return), WATCH/DEVELOPING/CONFIRMED_OBSERVATION state, what's new, drilldown evidence timeline, notification opt-in, filters, snooze/mute, data incident warnings. Avoid a misleading BUY/SELL call to action.

**TV Terminal:** high-contrast multi-symbol watchwall, trend/compression/reversal context, 5m/1h summary, last successful source observation, incident status, episode inspector, large-distance legibility, keyboard/remote control, synced read-only phone controller when pairing is actually authenticated. Reuse the terminal chart code for presentation but **not** as the authoritative data ingestion source.

Read-only API: versioned /health/live, /health/ready, /sources, /episodes, /episodes/{id}/history, /alerts, /stream endpoints as appropriate. Snapshot plus resumable event cursor when clients reconnect; monotonic revisions, bounded backpressure and explicit LOST_CURSOR_RELOAD. Use origin/CSRF/authentication/rate-limit protections for remotely accessible APIs. No exposed market-data credentials, and no account/broker write route.

## 9. Operational reliability, cost and licensing

Start with a single small server process, bounded per-product queues, one durable SQLite WAL writer on **persistent disk**, indexed journal and alert tables, explicit migrations, restart cursor, transaction boundaries, backup/restore test, write-queue pressure metrics and disk-full fail-closed behavior. If existing app infrastructure provides a proven durable equivalent, reuse it. One writer avoids accidental multi-process SQLite split-brain. Cloud/serverless hosts with **ephemeral disks are unsuitable for authoritative retention** without a verified persistent store.

Observe rate-limit headers/backoff, hard max backfill duration, jitter, connection circuit breaker, quiet-data vs outage distinction, source status independent of process status, and resource budgets. Never quietly incur hosting or vendor charges. Do not claim "always on" unless an actual approved host was operated across phone disconnect and process restart.

Rights are **purpose-specific**. The founder has asserted Coinbase rights for this work, so connector work may proceed as requested; maintain a follow-up rights evidence checkbox for scanning, derived analysis, LLM inference, model training, storage, re-display, downstream distribution and terms/version. The assertion is **not** independent legal verification. If a particular purpose is restricted, disable that purpose. Model training, research strategy evaluation and redistribution stay unauthorized by this design alone. Do not put rights paperwork, keys or proprietary dumps into a public lab or GitHub logs. AION-ORACLE-LAB may host only sanitized schemas, software fixtures, generic audit tests and genuinely permitted derived evidence.

## 10. Measurable service targets and proof (not measured outcomes)

Distinguish **service correctness** from **trading efficacy**. Proposed, not measured:
- Data integrity: zero silently promoted fabricated-complete bars; every gap/correction produces a traceable quality entry.
- Repeatability: 100% identity and observation parity in a fixed adversarial replay corpus (separate from future profit accuracy).
- Recovery: after test restart or network disruption, source/episodes/outbox replay without duplicate episode IDs or lost acknowledged state.
- Observational availability and coverage: measured independently per symbol/feed, with numerator, denominator, UTC window and excluded periods.
- End-to-end latency: instrument p50/p95/p99 source-event/receipt/eligibility/detection/API-visible / client-render times. The original "95% within 60 sec 5m, 120 sec 1h" remains a **provisional service objective**, defined from quality_eligible_at only on actually eligible bars; data of unknown finality is separately counted as unknown, not dropped to inflate achievement.
- Mobile/TV: automated tests plus authenticated actual-width screenshots, reconnect behavior and stale-state evidence.
- Alert burden: distinct episodes, updates, delivered alerts, suppression counts, false quality promotions and incident recovery; no win-rate or profitable-signal metric without a new authorized study.

A status matrix is mandatory for BTC, ETH, SOL, NVDA, AAPL, TSLA, SPX and SPY:
- adapter status: NOT_BUILT / DISABLED / CONNECTED / FAILED / BLOCKED
- observation status: SOFTWARE_ONLY / REPLAY_VERIFIED / LIVE_CONNECTED_UNVERIFIED / LIVE_QUALITY_VERIFIED / UI_VERIFIED / BLOCKED
- exact provider, instrument, feed, basis, data-rights posture, receipt times, code SHA and run artifact

No software-only passing job can set LIVE_VERIFIED. No scan counts qualify as profitable trades.

## 11. Execution order: finish a single true vertical slice

**P0A — Foundation + real source:** Inspect existing terminal server and branch boundaries. Pin selected Coinbase Exchange channel semantics and instrument availability. Build typed read-only three-symbol feed; raw receipts and idempotence; persistent gap/quality ledger; 1m/5m/1h event-time bars with honest uncertainty. Acceptance: real retained receipts, reproducible replay and disconnect/late-data simulation. Record rights checkbox separately; no trading key or credential escalation.

**P0B — Episode engine + outbox:** Build stable episode UUID state machine and correction history, closed-bar feature traces, exactly-one parent per compatible same-market movement, separate cross-asset grouping, transactional persisted alert intents and restart/cooldown proof. Acceptance: hard adversarial fixture suite and no duplicate notification intent on replay.

**P0C — Production-shaped client integration:** Read-only API/SSE cursors, responsive phone radar and TV watchwall, exact source health and alert drilldown, opt-in in-app notifications. Acceptance: real device-width screenshots, UI test and reconnect/sleep test. This is a **working local/development service** unless a separately approved continuous host exists.

**P1 — Advanced observation:** Adaptive observability (not alpha optimization): volatility-normalized patterns, compression, expansion, regime labels, multi-timeframe conflicts, cross-asset themes, explicit prioritization, replay visualizer. Each output has feature values and adequate warmup/quality controls.

**P2 — Genesis intelligence:** EvidencePacket rights filter, deterministic claim-to-feature audit, bounded model usage, explanations with abstentions. No LLM on ingest's critical path.

**P3 — Additional authorized sources:** Stocks/ETF source with session and corporate action contracts, separate index rights. No silent SPX/SPY substitution. No additional provider plan purchase without founder consent.

## 12. CI fault-injection and release gates

G1. Determinism: future-bar perturbation and exact **receipt-order** replay preserve decisions at time T; archived firstSeenAt unaffected by corrections.  
G2. Source integrity: duplicate, reorder, heartbeat failure, missing trade IDs, partial REST pages, conflicting REST/WS OHLC, quiet period, late trade, invalid price, wrong venue/basis, bad clock, 429/5xx, provider throttle; never false complete.  
G3. Episodes: dual-direction displacement, timeframe overlap, changed extreme, invalidation, split/rearm, cooldown, long gap, restart, repeated replay, cross-asset crowding without collapsing symbols.  
G4. Storage: crash before/after commit, migration, WAL recovery, disk-full, retention expiry, backup/restore, hashes, concurrency and no raw-key leakage.  
G5. Alert delivery: transactional outbox, retry, duplication, mute, stale suppression, user opt-in, phone browser sleep/reconnect and delivery-status honesty.  
G6. UX: narrow iPhone viewport, wide Android TV, controller/keyboard, no data, degraded coverage, latency, huge observed move, conflicting timeframes, blocked equities.  
G7. Rights/security: API read-only, remote authentication, pair-token expiry, wrong-origin rejection, no broker write/no secrets/no disallowed LLM content.  
G8. Exact-head proof: full commands, GitHub Actions links, code SHA, real sampled provider receipt IDs (redacted if required), eligible denominators, timestamps, screenshots and list of failures.  
G9. Research firewall: diff against FEAT02 head verifies no strategy parameter experiments, protected data leaks, training or paper/live execution changes.  
G10. Founder review: leave draft, do not auto-merge or deploy.

## 13. Codex execution command — explicit non-goals

**Implement P0A -> P0B -> P0C as one coherent slice with incremental passing commits.** Start from the reviewed MARKETSCAN-01 head or approved compatible integration base. Reuse existing terminal build infrastructure, keep a frozen evidence manifest, and create a *new isolated draft implementation PR* referencing #90 and this design. No automatic merges. Submit exact-head logs and sample real read-only observations or mark external access BLOCKED if unavailable. Do not stop after writing more architecture documents. Use AION-ORACLE-LAB skills only where they are compatible and cannot import private datasets or service secrets.

**Not a trading bot.** No exposure to broker order endpoints, no portfolio return prediction, no release of FEAT02 freeze, no backtest parameter optimization, no cash claim, no model-learning assertion. The scanner’s job is to see accurately, remember honestly, explain cautiously, and make opportunities easier for the founder to investigate.

## 14. Coinbase and equity documentation to validate at implementation time

- Coinbase Exchange WebSocket channel and heartbeat/sequence semantics: https://docs.cdp.coinbase.com/exchange/docs/websocket-channels and https://docs.cdp.coinbase.com/exchange/docs/websocket-overview
- Coinbase Exchange market-data source terms and REST candle endpoint at integration time: https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles
- Alpaca market-data plans and feed distinction: https://docs.alpaca.markets/us/docs/about-market-data-api and https://docs.alpaca.markets/us/docs/market-data-faq

Documentation links are technical references, not independent rights verification or proof that any feed has been connected.
