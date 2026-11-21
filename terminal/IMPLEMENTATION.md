# Current archive audit — 20 November 2026

The supplied ZIP is already an M0/M1 increment named `aion-terminal/`, not the original `aion-chart-site/` checkout at 9f18122. No upstream Git history is included. Its README, implementation record and tests are inherited material. The record below this section describes the archive author's prior work; its commit IDs are not present in this checkout.

## This increment

- [x] Preserve the uploaded archive in Git (`eb67094`), branch `feature/terminal-audit`.
- [x] Run npm ci, baseline build and six inherited data tests before modifications.
- [x] Audit event aggregation, independent interval/range controls, history, prototype and local relay.
- [x] Fix shared sub-minute detail objects counting live trade volume twice.
- [x] Retain a full week of minute detail after new live events; bound retention by range.
- [x] Capture interval for asynchronous detail requests; validate REST bucket alignment including 15m roll-ups from native 5m.
- [x] Prefer closed exchange OHLCV over partial local bars. Closed REST bars ignore replayed ticks. Exclude forming REST buckets to avoid overlapping volumes. Active browser candles remain partial observations, not guaranteed complete exchange coverage.
- [x] Validate incoming trade price/size/time/ID before changing status. Measure freshness from event timestamps; close silent sockets after 45 seconds without heartbeat/trades. Delayed events do not move the latest price backward.
- [x] Make FIT ALL recover an overview rather than relabel fallback detail.
- [x] Allow D-pad Up/Down to leave chart focus; add chart focus ring.
- [x] Fit default TV layout within a 1080p viewport, retaining large date/price labels.
- [x] Rebuild bundled dist and keep KLineChart isolated.
- [ ] Real Coinbase feed and physical Android TV/iPhone acceptance.
- [ ] M2 secure pairing and synchronized drawings.
- [ ] M3 independent continuous collector and genuine seven-day 15s history.
- [ ] M4 indicators/alerts and M5 Genesis adapter.

## Validation performed in this workspace

`npm ci`, `npm test` (9 passed), `npm run test:browser` (11 Chromium checks passed), `npm run build`, and `git diff --check` passed. Browser tests use explicit simulated exchange responses. The 1080p TV screenshot was inspected, along with desktop and 390×844 touch-sized screenshots. Layout tests do not establish physical TV performance or iOS Safari compatibility. Test screenshots contain fixture prices, not actual market observations.

Expanded regressions exercise shared-detail volume isolation, retained 10,080-minute week history after a live tick, delayed/invalid trades, closed REST authority, off-grid REST rejection, and remote focus escape. The default TV page has no vertical scrolling at 1920×1080. No device FPS benchmark is claimed.

Coinbase REST fetch failed from this environment. Real exchange availability remains unverified. No public deployment or paid infrastructure changes were made. Installed KLineChart version is 10.1.1; local package API and included Apache license were inspected. Physical Android TV compatibility and complete range/overlay parity remain migration gates.

The current 24h high/low is an exchange candle snapshot fetched on startup/market change, not a continuously refreshed rolling statistic. Browser cache is still capped at 5,000 per interval/market. Gaps are warnings about absent periods, not proof of exchange trade loss. Cross-device annotations and continuous collection are not present. See [NEXT-MILESTONES.md](NEXT-MILESTONES.md) for the next implementation sequence and prerequisites.

---

# Inherited archive implementation record

# AION Terminal implementation record

## M0 baseline

Supplied source was built successfully with npm ci and npm run build on 20 November 2026. Original source preserved in local Git commit 1f5237a; this checkout is not a clone of the upstream commit referenced by the brief. Work branch: feature/terminal-m0-m1. No deployment performed.

Baseline supported six markets (BTC, ETH, SOL, DOGE, XRP, ADA against USD), 15s/30s/1m/5m browser OHLC, live/day/week views, local persistence, a custom Canvas chart and a local-only eToro relay. Baseline gaps: interval selection reset range; historical detail substituted 1m or 5m; detail request windows skipped a boundary bucket; no crosshair or focus mode; ticker stream rather than the matches stream; no continuous collector or phone pairing.

## M1 changes

- Selected interval (15s, 30s, 1m, 5m, 15m, 1h) and visible range (1h, 4h, 24h, 7d) are independent. Native Coinbase 5m bars roll up to 15m; no bars are divided into smaller bars.
- Historical FIT ALL uses at least 1m for 4h, 5m for 24h, 1h for 7d. The shown resolution is explicitly labeled. Zoom opens the selected interval. Sub-minute history shows only browser-recorded detail and an explicit missing-history message. History pages overlap at a boundary and deduplicate timestamps.
- Event-time aggregation is isolated in market-data.js. Late events update the correct bucket, open/close use event time, and the matches feed deduplicates trade IDs within the active connection session. Unknown event timestamps are rejected. Missing buckets remain absent. No invented empty candles or price interpolation.
- Legacy browser cache is retained; legacy volume remains unknown. The UI does not display a volume indicator because coverage is not yet verified.
- Price ignores delayed events older than its last event time. STALE after 15 seconds without trades, RECONNECTING after socket closure. Trade silence alone does not prove packet loss; gaps are conservative warnings, not validated provider completeness. No subscription watchdog or server-side reconciliation yet.
- Cyan/charcoal TV layout, focus mode, crosshair with UTC OHLC inspection, touch pan, wheel zoom, pause/resume and spatial remote focus. Rendering is coalesced to animation frames. Gaps compress time along the ordinal axis and the UI labels this explicitly.

## Chart engine evaluation

KLineChart 10.1.1 (Apache 2.0) is isolated at /prototype.html. It uses the same pure 15-second aggregator with real Coinbase match messages and exposes trendline, horizontal level, clear and fullscreen controls. The default Canvas engine is preserved: phone overlay interactions, full market/range parity and Android TV device performance have not been demonstrated. Lightweight Charts was not installed: it would require custom interactive drawing tools, whereas KLineChart exposes these directly. No claim of a completed engine migration or hardware performance benchmark.

## Next milestones

M2: implement an authenticated, expiring and revocable TV/controller pairing backend; durable timestamp/price annotation geometry, immutable IDs, revisions, tombstones, reconnect snapshots and conflict tests. Do not expose fake pairing codes that only work in one tab.

M3: choose an independent always-on trade collector and durable history store. Validate trade-sequence reconciliation/backfill, late events, retention, rate limits and cost. Seven days of true 15s data means 40,320 buckets per market before accounting for missing periods. Local storage is capped at 5,000 candles per interval/market and does not collect while the browser is closed. Week overviews use verified exchange hourly candles; they do not imply a week of sub-minute coverage.

M4: add indicators only after coverage and inputs are validated. M5: wire an authorized Genesis endpoint and evidence-based schemas; currently explicitly offline, with no AI requests or client API keys.

## Android TV acceptance checklist

- Open the local network preview in TV Bro on the same LAN (a hosted preview needs its own secure origin). Confirm all six market choices, LIVE/STALE/RECONNECTING states and text legibility at normal viewing distance.
- Use D-pad arrows to move focus; Enter activates. On the chart, left/right pan; use focused +/- buttons to zoom. Verify select-menu native navigation and a visible cyan focus ring.
- Verify 15s remains selected while choosing 7d, 1h overview label is visible, + opens recorded 15s detail, and FIT ALL restores the week overview.
- Test touch and remote panning, full screen (F or button), TV toggle (T), Focus and pause/resume. Check chart margins and UTC labels at 1080p and 720p.
- Leave connected, disconnect internet, restore it, reload, switch markets and check browser storage retention. Missing intervals must remain labeled. Physical Android TV and real iPhone hardware are not available in this workspace.

## Infrastructure and rollout

This increment adds no paid infrastructure and incurs no server-side AI costs. Development dependencies are for local validation. The KLineChart prototype is a separate production entry and adds no chart-library cost to the default page bundle. The optional local relay remains bound to 127.0.0.1 and is not a pairing backend. No credential, account or trading functionality was added.

After owner review, build and stage the static dist directory on a separate preview origin. Smoke-test the actual Coinbase network and TV device before requesting approval to change the existing public URL. No hosting configuration or existing public deployment was changed.

## Validation record

- npm ci and the baseline build passed before edits.
- Final build and six pure data tests passed: event-time/UTC boundaries, late events, missing buckets, volume, REST validation/deduplication and complete pagination boundaries.
- Seven Chromium browser checks passed using deterministic exchange fixtures: independent range/interval and true recorded detail, duplicate filtering, crosshair/pause/focus/preferences, 1920×1080 and 390×844 layouts without horizontal overflow, KLineChart mounting/overlay controls, stale/market-reset behavior, and D-pad focus movement. Screenshots were inspected; the mobile overflow and Genesis placement found in review were fixed.
- Real Coinbase WebSocket connection failed from this execution environment. Production data availability and provider subscription behavior must be confirmed from an allowed network; no successful real-feed smoke test is claimed.
- Physical Android TV/iPhone behavior, secure pairing, continuous ingestion, Genesis and measured multi-device latency remain unverified or unimplemented as described above.
