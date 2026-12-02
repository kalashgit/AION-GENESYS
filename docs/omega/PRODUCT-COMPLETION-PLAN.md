# Genesis Terminal — source pack comparison and product completion plan

Measured 2 December 2026 at `8768b01` against the founder's Claude Source Pack (snapshot 24 Nov 2026, 23 documents). The pack's
documents are the same as `docs/omega/project-sources/` (word content identical; only extraction headers differ), so no new
requirement arrives with it. What changed since GAP-ANALYSIS.md (28 Nov) is the terminal: sweeps 1–5, stock order flow, voice and
notifications. This file compares the product the sources describe with the terminal that exists, and orders what is left.
Constitution v1.1 still governs: P = 0/47 until independent review; nothing below is a pass.

## 1. The product the sources describe, and where the terminal stands

Status words: BUILT (exists, controlled tests only) · LIVE (observed on the TV) · MISSING (buildable now) · FOUNDER (needs your action
or decision) · EXCLUDED (the constitution forbids it now).

| Source asks for | Where it comes from | Terminal now |
|---|---|---|
| Continuous scan of BTC, ETH, SOL and the eToro universe | Directive 01, constitution S01 | LIVE crypto; BUILT IEX stocks; FOUNDER eToro universe (keys) |
| Developing episodes, formations, moves ranked by evidence, no profit probabilities | Directive 01, benchmark radar | BUILT radar, episodes, attention ranking, regime, synthesis |
| Charts 15 s to weekly, overlays, trend, volatility, invalidation | Directive 01, benchmark 04 | BUILT; LIVE crypto charts |
| Separate intelligence panel: news, filings, releases, crypto developments, attributed analyst views; fact vs opinion vs rumour | Directive 01, benchmark 04-05, OIB V2 I01 | PARTIAL: official releases and SEC press LIVE, EDGAR filings BUILT; news, analyst views, crypto developments, social MISSING (FOUNDER: source choice and free keys) |
| +5% net hurdle with explicit cost assumptions, abstain when unknown | Directive 02, 5% criteria, constitution U04 | BUILT solver, reality check, calculator; real costs FOUNDER (eToro keys) |
| Inspect movement, uncertainty and downside before opening eToro | Directive 01 | BUILT plan, calculator, reality check, scenarios |
| **One pre-trade gate: hurdle clears costs, spread small against the stop, session and liquidity clean, stop and target set, within the loss streak** | Pre-Trade Checklist "30-second rule" | **MISSING as one view** (every input exists separately) |
| Streaming alerts on volume surges, breakouts, halts (not only candle closes) | Holly features, free-sources guide (RVOL) | PARTIAL: corner alerts for spread, absorption, macro, releases; RVOL is computed in setups but **no volume-surge alert**; **halts MISSING** |
| Stock-Race style relative-strength leaderboard | Holly, benchmark radar | BUILT market strip, sector heatmap, RS vs SPY and BTC |
| Pre-market roster / morning view | Holly | PARTIAL: intelligence brief exists; no session-start summary |
| Cross-venue check against single-venue wicks | Free-sources guide, MASTER AUDIT | MISSING (FOUNDER: second venue and its terms; T06) |
| DEVELOPMENT, **REPLAY** and LIVE on the same engines | Founder directive (earlier), GAP-ANALYSIS | **REPLAY MISSING** (only a receipt verifier script) |
| Persistent episode IDs, rank factors and timestamps, provisional/confirmed/stale states | Benchmark 05 | BUILT |
| Analyst targets separate from observed prices, with disagreement | Benchmark 05, I06.06 | MISSING (needs an analyst source; FOUNDER) |
| Natural-language / agent workflows | AI terminals reference | BUILT voice phrases (fixed list), Siri; no model in the hot path by design |
| Restart and outage behaviour, eToro reads, device usability verified | Directive acceptance | PARTIAL: restart tests; devices, eToro FOUNDER |
| Nightly strategy optimisation, backtest engine (OddsMaker), paper or automated trading, order routing | Holly, AI terminals | EXCLUDED (FEAT02 freeze, read-only mandate) |
| Leverage compounding plan (x2/x5, 60,000 target), milestone de-risking | eToro 5x plan, checklist | EXCLUDED as targets (historical); the checklist's discipline items are used, its leverage plan is not |

## 2. Plan: build sweeps (no founder action needed), in order

**Sweep 6 — Pre-trade gate.** BUILT in C161 (relative-volume row waits for sweep 7). One cockpit panel that evaluates the founder's own checklist live for the selected market, each row
PASS, FAIL or UNKNOWN (never guessed): hurdle reachable (the +5% net gross move against the reality check), spread as a share of
the stop distance (venue spread now, eToro spread when bound), session open and feed live, relative volume against the founder's
floor, no scheduled release or earnings inside the founder's window, plan complete with R:R at or above the founder's minimum,
within the losing-streak limit, no overlapping open eToro position (when bound), overnight financing (UNKNOWN until eToro fees).
The thresholds are the founder's, nothing is defaulted; the panel says which rows are open, never "trade now". Voice: "pre-trade check".

**Sweep 7 — Volume and catalyst alerts.** BUILT in C162 except halts (terms unread: founder reads https://www.nasdaqtrader.com/Trader.aspx?id=TradeHaltRSS terms first). Relative-volume surge and volume-confirmed breakout alerts for every scanned market (RVOL
against the same instrument's recent minutes, fixed rule, urgent budget respected), EDGAR 8-K and Form 4 insider filings for the
tracked companies as catalysts in the wire, and trading halts if a public halt feed's terms allow automated reading (checked first).

**Sweep 8 — REPLAY mode.** The same engines over the stored evidence as of a chosen cutoff, played forward at a chosen speed, labelled
REPLAY everywhere, read-only, never mixed with live. It serves the founder's directive, lets the founder and a reviewer step through
past sessions, and is the tool for building independent labels.

**Sweep 9 — Session view.** A pre-session summary (what moved overnight, releases today, open episodes, journal state) shown at the
NYSE open and on request ("good morning" by voice).

## 3. Ready-for-key sweeps (built ahead, switched on by the founder)

**Sweep 10 — News, analyst and crypto context.** Adapters behind a key and a rights entry, each labelled by source: company news and
analyst recommendation trends (e.g. Finnhub free tier), crypto market context (e.g. CoinGecko demo tier), social mention velocity as
a context modifier only. Needs the founder to choose sources, read their terms and create free keys; nothing is fetched before.

**Sweep 4 completion — eToro.** Already wired; needs the read-only keys (closed-trade history needs the API documentation too).

## 4. Acceptance work (decides "finished", not features)

eToro keys · an independent reviewer and frozen labels (REPLAY makes labelling practical) · the 72-hour pinned soak on the TV ·
physical TV and iPhone acceptance · SQLite vs PostgreSQL decision · Langfuse receipt · second venue terms. Order as in GAP-ANALYSIS §6.
