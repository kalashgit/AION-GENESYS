# CODEX PR #9 — REAL BINANCE VISION BTC/USDT PERSONAL BACKTEST

**Implement working Python, tests and terminal integration now; do not stop at another rights-gate proposal.** Target 15–30 minutes; prioritize an actual licensed historical dataset and replay. This task is committed in GitHub already, so no new chat attachment or pasted prompt is needed.

## Verified base / exact branch

- Repository: `kalashgit/AION-GENESYS`.
- **Continue on existing branch** `feature/pr9-binance-vision-personal-backtest`, created from PR #8 HEAD `bca0077cfdfec0fcfe385e0c30de251b6307f749`. Verify head and clean working tree first.
- Open **draft stacked PR targeting `feature/pr8-authorized-btc-strategy-eval`**. Never merge or deploy.
- Read `AGENTS.md`, `docs/PR8-AUTHORIZED-MARKET-RESEARCH.md`, `genesis_knowledge/market_replay/{authorized,observations,portfolio}.py`, `genesis_knowledge/market_replay/{rights-reviewed.json,rights-profile-template.json}`, `terminal/{authorized-feed,paper-panel}.js`, and their tests. Preserve 176 inherited Python tests, 31 Node tests, 29 Chromium checks, 168 vendor hashes and the 39 quarantined research claims.

## CRITICAL NEW FINDING: official source terms for research, not live trading

**Binance Vision Dataset Terms v1.0 (August 26, 2026):**
https://github.com/binance/binance-public-data/blob/master/TERMS_AND_CONDITIONS.md

- §2: free historical datasets from `data.binance.vision`.
- §3: CC BY-NC-SA 4.0, subject to the Vision Dataset Terms and Binance Terms of Use.
- **§4.1 expressly permits algorithmic historical backtesting for purely personal non-production research and non-commercial open-source data-science evaluations.**
- **§4.2 prohibits dataset use for live proprietary trading execution, automated commercial orders or compensated signal distribution.** No live signals or orders derived from this dataset. Commercial uses require a written license.
- §2.4 covers derived works; §5.2 cautions about third-party data; §7 governs access limits.
- Official repository issue #502, reply on November 5, 2026 by contributor `alplabin`, explicitly says: "If the usage is purely private by an individual trader, then this would fall within the category of 'purely personal non-production research'." Review full context: https://github.com/binance/binance-public-data/issues/502 .
- These sources support a **limited personal historical backtest** of deterministic Genesis strategy research. They do **not** imply permission for model training, commercial redistribution, ongoing real-time data service, or use of the dataset in live eToro trading. This is not legal sign-off for a production system.
- **Owner acceptance NOW CONFIRMED (November 22, 2026):** The user explicitly stated in this conversation: **"Okay, I've reviewed and accepted the terms"** in direct response to the Binance Vision Dataset Terms v1.0 link. This authorizes a bounded download and **personal, non-production historical research/backtesting** under those terms; it does not authorize commercial use, live order execution, broader ML training or third-party redistribution. Implement an explicit `--accept-vision-terms` CLI flag and save a local-only versioned receipt recording the owner-supplied acceptance, terms URL/version, download UTC and source hashes. **Codex may use the flag to perform ONE bounded official Binance Vision archive retrieval for this PR**, with no API keys, charges or repeated polling. If the provider is unreachable, report a real blocked fetch, not synthetic market results. Do not ask the user to reconfirm the same acceptance.
- Keep Coinbase's AI evaluation denial **unchanged** and keep Binance Vision rights scoped to **historical personal non-production research only**. Do not grant broad general ML-training or broker rights. Keep licensing attribution in the private report and any permitted derived outputs.

**Open-source integration scout:** Read `docs/GITHUB-LIVE-STACK-SCOUT.md` for the official eToro API and evaluated GitHub libraries. Do not install a large trading engine or enable broker writes in this PR. Keep the first live terminal work on an isolated subsequent feature branch.

## Explicit owner's priority: private research NOW, live eToro execution NEXT

The owner has clarified the objective: use historical data for private, personal research **and eventually trade real money personally in eToro with Genesis alongside the TV/phone terminal**. Treat this as the product goal, not as permission to execute orders in this PR.

**Separate source rights and runtime routes:** Binance Vision historical archives are for personal **non-production** backtesting only. Do **not** power production trading signals/orders, historical-to-live execution models, or an eToro real-time inference stream with Binance Vision dataset content or dataset-derived outputs unless separately licensed for that use. Avoid suggesting that independently obtaining live quotes automatically clears any restriction on strategies derived from this dataset. The live workflow needs its own suitable market-data authorization and provenance, independently evaluated/approved production research and eToro account-level permissions.

The current **eToro Builders API** documents market rates and distinct demo/real trading products:
- https://builders.etoro.com/faq
- https://builders.etoro.com/products/market-data-realtime
- https://builders.etoro.com/products/trading
- https://api-portal.etoro.com/getting-started/authentication

**Prioritize the next PR** as a personal eToro-backed terminal: secure **read-only** eToro quote/portfolio shadow with broker/exchange price distinction, **demo order rehearsal** through official demo endpoints, then a separate, explicitly authorized **real-money manual-confirm** execution mode after reliability and account/risk/eligibility checks. Keys stay server-side and must never enter Git, logs, model prompts or the browser; keep a fail-closed stop mechanism and audited intent/ack/fill reconciliation. The AI never silently grants itself order authority.

For **this PR #9**, deliver the real historical Binance Vision test path (with explicit terms opt-in) rather than building an automated eToro order integration. Do not block research on speculative future production licensing; clearly label which findings are research-only and keep the live-trading roadmap visible on screen/docs. If the owner wishes to use real eToro manually today, that remains a separate user action in the eToro app on broker-side quotes, never an automatically derived Binance Vision order.

## P1 — download and verify ACTUAL historical BTCUSDT SPOT klines

Official archive documentation:
https://github.com/binance/binance-public-data/blob/master/README.md

The Binance repository documents versioned daily/monthly ZIPs and accompanying `.CHECKSUM` files. A practical test is the **October 2026 BTCUSDT spot 5-minute monthly archive**, using the official documented URL pattern (verify actual existence before asserting):
`https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/5m/BTCUSDT-5m-2026-10.zip`
with matching `.zip.CHECKSUM` next to it. This is Binance **spot BTC/USDT**, NOT BTC/USD, Coinbase or eToro. Download **only** from the official host and only after explicit opt-in.

- Use bounded HTTPS requests, no third-party mirrors, redirects restricted, timeout and size limits, no ongoing polling, no credentials. Validate Binance's **official SHA-256 checksum** against the actual ZIP (separate from local hashes), and reject unsafe archives, suspicious member names and inflated decompressed sizes. Preserve raw ZIP, published checksum, retrieval request/receipt times and parsed quality report inside ignored/private `.market-replay/`, never Git/CI.
- Parse official **12-column spot kline CSV**, mapping open time, OHLC, base volume and close time exactly. The official README says **SPOT timestamps from January 1, 2025 onward are in microseconds**; do NOT assume milliseconds. Validate interval alignment, positive finite prices, OHLC, nonnegative volume, duplicate/revision conflicts, missing/gapped bars, and complete-bar cutoff. Do not fill gaps or fabricate source observation timestamps.
- Record original market source/venue `BINANCE_VISION / BINANCE_SPOT`, product `BTCUSDT`, base `BTC`, quote `USDT`, product type `SPOT`, basis `TRADE_LAST`, interval `5m`, historical reconstruction/received UTC, URL/checksum/hash, terms version and exact rights scope. Keep USDT cash separate from USD; do not silently substitute eToro execution prices.
- Do not weaken existing GRD1 synthetic-only schemas or admit original Gemini claims. A separately versioned provenance/rights profile under an explicit *user-opted-in* restricted scope is acceptable. The file itself cannot self-grant privileges.

## P2 — evaluate the strategies on the real frozen historical window

**Only after the license opt-in and verified actual dataset:**

- Run the existing deterministic `genesis_wick` candidate (frozen version), transparent `sma_10_30` comparator, capped buy-and-hold and always-cash on the **same chronological BTCUSDT spot series**.
- Lock source/strategy/cost/risk/split before viewing results; preserve genuine out-of-sample chronology, e.g. 60% development / 40% later evaluation; never retune against later evaluation.
- Candidate sees completed prefixes only; next contiguous-bar-open hypothetical fills; no lookahead, gap fills or broker orders. Unleveraged one long/flat paper position, 1000 USDT PAPER initial balance, 10% starting-capital entry cap, explicit *assumed* spread/slippage/fees and 1x/2x/5x stress. Real candle OHLC provides no measured bid/ask or executable eToro quotes.
- Emit actual real-research metrics: sample/window dates, missing bar count, number of trades, net **hypothetical** return after costs, drawdown, cash, exposure, time in market, turnover, and baseline-relative difference. If strategy has no signals, return zero and explain. This is one historical month, not proof of profitable market edge, or a sealed independent evaluation.
- Replay frozen downloaded data 20x and verify output hashes; separate research outcome labels from decisions. Mark permission `PERSONAL_NONPRODUCTION_BACKTEST_ONLY`, not unrestricted `VERIFIED_INTERNAL_RESEARCH`.

## P3 — terminal and user practicality

Reuse existing `GenesisPaperFeed/2` loader and chart; support source-specific historical feed and show on screen:

`BINANCE BTC/USDT SPOT — HISTORICAL PERSONAL BACKTEST — NOT LIVE — NOT ETORO QUOTE`

Include equity/drawdown and Genesis vs SMA vs buy-hold vs cash, rights status, source and period; never update a user's live Coinbase chart or manual browser paper account from an imported snapshot. Keep all local/localhost security restrictions. No public deployment, LAN server, pairing, broker credentials or actual trades in this PR.

## P4 — regression, verification, handoff

Add >=12 focused tests: refusal without terms opt-in; official checksum mismatch; bad ZIP/traversal/bomb; 12-column format; **microsecond** timestamps 2025+; UTC alignment, incomplete bars, OHLC finite checks, conflict/duplicate handling, gap handling; BTC/USDT vs BTC/USD identity; USDT paper ledger; next-bar chronology; 1x/2x/5x costs; unchanged Coinbase rights denial; no live usage or AI training; 20x deterministic replay; terminal source label/read-only feed; no provider bytes in Git/CI.

Run:
```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr9-grd1-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr9-replay-new
cd terminal && npm test && npm run build && npm run test:browser
```

- Document precise commands, opted-in status, original source/license URL and SHA-256 evidence, actual bars/period, any actual performance metrics, limitations, tests, commit and CI in `docs/PR9-BINANCE-VISION-RESEARCH.md`.
- **If no user opt-in or provider unavailable:** complete implemented code and tests, and report the exact user command required. Do not substitute synthetic results, invent permission or declare real-market scoring.
- If human has explicitly agreed to official terms in this session and supplied the opt-in flag, perform one bounded real archive retrieval and evaluate. Keep original archives/results private/local. If unavailable, say so.
- Commit implementation to **existing PR9 branch**, open draft stacked PR on PR8 branch, report exact SHA and CI status. Do not merge.

**Definition of done:** A real Binance Vision BTCUSDT spot historical file with its checksum/provenance can, once the owner explicitly accepts source terms, flow into a deterministic versioned Genesis strategy backtest, four-rule portfolio comparison and read-only historical terminal feed. It never becomes a live trading signal or automatic order executor. No further generic rights-gate architecture or synthetic-only celebration: get the first real dataset evaluation as soon as the explicit source-terms gate is satisfied.
