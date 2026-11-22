# Campaign 2 — Project Oracle trading intelligence

**Research/paper architecture, no live-order authorization.** Extend existing importers, Decimal ledgers, streaming signals and Canvas terminal. [Tasks O01–O14](../campaign/engineering-backlog.json) define each acceptance package and rollback. Exact source baseline and checks: [master](MASTER-ENGINEERING-CAMPAIGN.md).

## 1. Existing versus missing

| Requirement | Classification | Source/evidence and next work |
| --- | --- | --- |
| Coinbase browser reference, historical observation parser | Implemented only in a draft pull request | terminal/market-data.js, market_replay/observations.py; reported browser candles not authenticated evidence; O01–O03 |
| Binance Vision historical personal backtest | Implemented only in a draft pull request | vision.py/profiles, authorized.py; checksums/receipts and explicit opt-in; training rights not granted |
| eToro integration | Blocked by external dependency | inherited relay disabled; no approved official API/account/jurisdiction/demo permission; O03 |
| Multi-timeframe EMA/Donchian/SMA/wick | Implemented only in a draft pull request | strategy_iterations/signals.py complete contiguous4h aggregation and prefix rules; O04 expands |
| Historical Decimal simulation/costs | Implemented only in a draft pull request | portfolio.py and strategy_iterations/replay.py; long/flat, assumed fees/slippage/spread, next-open fill, open liquidation; O07 real liquidity/partial-fill/double-entry |
| Evaluation/negative-result analysis | Implemented only in a draft pull request | evaluation_lab/engine.py, PR10/11 reports; not independent fresh edge proof; O11 |
| Regime diagnostics | Existing but incomplete (draft source) | past-only diagnostics, no validated regime forecaster/economic decision benefit; O04 |
| Opportunity ranking/forecast distributions | Planned but not implemented | strategy-family seeds descriptive only; O05/O06 |
| Independent portfolio risk/kill process | Planned but not implemented | simulator caps exist, not independent durable governor; O08 |
| Entry/exit autonomous paper lifecycle | Planned but not implemented | historical rules not durable live paper intents; O09/O14 |
| Five-control comparison | Planned but not implemented | PR12 frozen preparation only, zero training; O10 |
| Neural ML/RL historical controls | Blocked by external dependency | training rights/compute/runtime; synthetic smoke can proceed |
| Terminal research panels | Implemented only in a draft pull request | existing UI/feeds and PR13 synthetic importer; O12/O13 full signed trust/device acceptance |
| Forward paper profitability/readiness | Planned but not implemented | no72h untouched forward evidence inspected; O14/I12 |

Only bounded tests were verified at draft heads; no whole trading system is “Existing and verified” on main.

## 2. Market truth pipeline and provider boundaries

`licensed capture → immutable raw bytes/checksum/receipt → normalized events → quality/revision journal → completed-bar features → strategy opportunity → deterministic risk → paper intent/fill simulator → portfolio ledger → independent evaluator → terminal`.

MarketObservation/1 records provider, venue, instrument, quote currency, basis (`TRADE_LAST`, `BID_ASK`, `OHLCV`), source event time, actual first-observed/ingest time, assumed/observed availability, revision, OHLCV decimal strings, parent/raw checksum, rights ID and quality. Historical reconstruction cannot backdate first observation. A late correction creates a new revision; original decisions retain original revision. Silence is unknown coverage, never fabricated zero-volume candles. Fiat USD and USDT have separate identities; conversion requires explicit FX observation and fees.

| Adapter | Permitted boundary in current code | Planned integration rule |
| --- | --- | --- |
| Coinbase | browser reference/restricted historical observation; current policy blocks AI strategy evaluation/training | preserve denials; reference is not executable bid/ask; new rights require independent review |
| Binance Vision | reviewed private nonproduction historical backtesting with explicit acceptance | immutable official archive/checksum/receipt; no inferred training/republication rights; live stream is a separate grant |
| Binance live | no trusted integrated forward receipt path established here | read-only feed adapter, sequence/gap/clock controls, licensed purpose and local capture before O14 |
| eToro | relay disabled, no new orders | official approved API and jurisdiction/product/spot-vs-CFD/bid-ask/fee/demo terms required; blocked independently, never scrape around restrictions |

Every provider call uses I05 capability/rate/rights rules. Unknown/expired rights deny. All new adapters initially fake/offline fixtures; plan does not call providers or provision accounts. Data quality checks include gaps, duplication, ordering, OHLC bounds, tick/lot scale, quote crosses, extreme returns, instrument lifecycle, exchange clock skew and hash verification. Use separate anomaly reference only as evidence, never silent price substitution. Quarantine propagates to all dependent snapshots and blocks new risk.

## 3. Features, forecasting and economic selection

Preserve closed-bucket4h aggregation and EMA seed behavior from `signals.py`. Build5m/15m/1h/4h features only when all expected child intervals are present. FeatureSnapshot binds maximum availability and parent hashes. Prefix invariance test: appending future data cannot change any past feature/decision. Fit scalers/regime/forecast parameters only on registered training prefixes. Incomplete higher timeframe returns WAIT, not interpolated features.

Initial strategy families are tightly bounded trend gate, volatility-scaled momentum and range-conditioned mean reversion, beside frozen wick/SMA/cooldown/EMA/Donchian/cash/passive controls. Strategy output is a typed intent or abstention. LLM can propose template IDs/parameters but cannot execute arbitrary generated strategy code. Strategy source/parameters/feature/model/risk/cost hashes lock before evaluation. At most3 candidates/12 parameter configurations per exploratory study; any additional attempt changes testing budget before outcomes.

Rank feasible opportunities using lower confidence bound of expected net utility after spread/fees/slippage/impact and risk penalty. Register units and utility formula, e.g. `LCB(expected_quote_pnl) - lambda * expected_shortfall_quote - uncertainty_penalty_quote`, with lambda/penalty frozen on development. Abstain when LCB<=0 or liquidity/data/risk unknown. This is a research rule requiring validation, not a proven optimal ranking. Track coverage and opportunity cost; fewer trades is not automatically better.

Forecast first12-bar horizon with return quantiles and up-event probability, compare no-change/constant/simple linear/one tree model only where training rights allow. Score pinball/Brier/coverage/width by fresh chronological windows and regimes. Prediction improvement and economic return improvement are different gates. Calibrators fit validation only. Mean/volatility/HMM complexity requires measured advantage; no privileged hindsight regime labels. Initial deterministic past-only regimes are trend/chop/high-vol with uncertainty, not ground truth.

## 4. Simulation, accounting and risk

Frozen simulator stays immutable to reproduce old reports. New O07 simulator is separately versioned and tested for legacy parity. Decisions after completed bar close fill only at next eligible observed event; gaps reject pending fills. Spread half-cost and side-aware fees/slippage distinct; depth/volume participation, lot/minimum-notional, latency, partial fills and adverse gap execution explicit. Unknown quote depth or intrabar path means conservative bound/unavailable result, never best-case stop-first/take-first fiction. Synthetic assumptions are labeled. Limit-order queue position is not measurable from5m OHLC; do not claim realistic limit fills without order-level evidence.

Double-entry ledger posts cash/asset/fee entries; track initial capital, deposits/withdrawals (none in challenge), realized/unrealized/net liquidation equity, gross/net exposure, turnover, fees/spread/slippage, entries/exits/completed pairs/open holdings. Independent Decimal evaluator reconstructs every event without importing candidate simulator arithmetic. Stored quantum and fee/lot rounding declared; conservation residual<=1e-8 quote units (exact at stored quantum). Net liquidation marks include estimated exit costs and remain distinct from realized profit. Replay20/20 identical normalized decision/fill/curve hashes excludes timings, not adverse outcomes.

Independent RiskGovernor has its own process identity/config and no model dependency. Before **every** fill/remainder, check source/version/freshness/rights/mode, cash, exposure, increments, feasibility and persistent kill latch. Proposed paper policy: original1000 quote units, <=100 new notional, one long/flat position, no leverage; stop loss including modeled costs <=1% initial capital if feasible, otherwise reject. Proposed daily loss2% / max drawdown5% cause latch; founder must confirm before registration. An absent stop or unknown adverse cost invalidates stop-based sizing. Position quantity bounded by min(cash-based, notional-cap, stop-risk, liquidity-participation) then rounded **down**, minimum check after rounding. Stop-risk is not a guarantee against gaps.

Risk request binds intent/portfolio revision/source/policy/mode. CAS prevents concurrent cap overruns; governor outage denies new fills. Kill event persists across restart and suppresses new exposure within1s. Existing holdings remain visible; future liquidation behavior must be preregistered (paper conservative next valid quote versus mark-only), never assume an unavailable fill. Only authenticated operator can reset after reconciliation. Mode LIVE always denied and no live broker route exists in this campaign. Model/terminal cannot override risk.

## 5. Negative evidence and research response

Existing October PR9/10 later scenario:1000 initial,144 completed trades, net−5.910440%. Trade-grounded report has gross−1.622672 and roughly57.481729 modeled friction, net−59.104401. Thus even zero-friction fixed actions were negative. Short three-bar holdings/churn, weak gross edge and regime/exits are competing causes. Regime misclassification is a research hypothesis until matched intervention proves it. Entry-vs-exit optimality and actual broker execution were not tested. Audit read committed reports, not original captures, so these are reported historical results awaiting independently supplied private artifacts.

PR11's July shared scenario improved wick−11.345751% to wick+SMA−4.351814%,287→106 completed pairs. Cost stresses worsened returns;0 model calls/tokens. This is rule-filter loss reduction on known retrospective data, not neural learning or +5% proof. May–October outcomes are exposed. Keep these months for forensic development only. O11 tests preregistered feasible alternatives, fixed-action accounting and full-policy reruns separately; no hindsight maximum traded as an achievable missed gain. Avoided loss and missed gain use same capital, costs, availability and risk as observed decision. Report uncertainty and unidentified causes, preserve unsuccessful alternatives.

Five-group controls preserve existing Notion semantics: A full passive plus separately capped passive; B pinned EMA/RSI Freqtrade process; C FreqAI one LightGBM configuration; D FinRL PPO; Treatment deterministic Rule-Genesis and future neural Genesis separately. No inference that Freqtrade has one published ROI. License review before importing GPL code; separate optional process preferred. C/D synthetic pipeline first; real training rights separate from Binance backtest grant. Equal clock/cost/ledger/fills/calendar, warmup and training windows registered. Full passive exposure is labeled as unmatched reference, not silently equivalent risk. Ex-post capital matching descriptive only. Preserve private CSV `run_id,timestamp_open,timestamp_close,side,qty,ref_price,fill_price,fee_paid,pnl_net,equity_after,training_window_id`.

## 6. Three-day and longer-horizon performance contracts

Primary challenge: `R_net=(E_net_liq(t_end)-1000)/1000 >=0.05`,864 completed5m intervals,72h. E_net_liq includes costs/estimated closing liquidation; realized return separately. Completed trades count pairs; open position cannot be counted completed. Preserve no-trade0%, capped passive, full passive labeled exposure and frozen rule comparisons. $50 net on total1000 with100 max allocation is demanding: one static100 allocation would need roughly50% gain before costs, but active turnover/time path changes this relationship. Do not loosen cap, add leverage or redefine denominator to reach target.

ASAP execution algorithm: once all gates and any registered warmup pass, persist next future5m boundary t0; no first scored bar before registration. Collect864 consecutive intervals [t0,t0+72h), including every loss/cost/fault. Gap/corruption policy fixed beforehand; incomplete coverage invalidates challenge rather than skipping bad bars/extending deadline. Publish PASS/FAIL/INCONCLUSIVE/INVALID plus benchmarks/drawdown/exposure/costs and CIs only where justified. A single path can falsify the specified target in that path, not establish general profitability.

Longer-horizon profitability is a separately preregistered proposed30-day study, then enough new regimes/windows for risk-adjusted evidence and power. It is not a mandatory wait before engineering or a replacement of three days. No annualized Sharpe significance from864 serially correlated bars. Additional fresh independent windows required for positive expectancy inference; synthetic, historical, forward paper, demo and live never pooled as equivalent evidence.

## 7. Terminal, interfaces and failure behavior

Extend existing `terminal/src.js`, `paper-panel.js` and feed adapters; keep Canvas renderer, KLineChart prototype is not the production destination. Panels: market quality/provenance; opportunities with net uncertainty/abstain reasons; portfolio/exposure/fill costs; risk/kill state; research hypothesis/registration/receipt/evidence trust; separate founder scorecards. Signed read-only projections pass I03 schema; output cannot grant promotion/order authority. Local import still available and clearly unverified unless custody receipt independently verified. Latest-as-of/snapshot revision prevents late stale response replacing newer result.

O13 covers actual iPhone Safari and TV remote, touch44px, safe area, focus order, large text, no-hover and network recovery. Browser emulation is useful but not physical acceptance. Only reviewed authenticated gateway may enable LAN; default Vite remains loopback. Data outage/corrupt price: show stale/blocked, deny new fills, retain known accounting. Cost shock: rerun risk/net utility, cancel infeasible pending intents, record exposure. Kill during partial fill: stop remainder and reconcile. Rollback hides new panels/pins prior strategy/simulator but never erases executed paper ledger. E2E tests prove complete paths, not merely UI snapshots.

## Initial method recipes (proposed, freeze before results)

**O04:** Initial feature recipe: 5m log returns lags1/3/12, EMA20/50, RSI14 (Wilder seeded14 simple mean), ATR14 (Wilder true range), realized volatility std of last288 5m log returns (minimum288 contiguous samples), and 4h EMA20/50 using existing seed. Trend iff completed4h EMA20>EMA50 and close>EMA50; high-vol iff trailing288 realized-vol percentile exceeds80th percentile fitted on training prefix; otherwise chop. Priority high-vol then trend then chop; these are heuristic regime estimates, not truth labels.

**O05:** Initial exact recipes, frozen before outcomes: trend candidate = existing wick_sma_gate_v1 plus completed4h EMA20>EMA50 AND close>EMA50 (three-bar exit unchanged). Momentum candidate enters long when close/prior12-close-1 > 2*sqrt(12)*trailing288-return-std and completed1h EMA20>EMA50, exits after12 bars or close<EMA20; max100 notional and risk governor apply. Mean-reversion candidate only when not4h-trend and not high-vol, enters close<SMA48-2*population_std48 and RSI14<30, exits close>=SMA48 or12 bars. ATR stop2*ATR14 where supported by conservative simulator; no change to frozen baseline exit. All require full contiguous warmup; unsupported intrabar stop execution is conservative bound, never optimistic fill.

**O05:** Initial economic utility recipe: predicted net quote PnL lower95% bound minus0.5*estimated95% expected shortfall quote. Estimate from development-only matched signal outcomes with >=30 independent event groups; otherwise interval NOT_ESTIMABLE and abstain. Freeze bootstrap block length/seed before evaluation. Compare ranking versus unranked frozen family; no uncalibrated numeric confidence invented.

**O06:** Initial supervised forecast trial: features O04 fixed, target close[t+12]/close[t]-1 with13-bar purge/embargo minimum; linear Ridge alpha1 plus constant median-return baseline; optional LightGBM quantile0.1/0.5/0.9,31 leaves,max_depth5,n_estimators100,learning_rate0.05,min_child_samples50,seed1729,n_jobs1. No parameter search in first trial; any unsupported/version-dependent option blocks manifest until pinned compatibility smoke. Train/test UTC windows and rights locked before read.

**O07:** Initial liquidity model: maximum participation1% of observed eligible bar base-volume; if volume unavailable no new simulated fill. Market order adverse impact = halfspread + slippage5bps +10bps*(qty/(0.01*bar_volume))^2, plus10bps per-side fees, all coefficients preregistered assumptions; partial fill capped to participation, remainder expires after one interval. Do not use full future fill-bar volume as decision-time known: it constrains simulated execution ex post, labels liquidity as modeled and never feeds the decision. Tick/lot rounding from verified instrument spec; unknown spec blocks paper admission.

**O10:** Independent B recipe proposed by this campaign (not claimed from Notion): 5m EMA20/50 seeded SMA, RSI14 Wilder; enter when prior fast<=slow and current fast>slow AND RSI>50; exit fast<slow OR RSI<40; no leverage/shorting, next contiguous open,120-bar warmup, no ROI/timing optimization. Pin Freqtrade release/commit and container digest during dependency review before any scoring; license/runtime mismatch is a blocker, not license to invent a different control.

**O10:** Initial C: same fixed O04 feature list,12-bar return target, LightGBM regressor31 leaves,max_depth5,100 trees,learning_rate0.05,min_child_samples50,seed1729,n_jobs1. Fit on chronological development only; one retraining per registered walk-forward origin, count actual optimizer/fit cycles; enter if predicted return > full modeled roundtrip cost, exit <=0 or12 bars. D: PPO MLP64x64, discrete FLAT/HOLD/LONG, observations same normalized O04 features plus holdings/cash, reward per-step net equity delta/initial1000, costs/risk via common simulator; gamma0.99,gae_lambda0.95,lr3e-4,n_steps256,batch64,n_epochs10,clip0.2,entropy0,seed1729,total_steps10000 synthetic smoke cap. Freeze software/config before any result; real-market training blocked absent rights.

