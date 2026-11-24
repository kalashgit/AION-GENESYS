# Oracle Sentinel — Crypto Market Event Detection
**Date:** 2026-11-23 · **Status:** isolated DRAFT implementation + research specification · **Scope:** crypto market observation only.

## Single objective
Detect a **meaningful developing crypto market event** sooner and with less false attention than MARKETSCAN-01, while preserving the exact market evidence available when it was detected. An event is not a trade signal, return forecast or recommendation.

**Claim of superiority:** a *testable design hypothesis*, NOT a measured outcome. Sentinel is better specified than the old scanner because it separates trade continuity from transport sequence, explicitly records gaps, supports provisional 15-second observations and stable episode identities, and never equates caller-supplied finalized candles with proven source completeness. It will be declared **empirically superior** only if a preregistered, prospective comparison beats the existing 2% closed-bar scanner at matched alert burden and non-inferior event recall.

## Directly inspected baseline
- Private application: [AION-GENESYS](https://github.com/kalashgit/AION-GENESYS); MARKETSCAN-01 [draft PR #89](https://github.com/kalashgit/AION-GENESYS/pull/89), nine synthetic tests and a software-only successful workflow at SHA 7417240de02f03d44a2a79e0829f6437a074c1c8.
- [Issue #90](https://github.com/kalashgit/AION-GENESYS/issues/90) is the requested live read-only scanner; [PR #91](https://github.com/kalashgit/AION-GENESYS/pull/91) is a documentation-only hardening proposal, not implementation.
- Public [AION-ORACLE-LAB PR #21](https://github.com/kalashgit/AION-ORACLE-LAB/pull/21) researched external components and MCPmarket entries but did not import or benchmark them.
- Google Drive [Oracle Opportunity Scanner](https://docs.google.com/document/d/1habbEgAf9Ty36Ve1dAFA5j-VYhMY2pu8LHYgdfxYZjM/edit) and [Market Data](https://docs.google.com/document/d/1gqzjdnH0qjrrd2lYEMTWuEX1xFyxSu3ehHrbU6LRwDA/edit) specify human-controlled observation, source labels, subminute provenance, explicit gaps and TV/phone experience.
- Notion [Genesis v3 corrective learning](https://app.notion.com/p/415f639e23738125a642f869347fbe4b) is marked **proposed**, not deployed.
- The attached 33-page systems audit and 43-page V3 audit are inputs, not proof of live operation. FEAT02 PR #86 research freeze is preserved.

## Defect-to-control mapping
| Previous weakness | Sentinel correction | Current implementation evidence |
| --- | --- | --- |
| Caller asserts finalized=true | No confirmed observation without a future authoritative reconciliation contract | All 15s/1m/5m/1h bars remain PROVISIONAL_NOT_RECONCILED |
| Receipt time masquerades as market freshness | Event time and receipt time tracked separately | Snapshot distinguishes transport staleness, delayed trade events and heartbeat-explained quiet markets |
| Overlapping 5m/1h alerts | One episode ID established by first qualifying trade, revisions for continued movement | Same-direction synthetic fixtures |
| Both directions collapsed | Opposing structural break invalidates and links a new episode | Synthetic reversal fixture |
| Gap ignored | Separate trade-ID gap ledger and transport sequence uncertainty | Missing ID and heartbeat fixtures |
| Silent late corrections | Provisional bar revision history, episode history and no backdated alert | Late-trade fixture |
| Future replay leakage | Historical snapshot disallowed after future receipts; replay only prefix | As-of fixture |
| Rights treated as an afterthought | Fail-closed observation input contract; AI and broker paths absent | Rights-denial fixture |
| Unbounded scanner implied | Explicit 100,000-trade-per-product prototype cap; fails closed | No scalability claim |
| Synthetic CI interpreted as live | Synthetic-only CLI, exact-head CI and explicit no-live flags | Workflow + evidence file |

## Architecture — ambitious target, incremental delivery
~~~
Authorized venue trade feed (Coinbase BTC-USD, ETH-USD, SOL-USD first)
       | source-specific permissions; AI denied by default
       v
Durable append-only receipt journal + trade-ID/sequence reconciliation
       | source-quality state / event-time watermark / versioned corrections
       v
15-second provisional lane ------ 1m/5m/1h eligible structure lane
       |                                 |
       +----------- deterministic event detector
                         |
                  stable event episode
                         |
           +-------------+---------------+
           |                             |
      evidence-linked                attention policy
      read API + replay              durable alert outbox
           |                             |
       iPhone/TV                    opt-in notifications
           |
     rights-cleared evidence bundle -> Genesis claim validator
~~~
The Genesis path is **asynchronous and optional**. No model can rewrite a trade, upgrade source quality, mutate the detector or authorize orders.

### Source semantics
Instrument identity = provider + venue + asset/quote + trade/quote price basis + channel + provider contract version. Never silently splice other exchanges or broker execution prices into Coinbase history.

Record three clocks: provider event time, durable receipt time and monotonic process duration. Sequence numbers are not trade IDs. The Coinbase WebSocket overview warns about dropped and out-of-order messages; a heartbeat by itself is not proof of completeness. A gap is repaired only with a documented, source-specific reconciliation procedure and evidence.

15s bars must be derived from real trade timestamps; never split 1m OHLC into fictional 15s bars. A bar closed by observing a later event is still **provisional**, not verified complete. Source quality degradation propagates to all dependent episodes. Historical revisions must never retroactively change the original first-detected timestamp.

### Event intelligence
- Fast lane: causal 15s observations of displacement beyond a prior range, normalized by robust historical movement, visibly PROVISIONAL.
- Verified lane (NOT YET IMPLEMENTED): only after reconciled 5m/1h data, test sustained breakout, failed breakout and reversal; never assert confirmation on a time boundary alone.
- Persistent identity: one episode per compatible movement, child timeframe observations, separate linked opposing movements, explicit merge/split lineage and correction revisions.
- Rank *attention* using source eligibility first, then structural novelty, timeliness, trade activity and duplication cost. Do not display win probability, profit or expected return.
- Add an online change detector (CUSUM/ADWIN) only as a preregistered challenger to simpler rules, not as an untested production dependency.

### Data rights: critical runtime boundary
[Coinbase Market Data Terms, updated 2026-08-07](https://www.coinbase.com/legal/market_data) restrict AI/ML-related uses without prior express written consent and restrict third-party redistribution. Issue #90 records the founder's observation rights as **FOUNDER_ASSERTED**, not independently documented. Public feed access is not a licence for arbitrary AI inference, training, resale or redistribution.

Target runtime rights matrix: observation, retention, internal display, external display, derived outputs, AI inference, AI training and third-party model transfer are separate deny-by-default permissions. The current synthetic core accepts a caller-supplied rights object solely as a **trusted-adapter interface**; it is not a secure source-rights registry. A real adapter must own this field server-side and must not accept it from clients. Do not connect real Coinbase data to Genesis until purpose-specific authorization is verified. Never publish private market data into the public lab.

### Operational choice
Use a modular monolith first. A single authoritative writer with a durable database, journal replay, idempotent outbox, bounded retention and authenticated read API is more maintainable for three initial products than Kafka/Flink. SQLite WAL + tested synchronous durability can support a strictly single-host single-writer pilot; PostgreSQL becomes preferable when approved remote workers/hosting require it. Neither storage engine alone proves source correctness.

### Phone and TV
One server owns state. The phone is a Radar view of active episodes, evidence grade, age, invalidations and alert acknowledgements; the TV is a synchronized read-only wallboard with chart markers and source-health display. Both use authenticated snapshots + resumable event updates. Push provider acceptance is not device delivery. Device pairing/revocation and physical-device evidence are separate gates.

## External market and technical research (as of 2026-11-23)
- [Coinbase Exchange WebSocket overview](https://docs.cdp.coinbase.com/exchange/websocket-feed/overview): explicit dropped/out-of-order message warnings; per-product sequence semantics.
- [Coinbase channels](https://docs.cdp.coinbase.com/exchange/websocket-feed/channels): heartbeat last-trade IDs and match trade IDs; do not confuse with sequence numbers.
- [Coinbase market-data terms](https://www.coinbase.com/legal/market_data): the major blocker to unrestricted Genesis inference.
- [Sequential Control of False Positives in Online Change Point Detection (2026)](https://arxiv.org/abs/2607.15423): sequential repeated testing motivates alert-burden and false-alarm controls; not a benchmark of Sentinel.
- [TradingView price alerts](https://www.tradingview.com/support/solutions/43000520149-how-to-create-a-price-alert/): established alert workflow; not independent evidence that its alerts provide Oracle-style point-in-time reconciliation and episode lineage.
- [CoinGlass](https://www.coinglass.com/): broad crypto derivatives/heatmap context; do not conflate vendor coverage or liquidation estimates with a validated venue trade tape.
- [MCPmarket](https://mcpmarket.com/): directory of MCP servers/agent tools, not an audited permission boundary. Lab PR #21 shortlisted entries; no external MCP code was installed or entrusted with private market feeds. No matching MCPmarket plugin was available in the current ChatGPT plugin search. Do not add one to the hot path without licence, security, provenance and latency tests.

## What this draft PR actually builds
1. terminal/sentinel-core.js: deterministic synthetic/offline three-product event engine, 15s/1m/5m/1h trade-derived provisional bars, gap ledger, stable provisional episodes, correction and episode revision history, explicit no-AI/no-trading state.
2. terminal/tests/sentinel-core.test.js: adversarial software-only tests.
3. scripts/sentinel_replay.mjs: bounded synthetic-only offline replay with exclusive output, no network and no broker.
4. .github/workflows/oracle-sentinel-core.yml: Node 24 synthetic tests and replay smoke.

**Not built:** live WebSocket ingestion, provider REST repair, a durable receipt database, production retention, authenticated read API, server notification outbox, iPhone/TV integration, rights-cleared Genesis inference, physical-device tests or a 72-hour soak. The in-memory prototype is capped and must not be deployed as a continuous collector. This draft is a foundation, not a production scanner.

## Next implementation sequence
**PR-A: Source truth.** Rights registry + authorized read-only Coinbase adapter + append-only durable journal + trade/sequence reconciliation + crash/replay tests. Require real receipts and documented source rights.

**PR-B: Event truth.** Incremental bounded bar engine + 5m/1h source-eligible confirmation + persistent episode/lineage store + transactional outbox; test correction, reversal, gap, restart and alert deduplication.

**PR-C: Founder radar.** Authenticated read API/SSE, iPhone PWA, TV wallboard, opt-in push, pairing/revocation and device-width tests.

**PR-D: Genesis, only when authorized.** Rights-gated minimal evidence bundles, evidence-ID validation, abstention and model usefulness benchmark. Never enable model training or trading via this scanner.

## Evidence gates for empirical superiority
Pre-register the three assets, detector versions, chronological windows, independent event labels, evaluation budget and threshold rules before outcome inspection. Compare Sentinel against MARKETSCAN-01's 2% closed-bar scanner, simple prior-range breakout and no-episode alerts on identical point-in-time source data.

**Primary gate:** positive detection lead time versus the 5m baseline **at matched false attention events per day and non-inferior independently labeled event recall**. Also report missed transitions, duplicate events, false urgency, correction instability, relevance rating, p95 event-to-journal latency, source coverage and total CPU/storage/API cost. No detector wins merely by suppressing all alerts.

**Reliability gate:** zero rights-denied AI calls, zero unsupported confirmations, zero silent revisions, deterministic replay equality, explicit gap failures, restart recovery, 72-hour approved live observation soak, device evidence and exact-head CI. The p95 under 2s event-to-journal target is a proposed budget, not a measurement.

**Economic gate:** completely separate, frozen FEAT02 evaluation. No trading returns, +5% success, live profitability or model-learning improvement is claimed here.

## Decision
Preserve MARKETSCAN-01 as a frozen baseline; do not merge or deploy this draft. Promote only when source permissions, real feed reconciliation, durable recovery and prospective usefulness are proven. If episodes fail to improve event recall and attention burden, revert to the simpler alert model rather than defending complexity.
