# PR7 — real observations and paper terminal verification

Implementation: `7806afbc80367fb364740fb454dbcc0ed0b7166c`.
Policy/acceptance tests registered before implementation and provider access:
`d8771c9` (policy SHA-256
`b3c600df7d552595b0b3444ff942406670d2f817a21c96fbf27cd3cf2c78df24`).
Started clean at `36edb19dcd5747aab40865a046c3ef8cbecc5652` on the requested
`feature/pr7-real-market-paper-terminal`; its parent is PR #6 head
`9bb99194e77edc74e43628b5a71a15299f2ee963`.
Target: `feature/grd1-outcome-grounded-replay`. No stacked PR was merged.
The final documentation commit and exact-head CI result are recorded in the PR.

## What runs

`genesis_knowledge/market_replay/` is a separate versioned observation adapter,
pure Decimal paper ledger, cost sensitivity runner and frozen snapshot CLI.
GRD1MarketBar/1 stays synthetic-only; no provider bar enters its trust contract.
The existing Canvas chart receives a small paper-panel integration, not a rewrite.
No dependencies, broker routes, credentials, model calls or services were added.

From the repository root:

```sh
cd terminal
npm ci
npm run dev
# Open http://127.0.0.1:5173 on this computer.
```

BTC-USD fresh match observations enable **Paper Buy** and **Paper Close**.
These are manual intents, not Genesis strategy recommendations. Each waits for
the first fresh observed trade in the next UTC minute (within 15 seconds of its
start); late/stale/missing observations reject or skip. This price is explicitly
not a verified exchange opening price. At most 10% of starting 1000 USD PAPER
is debited per entry, including fees; one long position, no leverage or borrowing.
All fills say **SIMULATED / NOT BROKER FILLED**. Fee 10, slippage 5 and full
spread 10 bps are declared assumptions. USD microdollars/BTC satoshis keep
accounting in integers. Closing debits modeled exit friction/fees.

Fills persist in `aion.manual.paper.v1` localStorage and are reconstructed and
validated on load; corrupted/unknown formats disable practice until confirmed
reset. Reset requires an explicit browser confirmation. Export saves the local
journal. Pending intents cancel on reload; skipped manual intents are displayed,
not persisted as fills. Manual drawdown is sampled at fills/current mark, not a
complete exchange tick path. Stale open positions show unknown current equity.
An exported journal is editable personal research, not signed broker evidence.

Historical workflow (new output directories required; never write to public/):

```sh
python -m genesis_knowledge.market_replay capture \
  --out .market-replay/capture-002 --bars 288 --seconds 300
python -m genesis_knowledge.market_replay replay \
  --capture .market-replay/capture-002 --out .market-replay/replay-002 \
  --cash 1000 --entry-fraction 0.10 --fee-bps 10 --slippage-bps 5 \
  --assumed-spread-bps 10
```

Select **Load local replay JSON** and choose the resulting `feed.json`.
The File API reads it locally; there is no upload/snapshot HTTP route. Files are
bounded to 512 KiB, version/source/cutoff/accounting validated and always shown
as **HISTORICAL / STALE**, independently of the live chart. Snapshot import does
not change the manual account or chart. `performance.json` contains full journals,
equity curves and 1×/2×/5× outputs. Missing/zero spread produces
`INSUFFICIENT_EXECUTION_DATA` and no numerical net-return claim.

## Actual provider observation

One bounded, read-only Coinbase Exchange request succeeded on 2026-11-22.
Endpoint: `https://api.exchange.coinbase.com/products/BTC-USD/candles`.
Parameters: `start=2026-11-21T02:20:00Z`, `end=2026-11-22T02:20:00Z`,
`granularity=300`. Receipt / actual first observed by this collector:
**2026-11-22T02:20:52Z**. Latest accepted completed-bar cutoff:
**2026-11-22T02:20:00Z**. These are historical reconstructions, not evidence
that our system received these bars at historical close time.

289 raw rows; 288 accepted completed bars; one outside-request row excluded;
zero missing requested intervals, conflicting duplicates or identical duplicates.
Original bytes, exact URL/parameters, attempt times, parser revision, quality
reasons and hashes are local-only in `.market-replay/coinbase-001/`.
Successful and blocked attempts are recorded without fabricating observations.
Capture uses a 10-second timeout, one page (at most 300 rows), no redirects,
one optional 429 retry, and honors Retry-After; waits over five seconds stop
without retrying early. There is no recurring historical poller.

Source identity: Coinbase Exchange spot BTC-USD trade OHLC; volume in BTC base
units. Candles supply neither bid/ask spread nor executable broker fills.
The adapter rejects/quarantines malformed, nonfinite, nonpositive-price,
unaligned, conflicting or incomplete observations and preserves the raw bytes.
Read-only files and hashes detect accidental edits; same-user chmod/file access
is not cryptographic provider authentication or sealed custody.

## Research and rights boundary

Primary sources checked 2026-11-22:

- [Coinbase candle specification](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles)
- [Coinbase Market Data Terms, updated August 7, 2026](https://www.coinbase.com/legal/market_data)
- [eToro developer FAQ](https://builders.etoro.com/faq)

Coinbase terms section 3(5) restrict AI evaluation/improvement as well as training;
section 3(2) restricts redistribution of data and derived works. Accordingly,
**Genesis wick and trend scoring on these observations are BLOCKED_PROVIDER_AI_TERMS**.
There is no flag silently elevating source rights. All existing REFERENCE_ONLY
source records and 39 quarantined Gemini claims remain unchanged. No model
training, inference or improvement was performed. Permission for personal market
viewing is not permission to benchmark/improve Genesis or to publish prices.

The real-data output contains personal capped buy/hold and always-cash arithmetic,
not an AI evaluation. Price values, derived returns, portfolio metrics and their
input/output hashes are retained in the ignored local performance/feed files and
`.market-replay/verification-private.json`, not published in this document or CI.
The actual input replay ran 20 times with one byte-identical normalized output
hash. Full four-rule and negative-case verification uses invented synthetic tests;
those tests do not establish real strategy profitability.

The deterministic candidate is a separate mechanical port of the existing wick-v2
geometry (3-bar lookback, wick/body 2, volume 5), with a predeclared 3-bar exit.
It is not the complete GRD1 advisory/agent or a validated strategy. Synthetic-only
comparisons include that candidate, SMA 10/30, capped buy/hold and cash. Signal
logic receives completed feature prefixes only; fills occur on the next contiguous
bar open, or produce explicit rejection events. Open equity includes hypothetical
liquidation costs. Journal records distinguish receipt, reconstructed decision and
execution UTC, source/bar IDs, rule/config hash, costs, holdings and cash.

The fixed chronological split is 172 development / 116 later evaluation bars for
the actual capture. No fitting/tuning occurs; evaluation starts flat and uses only
its own prefix for warmup. All comparators share dates, initial cash, allocation
and costs; buy/hold is capped at the same 10%, not fully invested. Fees/slippage/
spread at 1×, 2× and 5× are assumptions, never measured eToro execution. This
is exploratory, same-researcher historical work, not sealed independent evaluation.
Empty/insufficient cases stay explicit; no invented win rate or Sharpe is reported.

## Validation observed locally

Python 3.12.14, Node 24.22.3, installed Playwright Chromium.
Baseline: 135 Python tests, 23 Node tests, 23 Chromium checks, build and
168-file integrity verification passed; no inherited failures removed.
Final code verification:

```sh
python -m unittest discover -s genesis_knowledge/tests -v  # 155 pass
python scripts/verify-extraction.py                       # 168 unchanged
python -m genesis_knowledge.grd1 --out /tmp/grd1-pr7-regression
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/grd1-pr7-outcome-regression
cd terminal
npm test                                                 # 28 pass
npm run build                                            # pass
npm run test:browser                                     # 27 pass
```

20 new Python, five new Node and four new Chromium checks cover malformed/source
identity, conflicts, alignment/partial/gapped bars, request limits, offline and 429
behavior, receipt chronology, missing spread, 2×/5× costs, account conservation,
next-bar fills/exits, future-prefix isolation, no-trade/empty cases, 20 identical
replays, feed schema and rights gates, paper buy/close/reload/reset, corrupt
storage, absence of broker calls, 390×844 layout and 1920×1080 D-pad navigation.
Existing localhost/non-loopback/Host/Origin/forwarded-header/broker-route security
tests remain intact. Original synthetic replay hash remains
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434`;
original outcome candidate hash remains
`4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`.

The actual local generated feed also passes the browser's validation contract.
Chromium screenshots in ignored `terminal/artifacts/paper-{390,1920}.png` were
visually inspected; screenshot observations are explicitly SYNTHETIC_FIXTURE.
Live Coinbase WebSocket availability was not established by mocked browser tests.
Physical iPhone/Android TV access is unverified; **localhost only**, no LAN mode,
pairing, tunnel or public deployment. No broker service or account endpoints were
called. No paid infrastructure/API/model service was provisioned; external service
spend was zero. Assistant token metering is not measured by this repository.

## Remaining work and rollback

A real Genesis-vs-baselines market evaluation requires independently authorized
market data/rights; it is not completed by the permitted personal candle capture.
A future eToro adapter must be a separate `READ_ONLY_BROKER` quote/portfolio
contract with its own venue/product/bid/ask/receipt identity, account authorization,
server-only credential custody and no order capability. The official FAQ separates
demo and real trading; access/eligibility cannot be assumed. Secure phone/TV pairing
and read-only account/quote shadow mode require their own approved task; demo
integration precedes any separately approved real-money integration. Real eToro
orders remain manual in the user's app.

Rollback by reverting the PR7 implementation/documentation/policy commits in reverse
order on the feature branch; no schema/database migration or vendor changes exist.
The previous Canvas workflow remains independent. Export local journals before
clearing the `aion.manual.paper.v1` storage key; preserve personal ignored capture
files separately if desired. Do not merge or deploy any stacked PR as rollback.
