# MARKETSCAN-01 — automated multi-asset price-move discovery for Genesis

**Status:** Software-only causal observer implemented on an isolated draft branch. No authenticated multi-market live feed, no alert delivery service, no profitability experiment, no return forecasts or real-money trading. Founder's FEAT02 experiment freeze remains in force.

Issue: https://github.com/kalashgit/AION-GENESYS/issues/88
Related FEAT02: https://github.com/kalashgit/AION-GENESYS/pull/86

## 1. Screenshot-derived research motivation (not provider evidence)

The founder supplied iPhone BTC measure-tool screenshots showing approximately:

| Observable past price displacement | Measurement duration | What this DOES NOT establish |
|---|---|---|
| +2.21% | 43 × 5-minute bars = 3h 35m | The measurement could have been entered at the exact trough |
| +4.09% | 233 × 5-minute bars = 19h 25m | An independent daily trading opportunity |
| +10.33% | 49 × 1-hour bars = 2d 1h | A 10.33% account return |
| +3.72% | 39 × 1-hour bars = 1d 15h | A reproducible profitable breakout strategy |
| +5.29% measured range | 55 × 1-hour bars = 2d 7h | Guaranteed net tradable P&L |
| Other overlapping observations | 69h, 82h | Independent distinct moves |

Several measure intervals overlap on the same multi-day BTC chart. The screenshot chart source may be the user's trading app, not an independently verified exchange-sourced trading dataset. At the instant of the trough, no observer could know the future peak; the direction and magnitude are known only after bars have arrived.

**Mathematical budget:** Initial cash $1,000; proposed maximum $100 per new long spot position, no leverage. A 5.29% price movement on $100 is at most $5.29 *gross* under impossible-perfect low/high fills, equal to 0.529% of account. A 10.33% price move is similarly at most $10.33 / 1.033% account gross. The existing FEAT02 1× convention costs approximately 0.40% of position notional per complete round trip (0.20% fees + 0.10% slippage + 0.10% full spread). Execution delay and uncertainty further lower realistic capture; eToro/CFD fee assumptions may be different and must remain a separate quote basis. Five large BTC observations do NOT imply $50 net in a day; they may overlap, be opposite directions or span days.

## 2. What is already coded (read-only)

- terminal/opportunity-scanner.js: pure, deterministic, no-network scanning of **caller-provided normalized closed bars**; moving low/high anchored in **previous** completed bars, latest causal close, displacement and 3-bar momentum. Uses end-of-bar received time, not future candles. A missing, stale, reordered or unfinalized series fails closed. Regular-session equities can have explicitly tagged boundary gaps; crypto missing bars are rejected.
- collectFirstObservations: caller-persisted event IDs, first-observed timestamps, suppresses repeat alerts for the same time-frame / extreme. Different timeframes may still correspond to one underlying swing; **cross-timeframe deduplication remains TODO**, not falsely claimed.
- scripts/scan_opportunity_snapshot.mjs: offline JSON→JSON operator command; refuses overwrite, no trading paths, no data provider client.
- terminal/opportunity-watchlist.json: BTC/ETH/SOL, NVDA/AAPL/TSLA, SPX and SPY separately; every feed currently marked NOT_CONNECTED or BLOCKED. A hypothetical vendor is a proposal, not a confirmed source.
- terminal/tests/opportunity-scanner.test.js and synthetic-only input fixture: contract validation only, **not** strategy trials or future-return experiments.

Run the software-only fixture with Node 24:

    node --test terminal/tests/opportunity-scanner.test.js
    node scripts/scan_opportunity_snapshot.mjs terminal/tests/fixtures/marketscan-synthetic.json /tmp/marketscan-example-new.json

The JSON output field observedPriceMovePct is an **already observed source candle price displacement**, not a tradable return, model prediction, or portfolio gain. Downward displacement is not executable short P&L; stock/ETF/crypto cash long and CFD/short have different restrictions and costs.

## 3. Missing live automation: next engineering steps (require feed approval)

1. **Causal provider adapters:** extend the existing terminal/market-data.js / terminal/src.js Coinbase source into a narrow, typed *read-only* crypto adapter. BTC-USD, ETH-USD, SOL-USD only if the provider genuinely offers the product, live closed bars, permissible use and correct timestamps. No crawling iPhone screenshots and no silent conversion of browser candles into authenticated provider data. Official Coinbase market-data docs and app feed implementation must be checked.
2. **Equity / ETF source:** a candidate is Alpaca's stock Market Data API for NVDA, AAPL, TSLA and SPY; current official docs distinguish IEX-only data and consolidated SIP entitlements, different delay and coverage. Do not present IEX last as eToro executable quote or a full US-market feed. Require user-connected credentials and legal rights. https://docs.alpaca.markets/us/docs/about-market-data-api
3. **S&P 500 index:** SPX is an index reference, not directly an orderable stock. Obtain explicit authorized index data and map any actually traded instrument separately. SPY is an ETF **proxy only**. No automatic SPY/SPX identity.
4. **Stateful monitor:** ingest per-source events, normalize UTC, validate exchange calendars, close-bar finality, first-observed and received timestamps, detect duplicates and missing bar periods, compute per-source freshness and delayed-source flags, append hash-linked first detections. Persist to durable, access-controlled storage with no raw secrets or unapproved data redistribution.
5. **Cross-timeframe and cross-symbol grouping:** group different 5m/1h detections describing the same contiguous swing, but preserve each raw event and lineage. Do NOT count near-identical BTC detections as multiple trades. Cross-asset correlation (BTC/ETH/SOL or NVDA/SPX) affects exposure, not independent evidence of edge.
6. **Research UI:** one phone/TV watchlist board: instrument + source + session, move direction, detected-at UTC, duration, percent move seen **so far**, proximity to prior high/low, price basis and spread/cost availability. Alert statuses OBSERVATION_ONLY, STALE, BLOCKED_DATA, and REVIEW_REQUIRED. No BUY/SELL order button or implied hit-rate.
7. **Delivery:** opt-in founder-selected thresholds and channels; throttle repeated alerts and suppress stale/closed markets. A remote monitor requires separately approved durable hosting and data permissions; a browser-only scan stops when the browser sleeps.
8. **Only after founder lifts the research freeze:** preregister prospective alert-to-fill tests on licensed data, use 1×/2×/5× realistic venue costs and the original complete metric suite, independent ledger, actual post-alert next-fill timestamps, $100 caps and portfolio-wide risk. Report all missed and losing opportunities; never select screenshots by hindsight.

## 4. Acceptance tests — software, not trading experiments

- No lookahead: a candidate detected at bar close never contains a later candle; no same-candle OHLC extreme is called an executable entry.
- Market provenance: one explicit provider / instrument / price basis / feed / asset class; never fuse IEX, Coinbase and eToro quotes.
- Data quality: reject crypto gaps, duplicates, open bars, invalid OHLC and future-received bars. Allow equity closures only when declared session boundary; display out-of-session as stale when applicable.
- Alert discipline: key includes source, symbol, timeframe, direction, prior extremum anchor; repeated observations suppress duplicates. **Global multi-timeframe clustering not yet implemented**.
- No automatic P&L, return forecasts, models, training, licensed-market backtests, broker writes or production deployment.
- Exact branch/SHA and Node software-only CI status documented before claiming verification.

## 5. Source constraints and authorization

The terminal's Coinbase chart is currently browser-originated UNVERIFIED_REFERENCE for Genesis unless independently sourced receipts are available. The screenshots themselves are reference images only. Alpaca's official Market Data API states its Basic equities feed has IEX coverage; unrestricted consolidated SIP is separate/entitlement-based. See https://docs.alpaca.markets/us/docs/about-market-data-api and https://docs.alpaca.markets/us/reference/stocksnapshots-1.

You may authorize real-time **read-only** market observation separately. This does not lift the founder's FEAT02 experiment freeze, grant automatic trading permission, buy a market-data subscription, or establish profitable strategy performance.

### Suggested engineering sequencing

MARKETSCAN-01A (this PR): source-agnostic causal scanner + synthetic software fixtures + CLI.
MARKETSCAN-01B (future authorization): real authenticated/licensed crypto feed + optional equity feed + durable append-only data model.
MARKETSCAN-01C (future): TV/iPhone market radar with alerts and real-time source status.
MARKETSCAN-01D (future research authorization): registered prospective alert paper-trading evaluations and full metric board.

**No real market observations have been ingested by MARKETSCAN-01A.**
