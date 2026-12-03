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
| Separate intelligence panel: news, filings, releases, crypto developments, attributed analyst views; fact vs opinion vs rumour | Directive 01, benchmark 04-05, OIB V2 I01 | PARTIAL: official releases and SEC press LIVE, EDGAR filings BUILT; Fed speeches, Bank of England, Bank of Japan and GDELT news mentions (unverified media) BUILT in sweep 8; analyst views, crypto developments, social MISSING (FOUNDER: terms and free keys, see section 5) |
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

**Sweep 8 — Intelligence Bureau sources I (Master Codex).** BUILT in C163, see section 5. Fed speeches, Bank of England and Bank
of Japan feeds, GDELT news mentions per market, and the coverage map of every Codex source (Sources → Coverage, `genesis.sh sources`).

**Sweep 9 — REPLAY mode.** BUILT in C165 (`genesis.sh replay start [UTC time]`, port 8816, read-only; order flow, eToro, alerts and journal are not replayed and say so). The same engines over the stored evidence as of a chosen cutoff, played forward at a chosen speed, labelled
REPLAY everywhere, read-only, never mixed with live. It serves the founder's directive, lets the founder and a reviewer step through
past sessions, and is the tool for building independent labels.

**Sweep 10 — Session view.** A pre-session summary (what moved overnight, releases today, open episodes, journal state) shown at the
NYSE open and on request ("good morning" by voice).

## 3. Ready-for-key sweeps (built ahead, switched on by the founder)

**Sweep 11 — Keyed news, earnings, analyst and macro vintages.** Adapters behind a key and a rights entry, each labelled by source:
FRED/ALFRED point-in-time vintages (terms read: free key, required notice, public-domain series only), company news, earnings calendar
and analyst recommendation trends (Finnhub free tier, or FMP), crypto market context (e.g. CoinGecko demo tier), social mention counts
as a context modifier only. Needs the founder to read the terms and create free keys; nothing is fetched before.

**Sweep 4 completion — eToro.** Already wired; needs the read-only keys (closed-trade history needs the API documentation too).

## 4. Acceptance work (decides "finished", not features)

eToro keys · an independent reviewer and frozen labels (REPLAY makes labelling practical) · the 72-hour pinned soak on the TV ·
physical TV and iPhone acceptance · SQLite vs PostgreSQL decision · Langfuse receipt · second venue terms. Order as in GAP-ANALYSIS §6.

## 5. Master Codex (2 Dec 2026): what was taken in, and how

The founder's "AION Genesis & Project Oracle — Master Codex Architecture & Research Blueprint" (status UNVERIFIED in its own words)
lists a $0 source stack in six layers, GitHub and Hugging Face research candidates, a 5-stage research loop, a pattern triad and an
append-only paper ledger. Every item now has a decision in `radar/source-catalog.js` (Sources → Coverage; `genesis.sh sources`):
39 entries, at C163 9 connected (wired; health shows polling), 5 switched on by the founder's credential or setting, 8 needing a free
key, 4 needing the founder to read terms, 1 partly built, 5 later, 5 held, 2 excluded. Terms read on 2 Dec for every source added.

| Codex item | Decision | Why |
|---|---|---|
| SEC EDGAR, exchange WebSockets (Coinbase), Fed/ECB/BLS/BEA | Already connected | Earlier sweeps |
| Fed speeches, Bank of England, Bank of Japan RSS | **Connected in C163** | Official, terms allow private use with credit; routine statistics are quiet context (no notification, no observation window, never Tier-1) |
| GDELT 2.0 DOC | **Connected in C163** as unverified media mentions | Open terms with citation; headline, outlet, link and first-seen time only; never a signal, model input or notification. Its JSON shape is from GDELT's documentation: the cloud sandbox was rate-limited (HTTP 429), so the TV's first poll is the live check |
| FRED/ALFRED | Needs your free key (sweep 11) | Terms require a key and a notice; vintages give point-in-time macro without look-ahead |
| Finnhub, FMP, Alpha Vantage, Finnhub WS/social, Tiingo, Twelve Data | Need your free key and terms (sweep 11) | One of Finnhub or FMP closes the "earnings not tracked" gap in the pre-trade gate |
| Binance, Kraken | Your terms decision | Second crypto venue (T06); jurisdiction-dependent |
| Reddit, Stocktwits | Your terms decision | Registration and use limits |
| yfinance, finvizfinance | Excluded | Scrape sites without a data licence (I01 forbids prohibited scraping) |
| GDELT Events/GKG, weather, geodata, GDELT quotes, Hacker News | Later | Rights allow; heavy for the TV or low value now |
| OpenBB + MCP server | Held | Duplicate data path; licence review for an exact version first |
| Stock-Prediction-Models, FinGPT, LLM Open Finance, FinTwitBERT, time-series models | Held (FEAT02) | Forecasting/strategy tests and training are frozen; model inference on source text needs AI rights, denied for every source |
| 5-stage loop, friction stress against NO_TRADE | Held (FEAT02) | New strategy research; the founder's own pre-trade gate and journal apply instead |
| Pattern triad | Partly built | Liquidity sweeps, Bollinger squeeze expansion and the pullback phase exist as descriptive maths; the Codex rule IDs stay hypotheses |
| paper_portfolio_ledger | Held (constitution §7) | Its protection already holds: evidence, events, candles and polls refuse UPDATE/DELETE by trigger |
| Codex conventions | Adopted where they apply | New media records carry `training_eligible: false`, `quality_flags`, status UNVERIFIED; first-seen time is never backdated |

**The Codex's own research bundle** (GenesisGeminiResearchBundle/1, `grd1-master-codex-blueprint-001`) was run through the offline
intake (`python -m genesis_knowledge.gemini_intake`, dry run) at 2026-12-02T03:27Z and **rejected: "Bundle timestamp is in the future"**:
its `created_at` is 05:02Z. The intake never repairs clocks. To record it, re-export the bundle with its true creation time in UTC
(05:02 was probably local time written with a Z). Even admitted, it is one UNVERIFIED hypothesis, not a fact or an approval.

"Genesis constantly improving" within the constitution means: more rights-clear sources, measured outcomes in the founder's journal,
negative results kept, and descriptive maths checked against independent labels (REPLAY, sweep 9). It does not mean automatic model
training or strategy search, which stay frozen under FEAT02 until the founder authorises them separately.

## 6. The side projects (Cascade, Lattice, Verity, Firstlight, Guardian), 3 Dec 2026

The founder asked for "all the projects finished like project cascade, lattice, guardian, etc". Constitution v1.1 section 4 says:
"No new named projects (Lattice, Cascade, Verity, Firstlight, Guardian expansion) during MVP." Building them as separate projects
needs a founder amendment (version 1.2, the change, the reason, affected requirement IDs, prior version kept). Without one, each
project's useful, rights-clear capability goes into the one terminal under the gates it already serves. Either way their own
evaluation studies stay frozen under FEAT02, and none of them gets an order path.

| Project | What exists | In the terminal now | What blocks the rest, and who |
|---|---|---|---|
| Guardian v2 (pre-trade checks, accountability) | A design review only (Critical Review of Original Guardian Concept); never built as code | C164: the pre-trade gate checks the stop is outside the bid/ask, open exposure in markets that move together (measured ρ, journal + eToro), gap risk (crypto 24/7; shares: close/weekend, earnings window estimated from SEC Item 2.02 filings); the journal keeps the check as shown at entry and groups outcomes by it. Already built earlier: plan/R:R, spread share, session, release window, streak, overlap, tilt guard, journal | Margin and financing need eToro keys (founder). Its shadow-mode and A/B trials are strategy evaluation: frozen (FEAT02). Order states, overrides and kill switch do not apply: Genesis has no order path |
| Verity (spot execution-cost truth) | Draft PR #95; terminal/oracle-verity.js and oracle-verity-v2.js with tests; V2 used by the fixture advisory | The net-hurdle solver (U04) and broker feasibility card (B04) do the live job; Verity V2 runs on owned fixtures only | Live account-bound quotes and fees need eToro keys (founder) |
| Firstlight (crypto breakout onset) | Research charter, issue #96, and docs on its branch; no code | Sentinel's breakout and squeeze detectors and sweep 7's volume-confirmed breakouts cover the descriptive part | Its prospective study is a strategy experiment: frozen (FEAT02). A descriptive onset detector can be added under S05 later |
| Lattice (cross-venue liquidity field) | Draft PR #93; terminal/oracle-lattice.js with synthetic tests; not wired | Nothing live: it needs order books from two or more venues | A second venue's terms (Binance or Kraken, catalogue entries) accepted by the founder; then T06 |
| Cascade (perpetual leverage stress) | Draft PR #94; terminal/oracle-cascade.js with synthetic tests; not wired | Nothing live: it needs open interest, funding and mark/index data | Derivatives data terms (Binance or Bybit public futures data) accepted by the founder; would sit under I01 "crypto/exchange context" |

