# AION Terminal

**Oracle integration update, 21 November 2026:** this source is now part of
`kalashgit/AION-GENESYS` on an isolated feature branch. Run `npm run genesys`
in a separate shell to enable the local **Review candles** button. It uses
the extracted Genesys core for deterministic evidence review only; there
are no model calls, training, broker writes or deployments. The chart works
with the adapter offline. See [current verification](../docs/verification.md)
and the [root README](../README.md) for current commands and limits.

The original M0/M1 notes below are retained as archive history. Their test
counts describe the supplied bundle, not verification of this new branch.

TV-first, read-only crypto chart for BTC, ETH, SOL, DOGE, XRP and ADA against USD. Uses Coinbase Exchange public match events and historical candles without broker credentials. Trades are placed separately by the user; Coinbase prices are not eToro executable bid/ask quotes.

This is a local M0/M1 increment from the supplied source bundle. It has **not** been deployed to the existing public site.

## Changes from the uploaded ZIP

The ZIP already contained M0/M1 work in `aion-terminal/`. This revision fixes live/detail volume duplication, long-range retention, asynchronous interval handling, partial-history precedence and delayed-trade freshness. The default TV layout fits one 1080p screen and D-pad navigation can leave the chart.

Validation: nine data tests and eleven Chromium checks pass; phone-sized and TV-sized screenshots were reviewed. Real Coinbase access failed in this workspace, and physical TV/iPhone checks remain pending. No deployment was performed. The original Canvas renderer remains active; KLineChart is experimental.

See [IMPLEMENTATION.md](IMPLEMENTATION.md) for current results (separate from inherited archive claims), and [NEXT-MILESTONES.md](NEXT-MILESTONES.md) for M2–M5 decisions.

## Run and verify

Requires Node.js 20.19+ or 22.12+ (validated here with Node 24).

```bash
npm ci
npm run dev
```

Open the Vite URL. To validate and serve the production build:

```bash
npm test
npx playwright install chromium
npm run test:browser
npm run build
npm run preview
```

`dist/` contains the static production app. Both WebSocket and REST internet access to Coinbase are required. Browser tests intercept exchange calls with deterministic fixtures; they do not verify provider availability.

## Chart controls

- Candle intervals: **15s / 30s / 1m / 5m / 15m / 1h**. Independent ranges: **1h / 4h / 24h / 7d**.
- FIT ALL shows the available full-period overview. Actual shown aggregation is labeled separately from the selected interval. Press + for selected-interval detail. 15m bars aggregate native 5m bars.
- Sub-minute detail uses only browser-observed trades. No 15s candles are reconstructed from minute candles. Empty or missing buckets stay missing; gaps compress time and the chart labels this behavior. Cache is capped at 5,000 candles per market/interval and collection stops when the browser closes.
- Pointer or touch inspects UTC OHLC; drag pans; wheel and +/- zoom. Pause stops following live candles while recording continues; Resume returns to the newest candles. Focus hides secondary panels. TV View increases text; fullscreen depends on browser support.
- TV D-pad arrows move focus; Enter activates. On the focused chart, left/right pan. Native select menus retain arrow navigation. Shortcuts: 1–4 select 15s/30s/1m/5m; 5/6 select day/week; 0 fits all; T toggles TV; F toggles fullscreen.
- LIVE means a trade was received recently. STALE follows 15 seconds of trade silence; RECONNECTING indicates a socket closure. Neither proves complete exchange coverage. Legacy local cache remains available but has unknown volume. The 24h high/low is a snapshot fetched on load/market change. Closed REST bars take precedence over partial local recordings; forming REST bars are omitted. Browser-built active candles may be incomplete.

## KLineChart evaluation

`/prototype.html` isolates KLineChart **10.1.1**, Apache 2.0, using the same event-time 15s aggregator with a separate live feed. Trendline, horizontal-level, clear and fullscreen controls are experimental. Its library is bundled separately from the default terminal. This is not a completed engine migration or phone pairing system. Package license/NOTICE files are included in the source distribution.

## Optional local eToro relay

The public UI stays on Coinbase. The inherited optional relay is local-only and is not validated against an eToro account:

1. Copy `.env.example` to `.env` locally and enter your own authorized credentials.
2. Run `npm run api` separately. It listens on **127.0.0.1:8787**.
3. Vite proxies `/api` to the local relay. No source-selector UI is exposed.

Never publish this personal relay or keys. It has no order endpoints and is not a production OAuth service or an eToro App Store integration. No environment variables are required for the public chart.

## Scope and rollout

Genesis is offline; no model keys or AI calls are present. Phone–TV pairing, synchronized annotations, independent continuous history ingestion and indicators remain later milestones. See [IMPLEMENTATION.md](IMPLEMENTATION.md) for the audit, architecture decisions, test record, Android TV checklist and next steps.

This increment provisions no paid infrastructure. Review and test on real devices before staging a separate preview. Publishing to the existing public URL requires owner approval.
