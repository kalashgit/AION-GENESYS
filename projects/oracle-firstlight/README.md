# PROJECT ORACLE FIRSTLIGHT — FL-001

**Status:** NEW INDEPENDENT PROJECT · DESIGN / OFFLINE CONTRACT ONLY · 23 November 2026  
**Repository:** private `kalashgit/AION-GENESYS`, isolated branch `project/oracle-firstlight-20261123`  
**Scope:** BTC-USD, ETH-USD and SOL-USD spot markets initially. **No trading, orders, live feed, model calls or claims of alpha.**

## Exactly one job

Detect the **first causally observable transition from a compressed spot-crypto trading range into sustained directional expansion**. Report when that transition was first observable, the evidence quality, whether it survived confirmation, and the account-specific execution-cost hurdle *if actually known*.

This is **breakout-onset observation**, not a signal to buy or sell, a liquidation predictor, a generic opportunity ranking engine, an order-book wall detector or a claim that the subsequent move will be profitable.

## Why a new project

Prior Oracle prototypes solve separate partial questions:

- [MARKETSCAN-01 #89](https://github.com/kalashgit/AION-GENESYS/pull/89): observes price displacement after completed candles; fixed 2% default and per-timeframe alerts.
- [Sentinel #92](https://github.com/kalashgit/AION-GENESYS/pull/92): source-aware 15-second trade observations and episode lineage, but no durable live feed or validated prospective event utility.
- [Lattice #93](https://github.com/kalashgit/AION-GENESYS/pull/93): two-snapshot L2 displayed-depth contrasts, not breakout detection; moving bands and fixed thresholds can misclassify book translation.
- [Cascade #94](https://github.com/kalashgit/AION-GENESYS/pull/94): derivatives open-interest/funding pressure, not evidence of spot breakout or account liquidation.
- [Verity #95](https://github.com/kalashgit/AION-GENESYS/pull/95): fee/quote break-even math, but no breakout detection and no authenticated live broker evidence.

FIRSTLIGHT is a separate research question with its own frozen protocol. None of these draft branches is merged or copied into this project.

## Non-negotiable boundaries

1. **Truth before speed:** provisional observations are never called confirmed. Source gaps, stale receipts, unverified coverage and corrections remain visible.
2. **Point-in-time only:** future bars and later corrections never backdate a live detection. Persist immutable inception time and revisions.
3. **No invented economics:** current broker ask/bid and account fees may support a *break-even hurdle*, never a forecast or fill guarantee. Unknown account cost means `COST_UNKNOWN`.
4. **No AI rights assumptions:** deterministic observation, retention, display, AI inference and training are separately permissioned. Coinbase founder attestation is recorded but does not independently establish every permitted purpose.
5. **No order authority:** never request or store write-capable broker credentials. Preserve the FEAT02 research freeze; no new strategy optimization or protected-holdout access.
6. **One event family:** do not add futures liquidations, arbitrage, generalized price-event dashboards, social sentiment or autonomous trading to the scanner.

## Project documents

- [ADVERSARIAL_AUDIT.md](ADVERSARIAL_AUDIT.md) — direct GitHub-source findings and rejected assumptions.
- [SYSTEM_SPEC.md](SYSTEM_SPEC.md) — event definition, rights, data, states, APIs and architecture.
- [VALIDATION_PLAN.md](VALIDATION_PLAN.md) — baselines, adversarial fixtures and promotion gates.

## Current proof level

**STARTED:** isolated branch and written research/engineering charter.  
**NOT DONE:** implemented detector, synthetic tests, CI execution, live feed, broker quote, iPhone/TV integration, forward-market study or profitable trading evidence.

A new project is not a new proven system. Progress is gated by independently inspectable receipts and exact-head evidence.
