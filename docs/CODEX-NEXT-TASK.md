# CODEX NEXT TASK — PR #8: AUTHORIZED BTC STRATEGY EVALUATION

**Read this entire file and implement.** Target one focused **15–30-minute coding session** (prioritize a working verified vertical slice; timebox does not waive tests). This directive is already saved in GitHub; do not request a chat attachment. No new model or terminal rewrite.

## Baseline and branch

- Repository: **kalashgit/AION-GENESYS**
- **Work on existing** \`feature/pr8-authorized-btc-strategy-eval\`, created from PR #7 head \`968a5202e65ee72e1d00f330bbdce58741fcc558\`. Verify current git HEAD, working tree and PR #7 head before writing; do not overwrite another agent's work.
- Open new **draft stacked PR targeting \`feature/pr7-real-market-paper-terminal\`**, not \`main\`. Do not merge/deploy.
- Required reads: \`AGENTS.md\`, \`docs/PR7-REAL-DATA-PAPER-TERMINAL-VERIFICATION.md\`, \`docs/GRD1-OUTCOME-REPLAY.md\`, \`genesis_knowledge/market_replay/{observations,portfolio,policy.json,__main__}.py\`, \`genesis_knowledge/grd1/{contracts,replay,replay_eval}.py\`, \`terminal/{paper-panel,paper-ledger}.js\` and relevant tests.
- Existing: 155 Python / 28 Node / 27 Chromium tests, 168 unchanged vendor files; one bounded Coinbase capture yielded 288 real completed bars. Real Genesis evaluation on Coinbase observations is **BLOCKED_PROVIDER_AI_TERMS**, correctly, and **must remain blocked**. Personal paper trade/chart remains operational on localhost. Do not confuse provider data with eToro quotes.

## User's North Star

Build the system for the owner's personal Bitcoin and currency trading practice: **source-verified market observations → deterministic Genesis strategy / multi-stage patterns → hypothetical next-bar fills → paper portfolio + no-trade/buy-hold/trend comparisons → outcome measurements → versioned correction → TV/phone terminal**.

**This PR's single primary deliverable:** the first **rights-aware historical real-market strategy evaluation**, including a credible data provider review and a reproducible, purely local file-import or limited read-only fetch pathway, with net-of-assumed-cost portfolio results when and only when actual source rights and data pass all gates.

This is a personal research/paper milestone, not real-money orders, a proven trading edge or authorization to train Qwen.

## P0 — freeze rights policy before touching data

Review the *actual, current, official terms* and record dated citations, terms version, plan/account scope and rights restrictions. Check nested upstream/exchange restrictions; a marketing statement is evidence to investigate, **not permission by itself**.

Candidate providers (do not assume their offers or rights are still valid):

1. CandleFeed: \`https://candlefeed.ai/terms/\`, \`https://candlefeed.ai/docs/\`. Its public site advertises 30 days/top five symbols/100 calls per day free, and internal strategy/backtesting-model use; check section 5.3 and upstream market rights. Its free markets may be **BTC/USDT perpetual**, not BTC-USD spot; NEVER silently substitute symbol, venue, or product type.
2. CoinAPI: \`https://www.coinapi.io/blog/coinapi-data-commercial-use-policy\`, official market-data API docs and account-specific terms. Public provider guidance lists internal backtesting, quantitative/ML modeling and research as allowed; raw redistribution is not. Some plans/credits may be paid. Never incur a charge or request payment without the user's separate approval.
3. If neither provider can be verified and accessed under permitted terms, implement **local licensed-file ingestion with explicit human-supplied rights manifest** and stop before real-data evaluation. Do not invent permissions or use Coinbase as a substitute.

Define a new **source-rights profile** separate from the existing \`genesis_knowledge/seeds/source-register.json\`: exact provider, upstream venue, instrument, spot/perpetual, quote basis, timeframe, date rights checked, personal backtesting permission evidence, internal AI evaluation permission evidence, ML-training rights separately, redistribution restrictions, account/plan scope, verification actor/time and status. A source must be **verified, not self-attested by the imported data**. Source data/metadata cannot grant or change its own rights. Failure state = \`BLOCKED_DATA_RIGHTS\`. Keep the 39 Gemini claims quarantined.

**Do not** treat any provider as permission to use real eToro or other broker market data. Preserve Coinbase AI block and local-only handling.

## P1 — new authorized research-data import

Implement a small isolated provider-neutral module, e.g. \`genesis_knowledge/market_replay/authorized.py\`, without relaxing existing synthetic GRD-1 contracts.

- Read only bounded local JSON/CSV or a single bounded API page if official, accessible, and permitted; keys from environment only, never printed/logged/committed; no calls in CI.
- Store provider data and computed performance inside ignored local \`.market-replay/\` with minimum file permissions. Never publish raw prices, outcome files or reconstructable provider-derived works in Git/CI artifacts.
- Validate fixed UTC bar start/end, completed bar, symbol, venue, base/quote, product/instrument type, interval, OHLC > 0 finite, nonnegative volume if present, immutable raw/source hashes, duplicate conflicts, gaps and quarantined rows. Record actual receipt time; DO NOT backdate first-observed times or claim real-time first-observed history. Mark \`HISTORICAL_RECONSTRUCTION\`.
- No provider-source laundering: \`BTC-USDT\` vs \`BTC-USD\`, perpetual vs spot, Binance vs Coinbase and mark/index/last prices MUST remain distinct in every record, strategy, cost model and UI. Funding, liquidation and leverage mechanics must be explicitly modeled for derivatives **or excluded**. Prefer unleveraged spot for a first evaluation if permitted; otherwise fail closed or deliver an explicitly distinct non-executable research-only series.
- Fixed price-basis, interval, and exchange identity are required in the typed feature/replay schema. Explicitly record missing spread and no executable eToro quote. Use declared fee/slippage/spread assumptions with 1x/2x/5x sensitivity. If unavailable, report \`INSUFFICIENT_EXECUTION_DATA\`.

## P2 — first real-market candidate and portfolio comparison

**Only if verified rights and actual historical rows are available:**

- Reuse the deterministic Genesis wick-sweep rule and transparent SMA baseline, plus buy-and-hold and cash/no-trade. No live orders, broker APIs, Qwen calls, inference or training.
- Candidate sees only completed prefix bars at the decision cutoff; signal timestamp precedes next contiguous-bar hypothetical fill. No lookahead and no fictitious fills across gaps. One long/flat unleveraged paper position, max 10% starting cash entry, 1000 USD virtual initial cash; explicit modeled friction, nonzero spread assumption and stop/no-trade reasons.
- Lock strategy versions, risk parameters, chronology and evaluation window **before scoring**. Use a development window and a later out-of-sample evaluation window; no tuning on evaluation data. Record coverage, number of trades, net **hypothetical** profit/return, max drawdown, turnover, time-in-market, fees/cost sensitivity, false positives where a valid outcome target can be formed, and confidence/sample sufficiency. Use identical dates/risk budget for baseline comparators.
- Distinguish price-pattern match from profitable outcome; an increase from abstention alone is not evidence of trading advantage. Include adverse periods and measure no-trade.
- The existing original GRD-1/Academy evaluations are classification seams; do not treat their 20/20 replay repeatability as strategy success.
- If rights/data blocked: no fake real strategy metrics. Demonstrate full importer, gates, signed-off manual rights profile and deterministic replay on **explicitly synthetic** contract fixtures, report \`REAL_EVALUATION_NOT_EXECUTED\`, and state exact next input needed.

## P3 — user-facing feed (small scope)

Extend the existing \`GenesisPaperFeed\` importer/versioned UI contract in the **existing terminal**, rather than forking the chart. It must accept authorized source identities only when rights verified and show a conspicuous **research-market vs Coinbase live chart vs eToro brokerage** distinction. No silent reuse of the hardcoded Coinbase feed identity. Any local research snapshot displays source/venue/product, pricing currency, timestamp, rights status, sample count, equity/drawdown, strategy comparison and \`HISTORICAL / STALE\`. Imported snapshot must never overwrite the live paper account or pretend to be fresh quotes. Phone/TV private access is a **separate next milestone**.

## P4 — tests, proof, delivery

At least **12 focused tests**: unauthorized provider blocked; source metadata cannot self-approve; no Coinbase-AI bypass; mixed spot/perpetual/basis reject; symbol/currency mismatch; malformed/out-of-order/missing/gapped bars; duplicate conflicts; first-observed timestamp preserved; cost unknown fails closed; 1x/2x/5x assumptions; next-bar fill no lookahead; no raw data committed; out-of-sample freeze; identical 20x replay; real-feed UI displays rights/venue and never broker quote; corrupted feed rejected. Add local mock only to CI; any actual provider call must be clearly identified and made only if access, budget and rights permit.

Required regressions:
\`\`\`sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/grd1-pr8-regression-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/grd1-pr8-outcome-new
cd terminal && npm test && npm run build
cd terminal && npm run test:browser
\`\`\`
Document true observed test counts, exact data source/rights evidence, local-only commands, changed files and sample bars, provider access limitations, commit and PR, test hashes and CI in \`docs/PR8-AUTHORIZED-MARKET-RESEARCH.md\`. Do not assert device tests or remote CI passed until actually verified.

Commit tested code to \`feature/pr8-authorized-btc-strategy-eval\` and open **draft stacked PR targeting PR #7's branch**. Never merge, deploy, authorize a quarantined Gemini claim, move source rights into the registry without approval, train a model, enable live broker actions, expose credentials or purchase a plan.

## Definition of DONE

A real, correctly identified market observation series can be imported **only** with verified permitted internal strategy evaluation rights, evaluated against precommitted Genesis and transparent baselines, cost-stressed, measured and exported to the local terminal as \`HISTORICAL / STALE\`, with tests and receipts. **If rights/access is not available**, the definition of done becomes a fully tested *blocked* rights-aware importer and explicit next action—not an invented licensed-data success.

**Implement now. Return code, tests, exact-commit evidence, and the actual blocker or real outcome—not a proposal.**
