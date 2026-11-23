# FL-001 — Falsification, adversarial tests and promotion protocol

**Status:** PRE-REGISTERED PROPOSAL, not a completed experiment. No data collected, tests executed, live connection or economic result in this new project.

## Primary research claim to test

At **matched alert burden** and **non-inferior independently labeled event recall**, FIRSTLIGHT detects the **onset** of spot compression-breakout events earlier than a frozen simple price-only baseline. Detection time is the actual durable online decision time, never a reconstructed historical ideal.

Primary unit: **independent breakout episode**, not every tick. Primary endpoints: median/p95 onset detection delay, false alerts per instrument-day, event recall and first-detection lead versus baselines. Confidence intervals must account for temporal clustering and regimes. No alpha claim from early detection alone.

## Frozen baselines and nulls

- **B0:** MARKETSCAN-01 PR #89 2% completed-candle detector, frozen code/config.
- **B1:** Sentinel PR #92 as-is, with its native threshold, on equivalent permitted source prefixes.
- **B2:** simple prior-20-bar Donchian boundary crossing.
- **B3:** robust rolling-return change detector (CUSUM or z-score), preregistered.
- **B4:** randomized-time alerts preserving frequency.
- **B5:** no-alert control to expose misleading low false-alarm rates.

FIRSTLIGHT complexity survives only if it materially improves a preregistered metric without degrading integrity or event recall. The baseline should win if it is simpler and equally useful.

## Independent labels

Label compression and breakout windows *without reading FIRSTLIGHT alerts*, using a frozen protocol and blinded reviewers. Keep `FIRST_OBSERVABLE_ON_SOURCE`, `HINDSIGHT_BREAKOUT`, `FAILED_BREAKOUT`, `DATA_UNKNOWN` separate. The earliest independently labeled market transition is not the same as a price a trader could have executed. Hold out an untouched chronological test period and preserve the complete experiment registry, including negative results.

## Minimum adversarial fixture matrix

| ID | Scenario | Required behavior |
|---|---|---|
| F01 | Same 15s trade replayed twice | One canonical receipt and episode transition |
| F02 | Missing provider message position | Gap recorded; dependent confirmation blocked |
| F03 | Missing trade ID despite heartbeat | No false complete-history claim |
| F04 | Out-of-order trade later repaired | Deterministic correction and no backdated live detection |
| F05 | Historical backfill first seen today | Historical evidence, not today's onset alert |
| F06 | Future bars appended to input | Prefix outputs bit-for-bit identical |
| F07 | Clock moves ±30 seconds | Monotonic elapsed metrics honest; wall-clock uncertainty surfaced |
| F08 | Trade crosses boundary but re-enters in seconds | Provisional or failed, never retroactive confirmed |
| F09 | Range translates with price; L2 depth unchanged | No fabricated liquidity withdrawal evidence |
| F10 | One huge quote cancels/reposts | No persistent book confirmation |
| F11 | Exchange book checksum mismatch | Quarantine L2 corroboration |
| F12 | Two venues separated by 800ms latency | As-of uncertainty or single-venue coverage, not false consensus |
| F13 | BTC/USD mixed with BTC/USDT | Reject mixed quote basis without explicit conversion contract |
| F14 | Same breakout in 15s, 1m, 5m | One stable episode, no repeated first alerts |
| F15 | Genuine opposing breakout | Linked reversal, not silent merge |
| F16 | Late correction after confirmation | New revision; preserve original receipt and decision time |
| F17 | DB crashes after journal write | Replay once; no duplicated episode |
| F18 | Alert provider accepts then worker crashes | Idempotent intent, honest delivery state |
| F19 | eToro quote recent receipt but stale provider time | `BROKER_STALE`, no economic inference |
| F20 | Broker ask/bid already includes spread | No double-counted spread |
| F21 | Fee tier unknown or changed | `COST_UNKNOWN` or new revision, not guessed 1% |
| F22 | Quote is top-of-book only for oversized notional | No arbitrary-size fillability claim |
| F23 | Caller says AI rights allowed; registry denies | Zero model calls |
| F24 | Rights revoked mid-investigation | Stop new transfers; retention handled per policy |
| F25 | Model invents evidence or causal explanation | Reject claim, preserve episode |
| F26 | Mobile reconnect after stream cursor expires | Server snapshot recovery |
| F27 | 24-hour market quiet but heartbeat healthy | No invented breakout, no false stale-trade completeness |
| F28 | Extremely volatile regime with no compression | Abstain or no event under frozen definition |

## Separate scorecards

**A. Operational truth:** source coverage denominator, gap detection/recovery, replay mismatches, silent corrections, rights denials, journal durability, p50/p95/p99 source→receipt→durable→decision→notification timings, memory/CPU/GB per instrument and 72-hour soak.

**B. Observation usefulness:** true event recall, false-alert burden, median/p95 detection lead, failed-breakout rate, episode identity/transition accuracy, blinded reviewer usefulness and attention cost. No probabilistic calibration until genuine probabilities are output.

**C. Economic research (separately authorized):** observed broker bid/ask, account-specific fees, notional and fillability, friction hurdle, subsequent independently observed quote paths, then only under a separately approved experiment actual fill/slippage evidence and net P&L. Never optimize FIRSTLIGHT on frozen FEAT02 outcomes.

## Proposed promotion gates, not measured SLOs

1. **P0:** all adversarial fixtures and property tests pass on exact-head CI; zero invented evidence IDs, zero replay lookahead, zero rights bypass. Independent review of source contracts.
2. **P1:** permitted real feed receipts; 72-hour observation-only soak; all gaps visible; crash recovery and deterministic replay verified; no production "LIVE" claim from a browser screenshot.
3. **P2:** predeclared multi-week prospective pilot. Positive lead-time improvement at matched alert burden with non-inferior event recall; effect size and uncertainty published, including failures and costs.
4. **P3:** authenticated broker quote and fee provenance; no write-capable key; physical iPhone/TV read checks; read-only UI; no guarantee of device push arrival.
5. **P4:** rights-cleared Genesis model only if evidence-bound explanations outperform deterministic summaries under a cost/unsupported-claim budget.

Proposed internal compute objectives (not venue-to-user guarantees): p95 journal latency under 2s on healthy network, p95 eligible decision→persisted alert intent under 2s, zero unexplained deterministic replay mismatches. Revise only after measuring live baselines.

## Stop conditions

If FIRSTLIGHT cannot beat a simple frozen range breakout, keep the simpler detector. If live data rights, feed integrity or broker evidence are unavailable, remain synthetic/observation-only. If after-cost performance is negative, report it. **Do not turn the 5% target into an alert threshold or a success claim.**
