# CODEX NEXT TASK — PR #7: REAL BTC DATA → PAPER PORTFOLIO → GENESIS TERMINAL

**Mission:** Deliver the fastest truthful, working personal market-research and paper-trading terminal using the existing AION Genesis engine and TV/iPhone chart. Do not write another plan. Implement and verify a **small end-to-end slice** in one focused 15–30-minute session. If any milestone cannot be completed, deliver working code for the highest-priority slice and report the precise blocker.

## 0. Start here — already prepared

- Repository: **kalashgit/AION-GENESYS**.
- **Work on existing branch:** feature/pr7-real-market-paper-terminal. This branch was created from PR #6 head **9bb99194e77edc74e43628b5a71a15299f2ee963**. Verify branch HEAD and working tree before changes; do not overwrite concurrent work.
- New draft PR must target **feature/grd1-outcome-grounded-replay** (PR #6), not main. Do not merge any stacked PR.
- Read **AGENTS.md**, **terminal/README.md**, **terminal/market-data.js**, **terminal/src.js**, **terminal/genesys-server.js**, **terminal/vite.config.js**, **docs/GRD1-OUTCOME-REPLAY.md**, **genesis_knowledge/grd1/{contracts,dataset,strategy,replay,replay_eval}.py**, existing tests and network boundary rules.
- Existing terminal already has Coinbase public historical candles + match WebSocket, real-time Canvas chart, six crypto pairs, TV focus/D-pad controls, responsive browser layout and local-only Genesis review. **Reuse it. Do not create another frontend from scratch.**
- Existing research PRs have 135 green Python tests, 168 immutable imported vendor files and deterministic synthetic replay. Preserve them. PR #6 is complete engineering groundwork, not verified trading advantage.

## 1. North Star and exact user outcome

The final personal system is a **strategy-first, outcome-grounded market intelligence terminal**:

**live market observations + research → identify regime → strategy / tactical sequence → risk / adversarial checks → advisory / manual or paper decision → observed portfolio result → evaluation → versioned improvement.**

Near-term target: open the existing terminal on the development computer, see current Coinbase BTC-USD chart data, inspect Genesis research signals, practice a **simulated** trade and view an honest paper portfolio with equity/drawdown and a historical strategy-vs-baselines comparison. Make the screen comfortable at 390px iPhone width and 1920×1080 Android TV. Real trading via eToro is a later **separately approved** human-controlled integration. Never present Coinbase BTC-USD as an executable eToro quote.

**First milestone is paper practice using real observations, not evidence of profitability.** Do not claim a real-market test ran if the provider was inaccessible.

## 2. P0 — baseline + instrumentation (2–3 min)

- Verify the exact branch and current PR #6 parent.
- Run baseline: python -m unittest discover -s genesis_knowledge/tests -v; python scripts/verify-extraction.py.
- In terminal/: npm ci; npm test; npm run build (and existing Playwright checks if installed). Record inherited failures honestly; do not remove security tests.
- Identify existing chart rendering and data call sites; preserve current live feed and broker relay disabled.
- Keep source changes isolated in a narrow package such as genesis_knowledge/market_replay/ plus a small terminal paper panel, new tests and a short verification document.

## 3. P1 — genuine BTC-USD historical observation adapter (highest priority, ~6 min)

Use Coinbase Exchange **GET /products/BTC-USD/candles** read-only endpoint:
https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles

Provider documents supported granularities **60 / 300 / 900 / 3600 / 21600 / 86400 seconds**, at most **300 candles per request**, array order **[timestamp, low, high, open, close, volume]**, and missing intervals. Inherited terminal has client functions for this already. Reuse where practical; implement a small bounded Python historical collector only if needed by the portfolio simulator.

- **Personal research use only** under Coinbase Market Data Terms, updated 2026-08-07: https://www.coinbase.com/legal/market_data . Do not redistribute prices or derivatives publicly, embed raw responses in a public Git repo, or infer permission to train AI on provider data. Provider access terms must be checked; the source ledger's **REFERENCE_ONLY** entries must not be silently elevated. Data collection for personal research and permission to train are different decisions.
- Limit the initial sample to a bounded recent BTC-USD history (e.g. 5-minute candles over 12–24h or 1-minute candles over a few hours). Fetch 300 or fewer per request with explicit ISO start/end; enforce request timeout, Retry-After/429 handling, a small max-page limit and no frequent polling. Never fake a successful fetch or fabricate candles when network is blocked.
- Store a **local-only, gitignored** immutable raw-response record/hash, URL and exact request parameters, provider product/venue/price basis, fetch/receipt UTC, parser version and quality report. No credentials needed. Record actual first-observed-by-us time as the fetch/receipt time; it is **not** proof that the same prices were available to us at historical bar-close time. For replay, explicitly mark **HISTORICAL_RECONSTRUCTION / availability assumption**, not a fictitious historical ingestion timestamp.
- Validate OHLC positive finite decimal, UTC aligned timestamps, interval, deduplication, monotonic order, contradictions, missing/gapped data, incomplete latest bar exclusion, volume basis and source identity. Reject or quarantine changed duplicates, nonfinite values, mixed markets and unalignable/partial bars. Preserve original bytes/hash and exclusion reasons.
- Do **not** weaken GRD1MarketBar/1's synthetic-only trust contract just to admit a provider observation. Add an explicitly versioned **read-only historical observation** adapter/contract, and connect it through narrow market replay interfaces. Keep the 39 original Gemini archive claims quarantined and vendor/genesys untouched.
- Explicitly distinguish Coinbase Exchange spot trades and eToro broker price/CFD/currency quotes. Spread and executable fill data are **not** supplied by OHLC candles; record this limitation. Backtest assumptions must be clearly labeled assumptions, never measured execution.

## 4. P2 — deterministic historical replay and paper portfolio (next ~7 min)

Implement an append-only or deterministic event-based **paper-only** portfolio/replay ledger:

- Initial virtual cash user-configurable (default e.g. **1000 USD PAPER**, not a real account balance), no leverage or borrowing, only long/flat spot BTC-USD for v1, max **10% of starting virtual cash per paper entry** and one open position (editable config, never real risk settings). Never place exchange/eToro orders.
- Separate **observation timestamp, signal-decision timestamp and hypothetical execution timestamp**. Signal at a completed bar close; fill no earlier than **next available bar open** using predeclared conservative friction. If gaps or unavailable close/open prevent a causal fill, skip the trade and record a reason. No fill-on-signal-close lookahead.
- Declare fee, slippage and **assumed** spread explicitly in basis points, with 1×, 2× and 5× sensitivities. Unknown broker spread is not zero; when no model assumption is declared, show **INSUFFICIENT_EXECUTION_DATA** and no numerical net-return claim.
- Trade journal: signal reason, strategy/rule hash, source and bar IDs, UTC decision/next-fill, position units, modeled execution price, costs, cash, holdings, net liquidation equity and explicit rejection events. Mark every position **SIMULATED / NOT BROKER FILLED**.
- Compute equity curve, total/net hypothetical return, max drawdown, open exposure, time in market, number of entries/exits, turnover, realized/unrealized P&L and skipped/no-trade count. Respect empty/insufficient cases (no invented win rate or sharpe).
- Compare **Genesis candidate rule**, **buy-and-hold after modeled costs**, **always cash/no-trade** and a **transparent naive trend baseline** (e.g., SMA 10/30 if enough eligible bars). All comparisons must use same dates, initial equity, product and execution assumptions. If Genesis's wick-sweep never triggers, report zero trades honestly.
- Chronological out-of-sample protocol: precommit deterministic rule and cost versions, create train/development and later evaluation windows, use no future outcomes in candidate path, and report sample sizes; do not tune on final eval. Report this as exploratory historical research, **not a sealed independent test**.
- Re-run the same frozen local input 20 times and check byte-identical normalized output hashes. Do not upload raw personal market data to public CI/artifacts.

## 5. P3 — integrate with the EXISTING TV/iPhone terminal (remaining ~6 min)

Do not rewrite the chart. Add a focused **Genesis Paper & Portfolio** panel in terminal/, preserving the current Canvas interface and keyboard/D-pad controls. Optimize for 390×844 iPhone and 1920×1080 TV.

- Display BTC-USD source, venue, quote basis, local receipt/UTC recency, LIVE/STALE/OFFLINE status, selected timeframe, any gap warnings and an unmistakable **COINBASE MARKET / NOT ETORO FILL** distinction.
- Show selected strategy, regime/sequence research state, reason/invalidation, **NO_TRADE or RESEARCH_ONLY**, paper portfolio cash/equity/position/P&L/drawdown and a compact strategy-vs-buy-hold-vs-cash comparison.
- Add a manual **Paper Buy / Paper Close / Reset paper portfolio** workflow only if it can be safely implemented and tested within timebox. Require explicit confirmation for resetting paper state; no connection to broker order routes. User should be able to practice while viewing the chart. Persist paper journal locally with a versioned format, validating storage before loading. A paper fill is not an eToro fill.
- Export a versioned, deterministic **JSON performance/feed snapshot** (schema, UTC cutoffs, source, quality state, paper positions, equity curve, historical comparison, strategy/reason IDs). The terminal can load a local generated snapshot with bounded size and clear STALE state; never silently display archived research as real-time.
- Reuse existing UI and local-only adapter. **Do not weaken localhost, origin or network restrictions** just to make phone/TV connectivity easier. If physical device access needs an explicit opt-in read-only private LAN preview, implement it in a separately tested safe mode only if feasible; otherwise document the precise limitation and show local responsive-browser proof. Do not deploy publicly or introduce a tunnel, third-party analytics or exposed secrets.
- Avoid unnecessary new dependencies/services. All features should still work in read-only degraded mode when Coinbase is offline.

## 6. eToro roadmap and human trading boundary

Official current eToro developer FAQ: https://builders.etoro.com/faq
- eToro documents a public API and distinct **demo vs real** trading endpoints; eligibility, account permissions, regional capabilities and credentials vary. It also documents market data endpoints. **Do not assume the user has API access or copy API keys into GitHub, logs or browser.**
- This PR does **not** call eToro account/order endpoints or run automated trades. Real eToro prices, spreads, margin/leverage, min orders and order fills are separate from Coinbase's spot candle series.
- Keep a future adapter contract for an optional **read-only eToro portfolio/quote view** after explicit account authorization; use demo integration before any real-money connection in a later approved task.
- For now, the user's real eToro trade decisions and entry remain **manual in the eToro app**, based on their own judgment. Genesis can display research and a paper record, not issue or execute orders.

## 7. P4 — mandatory negative tests + verification (final ~5 min)

Target **at least 12 focused new tests** (more if quick): endpoint candle shape/alignment; duplicate conflicts; malformed/NaN/negative OHLC; gaps and partial candles; 300-limit / 429 handling / offline fail-closed; provider-vs-broker identity; historical receipts never backdated; next-bar fill chronology; no zero assumed spread; fee and 2×/5× stress; cash and position accounting conservation; deterministic 20× replay; no-trade baseline; missing market data; JSON feed schema, stale status and no broker route; phone width and TV keyboard navigation where Playwright available.

Required:
    python -m unittest discover -s genesis_knowledge/tests -v
    python scripts/verify-extraction.py
    cd terminal && npm test && npm run build
    cd terminal && npm run test:browser   # if Chromium installed; report unavailable otherwise
    # New local data/paper replay/terminal demo commands documented by implementation.

Use mock network in CI; optionally perform **one bounded actual Coinbase fetch** in the developer environment, recording outcome. A CI run without provider access only proves interface/testing, not real data ingestion. Keep original source rights, 39 quarantined claims, 168 vendor hashes and all baseline workflows intact. No paid services.

## 8. Commit and handoff

- Create/modify **real code now** on existing feature/pr7-real-market-paper-terminal. No broad rewrites.
- Write concise **docs/PR7-REAL-DATA-PAPER-TERMINAL-VERIFICATION.md** with run commands, exact data provenance, UTC source/receipt, fetched real bar count if achieved, quality/quarantine stats, actual portfolio metrics, UI preview instructions, tests, SHA, limitations and rollback.
- Commit changes, open a **draft PR targeting feature/grd1-outcome-grounded-replay**, obtain exact-head CI status where possible.
- Provide a user-facing **startup command** for local terminal/practice, how paper actions work, and what device access is actually available. Do not promise a web-deployed URL or working iPhone/TV LAN mode unless tested.
- The next task after a genuine working MVP is **eToro read-only account/quote shadow mode + secure phone/TV pairing** (with explicit user permission), then genuinely controlled demo/paper execution evaluation, followed by any separately approved real-money integration.
- If time expires: **P1 real historical data + P2 deterministic portfolio + one JSON feed + tests** take priority over UI polish. If real fetch fails, preserve a truthful, obvious provider BLOCKED status rather than promoting synthetic fixtures as market observations.

## Definition of DONE

At least one actual runnable Python historical-data ingestion and deterministic portfolio comparison path; a tested source-aware, no-lookahead paper-only ledger; a versioned feed shown in the **existing** terminal (or documented as pending if not completed); passing test/integrity checks; and a traceable GitHub draft PR with limitations. A local historical replay does **not** prove market edge, an independent holdout, eToro fill parity or readiness for real-money automation.

**Do the coding, run tests, commit, and open the draft PR. Report what exists—not what the plan promises.**
