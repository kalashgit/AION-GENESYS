# BTC MARKET GEOMETRY — founder six-chart hypotheses and causal implementation

Date: 2026-11-23. Stage: Market-geometry prototype, **not** a trading strategy return, model training, historical fill or live signal. Branch: research/genesis-btc-geometry-market-20261123. Connect to MTRUTH-01 PR77, P0 MTRUTH-02 issue78, scientific campaign issue75.

## Founder evidence: six uploaded Bitcoin charts, in screenshot order

These are price **ruler measurements** visible in screenshots supplied by the founder. Do NOT represent them as a dataset of OHLCV candles or as proven entry/exit prices. The ruler is drawn manually and may run backwards across the chart. Timeframe appears 1h where bar counts and durations correspond; not independently verified. The source instrument, execution venue, spread, orderbook state, available quantity and legality of shorting cannot be recovered from pixels.

| Screenshot | Ruler price levels | Label | Bars shown | Hypothesis | Long/flat accounting |
| --- | --- | --- | --- | --- | --- |
| 1 | 61,259.41 → 55,668.68 | −9.13% | 46 | sharp bearish downswing with reversal attempts | cannot claim long profit from downward span |
| 2 | 65,636.88 → 64,369.63 | −1.93% | 72 | congestion / repeated lower-high attempts then downside | short research separate; current long-only policy cannot monetize downside |
| 3 | 64,397.61 → 65,249.23 | +1.32% | 8 | local range support-to-resistance rise | small gross room; must clear full cost |
| 4 | 76,947.70 → 80,630.15 | +4.79% | 74 (tool ruler backwards) | impulse / relief rally near multi-day levels | potential long room, entry trigger unverified |
| 5 | 55,667.37 → 61,202.01 | +9.94% | 5 | deep reversal and strong upward impulse | meaningful after-cost upside if captured early |
| 6 | 61,190.90 → 64,415.26 | +5.27% | **0** | upward vertical price ruler without elapsed-bar evidence | NOT a temporally demonstrated trade or usable round trip |

**Important source subtlety**: the red 1.93% is a *bearish price range*, not automatically a +0.93% portfolio gain, and the large 5.27% measurement displays 0 bars elapsed. Both can motivate hypotheses but cannot be counted as executed trades.

## Math: full-range upper bound, not expected performance

Original founder experiment: $1,000 portfolio, maximum $100 new long/flat notional, no leverage, 10 bps fee per side, 5 bps slippage per side, 10 bps full spread. For an illustrative perfectly captured **bullish** move m:

  theoretical PnL = 100 * [(1+m) * ((1−0.001)^2/(1+0.001)^2) − 1].
  portfolio percent = theoretical PnL/$1,000 ×100.

For 1.32% bullish price gain, ≈$0.92 after costs, ≈0.092% account gain; for 4.79%, ≈$4.37/0.437%; for 9.94%, ≈$9.50/0.950%. These assume hindsight capture of the entire ruler span; any delayed breakout entry, unfilled order, worse execution, wrong direction or stop loss reduces them. A 1.93% **hypothetical** favorable bullish move would contribute ≈$1.52/0.152% to the account, not 0.93%, but screenshot #2 shows bearish movement, and cannot be credited to the locked spot-long model.

**Core distinction**: repeated volatility is *supply of retrospective price movement*, not a calibrated conditional edge. We must test whether an as-of detector enters at t+1 open on the right side and retains enough movement to pay 0.4008012% price-move break-even.

## First implemented causal feature pipeline

Code: research_math/market_geometry.py

Input: a sequence of at least 25 complete, 1h time-ordered OHLCV candles with source rights tag and observed cutoff. All candles must be contiguous UTC-aligned with coherent OHLC and nonnegative volume. The last completed 1h bar must end exactly at the observation cutoff. Source mode limited to OWNED_SYNTHETIC or RIGHTS_REVIEWED_PERSONAL_HISTORICAL_BACKTEST. The latter is a tag, NOT proof of rights; any real importer must check original source grant, hashes, venue, product and permitted purpose before invoking.

Outputs (versioned, immutable read-only feature vector):
- prior 24h exact range high and range low; lookback range width percent;
- **compression** if previous range width <=6% (provisional, to be registered rather than optimized on test labels);
- eight-hour-block higher-lows and lower-highs polarity, no future values;
- UPSIDE_BREAKOUT_CANDIDATE if new completed close is > prior high +10bps and bullish within a compressed prior range;
- DOWNSIDE_BREAKDOWN_CANDIDATE for closed bearish breakdown, explicitly SHORT_STUDY_OUTSIDE_LOCKED_LONG_ONLY_POLICY;
- SUPPORT_REJECTION_WATCH if a completed positive candle probes within 35bps of prior support and closes above the vicinity;
- NO_QUALIFYING_CLOSED_BAR_PATTERN otherwise.

All threshold values are DEVELOPMENT hypotheses, not empirically supported optimized hyperparameters. The classifier does NOT use screenshot-specific fitted indicators or hidden future outcomes. It outputs neither order nor true success probability. It cannot turn a signal into PnL without next-open execution plus a separately audited risk/exit/market simulator. A bullish reversal below prior resistance might remain a watch until later confirmed; this tradeoff between missing early moves and avoiding false positives is the actual experimental question.

## Concrete next market-grounded experiment, without rights bypass

### R01 — Historical source adapter / matching
1. Select one approved BTC market data source for **personal nonproduction rule-based historical backtesting** and commit its exact terms, instrument, timeframe, timezone, archive identity, source hashes and attribution. The established Binance Vision profile permits personal historical backtesting only, explicitly no ML training, signals for live execution, commercial trading data product or redistribution. The official terms: https://github.com/binance/binance-public-data/blob/master/TERMS_AND_CONDITIONS.md . Do not treat such rights as sufficient for Qwen/Genesis training or live monetization.
2. Inspect archival OHLC structure and timestamp regime, aggregate 12 consecutive 5m candles into exactly one completed 1h OHLCV, accounting for gaps, corrected records, price scale and available windows. Reuse existing rights-reviewed Genesis parser and never re-label screenshots as vendor-proven market bars. Do NOT splice screenshot instrument prices into Binance series.
3. Extract the exact specified November 2026 dates / hours for comparable market observations, **provided the underlying historical dataset is genuinely available and licensed**; screenshots alone cannot supply chronological bar/trade labels. Keep earlier candidate feature windows strictly before decisions and later evaluation windows entirely separate.
4. Export timestamped as-of feature receipts with PRIOR support/resistance boundaries, breakout triggers, nearest stops and forecast-conditioned room. Compare signal quality on untouched follow-through after t+1 open; never score peak-to-trough image ruler directly.

### R02 — Independent after-cost execution and false-signal decomposition
- Use one $100 capped long-only position, $1,000 initial equity, strict next bar open, one position, no leverage; exact 1x/2x/5x execution fees/spread/slippage, additional market-impact stress and order minimums when grounded.
- Pair each signal with a registered deterministic exit policy; without an exit, even a correct direction indicator is not a trade. Compare against cash, capped passive, frozen old Genesis strategy, and rejected false breakouts.
- Record each candidate's seen-as-of observations, outcome truth, side, gross move actually captured, net dollar trade PnL, expectancy, profit factor, equity curve/MDD, fill reference and inferred execution deviation, turnover and the exact return contribution to +5%.
- **NO short credits** under the original long/flat protocol; short capability would require a separately registered instrument, borrowing/funding, margin/short-sale costs and risk gates.

### R03 — Outcome-grounded Genesis learning
- Produce primitive YES/NO/UNKNOWN truth labels from real read-only cost-audited trial outcomes; before a scored outcome, Genesis cannot see future labels.
- One-factor hypothesis: breakout confirmation threshold +10bps vs a preregistered alternative while source/cost/seed/risk/exit remain frozen. Or test a higher-low filter with/without it. Capture missed movers and false positives; report all trials and negative results.
- Run authentic pinned local model inference only on data permitted for AI modeling, with reviewer-approved memory correction. If market-data training rights are absent, restrict to **owned synthetic learning** and use permitted real source solely for read-only human-facing or deterministic personal backtest analysis as specifically allowed. Do not invent learning receipts.
- Only after independent, sealed confirmatory evaluation report >=10/15 worlds each +5%; do not retune worlds/holdout based on screenshot hindsight. The harder >=14/15 IID one-sided confidence-bound criterion remains separate.

## Current executable acceptance
- Sixth screenshot's zero-bar vertical ruler must never be treated as a completed trade.
- Bearish 9.13% and 1.93% spans cannot become an authorized positive long-only PnL claim.
- Tests reject incomplete hourly bar, gaps/duplicate timestamps, negative volume, malformed OHLC, stale future cutoff, unsupported source rights and fake promoted signals.
- A synthetically constructed bullish breakout must produce a **candidate**, never a fill or +5% claim. Rejected bearish pattern cannot issue long order.
- Research artifact preserves numeric screenshots annotations only, without redistributing original screenshots or purported vendor market data.

No production merge, model training, live trade, paid compute, research holdout opening or proprietary product authorization.
