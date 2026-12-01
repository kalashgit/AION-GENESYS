# Cockpit sweeps — founder brief of 1 December 2026

Status: Sweep 1 BUILT on the Radar page (founder direction 1 Dec: the Radar page is the single screen; other pages unchanged) in C151–C153 (`1d391e2`, `43df664` and the C153 commit); controlled-test evidence only, not yet seen on the TV. Not done in sweep 1: THIN_VOLUME regime flag, release-window fast polling. Sweep 2 BUILT for Coinbase crypto in C154 (founder confirmed the approval covers bid/ask and order-book data) and for stocks in C158 (IEX quotes, approximate quote rule, off until genesis.sh stock-flow on). Sweep 3 BUILT in C155 (probe-gated tiers: genesis.sh internals macro/sectors; not yet enabled on the TV); official 10-year yield and crypto dominance not built. Sweep 4 WIRED in C156 ahead of the keys (IMPLEMENTED_UNVERIFIED until `genesis.sh etoro-key`; closed-trade reconciliation not built). Sweep 5 BUILT in C157 as Siri voice control through the iPhone (docs/omega/VOICE-CONTROL.md); the Kepler S25 is a notification display, not a controller. Source: founder's pasted cockpit brief (DOM, tape, internals, catalyst squawk, eToro risk bar,
OLED single-screen design, microstructure overlays, context strip, co-pilot modules, big-screen ergonomics) plus
"watch and iPhone voice control is a next step". Constitution v1.1 still governs: zero new spend, no broker writes,
FEAT02 frozen, no uncalibrated confidence numbers, no advice that forces sizing or frequency. Each sweep is one build
session with its own tests, commit and TV update; every item says what it shows and what it is not.

Legend: HAVE · PARTIAL · MISSING (buildable) · BLOCKED (reason) · CHANGED (constitution conflict, alternative given).

## 1. Inventory at `3a109bb` (checked in code, not from memory)

| Brief item | Today | Sweep |
|---|---|---|
| Level 2 / DOM, NASDAQ TotalView, CME | BLOCKED: paid licensed feeds. Crypto DOM possible (Coinbase level2), not built | 2 (crypto only) |
| Time & Sales, whale filter | MISSING. Trades are stored, but Coinbase maker side and taker order id are dropped at intake (`normalizeCoinbaseTrade`) | 2 |
| SPY/QQQ sparklines | PARTIAL: SPY, QQQ live via IEX; no sparkline strip | 1 (strip), 3 (more) |
| ES/NQ futures, DXY, VIX, US10Y intraday | BLOCKED: licensed index/futures data. Labelled ETF proxies on IEX possible (UUP, VIXY, IEF/TLT) | 3 |
| Sector heatmap / relative strength | MISSING: needs sector ETFs (11 SPDRs) on IEX; Alpaca basic limit 30 symbols, 5 used | 3 |
| BTC/ETH relative strength | PARTIAL: cross-asset correlation and lead-lag exist (`crossAssetCorrelation`); no RS grid. Dominance (market cap) needs a source whose terms allow it | 1 (RS), 3 (dominance if allowed) |
| Low-latency news wire | PARTIAL: official Fed, SEC press, ECB, BEA, BLS, EDGAR, polled every 2–17 min; no Tier-1 filtered wire view. Paid wires BLOCKED | 1 |
| Audio squawk + flash | MISSING. Paid squawk BLOCKED; flash + tone + optional on-device speech of our own headlines buildable | 1 |
| Economic countdown | PARTIAL: BLS calendar and event-risk window exist; no countdown; FOMC/ECB/BEA dates not scheduled | 1 |
| eToro spread vs underlying | MISSING, needs eToro keys (broker quote code exists) | 4 |
| Position size & R:R calculator | PARTIAL: plan R:R, net hurdle, reality check; no risk-% sizing | 1 |
| Daily drawdown / tilt guard | MISSING; the trade journal (C150) provides the data | 1 |
| OLED black, strict colours | PARTIAL: dark theme is #0d0f10, colours not reserved | 1 |
| Zero tab-switching single screen | MISSING: pages/routes today | 1 |
| Liquidation heatmap | BLOCKED: no liquidation data on our sources; aggregators paid | — |
| Stop-cluster zones | PARTIAL: equal highs/lows with sweep/break (`liquidityPools`) | 1 |
| Order-flow delta / CVD, absorption | MISSING; needs maker side (crypto) or quotes (equities) | 2 |
| Spread & volatility regime badge | PARTIAL: volatility via `classifyRegime` (ATR ratio); no spread (no quotes ingested) | 1 (volatility), 2 (spread) |
| Cross-asset divergence matrix | PARTIAL: 60-min correlation, Fisher interval, lead-lag; no "normal" baseline or divergence flag | 1 |
| Session & event clock | PARTIAL: NYSE session calendar only | 1 |
| Regime classifier + confidence + invalidation | PARTIAL: six regimes, synthesis invalidations. CHANGED: no confidence number (no calibration) — measures and evidence counts instead | 1 |
| Rule-violation / tilt guard | MISSING (journal data exists) | 1 |
| Post-trade snapshot logger | PARTIAL: journal captures Genesis stance at entry only | 1 |
| Peripheral alert zones | MISSING (alert inbox and urgent budget exist) | 1 |
| Workspace presets | MISSING (chart Clean/Full only) | 1 |
| "Exact $ and leverage to tap" | CHANGED: calculator shows what your own inputs imply; it never picks size or leverage | 1 |
| Watch control, iPhone voice | MISSING; pairing has a 3-command channel for the phone browser only | 5 (later) |

Already built and reused: live chart with patterns, structure, liquidity pools, VWAP/EMA, live push, per-instrument regime,
Genesis synthesis with conditions, official-source verification, BLS calendar and event risk, execution plan, net hurdle,
hurdle reality check, trade journal, alert inbox with urgent budget, phone pairing.

## 2. Sweeps (dependency order, fewest sessions)

### Sweep 1 — One-screen cockpit and discipline. No new data, no founder action.
Everything runs on data Genesis already has; testable in DEVELOPMENT mode.
1. `#cockpit` route for the TV (1920×1080 CSS px, nothing scrolls): chart centre; left wing context strip (sparklines,
   regime/volatility badge, divergence matrix, relative strength); right wing catalyst wire and countdown; bottom bar plan,
   calculator, tilt guard; corner alert zones. Phone keeps the page layout.
2. OLED theme (`data-theme="oled"`, #000): greys for everything; bright green/red/cyan/magenta reserved for direction,
   tape and alerts, enforced by a test.
3. Workspace presets: Execution, Macro & correlations, News/Event; one key each, persisted; phone/watch command later.
4. Alert zones: fixed corners, severity from the existing urgent-attention budget (no extra noise); flashes at most 3 per
   second (WCAG 2.3.1) and honour reduced motion; optional tone after one press enables audio on the TV browser.
5. Catalyst wire: existing official feeds filtered to Tier-1 terms (Fed, rates, CPI, payrolls, GDP, earnings 8-K, halts
   when a permitted source exists), newest first, each with publication→intake latency. Release-window fast polling only
   where the source's terms and rate limits allow (checked per source).
6. Countdown and session bar: next scheduled release (BLS plus FOMC, ECB, BEA dates from official calendars, each with
   its source URL); New York, London, Tokyo, Sydney opens with DST; US half-days.
7. Position size & R:R calculator: your equity (typed until eToro is bound), your risk %, entry, invalidation → amount,
   units, exposure, implied leverage, R:R to T1, +5% net hurdle; no defaults chosen for you; gap and slippage warning
   (a stop is not a guaranteed fill).
8. Tilt guard: your own daily loss limit, max trades per day, max consecutive losses, optional "outside your best hours"
   from the journal → amber at 75%, red at the limit. A warning only; it never blocks.
9. Snapshot logger: one key saves entry/exit context into the journal (instrument, frame, last price, basis, receipt time,
   drawings revision, regime, Genesis stance and counts, event risk, top claims).
10. Regime badge: adds EVENT_VOLATILITY (release window) and THIN_LIQUIDITY (volume percentile); shows measures and the
    invalidation level, never a confidence number.
11. Divergence matrix: today's 60-minute correlation against the pair's longer baseline, flagged when the intervals
    separate; crypto vs equities only over overlapping hours.
12. Stop-cluster zones: equal highs/lows plus prior day/week and session highs/lows and round numbers, drawn as plausible
    zones and labelled "not observed orders".
Acceptance: Chromium TV 1920×1080 shows every module without scrolling, light/dark/OLED, navigation audit (named,
24 px TV / 44 px phone targets), reserved-colour test, calculator and tilt arithmetic unit tests, no new network hosts.

### Sweep 2 — Order flow from feeds we already receive. Small intake change, no money.
1. Coinbase matches: keep maker side (aggressor = opposite) and taker order id; schema-additive, older trades stay "side unknown".
2. Time & Sales tape: aggressor-coloured prints; whale filter on taker orders aggregated by taker order id, threshold = your
   notional or the 99th percentile of the last 24 h; IEX prints show size with side unknown unless quotes classify them.
3. CVD / delta per bar and session; absorption alert (one-sided delta while price holds a level for N bars), crypto first.
4. Spread: Coinbase public ticker channel (best bid/ask) and Alpaca IEX quotes (confirm the basic plan includes quotes)
   → spread badge, widening alert, quote-rule side for IEX prints (labelled approximate).
5. Optional crypto DOM: Coinbase level2 for BTC/ETH/SOL, bounded to 50 levels per side, liquidity-wall markers; only if
   the channel is reachable under your Coinbase permission and the TV resource probe passes.
Founder input: does your Coinbase approval cover best bid/ask and order-book data as well as trades?
Acceptance: golden-message fixtures for side and order-id aggregation, CVD arithmetic, gap/reorder handling, TV probe
before and after, no silent fill of missing side.

### Sweep 3 — Market internals via more IEX symbols. Needs a TV probe, no money.
1. Add labelled proxies within the 30-symbol limit (5 used): 11 sector SPDRs (XLK XLF XLE XLV XLY XLP XLI XLU XLB XLRE
   XLC), UUP (dollar), IEF and TLT (rates), VIXY (volatility futures), GLD (gold) → 21 symbols.
2. Macro strip: SPY, QQQ, UUP, IEF, VIXY, GLD and BTC/ETH/SOL sparklines, each marked PROXY where it is not the index;
   official end-of-day US 10-year yield (Treasury) as a daily reference.
3. Sector heatmap and relative-strength grid against SPY; crypto relative strength; dominance only if a source's terms allow.
4. Context flags such as "dollar proxy +2.1σ in 15 min" beside a gold or crypto long: context, not an instruction.
Founder action: `genesis.sh probe 10` during a US session, before and after the symbols are added.

### Sweep 4 — eToro execution context. Needs your eToro read-only keys.
1. eToro bid/ask beside the underlying (Coinbase or IEX): spread, premium/discount, widening alert.
2. Account equity, open positions and today's P&L feed the calculator and tilt guard.
3. Journal reconciliation with eToro's closed positions.
4. Per-instrument leverage options, minimums and overnight-fee estimates where the API provides them; unknown stays unknown.
Founder action: `genesis.sh etoro-key`.

### Sweep 5 — Watch and voice (founder's next step).
Device tokens for the watch and iOS Shortcuts (Siri): switch workspace, select asset and frame, acknowledge alert, speak
status. Logging a trade by voice is a write and needs your explicit decision. Founder input: which watch (model and OS).

## 3. Not possible under the current rules, and what replaces it

| Asked | Why not | Instead |
|---|---|---|
| NASDAQ TotalView, CME DOM, ES/NQ | paid licensed feeds | crypto DOM (sweep 2), SPY/QQQ |
| DXY, VIX, US10Y intraday | licensed index data | labelled ETF proxies, official daily values |
| Benzinga Pro, TTN, FinancialJuice, audio squawk | paid, or terms forbid automated use | official wire, flash, tone, optional speech |
| Liquidation heatmap | no liquidation data on our sources | plausible stop-cluster zones |
| Confidence score | no calibrated probability | evidence counts and measures |
| Exact size and leverage to tap | no sizing advice (constitution U04) | calculator of your own inputs |
| Millisecond execution | manual eToro by design | — |

A paid feed is possible only as a founder decision that amends the zero-spend rule; ask and the options get priced first.
