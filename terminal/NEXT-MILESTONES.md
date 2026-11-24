# Next increments and decisions

## Sequence and gates

1. Complete the README/IMPLEMENTATION Android TV checklist on a network that permits Coinbase. Keep the current Canvas engine until KLineChart matches market/range navigation, genuine event-time detail, overlays, fullscreen and device performance. The prototype does not yet satisfy this gate.
2. M2: build and test a pairing service locally before provisioning anything. Production needs a chosen HTTPS origin, hosting account and operating budget. Nothing in this archive is a secure phone controller today.
3. M3: validate a provider and independent collector against real events before claiming continuous history. Do not couple collection to the paired-session WebSocket lifecycle.
4. M4: add deterministic indicator functions and tests for missing/partial inputs; display coverage alongside values. Add level alerts with cooldown, hysteresis and dismissal.
5. M5: request the actual Genesis interface/authentication details. An unavailable adapter returns an explicit offline status; chart code must never depend on AI success.

## Proposed M2 contract (design only)

Use a Worker for HTTP authentication and a Durable Object per workspace for WebSockets and serialized annotation transactions. Persist state in durable storage; the relay must not be only in-memory. Implement without publishing until reviewed.

- `POST /sessions`: create an unguessable workspace ID and display capability; rate-limit creation. Anonymous workspace ownership needs an explicit expiring owner capability stored privately, never a public URL alone.
- `POST /sessions/:id/pair`: owner issues a single-use pairing secret, TTL 2 minutes. QR URL carries the high-entropy secret in a fragment, removed immediately after redeeming. A human short code requires strict per-code and per-IP attempt limits, brief expiry and TV confirmation of the pending controller.
- `POST /pair/redeem`: exchange secret for a controller capability scoped to one session. Store hashes of credentials; default controller lifetime 8 hours, absolute workspace lifetime 24 hours. Renewal and revoke require owner permission. Never log secrets.
- `GET /sessions/:id/snapshot` and authenticated WebSocket upgrade: send schema version, server revision, drawings and tombstones. Authorize the WebSocket with an HttpOnly Secure SameSite cookie or single-use short-lived upgrade ticket; enforce Origin allowlist. Do not send long-lived bearer tokens in query strings.
- `POST /sessions/:id/revoke`: immediately terminate controller connections and invalidate credentials. Expiry must be enforced on every command, not just at socket connection time.

Each command carries protocol version, immutable drawing UUID, command UUID, base revision, symbol, type, and finite timestamp/price anchors. Server validates size, tool, symbol, anchor count and bounds, then increments a monotonic revision in a storage transaction and broadcasts acknowledgement. Reject stale base revisions with the current record; retain deletion tombstones until workspace expiry so old upserts cannot resurrect drawings. Duplicate command UUIDs return the existing result. Undo/redo are new conditional commands, never a rewind of the entire shared document. On reconnect, install a snapshot before replaying still-valid pending commands. Mark unsaved edits visibly until acknowledged.

Controller tools: select, segment, level, ray, channel, Fibonacci, erase, undo/redo; share crosshair only by explicit opt-in. Store geometry in UTC milliseconds and price, never pixels. Bind updates to market. Keep TV display role read-only except owner controls for pairing/revocation. Test permission bypass, replay, expiry, reconnect, concurrent edits, reloads and offline deletes before acceptance. Measure command-to-TV-ack latency distributions; target <500 ms on a stable connection without promising it.

## M3 data boundary (design only)

Choose an always-on container/VM or equivalent collector with independently verified runtime guarantees and funding. A hibernating session Durable Object is not evidence of uninterrupted upstream market ingestion. Price current provider/platform limits and reconnect/backfill capacity before provisioning; no dollar estimate is asserted without a chosen service plan and workload measurement.

Persist validated raw trade IDs, provider event timestamps and sequence checkpoints before deriving UTC 15s OHLCV. Deduplicate by market/trade ID, sort tied events by provider ordering, and record sequence discontinuities. Reconcile disconnects using verified provider trade history with bounded pages. Finalization needs a late-event policy with revised bars and provenance; do not silently discard late trades. Store no fabricated empty candles. Distinguish confirmed no-trade intervals from unknown coverage.

Suggested API: `GET /history?market=...&interval=15&start=...&end=...&cursor=...`, bounded to 1,000 bars with next cursor, source, coverage intervals, unresolved gaps and revision. Cache immutable finalized pages separately from the active tail. Retain at least seven days for each of six markets: at most 241,920 15s buckets before accounting for missing periods, plus raw trades/checkpoints and indexes. Storage and egress depend heavily on raw event rate, not candle count alone. Overview is a roll-up of verified stored bars or explicitly labeled native exchange OHLC, never a reconstruction of sub-minute detail.

Acceptance requires collection while both clients are closed, restart recovery and seven-day history coverage tests. Budget approval and an allowed upstream network/provider are needed before deployment. No collector is implemented in this increment.
