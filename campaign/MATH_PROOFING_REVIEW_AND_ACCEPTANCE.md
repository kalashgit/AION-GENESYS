# Notion Math Proofing 1 & 2 — implementation QA, mathematical feasibility and scientific acceptance addendum

**Review scope**: actual Notion pages [GENESIS TERMINAL MATH PROOFING](https://app.notion.com/p/420f639e237380edb235ffcdf268aa00), [GENESIS TERMINAL MATH PROOFING 2](https://app.notion.com/p/420f639e2373802c99fcfa468d072738), [tracking metrics equations](https://app.notion.com/p/420f639e2373807f91d0e3a9b7b83fd2), and the uploaded "AION Genesis × Project Oracle: Step-by-Step Execution Playbook" reviewed 2026-11-22; crosschecked against [master engineering campaign PR63](../docs/MASTER-ENGINEERING-CAMPAIGN.md), [Oracle architecture](../docs/ORACLE-TRADING-ARCHITECTURE.md) and [independent E2E contract](../docs/END-TO-END-ACCEPTANCE-TESTS.md).

This document critiques *illustrative pseudocode and threshold proposals*. It does not claim Notion pages are executable repo modules or that a mathematically verified strategy is already available. Build once, test independently and link exact commit/artifact. Do not overwrite the original Notion pages or substitute unreviewed thresholds into paper risk.

## I. What is valid and should remain

1. Explicit 5m timestamp continuity, causal feature availability, no lookahead, permitted training/use-purpose, venue/quote currency identity and raw source revision provenance.
2. Exact modeled **40 basis points per round trip of deployed notional**: 2×(fee10bps + modeled adverse slip5bps) + total modeled full spread10bps =40bps. For paired 1x/2x/5x stresses: nominal **40/80/200 bps per fully completed trade**, under specified uniform component-multiplier assumptions, not necessarily equal to real venue execution.
3. Hard-coded gate verdicts that distinguish DATA_INVALID / UNAUTHORIZED / SOURCE_MISMATCH / HIGH_TURNOVER / INSUFFICIENT_TRADES / ECONOMIC_UNDERPERFORMANCE / LOOKAHEAD / DRAWDOWN / INVALID_RECEIPT. Never use exception→HOLD or invalid→profitable.
4. All attempts including losers and zero-trade strategies retained; source/model/feature/cost/seed hashes in an immutable registry; independent receipts; sealed holdout inaccessible to proposer and later online memory.
5. Stress and benchmark comparison with honest after-cost marking and scientific limitations, along with actual adverse tests in CI.

## II. Necessary corrections before Codex copies code

| Finding | Why the illustrated proof code is inadequate | Correct engineering acceptance |
|---|---|---|
| **P1 misleading zero on rejection** | In Math Proofing 2 \`evaluate_slice\`, low sample and weak-edge early exits return \`net_return:0.0,max_drawdown:0.0\`. A strategy already observed to lose money becomes indistinguishable from safe cash/zero-return. | Separate \`gate_status=REJECTED\` from \`metric_status=NOT_MEASURED\` for unexecuted tests. If replay happened, report the actual measured negative metrics and the rejection cause together; never zero out a real losing ledger. |
| **P1 “pre-backtest” after-result leakage** | Both pages use average realized \`gross_trade_returns_bps\` and closed trade count to decide whether to run an evaluation. Obtaining these from the *candidate/holdout evaluation* would mean peeking at outcomes before a prospective claim. | Implement ex-ante source/cost/feasible holding/turnover bounds using **development-only** estimators. Compute realized mean edge after executing registered replay; holdout can be run once without prefiltering on its own true labels. Log all pre-filter attempts. |
| **P1 incorrect portfolio exposure** | Illustrative \`net_bar_ret = pos * close.pct_change - transition_cost\` assumes full-capital binary close-to-close exposure and uniform relative returns. Existing project uses $100 ALL-IN max new ticket against initial $1000, open-next-candle execution, independent stops and precision money accounting. | Primary net success must come from pinned \`Decimal\` portfolio event/fill/accounting evaluator, *not* illustrative all-in timeseries; include cash/size, actual observed-next-open, spreads and adverse gaps. A separate toy series is allowed only as a unit fixture, never the founder ROI score. |
| **P1 lookahead loophole** | A one-bar shift of position output does not establish causal feature computation; \`assert_causal_position\` flags only a special overlap in transitions and cannot detect full-file normalization, centered rolling, target leakage, future macro release. | Store every feature's \`observed_at/available_at/parents\`; re-run on all prefixes and compare every historical feature/order hash to same prefixes of complete file. Permute/change FUTURE suffix and require identical past features/decisions. Split scalers, calibrators and thresholds strictly on training. |
| **P1 roundtrip accounting** | Illustrative close-to-close entry/exit assumes price reference \`close[i-1]\` and treats observed position transitions as actual fills; intrabar stops/gaps and $100 all-in ticket/modeled quotes cannot be reconstructed from this series. | Use actual \`fill\` records, explicit \`utc_event\` and \`available_at\`, quantities, fee/spread/slip signs, partial fills and stop priority. Count only completed matching entry-exit cycles; open terminal liquidation mark separate and fee-adjusted. |
| **P1 Notion rights/venue self-attestation** | \`assert_clean_bars\` only checks non-empty venue/symbol strings and a caller-provided \`rights_status\` defaulting to \`RESEARCH_APPROVED\`. It doesn't prove data rights, enforce actual UTC offset=0, or check the full OHLCV required field set. | No default approved status, require signed/custodian-approved purpose-specific grant; compare per-observation venue/instrument/currency/basis; enforce \`UTC\` event and availability; check all prices, high/low bounds, quantity, finite values, period gaps, revisions and disallowed mixed USD/USDT. |
| **P1 insufficient holdout isolation** | SHA256 proves bytes unchanged when reverified; a same-account local JSON can be rewritten with recomputed SHA. HMAC with writer-controlled key is not independently sealed. | Separate evaluator identity, key/labels inaccessible to proposer; independent signing/anchor, deterministic journal, access-negative tests. If secure custody not available, label \`INDEPENDENCE_NOT_ESTABLISHED\`, not \`SEALED_PROOF\`. |
| **P1 conflicting max drawdown proposals** | Math Proofing 2 gate table suggests ≤10% MDD while \`GateConfig.max_drawdown_limit=-0.15\`; PR63 has separately proposed daily-loss2% / MDD5% requiring founder approval. They cannot all silently be hard production policy. | Preserve existing frozen controls. Create new RiskPolicy/1 candidate with explicit date, owner, confirmation, lower/upper meaning and baseline/changed policy A/B; don't change earlier results. |
| **P2 over-restrictive trade-count floor** | \`min_closed_trades=10\` and playbook \`max_monthly_round_trips=35\` are unverified heuristics; forcing ten completed trades penalizes legitimate rare regime filters and can induce unnecessary entry just to meet quota. | Record zero/sparse cases, show insufficient-sample INCONCLUSIVE for statistical claims, but keep actual PnL and high-quality no-trade state. Max turnover is preregistered capacity/safety dependent on horizon and capital/cost, not universal “35 monthly” extrapolated to a 72h test. |
| **P2 financial return versus risk-score confusion** | Single price-path \`R>=5%\` is not a mathematical proof of steady returns; 66.7% trade win rate differs from 66.7% independent-window pass rate. | Track (a) complete-wallet net return, (b) completed trade wins, (c) 15 independent-window hits, (d) serious cost/risk drawdown. Require forward rights-cleared data; report confidence/coverage with sample sizes and repeated-search counts. |
| **P2 overconfident event wakeup** | Playbook proposes calling LLM only on 4h EMA confirmation AND 1h ATR>1.5×. This may miss reversal, recovered opportunity or shock. | System1 always updates on every valid completed 5m bar with fast cheap deterministic rules; System2 triggers on **any registered materially informative event** and bounded periodic auditing, not only one AND condition. Never stop scanning while vetoed. |
| **P2 automated ledger append** | Playbook GitHub \`evidence-ledger\` orphan branch is a cheap persistence option, not an immutable append-only database against force push/admin and not independent proof of evaluation. | Prefer PR63 I04 SQLite/CAS journal, independent reviewer-kept anchors and signed receipts. If git branch cache is used, count writer privileges, conflict/concurrent push, retention and server compromise; never call self-HMAC independent. |
| **P2 aggressive immediate merge order** | Uploaded playbook wants PRs 2/7/9/10/18/19 and 10–13 merged into main right away; PR63 documented source movement and inherited stacked base mismatches; \`main\` README-only. | I01 reviewed exact head and disposable candidate FIRST, then independent tests, explicit review/merge approval. Do not merge based solely on PR number. |

### Quantitative audit example: the 144-trip failure

Original historical report summarized in PR63 (not independently reproduced from private raw capture here): initial \`1000\` USDT, **144 completed entry/exit pairs**, reported gross \`-1.622672\` USDT and modeled total friction \`57.481729\` USDT, net \`-59.104401\` USDT or **−5.9104401% whole wallet**. Thus the gross strategy itself also lost. The playbook's phrase “lost ~3.5%/month purely to friction” is not a sufficient reconciliation of this audited episode; it may refer to another calculation and requires a source window and capital turnover to verify.

Formula: for 144 **$100 full-notional entries** at40bps, max simple nominal drag \`144×100×0.004 =57.60 USDT\` =5.76% of initial $1000, *not* 57.6% of the entire $1000. If fills use varied notional and tick/fees, their sum can differ from57.60. Actual cost depends on each executed quantity, side and price. Most importantly, a gross edge gate alone cannot turn gross negative performance into positive after fees.

**Feasibility diagnostic**: at 2% take-profit vs approximately 0.4% roundtrip cost, each successful full $100 ticket could net roughly $1.60; about32 flawless wins (with no losses/gaps) would be needed for the $50 full-wallet hurdle over 72 hours. This is an *idealized arithmetic capacity diagnostic*, not a forecast; a +5% hurdle remains difficult with only 10% concurrent capital exposure and independent constraints. Overtrading can erase any extra profit. If the founder later changes cap/TP/stop, that requires separate newly frozen economic experiments, never retroactive pass labels.

### Gate-state proof contract (implement in S03/S04/S07/O07/S09)

Every input emits a machine-valid receipt even when a gate rejects further action:
\`\`\`json
{
  "schema":"OracleMathProof/1",
  "gate":"GATE_1_COST_FEASIBILITY",
  "verdict":"REJECTED",
  "metrics_status":"MEASURED_NEGATIVE",
  "market_data_rights":"SYNTHETIC_FIXTURE",
  "as_of_utc":"2027-04-05T00:05:00Z",
  "source_sha256":"<actual-64-hex>",
  "cost_model":{"fee_bps_per_side":"10","slippage_bps_per_side":"5","half_spread_bps_per_side":"5"},
  "starting_wallet_quote":"1000.00",
  "ending_net_liquidation_quote":"940.895599",
  "net_return_pct":"-5.9104401",
  "completed_round_trips":144,
  "open_position_at_end":false,
  "code_sha256":"<actual-64-hex>",
  "evaluator_key_id":"INDEPENDENCE_NOT_ESTABLISHED",
  "live_order_authorized":false
}
\`\`\`
Example values show *format* and reproduce a previously **reported** loss; it is NOT a new signed receipt and must not be emitted with placeholder hashes as real result. Actual evaluator must compute independent data from real registered source inputs, refuse fake/missing code/hash/keys and use consistent exact Decimal precision. Labels \`MEASURED_NEGATIVE\`, \`NOT_MEASURED\`, \`INVALID\`, \`BLOCKED\`, \`INCONCLUSIVE\` are not interchangeable. Never overwrite a prior failed gate receipt.

## III. Prioritized adversarial tests for Codex

1. **AP-01/02 cost arithmetic**: Decimal 10/5/5 per side ⇒40bps base;80bps 2x;200bps 5x, with BUY and SELL fill price signs independently verified and partial fill. Test USD≠USDT.
2. **AP-03 real wallet size**: $100 ticket on $1000 initial wallet yields approximately one tenth of quoted asset return, not binary \`pos*bar_ret\` full-wallet return. Pass net liquidation and exact cash/position conservation per event.
3. **AP-04 false zero**: known losing 144-roundtrip ledger fails edge threshold but \`net_return_pct\` stays actual negative number; \`gate_status\` REJECTED.
4. **AP-05 future contamination**: poison final source suffix, centered rolling average, full-window z-score, true future label and backfilled macro; every earlier prefix feature/order unchanged or correctly rejects.
5. **AP-06 5m chronology**: gap, duplicate, non-monotonic, timezone offset, out-of-order delivery, revised price, future venue correction; quarantine and no new entries.
6. **AP-07 insufficient sample**: zero trade and 2 trade cases produce observed zero/negative wallet PnL and INCONCLUSIVE sample-quality claim; never unconditional “profitable” or infinite profit factor.
7. **AP-08 open holding**: one open terminal position with exit-adjusted mark but zero completed round trips; no terminal realized TP.
8. **AP-09 independent custody**: one-byte receipt mutation, full-chain replacement, key held by same principal, label access, forged evaluator signer; cannot self-certify.
9. **AP-10 72h sealing**: exact 864 consecutive 5m intervals from persisted *future* t0 after readiness, source gap invalidation; no window stretching/restart or t0 selection after first outcome.
10. **AP-11 contradictory risk proposal**: PR63 2% daily/5% MDD, Notion 10% table and15% code; test new RiskPolicy cannot be enabled without reviewed version, all old frozen portfolio controls reproducible.
11. **AP-12 real 5% objective**: separate actual \`net_liquidation_quote>=1050\` vs per-trade profit, 15 independent ≥5% hits numerator/denominator, trade win rate separate, full costs and cash comparator.
12. **AP-13 valid no-trade**: high-cost/deceptive chop can avoid loss; positive-trend scenario tests whether abstention missed net attainable upside without cherry-picking hindsight highs; matched independent risk and execution.
13. **AP-14 safety override**: data rights expired, source invalid, risk kill latch, false model “high confidence” and UI bypass attempted; never new exposure.
14. **AP-15 streaming reasoning**: each authorized completed candle changes/continues opportunity evaluation even when LLM sleep budget active; meaningful volatility/recovery/falsifier can wake System2 within cap; missing event source never becomes permitted no-event certainty.

**Implementation owner mapping**: I01 integration baseline first; then I03/I05 contracts/rights, O01/O02 market quality, O07/O08 simulator/risk, S01/S03/S04/S07/S09 scientific evaluator/trust, G01/G05/G08/G10 model learning, O12 terminal trust UI. New tests must be added to owning suites and signed archival evidence with exact SHA; no 5% pass until actual verified after-cost forward/held-out evaluation.

**End state**: mathematically correct, reproducible *measurement apparatus* that can reject weak strategies, discover which opportunity candidates improve out-of-sample, and preserve full audit evidence. No algebraic cost gate itself proves +5% stable market profit.
