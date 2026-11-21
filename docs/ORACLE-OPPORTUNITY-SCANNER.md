# Project Oracle — Opportunity Scanner and Human-Controlled Strategy Cockpit

## Product promise and reality
Opportunity scanner = a **time-sensitive, source-labeled research prioritizer**, not a device that can know the future's highest return. Even the best historical risk-adjusted strategy can lose out of sample. Ranking by the largest recent % gain alone is exactly the failure mode that makes manipulated microcaps appear attractive.

## Intended user experience
Television terminal + iPhone controller, dark/cyan, watchlists, live-reference badges.
For each proposed market candidate, show:
1. Symbol, product, trading venue, verified currency and broker availability status.
2. **Source and last observed time**, market-data coverage (exchange-specific, delayed, absent, unreliable).
3. Current regime and evidence summary; best hypothesis and alternative explanation.
4. Explicit rule-based trigger, invalidation and no-trade conditions.
5. Source-backed corporate event/news context with publication and Oracle-first-seen timestamps.
6. Fee/spread/slippage assumptions, estimated fillability, minimums, downside and maximum reasonable paper position.
7. Independent strategy evaluation: dataset interval, strategy version, unseen net expectancy, uncertainty, attempt count, drawdown and paper observations.
8. Status: RESEARCH / WATCH / ELIGIBLE_FOR_PAPER / NO_TRADE. No BUY or SELL recommendation unsupported by independent evidence.
9. Provenance graph (click through from a claim to sources, experiment, counterevidence, and mistakes).
10. Human decision journal and reflection prompts. No live-order automation in MVP.

## Market discovery lanes
**Lane A — liquid crypto:** Coinbase reference trades + explicitly labeled market/fee differences from user's brokerage. Start one instrument, then six. Subminute source gaps are displayed, not filled.
**Lane B — US exchange-listed equities:** public SEC EDGAR filings and licensed price feed. Alpaca basic/free IEX is just one venue, *not a consolidated US market tape*. Don't promise 24/7 or universal subsecond stock coverage at zero budget.
**Lane C — penny/microcap/OTC discovery:** SEC EDGAR and FINRA data, plus exchange/OTC disclosure and independently validated quote source. Many OTC instruments or Level II data are unavailable without licensed feeds. A very high percentage price rise, abnormal volume or social-media excitement is a **fraud/illiquidity review signal**, not a buy signal.
**Lane D — forex/commodities:** venue-specific quotes/calendars; CFTC weekly COT is positioning context with publication lag, *not a real-time trading signal*.
**Lane E — corporate events and delayed portfolios:** 8-K, 10-Q, insider disclosures, Form 13F institutional holdings with quarter-as-of and filed-at timestamps. Form 13F must **never** be interpreted as precise recent scalping or day-trading positions.

## Scanner stages
Raw feed → source-validation/reconciliation → price/volume/corporate-event features → deterministic watch-candidates → liquidity/market-risk exclusion → strategy feasibility → fee model → independent-evaluation eligibility → asynchronous Genesis counterargument/explanation → TV panel. The model is never in the time-critical ingest or risk hot path.

## Initial deterministic filter fields
\`symbol, instrument_type, source_id, venue, last_trade_time, ingest_time, exchange_status, quote_basis, price, price_change_pct, observed_volume, volume_coverage, bid, ask, spread_bps, median_trade_size, news_flag, filing_date, first_observed_at, volatility, halt_state, short_sale_context, broker_tradable, minimum_order, fees_model, status, excluded_reasons\`.
Unknown required fields produce NO_TRADE or RESEARCH_ONLY, not made-up zeros.

## Microcap special risk gate
Treat all penny/OTC opportunities as research-only unless current broker product/tradability, reliable bid/ask, public filings, up-to-date float/shares, reverse-split and dilution history, liquidity, halts, promotional activity and ownership structure are verified. Exclusion rules consider extreme spreads, persistent gaps, suspicious promotional surges, stale filings, and trading halts. Market data sources must be licensed for intended use. Never rely solely on a social post or a broker's last-traded price.

SEC and FINRA emphasize microcap manipulation and pump-and-dump risk:
https://www.investor.gov/microcap-fraud
https://syndication.finra.org/content/avoiding-pump-and-dump-scams

## Performance goals (proposed, not measured)
- Scanner screen should acknowledge input locally p95 <= 150ms on target device.
- Once a verified event enters the collector, target candidate state update p95 <= 2s on supported venues under measured load. This does not claim end-to-end consolidated market latency.
- 100% visible candidates include provider/basis/freshness and data status.
- 0 fabricated missing price series, 0 future news leakage, 0 broker writes.
- Rank candidates first by *eligibility and evidence completeness*, only then by explicitly labeled risk-adjusted research metrics; do not equate historical gains with future returns.
- For missing quote, spread, broker approval or costs, 100% fail closed in paper trade gating.
- Compare baseline scanner coverage over time, stale rate, duplicate alerts, high-risk rejected candidates, false discovery rate and time-to-human-review.
- Any claims of "fastest", "highest return" or commercial parity require measured cross-provider comparisons and fee-aware, unseen/forward data.

## Resource-aware implementation
The first release can scan a small watchlist while the terminal/collector is running, plus bounded scheduled research. There is no free guarantee of continuously collecting every penny stock in realtime. Broker-authorized read-only feeds may require provider eligibility and fees. CI is not a continuous streaming engine. Scale only after data licensing, stable collector hosting, and capped budget are demonstrable.

## Future paper automation
Selected deterministic GRID/DCA or strategy paper bots may operate locally with a closed-loop scheduler, immutable paper ledger, realistic fees, explicit kill switch, testing and replay. Actual automated orders would require separate authorization, broker permission, regulatory checks, and independent operational safety audits. Model-generated signals alone never trigger an order.

## Codex implementation brief
After O1–O3: build S1 one-source BTC scanner with timestamped candidate states, S2 iPhone/TV cards and evidence links, S3 company filings and delayed 13F context with as-of gate, S4 US listed equities partial-coverage IEX watchlist, S5 microcap risk-only discovery mode. Demonstrate each lane under provider licensing and hardware restrictions before describing it as "live".
