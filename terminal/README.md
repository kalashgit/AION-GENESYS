# AION Terminal

**Oracle integration update, 21 November 2026:** this source is now part of
`kalashgit/AION-GENESYS` on an isolated feature branch. Run `npm run genesys`
in a separate shell to enable the local **Review candles** button. It uses
the extracted Genesys core for deterministic evidence review only; there
are no model calls, training, broker writes or deployments. The chart works
with the adapter offline. See [current verification](../docs/verification.md)
and the [root README](../README.md) for current commands and limits.

The original M0/M1 notes below are retained as archive history, except the disabled broker instructions replaced below. Their test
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

## Disabled broker relay

The inherited eToro relay and `/api` proxy are disabled as PR #1 remediation. `npm run api` exits without loading environment variables, reading credentials, listening or contacting any broker. The standard chart/research workflow needs no keys. Dev and preview bind to localhost; no authenticated LAN mode exists yet. See [security policy](../docs/SECURITY-BOUNDARY.md).

## Scope and rollout

Genesis is offline; no model keys or AI calls are present. Phone–TV pairing, synchronized annotations, independent continuous history ingestion and indicators remain later milestones. See [IMPLEMENTATION.md](IMPLEMENTATION.md) for the audit, architecture decisions, test record, Android TV checklist and next steps.

This increment provisions no paid infrastructure. Review and test on real devices before staging a separate preview. Publishing to the existing public URL requires owner approval.

## PR7 personal paper practice (local only)

From the repository root, start `cd terminal && npm ci && npm run dev` and open
`http://127.0.0.1:5173`. The existing chart now includes **Genesis Paper & Portfolio**.
No local research server is needed for paper practice. `npm run genesys` separately
retains the existing evidence-review button; it performs no model inference.

Select BTC-USD and wait for a fresh Coinbase match. **Paper Buy** schedules at most
100 USD from the initial **1000 USD PAPER** account; **Paper Close** closes the one
position. Both wait for the first fresh observed trade in the next UTC minute,
within 15 seconds of its start, or skip. This is a browser-observed approximation,
not proof of the exchange bar open. Fees 10 bps, slippage 5 bps and full spread
10 bps are assumptions. There is no leverage, borrowing or broker connection.

Fills persist in a versioned localStorage journal; balances are recomputed and
validated on reload. Pending intents cancel on reload. Reset requires confirmation.
Export the journal before clearing browser data. A stale/open position has unknown
current equity; drawdown is sampled at fills/current price, not every exchange tick.
The simulated journal is local editable research, not a signed broker record.

For a bounded historical capture and frozen local replay (run from repository root):

```sh
python -m genesis_knowledge.market_replay capture --out .market-replay/capture-001
python -m genesis_knowledge.market_replay replay \
  --capture .market-replay/capture-001 --out .market-replay/replay-001 \
  --assumed-spread-bps 10
```

Every output directory must be new. Select **Load local replay JSON** in the panel
and choose `.market-replay/replay-001/feed.json`. It remains **HISTORICAL / STALE**;
import never changes the live chart or manual account. Files are read by the local
browser File API, not uploaded to any server. Do not place them in `terminal/public`
or commit/distribute them. Actual provider data and derived performance stay ignored.

Coinbase's August 7, 2026 terms restrict AI evaluation/training and redistribution.
Genesis and trend strategy scoring therefore show `BLOCKED_PROVIDER_AI_TERMS` on
Coinbase captures; the complete strategy interface is exercised with synthetic tests.
Buy/hold and cash are personal arithmetic comparators with the same entry cap;
this is not a fully invested buy/hold benchmark. No model improvement is claimed.
Missing `--assumed-spread-bps` means no numerical net-return claim.

Phone/TV viewport tests exercise the local browser layout, including D-pad focus.
Physical iPhone/Android TV access and LAN pairing are pending. Servers still bind
to localhost and reject remote peers; no tunnel, public deployment or LAN URL exists.
See [PR7 verification](../docs/PR7-REAL-DATA-PAPER-TERMINAL-VERIFICATION.md).

## PR8 rights-aware research import

The chart/manual Coinbase account remain independent. From the repository root:

```sh
python -m genesis_knowledge.market_replay.authorized demo --out .market-replay/pr8-demo-002
```

Load `.market-replay/pr8-demo-002/feed.json` through the same **Load local replay
JSON** button. This is an invented **SYNTHETIC_FIXTURE**, with four rules,
1×/2×/5× costs, equity/drawdown and a `REAL_EVALUATION_NOT_EXECUTED` label.
The v2 importer independently checks rights against a repository review catalog;
an imported snapshot cannot make its own source authorized. The panel distinguishes
research venue/product/quote currency from the Coinbase live chart and eToro.

Real-file preparation is blocked until independent review registers an exact
rights-profile hash, account/plan scope, upstream permission evidence and validity
window. No real provider is approved in this PR. Coinbase/eToro evaluation remains
denied. The profile template is **unapproved**, not a license or approval switch.
See [PR8 rights review, format and commands](../docs/PR8-AUTHORIZED-MARKET-RESEARCH.md).

## PR9 Binance Vision personal historical backtest

The owner has accepted Binance Vision Dataset Terms v1.0. Each CLI operation still
requires explicit `--accept-vision-terms`; the agent may use it within the owner's
authorized personal non-production research scope. From the repository root:

```sh
python -m genesis_knowledge.market_replay.vision fetch \
  --out .market-replay/vision-oct26-002 --accept-vision-terms --assumed-spread-bps 10
python -m genesis_knowledge.market_replay.vision evaluate \
  --capture .market-replay/vision-oct26-002 --out .market-replay/vision-results-002 \
  --accept-vision-terms
cd terminal && npm ci && npm run dev
```

This downloads one October 2026 BTCUSDT **SPOT** five-minute ZIP and its official
checksum, once each, with size/time/ZIP limits. It supports native **microsecond**
timestamps. Every output directory must be new. No API key or charge is involved.
The plan/cost/risk/split lock is saved before downloading; scoring never retunes it.

Load the generated `feed.json` with **Load local replay JSON**. The existing
terminal labels it **BINANCE BTC/USDT SPOT — HISTORICAL PERSONAL BACKTEST — NOT LIVE —
NOT ETORO QUOTE**, with source, period, rights, results and attribution. The live
Coinbase chart and its manual USD paper account remain independent of this USDT
research account. Full journals and curves stay in private `performance.json`;
the 512 KiB bounded feed exports at most 200 sampled equity marks.

Permission is `PERSONAL_NONPRODUCTION_BACKTEST_ONLY`: dataset-derived results and
strategies must not power live signals/orders or training without suitable separate
rights. This is not a production source upgrade. The next isolated work is eToro
read-only quote/portfolio shadow, then owner-confirmed demo rehearsal, secure phone/TV
access and separately authorized real mode, subject to independent data/strategy
rights and account permissions. No broker action or LAN access is added here.
See [actual data, negative results and verification](../docs/PR9-BINANCE-VISION-RESEARCH.md).

## PR10 Genesis Evaluation Lab

From the repository root, reuse the frozen local October capture:

```sh
python -m genesis_knowledge.evaluation_lab diagnose \
  --capture .market-replay/pr9-binance-oct2026 --out .market-replay/pr10-diagnostic-002 \
  --accept-vision-terms
```

This explains the exposed October outcome using individual fills, exact modeled
fee/half-spread/slippage reconciliation, a fixed-signal/fixed-quantity 0× diagnostic,
1×/2×/5× recomputed cost scenarios, closed/open P&L, turnover, past-only regime bins,
trade histogram, downscaled capital-exposure comparators and fixed-seed paired UTC-day
block uncertainty. Zero cost is never presented as executable. October cannot become
an untouched holdout again; neither resampling nor a positive return grants rights.

The fixed July/August/September retrospective calendar is in the registered protocol:

```sh
python -m genesis_knowledge.evaluation_lab walk-forward \
  --archives .market-replay/pr10-archives --out .market-replay/pr10-walk-002 \
  --fetch-planned-months --accept-vision-terms
```

At most three new official monthly ZIP/checksum pairs are fetched; existing captures
are verified/reused. Omit `--fetch-planned-months` for offline-only reruns. Each fold
uses a fixed chronological 60/40 boundary, three-bar train purge, three-bar embargo,
three-bar end guard, fresh strategy warmup and unchanged rules. These are blocked
retrospective audit folds, not a newly untouched forward period. December is reserved
and cannot be fetched by this protocol. No replacement dates or parameter search.

Load the generated `feed.json` through the existing local replay button. The read-only
**Genesis Evaluation Lab** shows exposed/research status, source/rights/time span,
return vs cash and capital-matched controls, cost audit, histogram, regime diagnosis,
uncertainty and promotion failure. It does not change the Coinbase chart/manual paper
account. Full private `report.json` includes trades, outliers and full curves; per-run
`events.jsonl` records hypotheses and read/proposal attempts. Output directories must
be new; the registry is not a sealed custody service or an existing-run resume API.

See [PR10 measured verification](../docs/PR10-EVALUATION-LAB-VERIFICATION.md), including
negative multi-period findings, analytical limits and the remaining graduation scope.
