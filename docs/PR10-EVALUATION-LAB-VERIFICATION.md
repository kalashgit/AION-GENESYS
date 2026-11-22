# PR10 — Genesis Evaluation Lab measured verification

Implementation: `d856797777435fcb49efbcb0841271923602e620`.
Started clean at `573670b` on existing `feature/pr10-genesis-evaluation-lab`,
stacked on PR9 exact head `8319e2433b2049c9981f9fcb60eb78c638f1b0dd`.
Protocol/calendar/initial negative tests committed before new data access in
`aa625d3` (2026-11-22T03:34:13Z). Core analysis/fold implementation `26e2497`.
Final transport SHA, draft PR and exact-head CI are recorded in the PR.

**Delivered:** working trade-grounded forensic engine, fixed-cost replay audit,
three checksum-verified retrospective folds, past-only regimes, capital matching,
descriptive block uncertainty, rejection gates, read/proposal registry and local
terminal report. This is the first bounded lab slice, not the entire autonomous
research/graduation roadmap. No strategy rule was tuned or promoted.

## Exact October diagnosis

The old PR9 ZIP/checksum/CSV/receipts and portfolio code were not edited or fetched
again. `vision.frozen_input` reverified the original official checksum, source and
opt-in. October remains **EXPOSED_DIAGNOSTIC / KNOWN_OUTCOME**: its loss had already
been inspected. A period label does not erase that fact or establish sealed custody.

The original later window is reproduced exactly: 5,356 earlier bars / 3,572 later
bars, 2026-10-19T14:20:00Z through 2026-11-01T00:00:00Z, 1000 USDT paper, one
unleveraged long/flat position, max opening allocation 100 USDT, existing wick
geometry and forced three-bar exit. Declared assumptions remain fee 10 bps/side,
slippage 5 bps/side and full spread 10 bps. Native source/receipt timestamps are
preserved; historical bar-close availability remains an assumption, not a backdated
first observation. Source is BINANCE_VISION / BINANCE_SPOT / BTCUSDT / USDT.

From **individual entry/exit events**, using actual locked simulated quantities:

| Conditional accounting component | USDT |
| --- | ---: |
| Same-signal/same-quantity gross zero-friction P&L | -1.622672 |
| Modeled entry + exit fees | −28.740865 |
| Modeled entry + exit half-spread | −14.370432 |
| Modeled entry + exit slippage | −14.370432 |
| Net hypothetical P&L | **-59.104401** |

The numerical identity reconciles with residual `0.000000000000000000000000000000000000271330774435880000`
USDT (under 1e-22 tolerance). Costs are assumptions, not measured execution.
This proves conditional accounting for the **identical positions**, not causal
identification of real fills, nor the claim that all failure is fees. Gross P&L is
already negative: **-0.162267%** of initial capital.
Zero friction is explicitly **DIAGNOSTIC_FIXED_SIGNALS_FIXED_QUANTITIES**, never
executable. The costed 1×/2×/5× engine separately recomputes decisions and allocation;
its decision/fill identities match across these declared costs. No active rule gate
changes with costs here. Zero-cost quantity reallocation/alternate decisions are
not claimed or silently substituted for the fixed-quantity counterfactual.

144 round trips; 68 gross-positive trades become only 2 net-positive trades.
Mean gross P&L **-0.011269 USDT/trade**;
mean net/expectancy **-0.410447**;
median net **-0.404928**;
mean net return on debit **-41.044723 bps**.
Mean gain **0.208764**, mean nonpositive outcome
**-0.419169**, profit factor **0.007015**,
payoff ratio **0.498043**, win fraction **1.388889%**,
max consecutive nonpositive outcomes **113**. Closed trades hold exactly 900 seconds
at the median. Average round-trip modeled costs **0.399179 USDT**.

The aggregate break-even total cost budget on entry reference notional is
**-1.129110 bps**: no positive
cost allowance rescues this fixed October path. Turnover is 28,740.863613 USDT
(28.740864× starting capital). The short holding period and churn accumulate
57.481729 USDT of modeled costs against weak gross behavior. **Alternative exits
were not tested**, so neither an optimal holding period nor an entry-vs-exit causal
explanation is established. No October threshold/filter/exit correction was applied.
Intrabar MFE/MAE and stop-fill ordering are null with an OHLC-path-unavailable cause.

## Comparator fairness, regimes and uncertainty

Capital matching is an **ex-post diagnostic downscale**, not volatility risk parity
or an executable new strategy. All active controls are reduced to the smallest
positive time-weighted marked capital exposure, approximately 1.206887% of initial
capital (Genesis); no control is levered up. Cash remains cash. Original risk caps,
starting capital, costs and dates are identical; holding timing is still different.

| Strategy | Original 1× return | Downscale | Capital-matched return |
| --- | ---: | ---: | ---: |
| buy_hold | -0.590565% | 0.123159 | -0.072733% |
| cash | 0.000000% | 0.000000 | 0.000000% |
| genesis_wick | -5.910440% | 1.000000 | -5.910440% |
| sma_10_30 | -3.085288% | 0.259973 | -0.802090% |

Raw price features for regime labels use only completed bars available at each
entry-decision cutoff: fixed 30-bar direction/20 bps range band, 20-bar RMS log
returns and past rolling quantiles, past volume terciles, UTC hour and three fixed
8-hour session bins. No future outcomes set the labels. Every time/session/trend/
volatility/liquidity table reconciles closed realized plus separately attributed open
unrealized P&L to total P&L. Small bins (<5 closed trades) are flagged. Full prices,
bar IDs, component costs, cumulative exit equity and largest-loss records stay private.

| October past-only trend | Closed trades | Gross USDT | Net USDT | Mean net USDT |
| --- | ---: | ---: | ---: | ---: |
| DOWN | 54 | -2.589074 | -24.140763 | -0.447051 |
| RANGE | 61 | 1.132007 | -23.221529 | -0.380681 |
| UP | 29 | -0.165604 | -11.742108 | -0.404900 |

All trend bins lose after costs. RANGE is least negative and DOWN most negative;
this is descriptive segmentation, **not a selected tradable regime filter**. No
new rule was manufactured from these results. The proposal API only accepts
DEVELOPMENT provenance and returns a proposal requiring a new protocol; validation,
known/exposed and reserved test mistakes cannot create a development curriculum.

Paired UTC-day block resampling versus capital-matched buy/hold uses seed **1010**,
**1000 resamples**, **13 day blocks**, with descriptive 95% percentile
interval **[-6.851924, -4.848225] percentage points**.
Bars closing exactly at midnight belong to their prior inclusive UTC day. First/last
partial days are retained. Intraday dependence is retained; cross-day dependence,
regime persistence, small power and multiple descriptive contrasts are unresolved.
No per-bar IID interval, Sharpe, annualization or probability of profit is invented.
Fewer than 10 day blocks yields null + cause; graduation requires at least 30.
These are exposed-history descriptive intervals, not sealed inferential evidence.

## Additional actual periods and deterministic folds

Before new prices, the protocol fixed July/August as DEVELOPMENT and September as
VALIDATION, each retrospective. Exactly **three new official monthly ZIPs and three
checksums** were fetched; 26,496 new bars. No replacements, paid services, keys,
repeated polling or future data. All three have zero missing intervals. October
was reused locally. The final rerun reused local archives and made **zero requests**.

Each chronological monthly audit has a fixed 60% time boundary, three training bars
purged before it, three bars embargoed after it and a three-bar right guard.
Training outcomes are never passed into the candidate. Strategies start flat with
fresh within-window warmups (wick 3 prior bars; SMA 30 bars); there is no learned fit
or expanding parameter search. These are three ordered blocked audit folds, not
three prospective market trials. Earlier unseen-to-us prices do not become forward
evidence. September becomes exposed after scoring and cannot tune the frozen rule.

| Month / registered role | Whole-month bars | Genesis 1× | Genesis 2× | Genesis 5× | SMA 1× | Capped buy/hold 1× |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-07 / DEVELOPMENT | 8928 | -6.310164% | -12.672206% | -31.606552% | -3.728245% | -0.280054% |
| 2026-08 / DEVELOPMENT | 8928 | -5.260377% | -10.708445% | -26.922674% | -2.150527% | 1.947746% |
| 2026-09 / VALIDATION | 8640 | -5.599715% | -11.086349% | -27.415355% | -3.073534% | 0.273436% |

Cash returns 0% in every fold. July and August finish with one Genesis position open;
closed trade statistics exclude it and unrealized liquidation-mark P&L is separately
reconciled into regime totals. Each window resets to 1000 USDT; returns are not
summed into a fictitious continuous multi-month account.

- 2026-07: official ZIP `425f6e1a0de85dc99d8a7f17924bcb210c8f92100fb71e5993e1d197577b7053`; 20/20 candidate output `a42d4d2ac2208ae9997e98ba883878b78b38e04098bdb9a77637217c9a85873a`; receipt `2026-11-22T08:22:27Z`.
- 2026-08: official ZIP `85b174d0c091ab904341f1cce2f31fd88ebd0f10631678238756aa72d5d9897a`; 20/20 candidate output `db2bce704884739c4b0f3a7743ab28d91364033ce051187d2062f011661fdc70`; receipt `2026-11-22T08:22:45Z`.
- 2026-09: official ZIP `4106fc73698fd1851b1821cd0293adc6304f86f0c2e72244e15c41f63c2bde08`; 20/20 candidate output `15b453b6b6c942c4e2db188d0a1d961cc35d3ad08c02e232f0cd21746edc5398`; receipt `2026-11-22T08:23:02Z`.

October's unchanged 20/20 candidate output remains
`b15e825d5628610d60af1a60ee988a83f6eac668e8be2c1d3ed878e612c0220d`.
Each repeated result covers all four rules at 1×/2×/5× costs, decisions, fills and
curves. Determinism hashes identify those replay outputs, not audit timestamps.
The seeded analytical routines are separately tested for reproducibility. Raw and
full analytical reports are ignored/private, never CI artifacts or committed prices.

## Registry and promotion boundary

Protocol SHA-256: `0319d9d9ff59cabb1b9518c681c720d28fac0645bc5d41968be5d598750d65c9`.
Analysis engine SHA-256: `17ac275fbfaa3f0f5bbb94942038b61be1c43ff22b2aff033b8fb6ef52877590`.
The protocol pins original candidate/simulator/scorer code and rule hashes, rights
control plane, calendar, budget, fills, costs, folds and gates. Every run writes an
append-only per-run hash-chained audit log before reads, logs admitted reads/outcome
access and all hypothesis/proposal attempts. Output directories must be new. This
is not an existing-run resume API, global access-control server or sealed custodian;
a same-user researcher can still inspect files outside it.

Four logical hypotheses were executed (one candidate and three controls); all
cost scenarios and descriptive bins were declared, with **zero parameter search**.
An unregistered variant is recorded then rejected. Candidate features do not accept
outcome labels, and the candidate has no promotion capability. Calendar relabeling
of October or attempted reserved-period reads rejects; rejected attempts are logged.
December 2026 is **RESERVED_HOLDOUT / UNSEEN_FORWARD**, unavailable and neither
fetched nor scored. A label does not seal custody or undo prior exposure.

Genesis is **FAILED_AFTER_COSTS** in all four measured windows. Cash is a
DIAGNOSTIC_ONLY control. Positive August buy/hold remains INSUFFICIENT_EVIDENCE.
No promotion occurs: negative declared-cost results, no genuinely prospective unseen
folds, inadequate day-block power, comparator failures and restricted source rights
block eligibility. No cost reduction, resampling or statistics grant new source rights.

The first negative-gate path is implemented. Complete positive-candidate graduation,
independent label custody, a separate severe intraday mark-to-market exposure cap,
registered exit/filter variants, access-controlled forward evaluation and new-rights
paper-shadow promotion remain uncompleted scope. No new candidate was trained,
tuned or scored; no claim that the entire research factory is finished. Vision data
and derived strategies remain PERSONAL_NONPRODUCTION_BACKTEST_ONLY regardless of
metrics. No live signals/orders, broker APIs, Qwen, LoRA or credentials are added.

## Reproduce and view privately

```sh
python -m genesis_knowledge.evaluation_lab diagnose \
  --capture .market-replay/pr9-binance-oct2026 --out .market-replay/pr10-diagnostic-002 \
  --accept-vision-terms
python -m genesis_knowledge.evaluation_lab walk-forward \
  --archives .market-replay/pr10-archives --out .market-replay/pr10-walk-002 \
  --accept-vision-terms
```

For the initial bounded download only, add `--fetch-planned-months` to walk-forward.
Without it, missing archives block rather than invent data. Actual final artifacts:
`.market-replay/pr10-diagnostic-final/` and
`.market-replay/pr10-walk-forward-final/{2026-07,2026-08,2026-09}/`.
Capture receipts/ZIP/checksum/CSV live in `.market-replay/pr10-archives/`.
`report.json` includes private trades/full curves/outliers; `feed.json` is compact;
`events.jsonl` preserves read/hypothesis/proposal audit events.

Run `cd terminal && npm ci && npm run dev`, open `http://127.0.0.1:5173`, load the
private lab `feed.json` with the existing local replay button. The Lab view shows
source/rights/period, exposed status, after-cost return, capital-matched controls,
exact cost identity, trade histogram, equity/drawdown, strongest/weakest trend,
uncertainty and failure/promotion status. Import does not modify the live Coinbase
chart or manual USD paper account. File input stays local; no endpoint was exposed.
The **actual October feed** rendered at 390×844 and 1920×1080, with histogram/costs,
no page errors/overflow and unchanged paper/chart. Private screenshots:
`.market-replay/pr10-diagnostic-final/actual-lab-{390,1920}.png`.
Physical iPhone/TV and live provider WebSocket tests are not claimed. No LAN mode,
public deployment, tunnel, brokerage connection, merge or paid service was created.

## Tests and remaining limits

Baseline passed: 188 Python / 34 Node / 31 Chromium, build, 168-file integrity.
Final local: **216 Python / 37 Node / 33 Chromium passed**, build passed, all
**168 imported vendor files unchanged**. Python 3.12.14, Node 24.22.3, Chromium.
28 new Python tests cover accounting/zero cost, causal fills and tampering,
closed/open segmentation reconciliation, past-only regimes, capital matching,
bootstrap insufficiency/seed/midnight blocks, rights and leverage refusal,
checksum/month/microseconds, protocol mutation, exposure labels, embargo/purge,
trial/proposal logging and rejected validation curriculum/holdout access, 20× replay.
Three new Node and two browser tests reject corrupt/unregistered/executable feeds,
protect live state and verify phone/TV viewport layouts. Existing security tests,
Coinbase AI denial, original source register and 39 quarantined claims are intact.

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr10-grd1-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr10-outcome-new
cd terminal && npm test && npm run build && npm run test:browser
```

Original GRD1/outcome replay hashes remain
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434` and
`4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`.
CI uses invented archive fixtures/mocks only, never actual downloads/artifacts.
Exact-head remote status is recorded only after observation in the draft PR.

Attribution: Binance Vision / binance-public-data spot BTCUSDT; modifications are
validation, locked historical simulation and aggregate forensic/statistical analysis.
Derived research summary is CC BY-NC-SA 4.0, subject to Binance Vision Dataset Terms
v1.0 (2026-08-26) and Binance Terms of Use; no endorsement. Source terms:
https://github.com/binance/binance-public-data/blob/master/TERMS_AND_CONDITIONS.md .
Raw prices, journals, reconstructable curves and screenshots remain private.
External service spend was zero; assistant token metering is not measured here.
Rollback by reverting PR10 doc/UI/lab/protocol commits in reverse order on the
feature branch. Original PR9 code/receipts are preserved; no database/broker migration.
