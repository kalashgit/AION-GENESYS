# AION Genesis — Market Intelligence Radar

Oracle Sentinel (observed BTC moves) and Intelligence Bureau (official releases),
using local SQLite and free public feeds. No accounts, API keys, paid services,
cloud infrastructure, orders, wallets, paper trading, forecasts, or AI processing.
**+5% per trade** is the founder's target metric; it is not a measured return or
promise. The API returns `measured_return_pct: null` and `trading_enabled: false`.

## Run locally

Requires Node.js **24.5+** and npm. From the repository root:

```sh
npm install
npm run dev
# Open http://127.0.0.1:5173
```

This starts Vite and the local API, migrates `data/radar.sqlite`, and polls both
feeds immediately when due. Keep the process running for continued ingestion.
The UI refreshes its snapshot every 15 seconds while visible. All timestamps
are UTC. No deployment or billing setup is required.

```sh
npm run migrate             # repeatable schema migration
npm run ingest              # one poll of sources currently due
npm run poll                # ingestion loop without the UI/API
npm run build && npm start  # production UI + API at http://127.0.0.1:8787
npm run seed                # synthetic baseline in data/demo.sqlite by default
```

Run only one ingestion process per database. `npm run dev` and `npm start`
already include polling, so a separate `npm run poll` is unnecessary.
`npm ci` can replace `npm install` for reproducible installations.
The npm commands respect standard HTTP(S) proxy environment variables.

Configuration uses shell environment variables (no `.env` loader):

| Variable | Default | Meaning |
| --- | --- | --- |
| `RADAR_DB` | `data/radar.sqlite` | SQLite path; seed defaults to `data/demo.sqlite` unless explicitly overridden |
| `RADAR_THRESHOLD_PCT` | `2` | Strict absolute open-to-close trigger on a closed 1-minute candle |
| `RADAR_RESOLVE_PCT` | `1` | Recovery boundary, nonnegative and below the trigger |
| `RADAR_PORT` | `8787` | Local API/production UI port; Vite proxies here |
| `RADAR_POLL` | `1` | Set to `0` to inspect existing evidence offline |

```sh
RADAR_THRESHOLD_PCT=2 RADAR_RESOLVE_PCT=1 npm run dev
RADAR_POLL=0 npm start
```

## Free live feeds and detection

- **Coinbase Exchange public REST:**
  `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60`.
  Polled once per minute, with explicit `start`/`end` bounds covering the most
  recent 300 closed minute slots. Bounded requests avoid the default endpoint's
  multi-minute cache. Provider latency or missing bars can still occur.
- **Federal Reserve Board official RSS:**
  `https://www.federalreserve.gov/feeds/press_all.xml`. Polled hourly. Titles,
  summaries, publication timestamps, official links, and stable GUIDs (or URLs)
  are stored. All items begin `unverified`; official provenance does not change
  that review status. Tags are `macro`, plus `BTC`/`crypto` only when those topics
  appear in the release text. This feed is not exclusively about crypto.

Requests are allowlisted, unauthenticated, bounded to 2 MB and 10 seconds, and
never follow redirects. HTTP failures/rate limits are recorded separately per
source. An error preserves all prior evidence and retries at the next scheduled
poll; it does not substitute synthetic prices. Source health shows both the
last successful **updated at** timestamp and the latest data timestamp. Old
publication dates do not by themselves make an otherwise healthy RSS feed stale.
BTC data older than three minutes is marked stale.

A request's cutoff is captured **before** fetching. Unfinished/future candles
and future-dated releases cannot trigger alerts. Closed candles are sorted oldest
first. A candle whose absolute `(close - open) / open * 100` exceeds the configured
threshold starts an active episode. Subsequent closes are compared with that
candle's fixed opening price. When the signed move in the original direction
falls to or below the recovery boundary, a resolved revision is appended. The
original trigger/recovery thresholds remain fixed for that episode after a
configuration change. At most one lifecycle transition occurs per candle; a
resolution candle cannot also start a reversal episode.

## Append-only evidence and alerts

`radar/migrations/` defines `episodes`, `events`, `candles`, `source_polls`,
`alert_receipts`, and migration history. Evidence includes source identifiers,
recorded/observed or published timestamps, revision numbers, and JSON rights tags.
Rights tags are placeholders: `{"display":true,"ai":false}`. They are not a legal
license determination; no AI endpoint consumes the data.

Every new episode/event revision has `outbox=1`. Acknowledge and Dismiss append
an `alert_receipts` row targeting that exact revision. The `current_episodes` and
`current_events` views compute `pending_outbox=0`, and the API exposes that as
`outbox:false`. Neither operation updates or deletes evidence. A later revision
creates a fresh alert. Update/delete triggers and duplicate-identity insert
triggers also prevent SQLite `INSERT OR REPLACE` from replacing existing history.
These are local database controls, not protection against a database owner
altering the schema.

Candles use `(source_id, instrument, start_ts)` identity; the first observation
wins. Already processed or late corrected candles never rewrite prior decisions.
News uses source + GUID/URL identity and content hashes: unchanged/replayed
versions are ignored; changed content appends a revision. Detection state and poll
cadence resume from durable history after restart. Synthetic baseline records
are explicitly excluded from the live API even if seeded into the same database.

## UI and API

The supplied `main` branch contained only a README, so `terminal/` introduces a
standalone Vite/Canvas interface. It includes candle/line views, 1H/3H/all ranges,
volume, crosshair OHLCV, active episode shading from the **detection timestamp**,
an episode ledger, event filters, source freshness, and per-alert actions. Styling
uses the supplied dense dark terminal references with cyan/violet accents.

- `GET /api/radar`: recent 350 stored candles, latest 100 episode states (active
  first), recent 50 event states, pending counts, source health, detector settings.
- `POST /api/alerts/receipt`: `{kind, row_id, action}` where `kind` is `episode` or
  `event`, and `action` is `acknowledge` or `dismiss`. Requires JSON and
  `X-Radar-Action: alert-receipt`. Duplicate receipts are harmless.

The backend binds to loopback; cross-origin browser writes and unrecognized API
routes are rejected. There is no trading API. This is a local single-user MVP,
not an authenticated multi-user service.

## Verification and limitations

```sh
npm run check               # 18 offline unit/integration tests + ESLint
npx playwright install chromium
npm run test:browser        # production build + 3 browser tests, offline fixtures
# Or use an existing local Chromium installation:
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
```

Tests cover migrations, synthetic insertion, immutable receipts/replacements,
parsing, idempotency, closed-candle causality, exact threshold boundaries, restart
recovery, negative moves, free endpoint bounds, feed failures, HTTP restrictions,
chart controls/overlays, mobile overflow, persistent alert actions, safe text
rendering, and offline snapshot retention. Browser fixtures use an isolated
temporary database; they never fetch live feeds. No hosted CI or paid test service
is provisioned. Live smoke checks also ingested both public feeds successfully;
transient feed HTTP errors are visible and retained in poll history.

Only BTC-USD is enabled. ETH and other instruments are out of scope, not assumed
to require paid data. There is no historical backfill beyond the provider's recent
300-minute window, no reconciliation of late candles, no interpolation across
missing minute slots, and no guaranteed real-time delivery. Existing active
states can remain unresolved during an outage. News corrections can be appended
when observed, but the feed cannot prove that an older version is chronologically
newer. No retrospective forecasts, trade signals, or profit estimates are produced.
SQLite history grows without automatic pruning to preserve append-only records.
