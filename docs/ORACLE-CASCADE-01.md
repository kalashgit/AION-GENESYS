# ORACLE CASCADE-01 — Perpetual Leverage Stress Intelligence
**23 November 2026 | Isolated draft engineering research | SOFTWARE-ONLY**

## Single focus and decision

Detect **unusual leverage crowding in crypto linear perpetual futures** using point-in-time changes in both-sided open interest (OI), *indicative* funding, and mark–index premium. CASCADE is not a second Sentinel price detector and not a second Lattice order-book analyzer.

**One question:** Is leveraged positioning pressure building unusually fast under a comparable, time-aligned derivatives contract, and how much of that conclusion is actually supported?

**What makes it a stronger proposed instrument:** Sentinel's price moves and Lattice's displayed depth do not measure this distinct derivatives state. CASCADE explicitly refuses to turn a funding spike, OI print, or estimated liquidation heatmap into a known liquidation level or a BUY/SELL prediction. Its first claim is *unusual co-occurrence*, not causation or future profitability.

## Verified repository baseline and drawbacks

- PR #89: `terminal/opportunity-scanner.js` observes closed-bar price displacement from caller-supplied candles; no continuous real market feed or trading edge.
- PR #92: Sentinel core handles synthetic trade events, gap evidence and price-event episodes; no live Coinbase feed, durable journal or proven recall/lead advantage.
- PR #93: Lattice core compares spot L2 displayed depth across venues in synthetic tests; no live multi-venue order-book proof or demonstrated profit.
- Attached Oracle audit and red-team reviews correctly warn against caller-asserted finality, source rights, synthetic green CI as live proof, future-leaking replay, opaque confidence, and unsupported profitability.
- FEAT02 reported negative paper results in the supplied audit. CASCADE must **not** tune or rewrite the protected FEAT02 research campaign.

Those systems should be preserved; this draft is branched from PR #89's `7417240de02f03d44a2a79e0829f6437a074c1c8` and changes no Sentinel/Lattice/FEAT02 files.

## External research: what actually changes the design

1. **Funding is a mechanism, not a directional position census.** He, Manela, Ross and von Wachter, *Fundamentals of Perpetual Futures* (arXiv:2212.06888), derive funding/no-arbitrage properties. Positive funding is not proof that the majority of traders are net long, nor that price will fall. https://arxiv.org/abs/2212.06888
2. **Open interest is both sides, and exchange reports are not universally reliable.** Giagkiozis and Said, *Reconciling Open Interest with Traded Volume in Perpetual Swaps* (arXiv:2310.14973), find inconsistencies in reported BTC perpetual OI at some exchanges in their sampled periods. Never treat an OI number as a verified count of liquidation-exposed accounts. https://arxiv.org/abs/2310.14973
3. **Binance's USDⓈ-M liquidation stream is not an exhaustive liquidation tape.** The official WebSocket specification says only the *latest* liquidation order for each symbol within each 1000 ms interval is pushed. Counting its prints as all liquidations is invalid. https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market
4. **Bybit's public ticker exposes mark price, index price, OI, funding and funding interval, but delta updates omit unchanged fields.** A production adapter must retain field-specific last-update times rather than treating every field as fresh at message receipt. https://bybit-exchange.github.io/docs/v5/websocket/public/ticker
5. **Bybit has a separate all-liquidation feed** with a stated 500 ms push frequency and bankruptcy-price fields. It is not the same product as Binance's sampled stream, and neither feed reveals every trader's maintenance margin, collateral or actual liquidation threshold. https://bybit-exchange.github.io/docs/v5/websocket/public/all-liquidation
6. **Provider permissions must be reviewed by purpose.** Public endpoints are not automatically permission to retain, redistribute or send data to Genesis/third-party AI. The offline fixture is synthetic and carries no live rights inference. Relevant official contracts and agreements must be checked before adapter deployment.

## What this PR actually implements

`terminal/oracle-cascade.js` is a pure Node ESM function, `analyzeCascade(input)`. It has no network import, broker adapter, persistence, model call or order path. Input is an array of **26–512** trusted-adapter snapshots for **one USDT-margined linear perpetual** with OI expressed in base-asset units. Each sample supplies:

- A unique receipt ID, received timestamp, contract version, source-quality assertion and rights-profile ID.
- Independent OI, mark, index and indicative-funding values **with each field's own observed timestamp**.
- A frozen funding interval in hours. Settled funding cannot silently replace indicative funding.
- An explicit source contract: provider, venue, instrument, market type, margin/quote asset, OI unit and version.

The function requires observation **and** retention permissions, but those are **trusted-adapter assertions only**, not a secure production rights registry. Unknown/denied permissions fail closed.

**Temporal gates:** monotonically received observations, unique OI observation times, no sample gap greater than 15 minutes, mark/index field age <=10 s, OI age <=120 s, funding age <=600 s, mark/index as-of mismatch <=5 s, latest receipt age <=120 s. These are conservative **prototype parameters**, not provider guarantees or empirically tuned values. Invalid/missing/stale sources abstain.

**Arithmetic:** strict decimal strings to 8 places -> BigInt fixed-point atoms; OI percentage change uses **base-asset quantity**, not mark-priced notional, avoiding artificial OI growth from a mark-price rally. Ratios are converted into bounded basis-point numbers only after fixed-point calculation.

**Causal ranking:** compare the latest one-step OI change, funding and mark/index premium with *prior-only* empirical distributions. Ties use midranks, so a flat funding history is not automatically a 100th-percentile event. Long-side/short-side **pressure** is descriptive only; it is not proof of actual net-long/net-short inventory.

A provisional `LEVERAGE_CROWDING_WATCH` requires all:
- OI change >= 50 bps and prior-only OI-growth empirical rank >= 0.95.
- Indicative funding absolute value >= 0.5 bps per **unchanged** interval and signed empirical rank >= 0.90.
- Mark/index premium absolute value >= 1 bp and signed empirical rank >= 0.80.
- Funding and premium agree in sign, with nonzero rising OI.

These thresholds are **predeclared research hypotheses**, not calibrated risk, probability, price forecasts or trade entries. Other valid inputs produce `NO_UNUSUAL_LEVERAGE_PRESSURE`. A WATCH never produces BUY, SELL, liquidation-price estimates, expected return or trading authority.

## Architecture to graduate beyond this prototype

```text
Rights-cleared exchange-native perpetual adapter
  -> independent field timestamp + OI-unit + funding-interval ledger
  -> append-only receipts / source gap & correction ledger
  -> point-in-time causal sample assembler
  -> frozen CASCADE crowding observer (this PR's core)
  -> durable attention outbox + no-duplicate alert policy
  -> Oracle TV/iPhone leverage-pressure panel
  -> rights-cleared evidence bundle -> optional Genesis investigator
```

**Critical correction:** a production adapter must prove its own exchange-native sequence and update semantics, resolve ticker deltas correctly, preserve revisions, distinguish indicative from settled funding and handle contract multipliers, inverse contracts, delistings, venue outages, clock uncertainty and rights revocation. The present caller-provided `RECONCILED_BY_ADAPTER` string is **not** that proof.

**Later optional independent validation:** use realized liquidation prints as a *separately coverage-labeled* context stream. Do not assume sampled Binance prints are exhaustive, calculate unknown account liquidation levels, or infer that rising OI is unhedged speculative leverage. Cross-venue aggregation is blocked until OI unit, contract size, collateral and quote currency have a versioned normalization contract.

## Why CASCADE may be superior, and how it may be worse

| Prior drawback | CASCADE correction | Remaining disadvantage |
| --- | --- | --- |
| Price can remain flat while leverage grows | Observe OI/funding/premium directly | Signals can be noisy, delayed or hedged |
| Funding used as a stand-alone directional signal | Require independent OI and premium concurrence | Correlation is not causation |
| OI notional rises solely because mark price rises | Compare base-unit OI, with explicit contract units | Provider OI may be wrong |
| Funding from different intervals mixed | Require identical funding interval and kind | Excludes some markets |
| Mixed stale ticker fields appear simultaneous | Check each field's observed time and source | More abstentions |
| A fixed extreme threshold becomes fake confidence | Use prior-only empirical ranks + explicit effect floors | Floors and ranks need prospective calibration |
| Liquidation heatmap marketed as exact levels | Output no inferred levels or liquidation probability | Less visually sensational |
| Synthetic CI interpreted as edge | Separate software, real-feed, statistical and economic gates | Longer path to a trading product |

**Trade-off:** this is more specialized, data-hungry and operationally demanding than a simple funding screener. It will miss some true stress events, especially when OI is flat/falling or funding and premium disagree. It cannot remove market uncertainty, venue manipulation, unobserved collateral, hidden leverage, data rights, or losses.

## Scientific acceptance and falsification

**Software gate (this PR):** Node 24 syntax + adversarial synthetic tests: rights, freshness, contract/units, field-time alignment, OI mark-price artifact, funding interval, mixed signs, future receipt, deterministic replay and no trade authority.

**Provider gate (NOT DONE):** contract approval; a verified read-only native adapter; captured receipts; gap/reconnect/correction tests; at least 72 hours observation; measured field age/coverage and storage cost; zero rights bypass.

**Usefulness gate (NOT DONE):** freeze the detector and compare on identical chronological data to (A) simple funding-only threshold, (B) OI-change-only threshold, (C) mark-index-premium-only threshold, and (D) no-alert control. Primary metric: blinded human relevance and false-attention burden at matched alert rate; secondary: lead time before *observed* liquidation bursts, calibration only for a separately validated probabilistic forecast. Use an untouched future window, venue-specific uncertainty and negative results. No retroactive time travel from corrected datasets.

**Economic gate (NOT DONE):** only a separately authorized, after-cost, broker-specific forward-paper study can evaluate trading edge. Do not change FEAT02 freeze or claim profitability based on scanner precision.

## Evidence and release boundary

Changed paths only:
- `terminal/oracle-cascade.js` — pure deterministic reference implementation.
- `terminal/tests/oracle-cascade.test.js` — adversarial synthetic tests.
- `docs/ORACLE-CASCADE-01.md` — this engineering/research record.
- `.github/workflows/oracle-cascade-software-only.yml` — exact-branch CI.

Consulted local project instructions: `AGENTS.md`, `docs/ORACLE-ENGINEERING-PLAYBOOK.md`, `.agents/skills/ml4t-lookahead-bias/SKILL.md`, `.agents/skills/ml4t-registry-system/SKILL.md` and `.agents/skills/eval-driven-dev/SKILL.md` (not applicable to this no-LLM JavaScript slice; no setup script run).

No live feeds, exchange credentials, cloud hosting, fees, AI inference, model training, historical market trials, trading orders, merge or deployment. Keep as DRAFT pending exact-head CI and founder review. Rollback: close draft PR/delete isolated branch; no existing runtime path changed.
