# FIRSTLIGHT — Adversarial source audit

**Review date:** 2026-11-23. **Evidence:** connected private GitHub PR source plus supplied Project Lattice, Cascade, Verity, market scanner, mathematical criteria and market-research documents. Findings distinguish observed code from design proposals and claimed performance.

| Source inspected | Code- or evidence-grounded disadvantage | FIRSTLIGHT design response | Residual limitation |
|---|---|---|---|
| [MARKETSCAN-01 PR #89](https://github.com/kalashgit/AION-GENESYS/pull/89), `terminal/opportunity-scanner.js` | Caller supplies `finalized:true`; 2% default detects an already advanced movement; per-timeframe/extreme event IDs can multiply alerts; upward and downward candidates may coexist | Verified source coverage, 15-second provisional observation, one compression-boundary episode with opposing-event lineage | Earliest observation may still be too late for profitable entry |
| [Sentinel PR #92](https://github.com/kalashgit/AION-GENESYS/pull/92), `terminal/sentinel-core.js` | `Map`-resident trades/episodes and 100k-trade capacity bound, trusted caller rights, no live collector or durable journal; heuristic threshold `max(0.75%, 6×median returns)` is not prospectively calibrated | Durable source journal, rights registry outside caller payload, compression-specific preregistered baseline, failure-injection replay | More engineering cost and possible false provisional alerts |
| [Lattice PR #93](https://github.com/kalashgit/AION-GENESYS/pull/93), `terminal/oracle-lattice.js` | Two supplied snapshots, moving ±20 bps book band, 35% withdrawal heuristic, 1s cross-venue skew and 2s freshness; integrity and rights are caller assertions | Do not make depth withdrawal the primary event. Optional book confirmation only after venue-specific reconstruction, causal as-of alignment, frozen-price and execution-cost surfaces, persistence and abstention | Hidden orders, quote cancellations and exchange latency remain unknowable |
| [Cascade PR #94](https://github.com/kalashgit/AION-GENESYS/pull/94), `terminal/oracle-cascade.js` | 26–512 sampled derivatives observations, OI/funding/premium thresholds and prior-only ranks. OI includes both long and short positions; no account liquidation map | Exclude derivatives from FIRSTLIGHT V1; do not confuse leverage stress with observed spot breakout | Some breakout drivers may not be visible |
| [Verity PR #95](https://github.com/kalashgit/AION-GENESYS/pull/95), `terminal/oracle-verity.js` | Pure fee hurdle with asserted `ACCOUNT_VERIFIED` quote/fee, fixed $100 research cap and default 350-bps budget; no authenticated broker feed, size/depth proof or future exit price | Independent read-only broker quote/fee provenance, price-basis-aware hurdle annotation and `COST_UNKNOWN` fallback; never claim a quote is a guaranteed fill | Break-even is not predictive edge; future exit remains unknown |
| [FEAT02 PR #86](https://github.com/kalashgit/AION-GENESYS/pull/86) | 630 synthetic trials with negative average net returns for active rules; zero-trade filter equals cash, not alpha | Do not optimize for +5% or market screenshots; keep observational and economic research scorecards separate | A useful scanner may never generate profitable trades |
| Supplied Project Lattice Ω audit | Stronger causal-as-of, multi-coordinate and resilience ideas, but largely proposed, not live benchmarked; substantial storage/adapter costs | Admit those methods only as challengers when they improve FIRSTLIGHT breakout quality at equal alert burden | Added features can worsen false discovery and operations |
| Supplied Project Verity audit | Correctly distinguishes observed price move from broker execution, but remains a measurement boundary rather than an event detector | Couple cost *disclosure* to one event type without letting cost assumptions generate false certainty | Broker availability, fee tiers and fillability still need proof |
| Supplied Oracle V3/market-research architecture | Broad multi-asset roadmap, multi-speed event lanes and Genesis investigation risk scope explosion before one hypothesis is validated | One event family, three spot instruments, single authoritative writer, no LLM hot path, staged falsification | Less coverage and slower feature expansion |

## Most consequential design errors to reject

**1. Hindsight masquerading as onset.** A +10% chart measurement is an ex-post interval, not proof a detector saw the beginning. FIRSTLIGHT stores the first actual durable decision and compares against independently labeled future event windows without retroactive alerts.

**2. Source time masquerading as evidence.** A recent receipt does not prove complete trade coverage. Track transport positions and trade/event coverage separately; heartbeat cannot certify missing trades. A bar never becomes verified just because a clock advanced.

**3. L2 disappearance masquerading as pressure.** A mid-relative window can lose depth when the mid moves even if orders do not cancel. FIRSTLIGHT's primary event is a price-range transition; optional book evidence must agree across frozen-price, mid-relative and size-specific cost views.

**4. Derivatives statistics masquerading as a liquidation map.** OI is two-sided, indicative funding is not a position census, and snapshots are asynchronous. FIRSTLIGHT will not infer liquidation probabilities.

**5. Break-even masquerading as profit.** Broker bid/ask already includes spread. Never charge spread twice. Fee basis, account tier, requested notional, timestamps and quote depth must be explicit. Future bid and realized slippage are unknown at event time.

**6. Rights and CI masquerading as readiness.** Coinbase's [Market Data Terms](https://www.coinbase.com/legal/market_data) require attention to restricted AI/ML uses; a founder statement that approval exists is not a substitute for a purpose-scoped permission record. Passing synthetic tests is not evidence of a continuously running scanner.

## Primary external references independently inspected

- [Coinbase Market Data Terms](https://www.coinbase.com/legal/market_data) — purpose-specific market-data and AI restrictions.
- [Kraken WebSocket v2 book checksum guide](https://docs.kraken.com/exchange/guides/websockets/book-checksum-v2) — CRC32 top-10 checksum and local-book maintenance; a checksum does not prove hidden liquidity.
- [Kraken L2 book API](https://docs.kraken.com/exchange/api-reference/spot-websocket-v2/book) — venue-specific snapshots and updates.
- [eToro market-data API](https://builders.etoro.com/products/market-data-realtime) — bid/ask and streaming capabilities; account-specific feasibility remains unverified.
- [eToro rate-limit documentation](https://api-portal.etoro.com/getting-started/rate-limits) — 429 handling and request budgets.
- [Cryptofeed GitHub](https://github.com/bmoscon/cryptofeed) — existing normalized exchange feed plumbing; evaluate functionality, Python/Node boundary and AGPL obligations before adoption.
- [Nowcasting bitcoin's crash risk with order imbalance](https://pmc.ncbi.nlm.nih.gov/articles/PMC10040314/) — contextual research, not validation of FIRSTLIGHT.

## Scope and evidence caveat

GitHub private PRs #89, #92–#95 were directly accessible and their actual JS modules inspected in this review. Some supplied older reports stated GitHub was inaccessible in *their* sessions; that limitation does not apply to the current connected review. No new source execution, live trading, model inference or independent provider licence verification occurred during this audit. Firecrawl source collection stopped when the connected account exhausted its credits; do not mistake an incomplete external literature review for exhaustive research.
