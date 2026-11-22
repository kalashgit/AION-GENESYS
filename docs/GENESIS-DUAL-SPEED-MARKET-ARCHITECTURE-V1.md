# ORACLE × GENESIS — DUAL-SPEED MARKET INTELLIGENCE CONTRACT V1
**Research implementation and engineering specification — 23 November 2026**

Primary recovered design source: [AION GENESIS REASONING REFERENCE](https://app.notion.com/p/420f639e237380c980e2ed20ff1bb9e7). Its sections **Dual-Speed Cognitive Architecture (System 1 vs. System 2)**, **Latency & State Management**, **Specialized Model Compression**, and **Hardware & Infrastructure Optimization** explicitly propose a fast lightweight terminal reflex coordinated with a slower mathematical reasoning strategist. Related broader Genesis context: [Expand AI Ambition](https://app.notion.com/p/415f639e23738102b8f1db4707fb8cfc), including ASIL fast/deep escalation under ambiguity and authority checks.

This is a proposed **precise operationalization**, not a statement that the original Notion document already specified these exact budgets, data interfaces, execution permissions or future model capabilities. Code on this branch is a **research router**. It has zero order authority, no neural inference and no real venue market data.

## Source findings: seven new founder screenshots

The founder's images span *different chart timeframe resolutions*; the measurement duration is not the same as system decision latency:

| Screenshot | Measured price range | Elapsed bars | Inferred chart bar | Type of setup |
| --- | ---: | --- | --- | --- |
| IMG_6366 | +1.79% | 8 bars, 8 hours | 1 hour | local range-high rejection after upward movement |
| IMG_6369 | +0.82% | 182 bars, 3h02 | 1 minute | protracted lower range, recovery to range high |
| IMG_6368 | +0.25% | 10 bars, 10m | 1 minute | fast compression and rising minor highs, then rejection |
| IMG_6367 | +0.61% | 6 bars, 6m | 1 minute | shallow consolidation, initial upside impulse |
| IMG_6370 | +1.09% | 154 bars, 2h34 | 1 minute | long consolidation with upside and fast reversal |
| IMG_6371 | +4.93% | 80 bars, 6h40 | 5 minutes | deep reversal with strong upswing; post-peak rejection |
| IMG_6372 | +3.66% | 54 bars, 4h30 | 5 minutes | overlapping narrower capture of same rebound episode |

These are user-supplied **ex-post chart rulers**, not predictions, synthetic or licensed OHLC streams, matched fills or proof of safe executable tops. Several charts concern **overlapping** movements, so counting them as seven independent trades would double count opportunities. The peak is only known after a subsequent reversal; a claimed "sell before the highest rise" must be defined as a signal that was observable *at the relevant bar* (e.g. first completed rejection, failed retest or trailing stop), not a hand-drawn hindsight sale. For 6-minute rise, detecting at minute 5 leaves only one minute of the displayed move; t+1 open may erase the edge. Separate **time of detection**, **latency to tradeable price**, and **realized capture fraction**.

No claim that image green/blue banners show executed performance. Current displayed live quote in each image was recorded at screenshot time, not verified live at experiment start. Do not mix the screen's broker quote with a different venue's OHLC fill.

## eToro versus low-cost synthetic model: economic barrier

Official eToro crypto fee pages (retrieved 2026-11-23): [general fees](https://www.etoro.com/trading/fees/) and [crypto pricing](https://www.etoro.com/trading/fees/?category=crypto-currencies). Standard real crypto charges **1% on buy and 1% on sell**, before **variable market spread**. Certain account tiers may differ. Crypto CFD also shows 1% per trade and may involve financing/overnight costs. Never assume individual user tier or instrument. A 1% round trip assumption understates standard price movement break-even; under equal 1% **side** commissions and ignoring extra market spread, break-even gross *price movement* is at least [(1.01)/(0.99)]-1 ≈ **2.0202%** if budget includes entry fee (cost representation must be reconciled to eToro statements). Spread/impact further increase the hurdle.

The existing independent synthetic replay **different** cost contract is 10bps commission per side, 5bps slippage per side, and 10bps full spread; all in ≈40.08012 bps gross move break-even. Do not apply this optimistic synthetic fee profile to eToro.

For each full $100 hypothetical LONG trade, use
  q = B/[P_entry*(1+a_buy)*(1+f_buy)]
  exit = q*P_exit*(1-a_sell)*(1-f_sell)
  net_position_pct = 100*(exit/B −1)
  net_portfolio_pct = (B/1000)*net_position_pct
where a_buy/sell is modeled slippage + HALF market spread and f are side-specific actual commission; only count one cost for each physical economic component. For eToro fee-only calculation in new module spread/slippage are explicitly UNKNOWN, so even a positive fee-only bound can **never** authorize a fast candidate.

Examples: +0.25%, +0.61%, +0.82%, +1.09%, +1.79% are all **BELOW** the standard eToro fee-only 2.0202% break-even. Even perfect low-to-high capture would lose money on a $100 position under that fee profile; screenshot +3.66% and +4.93% exceed fee-only break-even but still depend on spread and fill delay. In the original synthetic cheaper cost model, some smaller moves have a modest theoretical net opportunity. **Different venue = different strategy opportunity set**. Small portfolio is not the sole reason; percent friction matters equally for large and small positions, but fixed minimum commissions and order-size minimums make small accounts worse.

## Desired production pipeline: highest practical intelligence, not fictitious GHz speed

    AUTHORIZED_CANDLE/TICK FEED
      → [VALIDATOR] venue, quote, quality, as-of, gap, clock and rights
      → [FEATURE ENGINE] 1m/5m/1h cached rolling OHLC, VWAP/volume, range,
        prior highs/lows, true range, impulse, consolidation, trend,
        pattern invalidation, execution spread/impact observations
      → [SYSTEM 1 / FAST] deterministic rules or tiny calibrated local model
            observed plan version + cheap features + current cost profile
            → ABSTAIN | CANDIDATE | ESCALATE
      → [INDEPENDENT RISK + EXECUTION COST GOVERNOR] ALWAYS veto-capable
            enforce 100 max initial notional, one position, no leverage,
            timestamp, market/venue rights, economic positive-edge bound,
            drawdown/exit budget, stale quote, broker availability
      → [RESEARCH LEDGER + SHADOW EXECUTOR] paper-only; next-eligible-open
            and modelled delay/partial fills; record missed opportunity
      → [OUTCOME/TRUTH ENGINE] real price observable after decision,
            net trades, missed gains, PF, E, drawdown, costs, uncertainty
      → [SYSTEM 2 / SLOW] conditional investigation (async, separate)
            causal diagnosis, probability calibration, regime classification,
            memory retrieval, counterfactual testing, propose a new plan
            → reviewed + signed plan with version/expiry/lineage
            → atomic safe-plan swap, never grant immediate live authority.

The fast path **does not** call Qwen or a large language model synchronously; it uses precomputed/developer-approved parameters. The slow path may be a more capable model and Monte Carlo/counterfactual scorer, but its candidate output is **proposal only** until independent approval. If a fast plan expires, execution **ABSTAINS**; do not wait indefinitely for slow reasoning while a market event has passed.

### Explicit latency budgets — proposal, NOT measured achievement

| Stage | Candidate engineering service-level target | Measurement |
| --- | --- | --- |
| Fast pure feature + policy computation | p99 <=10ms per event in target deployed environment (CPU warm, data in memory) | monotonic timing, fixed 10,000-event replay after warmup, CPU pin and source SHA |
| Observation → local decision receipt | p99 <=100ms excluding exchange/broker network but including queue/serialization | full authenticated input frame → policy result |
| Terminal view update | p99 <=250ms local feed receipt to screen draw (separate device/browser test) | device and network trace, backlog/drop count |
| Deep plan investigation | p95 <=5 seconds initial advisory; full investigations may be longer and scheduled | CPU/model tokens, deadline/cancel correctness |
| Source market-data → broker order ACK | DO NOT CLAIM. Needs real venue API, jitter, exchange, account tier and permission; tracked separately | network + broker receipts (paper until approved) |

The original Notion also mentions nanosecond/microsecond FPGA/co-location kernel bypass: this describes a **future HFT hardware objective**, not realistic current iPhone/browser/eToro execution. For 1-minute candles, validated low-single-digit millisecond inference is useful but cannot magically overcome eToro's spread, broker order routing or fee economics. Required measurements are p50/p95/p99, queue age, missed opportunities, inference token costs, feature compute cost and stale event cancellation; no fake microsecond claims.

## Research code currently delivered

- research_math/dual_speed_router.py: read-only pure fast/slow/abstain state machine using explicit past-as-of source/time plan TTL, float-free decimal account arithmetic, model-confidence and novelty DEVELOPMENT thresholds, independent nominal capital cap, signed upside only, source rights and venue fee profile. Positive fee-only bound with unknown spread returns SLOW_RESEARCH; negative bound returns ABSTAIN. Fast approval means **research candidate**, never live BUY.
- tests/research_math/test_dual_speed_router.py: high-frequency screenshot fee gates, cost break-even, one-minute/5-minute/hourly scales, expired plans, future/stale clocks, unauthorized shorts, market OOD, low confidence, position size and no order authority.
- research_math/market_geometry.py (PR79) remains **1h only** for prior 24h compression and 8h higher-lows; the new read-only router supports 1m/5m/1h but does NOT yet compute 1m geometry features. Next FEAT01 adds 1m and 5m rolling feature adapters using source-verified ticks/candles, with data alignment and no future bar access.

Proposed prototype gate for FAST:
  START
    if missing valid plan/market rights/complete as-of data/position cap → ABSTAIN.
    if forecasted expected gross move minus exact execution costs <=20bps net position margin → ABSTAIN.
    if spread/slippage unpriced → ESCALATE (still no order).
    if regime changed/novelty>0.20/confidence<0.80 → ESCALATE.
    else → FAST_RESEARCH_CANDIDATE.
These numbers are **frozen illustrative development hyperparameters**, not a statistically calibrated or reviewed authorization policy.

## Codex next engineering vertical slice — FEAT01/EXEC01

**FEAT01**: implement a versioned as-of market feature contract shared across 1m, 5m and 1h observations. Ingest 1m raw from rights-approved source ONLY; aggregate into 5m/1h from exact contiguous buckets, OHLCV and provenance hashes; if first minute incomplete, do not form a 5m/1h candle. Keep rolling (1/3/5/10/30/60 bar) returns, volatility, range width, higher-highs/higher-lows, lower-highs/lows, wick/body ratios, buyer/seller volume when available (otherwise UNKNOWN), quiet-market compression, closed-bar breakout, rejection after retest, trailing-exit confirmations, and time-since-pattern evidence. Quantize thresholds only after calibration on permitted **development** data; do not hardcode 6-min screenshot's ex-post peak as an exit rule.

**EXEC01**: connect as-of features to the v1 dual-speed router and the existing independent MATH-01 cash ledger / MTRUTH-01 truth DAG. Build **paired paper shadow signals**:
- one-minute window fast path vs deep-only path vs unmodified reference vs always cash
- same costs, data, risk, 100 cap, no leverage and registered 72h 864 five-minute-bar **scoring horizon**. Multiple 1m decision opportunities within a 5m scored interval are permitted as separate proposed configurations only if preregistered, not retrofitted to an existing 5m action strategy. Keep 864bar evaluator and source clocks distinct.
- Record true entry at next quote/open, confirmation lag, exits (trailing stop, time stop, failed retest), missed high-to-low, difference between realized and screenshot maximum, exchange spread at every decision if permitted, cost of delayed thinking, stale plan count and true net PnL.
- Add three **fixed frozen exit policies**: hard maximum holding time, trailing-stop from *prior observed* highs, and confirmed loss of support (no hindsight high). Only one policy per registered run; examine alternatives only on new development partition.
- Any pattern signaling a short is a **classification only** under spot long/flat. Short-margin CFD would be a SEPARATE fee and risk contract; do not conflate price drops with permitted trading profit.

**LEARN01**: slow strategist proposes one variable change at a time (confidence threshold, compression tolerance, trailing distance, hold time, max expected slippage, risk sizing). Use MTRUTH-01 truth IDs to compare predicted net + actual after-cost returns, calibrate confidence, and register change receipts. Deep model only trained on APPROVED owned synthetic or explicitly ML-licensed source. Preserve paired memory-off, fixed fast, deep-only and no-trade baselines. Holdouts remain independently sealed.

**Release gates**: no live order authority or production merge in this PR. Need actual eToro position/symbol/account-specific fees and executable venue or audited adapter before claiming achievable scalping. The user has not authorized funding, levered CFDs, unattended trading, paid services or unauthorized training. All old October strategy losses and all new negative results remain in scorecard.

## Founder objective in precise terms

Build Genesis to **notice** a repeatable as-of pattern quickly, **predict** whether the remaining executable price movement exceeds fee+spread+latency drag and risk bound, **abstain** when it does not, and **learn** from independently evaluated mistakes. Faster than a human may improve reaction time but it does not create a positive expected return where fees and price uncertainty dominate.
