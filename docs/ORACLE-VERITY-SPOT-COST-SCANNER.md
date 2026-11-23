# ORACLE VERITY — Spot Crypto Execution-Feasibility Scanner

**Date:** 2026-11-23 | **Status:** SOFTWARE-ONLY ISOLATED IMPLEMENTATION, UNMERGED
**Canonical application:** private kalashgit/AION-GENESYS
**Single objective:** tell the founder whether a spot crypto observation has a trustworthy, account-specific, measurable round-trip execution-cost barrier. Never convert an ex-post market move into a promised return.

## Strategic decision: one thing, not another generic signal engine

Existing MARKETSCAN-01 observes completed-bar movement; the broader MARKETSCAN-02 design audits important integrity gaps. Neither establishes that an observed BTC/ETH/SOL swing was available to enter at a broker's executable ask, exit at its bid, or survive both fees and slippage. VERITY is an independent **economic feasibility gate**, not another price-event, order-book, or perpetual-futures detection project. It does not import, extend, or modify Project Cascade, Project Lattice or Project Sentinel.

The superiority claim is narrow and falsifiable: **VERITY's cost accounting and fail-closed evidence contract are more defensible than treating observed price displacement as tradable profit.** It is NOT yet proven to detect more profitable trades, outperform an existing product, or work with a live broker.

## Evidence-based drawbacks in the earlier workflow

| Verified source | Disadvantage | VERITY correction |
|---|---|---|
| MARKETSCAN-01 source at PR #89 | ObservedPriceMovePct is hindsight price displacement; no quote/cost verification | Separate observation from execution basis; no historical move can be a profit signal |
| MARKETSCAN-02 V2 R02/R06 | Recently received but old source events can look current; elapsed time is not proof of bar completeness | Check provider source time and receipt ordering; require reconciled source quality |
| MARKETSCAN-02 V2 R13 | Coinbase last trade is not eToro executable bid/ask | Exact instrument, broker, currency and executable bid/ask quote basis required |
| Existing synthetic FreqAI/FEAT02 results | Software CI, synthetic P&L and paper trials are not live predictive evidence | Output always RESEARCH_ONLY_COST_MEASURED or BLOCKED, never BUY/SELL |
| Existing Genesis synthetic capital math | $1,000 account, <=$100 new long notional; large BTC move cannot be counted as equivalent account return | Reject notional >$100; use verified min/max order constraints |
| Current scanner and product docs | Live broker quote, account fees, source rights, persistence and UI have not been established | Missing quote/fee/rights -> BLOCKED; no live, 24/7 or model claims |

## Current software slice

- **terminal/oracle-verity.js** — pure deterministic, no-network cost evaluator and bounded multi-symbol ranking; 8-decimal string prices parsed into BigInt fixed-point arithmetic; integer basis-point fee and slippage inputs.
- **terminal/tests/oracle-verity.test.js** — adversarial synthetic tests: 1%/side fee geometry, quote spread, stale source timestamp despite recent receipt, stale fee profile, source rights, cross-venue/identity confusion, quote corruption, founder cap, no quote, future receipts, hindsight movement and deterministic ranking.
- **.github/workflows/oracle-verity-software-only.yml** — Node 24 test workflow; no credentials, broker calls, real market data, training or live trades.
- Branch intentionally starts at MARKETSCAN-01 draft SHA 7417240de02f03d44a2a79e0829f6437a074c1c8, not on any of the three excluded projects. No production merge or deployment.

### Cost formula

For **one unit** of a spot asset at a broker's contemporaneous quote, let:
- A = executable ask, B = executable bid
- fb/fs = buy/sell fee in basis points
- sb/ss = conservative buy/sell slippage allowance in basis points

All-in entry = A × (1 + fb/10000) × (1 + sb/10000).
Estimated immediate exit proceeds = B × (1 − fs/10000) × (1 − ss/10000).
The required **increase in future executable bid relative to the current bid** is:

**ceil_bps(10000 × (all_in_entry / immediate_exit_proceeds − 1))**

This is a break-even barrier, not a return forecast or guaranteed fill. For 1% each side, equal bid/ask, no slippage, exact break-even is about 202.0202 bps, conservatively displayed as 203 whole bps. A positive spread raises it. The eToro US page describes 1% each side, but regional, product, account and actual quote terms must be independently verified before entering an account-specific fee profile.

### Output states

- **BLOCKED:** data rights, source quality, quote, fee profile, chronology, instrument identity, notional or cost budget insufficient. Show explicit reason codes.
- **RESEARCH_ONLY_COST_MEASURED:** the friction hurdle can be calculated under the supplied, adapter-asserted account evidence. It does not mean a prospective edge exists, paper eligibility is established, or a trade should occur.

The batch display ranks first by whether friction can be measured, then by lower all-in friction. It does not rank by observed % gain, predict direction, claim an opportunity to buy, or open an order.

## Ambitious future live implementation, separately gated

1. **Authorized read-only broker quote adapter:** account-specific bid/ask, tradability, minimum notional, fee schedule, fee effective time, provenance and currency; store no credentials in TV, phone, model prompts or GitHub. A Coinbase trade-only feed cannot substitute for this. If eToro account access is unavailable, keep broker-verified status blocked.
2. **Independent observation feed:** Coinbase Exchange read-only channel for BTC-USD, ETH-USD, SOL-USD where products and purpose-specific rights are verified; source/receive timestamps, sequence gaps, reconnect and reconciliation ledger. Coinbase's own WebSocket documentation warns of dropped/out-of-order messages. Never promote a missing or unreconciled bar by time elapsed alone.
3. **Durable cost snapshots:** SQLite append-only observation/quote/fee version log and quote freshness ledger, replayable as of actual receipt time. Keep cost-policy versions, failed gates and stale incidents. A browser or GitHub Actions job is not an always-on service.
4. **Oracle read-only UX:** phone/TV cards show observed move (hindsight), actual broker bid/ask basis, round-trip break-even bps, freshness, blocked reasons, cost-source proof and broker/account availability. No order button.
5. **Independent prospective validation (new authorization required):** preregister alert timestamps, subsequent broker quote/fill simulation, realistic fees, misses and losing examples; evaluate untouched chronological periods and forward paper data. No reuse of frozen FEAT02 strategy experiment results as proof of a new scanner.

## Release gates

- **G0 SOFTWARE_ONLY:** code review, exact SHA, adversarial Node tests pass. This branch can reach only G0.
- **G1 SOURCE_CONNECTED:** real source receipts with independent source rights review and retained event-time/receipt-time evidence.
- **G2 BROKER_VERIFIED:** actual account-specific read-only bid/ask and fee schedule, product availability, quote age and min order verified.
- **G3 REPLAY_VERIFIED:** historical receipt-order replay, stale/outage injection, reproducible costs, no hindsight.
- **G4 UI_VERIFIED:** real phone/TV screens, authenticated read-only API, reconnect and offline states.
- **G5 FORWARD_RESEARCH:** separately authorized, preregistered, independently checked forward-paper evidence; never imply profitability from G0–G4.

Acceptance targets are proposed, not measured: 100% missing broker quotes fail closed, 100% stale source timestamps rejected, zero real-order routes, deterministic cost outputs on fixed fixtures, no quote/venue substitution, no synthetic performance claims. Do not claim a low-latency live scanner until measured on a persistent host.

## Official external references

- Coinbase Exchange WebSocket overview: https://docs.cdp.coinbase.com/exchange/websocket-feed/overview
- Coinbase Advanced Trade public channel semantics: https://docs.cdp.coinbase.com/coinbase-app/advanced-trade-apis/websocket/websocket-endpoints
- eToro US fee disclosure: https://www.etoro.com/en-us/trading/fees/

## Prior connected project evidence

- MARKETSCAN-01 draft PR #89: https://github.com/kalashgit/AION-GENESYS/pull/89
- MARKETSCAN-02 hardening draft PR #91: https://github.com/kalashgit/AION-GENESYS/pull/91
- MARKETSCAN-02 engineering issue #90: https://github.com/kalashgit/AION-GENESYS/issues/90
- Genesis FEAT02 draft PR #86: https://github.com/kalashgit/AION-GENESYS/pull/86
- Project Oracle Drive opportunity scanner: https://docs.google.com/document/d/1habbEgAf9Ty36Ve1dAFA5j-VYhMY2pu8LHYgdfxYZjM/edit

**No market data has been ingested by this VERITY branch. No live feed, actual broker access, strategy optimization, historical performance, forward-paper profitability, deployment, merge, or model training has been performed.**
