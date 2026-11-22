# Genesis FEAT01: authorized open-source adoption and talipp implementation pilot
Date: 2026-11-23 · Status: isolated research integration, NOT an upstream GitHub fork or promoted production feature.

## Founder authorization, scope, and separation

The founder authorized evaluation/forking/adoption of the shortlist of public code sources previously reviewed and provided screenshots of four additional public repositories. Authorization to adopt code is **not** authorization to ingest restricted market data, run brokers, change production, use funds, buy services, reveal credentials, or discard scientific safeguards.

The GitHub connector used for this engineering task has code, branch, PR and CI read/write tools but **does not provide an actual create-fork or star-repository API**. Therefore NO actual upstream GitHub forks or stars were performed. We implement a narrow pinned-source adapter and expose the remaining fork step for the engineer's authenticated CLI:

    gh repo fork nardew/talipp --clone=false --remote=false

That creates a separate repository under the authenticated user's GitHub account if permitted, *not* a folder inside AION-GENESYS. Do not automatically fork or clone the other large projects without a specific improvement to integrate and a versioned security+license review.

## Original selected upstream: talipp

Source: https://github.com/nardew/talipp
License: MIT, verified repository LICENSE, setup.py and dependency list
Version: 2.7.0
Frozen upstream source commit: f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5
Dependencies: upstream requirements.txt empty as of inspected commit
Usage: optional research-only SMA and EMA calculation from **validated completed synthetic bars**.

Research code:
- genesis_knowledge/market_replay/upstream_indicators.py
- tests/research_math/test_upstream_indicators.py
- scripts/benchmark_talipp_adapter.py
- .github/workflows/genesis-upstream-indicator-pilot.yml

No upstream source code vendored. Python imports talipp only for the explicitly selected talipp backend, and only under synthetic-owned source rules. The repo's core Decimal cash ledger and risk governor are unchanged. talipp floats are **indicator features only**; they are not authoritative cash/PnL/fill prices.

### Integration contract

Owned-synthetic complete 1-minute OHLCV with observed-after-close timestamps, exact UTC alignment, source/instrument tags and SHA256 row lineage
 -> 1-minute completed snapshot + 5-minute completed aggregation only at full 5m boundary + 1-hour completed aggregation only at full hour boundary
 -> SMA5/EMA5 from either native Python or optional pinned talipp
 -> 20-bar PRIOR high/low and simple >10bps post-close LONG_BREAKOUT **hypothesis** using only previous complete frame highs
 -> read-only bridge to existing research_math.dual_speed_router.decide_speed, with proper cost/rights/capital and expiration checks.
No valid pre-outcome calibrated gross forecast -> ABSTAIN; externally supplied forecast in tests is flagged UNVERIFIED, not model inference. The bridge emits no orders, calls no model, updates no memory or risk, and never reads protected final holdout.

The adapters reject timestamp gaps, duplicates/reorders, partial observations, off-boundary starts, out-of-range OHLC and invalid volume before mutating state. Streaming initial boundary must be an exact UTC hour: this is an explicit V1 limitation; a source that begins mid-hour needs warmup/partition handling in the later feature pipeline.

### Test and benchmark gate

CI installs talipp from the **exact Git commit** with pip --no-deps on an isolated GitHub Actions Python 3.12 runner; this is an explicit user-authorized integration trial, not a general package auto-upgrade or third-party setup script.

Run existing research math tests alongside new negative cases, then benchmark 10,000 fixed owned-synthetic events **after 200-event warmup** on each backend. Report:
- exact result parity for 1m, 5m and 1h SMA/EMA, source hashes, as-of time and signal class
- count of emitted complete frames, 0 partial-hour future features
- execution veto and no-broker/no-model-call invariants
- p50, p95, p99 and summed update times for native vs talipp on the GitHub runner CPU.
Do not claim a performance improvement unless the recorded numbers show it. Do not claim those timings are iPhone/TV or exchange latencies.

## Review of four additional founder-supplied GitHub screenshot references

All exist as public GitHub repositories. GitHub API returned NO SPDX license metadata for the first three, so treat their code as all-rights-reserved until permission is established; public GitHub code does not automatically grant redistribution rights.

| Repository | Findings from README and source | Decision |
| --- | --- | --- |
| https://github.com/alexseveringhaus/market-neural-network | AAPL daily-price Dense, LSTM, Attention, Ensemble. README reports held-out test accuracies 41-49%, AUC ~0.5; ensemble replay +0.77% vs passive +2.38%. It explicitly documents overfitting. | Retain as NEGATIVE research and evaluation case. No copy or trading claim; GPL/license status not identified. |
| https://github.com/binarymind08/-market-predictor | LSTM + FastAPI/WebSockets + React dashboard demo, yfinance source, advertised BUY/SELL signals. No independently verified economics, timing, or live order receipts. | UI/WebSocket research reference, no copied source pending license/trace/safety. |
| https://github.com/udityalaad/Stock_Market_Prediction_Using_RNN | Three recurrent models including GRU/LSTM, older daily company-stock forecasting; >80% accuracy appears in repo description but is not verified net trading return. No SPDX license metadata. | Teaching/reference only; no imported model/data. |
| https://github.com/taleblou/DecisionTrees-Price-Prediction | MIT. README publishes high R2 on normalized prices. Actual main.py fits MinMaxScaler on full 1000 observations before time-slice scoring and invokes model.predict on Y_test true target values rather than X_test feature values. This invalidates the claimed out-of-sample predictive evaluation. | HIGH-PRIORITY NEGATIVE LEAKAGE FIXTURE idea, DO NOT implement its predictor. |

The screenshots are useful evidence of engineering design options, not permission or scientific proof. An 80% direction-accuracy claim would require chronological unseen evaluation, calibrated confidence, baseline return, costs, stop/exit rules, independent ledger and distribution shift tests.

## Existing shortlist adoption status

- Polars (MIT): offline validated batch aggregation; P2, pinned dependency benchmark after talipp pilot, no giant fork.
- hftbacktest (MIT): p99/queue/latency microstructure study only with authorized L2/L3 data, not screenshots or 1m OHLC alone.
- Pydantic AI (MIT): bounded typed System 2 correction proposals, not synchronous hot-path model.
- Lightweight Charts (Apache-2.0): TV/iPhone optional overlay, preserve existing terminal and browser golden output.
- CCXT (MIT): read-only market data adapter only with source rights, not a broker-trading authority or implicit eToro connectivity.
- Langfuse tooling: genuine slow model trace and eval if privacy/deployment/terms permit, not independent scorecard signing.
- Freqtrade GPL-3.0, Nautilus LGPL-3.0, AGPL backtesting.py, unclear vectorbt/hosted server licenses: do not vendor into private production without separate review.

## Deliverable status and next step

THIS PR implements a narrow, meaningful streaming-source-to-router adapter with pinned optional upstream library and timing test. It does NOT deliver full FEAT01 model inference, actual market data, executed paper fills, terminal UI, actual forks, model learning or the +5% goal.

Codex FEAT01 #82 can build on this by adding authorized 1-minute quote ingest and independent paper fill evaluation in an isolated integrating PR. Maintain fresh exact-source and CI head checks: this pilot may remain draft independently of the Codex campaign.
