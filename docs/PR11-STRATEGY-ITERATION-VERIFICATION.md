# PR11 — Run 3 measured strategy iteration verification

Work branch: `feature/pr11-profit-efficiency-iteration`, existing draft #11 stacked on PR10 `c231c15bca83294d20a9833892a0e43fef8094c9`. Started clean at `4ca82edfff5ec07dcfabc0c9774a7a1883fbdb28`. Existing Run 3 registration and two-control amendment are unchanged. No merge/deployment.

Protocol and adversarial contracts were committed at `09dc819` before real-price evaluation. Exact strategy/scoring/profiler source lock committed at `7212b4b` before the first real read. UI/further tests: `6e78a82ca3bdcf7353832da939bc585ec78996b5`. No strategy parameters or candidate/replay implementation changed after scoring began. A process-memory instrumentation defect was corrected after the first batch, with a complete profiling rerun and preserved original outputs. Memory correction and replay-hash-verified reprofile were registered in `bb635a4` before the corrected batch; no return/trade outcome changed. Final transport SHA and exact-head CI are recorded in PR #11.

## Metric contract and comparability

Founder equations in `GENESIS-FOUNDER-METRICS-CONTRACT.md` are authoritative: R_pct = (ending/starting − 1) × 100; completed entry+exit pair = one trade; LE A = return change / one registered strategy iteration (percentage points/iteration); the three parallel candidates each branch one version step from their frozen predecessor, not three sequential iterations; LE B = 1 − late loss / early loss, with loss=max(0,1000−ending USDT), null when early loss=0. These are separate from the provisional weighted engineering composite.

Run 1 PR9 → Run 2 PR10 truth: same original October window/rule, −5.910440% → −5.910440%, 144 → 144 completed round trips, LE A=0 pp/iteration, LE B=0%, broader strategy efficiency NOT MEASURED. Evaluator improvements were not strategy learning.

Run 3 uses a NEW shared scenario: each whole monthly archive supplies 50 complete UTC-aligned 4h bars (2,400 5m bars / 200 hours) to prewarm every rule; start flat afterward, first submitted decision after the first scored 5m close, fill only the next contiguous 5m open. Month-end positions remain open and use modeled net liquidation equity. All nine rules have identical scored timestamps, 1000 USDT capital, max 100 USDT entry, one long/flat position, no leverage, fee 10 bps/side, slippage 5 bps/side and full spread 10 bps at 1×; 2×/5× multiply all three. Actual spreads and broker fills were not observed. SIMULATED_NOT_ETORO.

The same-data frozen Run 2 strategy is RECOMPUTED in this shared scenario; its new numbers must not be substituted for the preserved original PR10 windows. Wick variants compare with frozen wick; hysteresis compares with preceding SMA10/30. Primary headline was preregistered as July wick_sma_gate_v1, not selected for best returns after scoring.

## Registered rules and implementation

- `wick_sma_gate_v1`: original wick only with completed contiguous SMA10>SMA30 and close>SMA30; unchanged three-bar exit.
- `wick_cooldown_v1`: original wick/exit; after exit fill E no BUY until decision close >= E+12×300 seconds. Suppressed signals are counted.
- `sma_hysteresis_v1`: 30-bar warmup. Enter fast>slow AND close>slow×1.001; exit fast<=slow AND close<slow×0.999; otherwise hold. Exact bands/exits locked before outcomes.
- Independent controls: EMA20/50 seeded by first-N SMA then alpha=2/(N+1); and prior-20-high close breakout / prior-10-low close breakdown. Controls only decide after completely closed UTC 4h buckets containing exactly 48 consecutive valid 5m bars. Mixed identity/conflicts reject; incomplete/gapped buckets never invent a candle. Channel excludes current 4h highs/lows. Controls do not become Genesis versions.

Isolated arithmetic adapter preserves original PR9 modules/PR10 protocol and source hashes. Numerical parity tests compare frozen wick/SMA/hold/cash at all three stresses including equity curves, P&L, fills, costs and reasons. Streaming signal interface takes only one completed observation and current position state, not labels or future bars. No external engine installed. Lean EMA implementation was inspected via connected GitHub (blob `b934c208e8845fa1cad745bb7550cf48174460b9`); compatible seed/alpha pattern, no wholesale source adoption. Zero new production dependencies.

## Actual historical results

July/August are DEVELOPMENT; September/October EXPOSED_DIAGNOSTIC. May/June were UNINSPECTED_RETROSPECTIVE at preregistration, then exposed at their actual read. All are retrospective, not secure prospective/independent evidence. December was neither read nor fetched. No outcome retuned any rule.

Net portfolio return at 1× assumed costs (percent; each window resets to 1000 USDT):

| Month | Frozen wick | SMA | Wick+SMA | Cooldown | Hysteresis | 4h EMA | 4h Donchian | Capped hold | Cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-07 | -11.345751 | -6.344367 | -4.351814 | -7.786983 | -4.647099 | -0.101049 | -0.534380 | -0.057089 | 0.000000 |
| 2026-08 | -8.334504 | -3.604040 | -2.865132 | -5.713634 | -1.906997 | 1.917033 | 1.392082 | 2.054077 | 0.000000 |
| 2026-09 | -9.798445 | -5.887283 | -3.494340 | -6.302572 | -3.799799 | 0.256759 | 0.363588 | 0.486544 | 0.000000 |
| 2026-10 | -11.066644 | -5.928371 | -3.914355 | -7.931809 | -4.338182 | -0.407965 | -0.878586 | -0.649182 | 0.000000 |
| 2026-05 | -10.710413 | -6.291389 | -3.967134 | -7.370677 | -4.414261 | -0.432242 | -0.449767 | -0.870569 | 0.000000 |
| 2026-06 | -9.798229 | -5.441781 | -3.374825 | -6.705873 | -4.340555 | -0.463441 | -0.325143 | -0.742866 | 0.000000 |

Candidate cost sensitivity and actual completed round trips (entries/exits shown; open entries are not completed trades):

| Month | Candidate | 1× % | 2× % | 5× % | Entries / exits | 1× max DD % |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 2026-07 | wick_sma_gate_v1 | -4.351814 | -8.565982 | -21.107951 | 106 / 106 | 4.351814 |
| 2026-07 | wick_cooldown_v1 | -7.786983 | -15.660097 | -39.091610 | 198 / 198 | 7.793311 |
| 2026-07 | sma_hysteresis_v1 | -4.647099 | -8.580647 | -20.287450 | 99 / 99 | 4.676040 |
| 2026-08 | wick_sma_gate_v1 | -2.865132 | -5.927549 | -15.041743 | 77 / 77 | 2.865132 |
| 2026-08 | wick_cooldown_v1 | -5.713634 | -11.599014 | -29.114749 | 148 / 148 | 5.713790 |
| 2026-08 | sma_hysteresis_v1 | -1.906997 | -5.332521 | -15.527372 | 86 / 86 | 2.143697 |
| 2026-09 | wick_sma_gate_v1 | -3.494340 | -6.993368 | -17.406976 | 88 / 88 | 3.502891 |
| 2026-09 | wick_cooldown_v1 | -6.302572 | -12.744484 | -31.916537 | 162 / 162 | 6.320044 |
| 2026-09 | sma_hysteresis_v1 | -3.799799 | -7.377448 | -18.025044 | 90 / 90 | 3.799799 |
| 2026-10 | wick_sma_gate_v1 | -3.914355 | -7.691148 | -18.931424 | 95 / 95 | 3.924455 |
| 2026-10 | wick_cooldown_v1 | -7.931809 | -15.644664 | -38.599223 | 194 / 194 | 7.941909 |
| 2026-10 | sma_hysteresis_v1 | -4.338182 | -8.073363 | -19.189795 | 94 / 93 | 4.345637 |
| 2026-05 | wick_sma_gate_v1 | -3.967134 | -7.983237 | -19.935735 | 101 / 101 | 3.967134 |
| 2026-05 | wick_cooldown_v1 | -7.370677 | -14.966011 | -37.570812 | 191 / 191 | 7.370677 |
| 2026-05 | sma_hysteresis_v1 | -4.414261 | -8.189058 | -19.423395 | 95 / 95 | 4.429162 |
| 2026-06 | wick_sma_gate_v1 | -3.374825 | -6.794490 | -16.971901 | 86 / 86 | 3.445297 |
| 2026-06 | wick_cooldown_v1 | -6.705873 | -13.824819 | -35.011820 | 179 / 179 | 6.719878 |
| 2026-06 | sma_hysteresis_v1 | -4.340555 | -8.155567 | -19.509587 | 96 / 96 | 4.369971 |

July founder metrics (all three registered candidates, no winner selection):

| Candidate / prior rule | R_pct % | Prior R % | Δ pp = LE A pp/iteration | Trades / prior | LE B loss reduction % | Separate efficiency % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| wick_sma_gate_v1 / genesis_wick | -4.351814 | -11.345751 | 6.993937 | 106 / 287 | 61.643670 | 38.617821 |
| wick_cooldown_v1 / genesis_wick | -7.786983 | -11.345751 | 3.558767 | 198 / 287 | 31.366523 | 21.850661 |
| sma_hysteresis_v1 / sma_10_30 | -4.647099 | -6.344367 | 1.697268 | 99 / 146 | 26.752364 | 38.619375 |

Primary July cost identity: identical-signal/quantity gross -1.205218 USDT − fees 21.156460 − half-spread 10.578229 − slippage 10.578229 − open liquidation costs 0.000000 = net -43.518136 USDT. Residual `-0.000000000000000000000000000000000000309420879856750000`; exact private ledger audit, not inferred from cost totals alone. 0× diagnostic is not executable.

Capital matching and day-block paired bootstrap are descriptive only. Controls are ex-post downscaled to the minimum positive time-weighted marked capital exposure, never levered up; this is not volatility risk parity. Each private feed includes scaled returns, DD and paired bootstrap vs cash/hold/SMA, fixed seed 1010, 1000 resamples, null under 10 blocks. Partial days retained; cross-day dependence, multiplicity and weak power limit intervals. No Sharpe, annualization or probability-of-profit was invented.

## Measured signal work and provisional efficiency

Five fresh subprocess repetitions per rule, alternating forward/reverse order, one unmeasured warmup pass per subprocess. Same input/window, costs, initial capital, runtime and machine. Actual position state follows each rule’s same-cost ledger; future outcome values are not passed to signal. Signal measurement excludes accounting/replay; CPU includes timer-loop overhead. p50/p95 below are medians across repetitions; maximum is maximum observed. Peak RSS is fresh-process whole peak including imports and the identical prepared input, not incremental strategy allocator usage. Linux post-exec VmHWM supplies process-local peaks; ru_maxrss inherited the parent high-water mark on this host, so the original RSS/composites are superseded. All nine rules in all six windows were reprofiled with five alternating repetitions; all original replay output hashes were reverified unchanged. Old reports remain private, and the terminal pins the corrected implementation to reject superseded reports. Host contention/allocator noise is retained; these values are not deterministic invariants or controlled hardware benchmarks. Local browser/test work overlapped some research phases.

Operations are explicit weighted signal-event/input-visit counters (including baseline summation visits and 4h high/low/volume visits), not exact Python bytecode/CPU instructions or every list-copy operation. Raw CPU is separately measured. Model clients/tokenizers were never invoked: observed model calls=0 and tokens=0 for every rule, not missing; 0/0 model savings excluded from resource component. Assistant engineering tokens/effort were NOT MEASURED.

July signal telemetry, same 6,528 scored bars per repetition:

| Rule | p50 ms | p95 ms | max ms | CPU s/10k | Peak MiB | Work events/10k | Model calls/tokens per10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| genesis_wick | 0.003554 | 0.004194 | 0.572305 | 0.039334 | 29.789062 | 213621.323529 | 0.0 / 0.0 |
| sma_10_30 | 0.006174 | 0.006903 | 0.404660 | 0.071956 | 29.769531 | 430000.000000 | 0.0 / 0.0 |
| wick_sma_gate_v1 | 0.003965 | 0.004972 | 1.440007 | 0.046314 | 29.781250 | 262699.142157 | 0.0 / 0.0 |
| wick_cooldown_v1 | 0.003528 | 0.004113 | 2.457305 | 0.041963 | 29.792969 | 213174.019608 | 0.0 / 0.0 |
| sma_hysteresis_v1 | 0.001255 | 0.001599 | 0.130538 | 0.017380 | 29.777344 | 130000.000000 | 0.0 / 0.0 |
| ema20_50_4h_long_flat_control_v1 | 0.005361 | 0.006812 | 0.546243 | 0.069396 | 29.812500 | 112291.666667 | 0.0 / 0.0 |
| donchian20_10_4h_control_v1 | 0.005361 | 0.007398 | 3.024312 | 0.069577 | 29.804688 | 116250.000000 | 0.0 / 0.0 |
| buy_hold | 0.000561 | 0.000643 | 0.128560 | 0.008850 | 29.746094 | 40000.000000 | 0.0 / 0.0 |
| cash | 0.000543 | 0.000638 | 0.127117 | 0.008819 | 29.753906 | 40000.000000 | 0.0 / 0.0 |

Composite = 100 × (0.50×return_progress +0.20×entry_reduction +0.15×latency_reduction +0.10×resource_savings +0.05×path_savings), with return denominator max(abs(prior R_pct),0.01). Resource savings averages CPU/RSS and only nonzero-baseline model work. All weights/units were preregistered. Missing data gives NOT_MEASURED; incompatible/small workload gives INCOMPARABLE; inactive/cash rules cannot earn learning success. Negative contributions are retained and scores are not clipped.

Primary components: `{"entry_reduction": 0.6306620209059234, "latency_reduction": -0.1855030996661898, "path_savings": -0.22974213349396214, "resource_savings": -0.08859970452585589, "return_progress": 0.6164366999111932}`. Eligible resources: `['cpu_seconds_per_10000_bars', 'peak_rss_mb']`. Composite **38.617821%**, **DIAGNOSTIC_EFFICIENCY_GAIN**, NOT validated trading learning. All three July candidates still lost after costs. The +95% efficiency aspiration was not demonstrated by this primary experiment; +67% net horizon remains undefined.

Controlled prepared-observation → first decision is the timed first signal invocation, not acquisition/parsing, network/chart latency, queue delay or broker execution. Time to insight and replay/accounting cost are separate:

| Month | Scored / prewarm bars | 20× replay wall s | 20× replay CPU s | Profiling wall s | Analysis job wall s | Primary first-decision ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-07 | 6528 / 2400 | 126.417792 | 126.216964 | 10.060507 | 150.910311 | 0.006754 |
| 2026-08 | 6528 / 2400 | 154.724634 | 133.091071 | 9.974736 | 180.505280 | 0.005560 |
| 2026-09 | 6240 / 2400 | 145.582498 | 127.706883 | 9.777154 | 168.775801 | 0.005359 |
| 2026-10 | 6528 / 2400 | 125.257734 | 124.771029 | 10.170833 | 149.885303 | 0.007175 |
| 2026-05 | 6528 / 2400 | 131.762253 | 131.386070 | 10.585155 | 157.455799 | 0.005466 |
| 2026-06 | 6240 / 2400 | 124.569078 | 124.196251 | 10.484301 | 149.452260 | 0.005494 |

Full registered job through final analysis: 1030.943s (includes reads/checksums, all 20× replays, signal profiling and analysis; summary/CSV final write excluded). The total includes the original job and complete instrumentation-correction pass; corrected per-month profiling times are listed separately. No time-to-insight speedup vs a prior whole job is claimed: Run2 lacks comparable job profiling. Raw per-repeat measurements and timer-pair floors remain in private feeds.

Engineering overhead: changed non-test Python/JS source LOC, additions/deletions relative to starting PR11 registration head, measured below; informational and not rewarded by deleting tests. Zero new production dependencies. Duplication of the locked importer/ledger is intentional isolation; no modification of frozen source pins.

Changed non-test Python/JS LOC: **+631 / −0**; no engineering-time savings measurement.

## Inputs, hashes, trials and local evidence

Exactly three candidate hypotheses + two independent new controls + four frozen controls; no parameter search. With six months and three declared friction stresses there are 162 rule/month/stress scenarios, repeated 20× =3,240 full replays; stresses are declared sensitivity comparisons, not additional candidate tuning. Profile: 9 rules × 5 fresh subprocesses × 6 months =270 measured repetitions in the final corrected batch, plus 270 original repetitions retained but superseded because RSS was contaminated; each preceded by one warmup pass. The 3,240 replay executions are reproducibility checks, not independent market samples. Replay hashes cover decisions, fills, curves and all stresses, excluding timings. Per-run append hash-chain records every trial, attempted read, admitted input/receipt hash and outcome exposure; same-user files are not sealed custody or global access controls.

Prior July/August/September captures were checksum/receipt reverified against original PR10 protocol; October ZIP/checksum/plan reverified via frozen PR9 importer. Only May/June fetched new official ZIP+CHECKSUM pairs with explicit `--accept-vision-terms`; no substitutes/retries/paid providers. Newly fetched files remain private and actual receipts were not backdated. The six verified archives contain **52,992 bars**: **17,568 newly fetched** May/June bars, zero missing intervals in every archive. The shared scenario scores **38,592 bars**, with 14,400 prewarm bars excluded from portfolio returns.

| Month | ZIP SHA-256 | Raw CSV SHA-256 | 20/20 output SHA-256 | Actual receipt UTC |
| --- | --- | --- | --- | --- |
| 2026-07 | `425f6e1a0de85dc99d8a7f17924bcb210c8f92100fb71e5993e1d197577b7053` | `6ed048c0379bfb0d99d228468db6cb09aca23a9e327b1c006e50b6be8834beaa` | `1cf8627603f4a945e4801dbf1dbe38caa57fbea93baa5ace24848325df09f0b1` | 2026-11-22T08:22:27Z |
| 2026-08 | `85b174d0c091ab904341f1cce2f31fd88ebd0f10631678238756aa72d5d9897a` | `f5a3a0c28b9d9aeb0634bf16512724e2c1e26bb164532ebb40e43d71846d745a` | `031a2cd3d61ef9a5165b52102fd1ea7058ca2833b0e76b6e7104621bf0cc79a8` | 2026-11-22T08:22:45Z |
| 2026-09 | `4106fc73698fd1851b1821cd0293adc6304f86f0c2e72244e15c41f63c2bde08` | `1d247fbac7d53836b56b9b0a754180b8b5d8a89026aae3df58bcd9de78cd0746` | `55148b927333a0dcd26c1accdadb9d186565a19a9e09be5cc8be4736b4214bf9` | 2026-11-22T08:23:02Z |
| 2026-10 | `c7f1aaa8f8b709eab248d447c8f54e60dfc2134909db6fe9ec31408fd8d63490` | `3224c02a29db598de7dff7d11486f98361e3f4f8002aca56207bcaff8a481b2b` | `d0915369525c50935341ca9e67e710c8dd8759e4149021bb7e6bf8904b1bb035` | 2026-11-22T03:12:42Z |
| 2026-05 | `06525e8a806eb976d9a9e1e71ccd324033e7cb95f69c8c9b8adf8265ac1e0194` | `c84ef9198839e8491b66ea5caa1be43d92b30b356a8b85c99fae12c35248e752` | `420b8fdd107f65f50a97b19f291eecdf57db6ecdbae82e8d2077ab7838037df2` | 2026-11-22T10:42:46Z |
| 2026-06 | `963dd95de6dc9c49727d1c3fb8c4746a22709b2f2abc014f088cdf4571be3b3b` | `e05c0df9f00903c8c0a45bc9f53720e781aed250bcec4c41511a30c2ce84bb6e` | `f959c53573d258c1c203e4613383e8140c80e2cf2b1f41dd3a4e92c3d039a696` | 2026-11-22T10:45:25Z |

Protocol SHA-256 `cfaed27eb79e7b9d86d6e78dc42e61922692b4ccf2953b9eadbcd334867c3097`. Registration bytes `2ead4db943084228b046f62898f5c90328fefa406232ac303e48657d7fd4b1b5`; amendment bytes `b559de0ca1f08193df163af63a508403a5836938336095a7f3a130d29698c6d4`.

Implementation SHA-256 pins:

- `genesis_knowledge/strategy_iterations/__init__.py`: `e22a924748e2a0eafa1241f8552662defc455953d2618c4d92fbc2256bbfcdbe`
- `genesis_knowledge/strategy_iterations/archives.py`: `0b23a8448a2abe254538ef89099378d5e8ecedfb7f63cfcecaa79f062a0bde7d`
- `genesis_knowledge/strategy_iterations/profiling.py`: `0d36880f83ec8e6e6331bf26056f6bc8f7ff48bafd5923b7fed291822723ca8f`
- `genesis_knowledge/strategy_iterations/metrics.py`: `1b858f1d21a31a2fc47253b49b264e6497a1cd18d14f895cff915edc7ee66ef9`
- `genesis_knowledge/strategy_iterations/__main__.py`: `7ea982e2d83c27f601d478e395551bd8076138f2a0259b6db1034e97bbb67927`
- `genesis_knowledge/strategy_iterations/engine.py`: `dd1cfedd5e8d2d69f0e7cb73277ee4831972f8e6fde040c4e2291ab376435b0e`
- `genesis_knowledge/strategy_iterations/reprofile.py`: `c637a1d183542bd2d7a5b7d86e6c279cdc42adae5a9cef284212186fc0c59d1c`
- `genesis_knowledge/strategy_iterations/replay.py`: `4b38ec2a88610f0960bfa84c4de40e92ac892b6b4c3fee28663ecf7b3249d903`
- `genesis_knowledge/strategy_iterations/signals.py`: `24970855feb35587c10118d8369c9db309d4efe392f891f9ec9c5dd2603cf6b9`

No raw historical price, reconstructable curve, trade journal, profiling input or screenshot is committed. Private paths:

- `.market-replay/pr11-run3-001/{2026-05,2026-06,2026-07,2026-08,2026-09,2026-10}/`: original full per-rule/stress ledgers/audits and superseded initial profiles. `.market-replay/pr11-run3-final/`: corrected monthly feeds, profile inputs and export; replay hashes unchanged.
- `.market-replay/pr11-run3-final/{summary.json,events.jsonl,scorecard-row.json,scorecard-row.csv}`: local aggregate founder export and audit trail. FounderMetricSummary/1 uses exact contract column names. No Drive/Notion write was performed.
- `.market-replay/pr11-challenges/{2026-05,2026-06}/`: official private archive/checksum/CSV, opt-in/request/receipt/quality records. Existing captures untouched.
- `.market-replay/pr11-run3-final/actual-founder-{390,1920}.png`: actual July report screenshots.

## Reproduce and view

```sh
python -m genesis_knowledge.strategy_iterations \
  --out .market-replay/pr11-run3-002 --accept-vision-terms
# Add --fetch-challenges only for the initial bounded May/June fetch.
# To reproduce the preserved instrumentation correction without market replays:
python -m genesis_knowledge.strategy_iterations.reprofile \
  --source .market-replay/pr11-run3-001 --out .market-replay/pr11-reprofile-002 \
  --accept-vision-terms
cd terminal && npm ci && npm run dev
```

Open localhost terminal and use existing Load local replay JSON on a private monthly feed. `GenesisEffectivenessFeed/1` validates source, scope, protocol, costs/budget, field identities, finite accounting and absence of live/training/broker authority. Read-only report presents founder return/trade/LE A/LE B separately from efficiency, raw telemetry, stresses, costs, DD and all frozen/external controls. Synthetic fixtures have an explicit synthetic label and no invented measurements. Actual July report was rendered at 390×844 and 1920×1080 with no page errors/overflow, unchanged manual paper balance/journal and Coinbase chart. Screenshots remain private. Physical iPhone/TV/live-provider tests are not claimed; no LAN/public endpoint was enabled.

## Regressions and decision

Baseline: 216 Python / 37 Node / 33 Chromium, build and168 vendor hashes passed. Final local: **246 Python / 40 Node / 35 Chromium passed**, build passed, all168 vendor hashes unchanged. Added 30 focused Python, 3 Node and 2 browser tests: frozen ledger parity; common warmup; exact4h aggregation/partial/gap/mixed identity rejection; EMA/Donchian causal fills; three variants; cooldown boundary; hysteresis band; future-prefix isolation; rights and cost guards; trial mutation; known October;20× no-timing hash; measured telemetry units/zero models; exact founder and composite formulas/denominators/missing/tiny/cash/regression handling; corrupt feed/authority rejection; real-chart/account preservation and phone/TV widths.

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr11-grd1-001
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr11-replay-001
cd terminal && npm test && npm run build && npm run test:browser
```

Original GRD1/outcome replay hashes remain `65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434` and `4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`. Original 39 quarantined source claims and Coinbase AI denial remain intact. CI runs only invented archive/UI fixtures, never real provider downloads or private artifacts. Exact final-head push/PR CI links are recorded after observation in PR #11.

No strategy is VALIDATED_TRADING_LEARNING or promoted: known-period loss reduction and profitable independent controls cannot establish unexposed forward robustness. Holdout custody, positive-candidate graduation, severe intraday exposure authority and transfer of any control to a new Genesis version remain separate future work. No giant search, model/Qwen/LoRA training, active-strategy change, broker credential, real-money order, live Binance-derived signal or execution was added.

Binance Vision data/derived work remains PERSONAL_NONPRODUCTION_BACKTEST_ONLY, CC BY-NC-SA 4.0 subject to Binance Vision Dataset Terms v1.0 (2026-08-26) and Binance Terms of Use. Attribution: Binance Vision/binance-public-data; modifications: historical validation, simulation and aggregate analysis. No endorsement. No new paid service spend; assistant token metering not measured. Rollback: revert PR11 implementation/UI/docs commits in reverse; original archives/source locks untouched, no broker/database migration.
