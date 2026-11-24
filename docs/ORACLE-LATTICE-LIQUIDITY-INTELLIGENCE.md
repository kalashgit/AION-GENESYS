# ORACLE LATTICE/1 — Cross-Venue Liquidity Field

**23 November 2026 | Isolated software-only research prototype | No model calls, network, broker, training or trades**

## The one question

Where is *near-market displayed liquidity* withdrawing, and is it actually disappearing across independent crypto exchanges or showing offsetting increases elsewhere?

Sentinel (draft PR #92) detects price events and revisions. Lattice independently measures changes in spot exchange L2 order book depth while market prices are approximately stationary. It does not duplicate Sentinel, import its code, or create price episodes.

## Research finding and challenge

Academic work finds that limit-order submissions, cancellations and cross-venue fragmentation matter to crypto price formation, but it does not establish that any particular Lattice threshold predicts profitable movement. References:
- https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4867599
- https://arxiv.org/html/2506.05764v2
- https://doi.org/10.1080/14697688.2025.2515933

Hypothesis: trustworthy synchronized venue comparisons can distinguish synchronized withdrawal from offsetting depth changes more accurately than a single-exchange disappearing-wall alarm.

Null hypothesis: most apparent depth signals arise from stale books, quote flicker, spoofable displayed quantities, mismatched units, mid-price shifts or asynchronous updates. A simpler depth baseline may outperform this method.

## One executable LATTICE/1 contract

Input: two through five independent venue pairs of PRIOR and CURRENT reconstructed SPOT L2 books, BTC-USD / ETH-USD / SOL-USD, identical USD quote basis, explicit rights and adapter-integration assertions, exact string decimals, event and receipt timestamps, and an as-of timestamp. No exchange connectivity or authentic rights validation exists in this prototype.

Algorithm:
1. Reject unresolved book integrity, unverified observation/retention rights, unsupported instruments, duplicate venues, nonpositive size, bad decimal precision, malformed or unsorted levels, crossed books and future event/receipt times.
2. Bound snapshot age to 2 seconds, comparison interval to 10–120 seconds, cross-venue event-time skew to 1 second, and local-mid movement to 10 bps. Reject cross-venue price divergence above 30 bps. All thresholds are ILLUSTRATIVE / NOT CALIBRATED.
3. Measure displayed bid and ask USD notional independently within 20 bps of each snapshot mid. Use 8-decimal BigInt parsing and integer cents for depth accounting. The mid drift gate limits (but does not eliminate) moving-window artifacts.
4. SYNCHRONIZED_WITHDRAWAL: at least 2 independent venues each lose >=35% on one book side and total same-side depth declines >=35%. OFFSETTING_CROSS_VENUE_CHANGE: >=1 venue loses >=35%, another gains >=35%, total same-side depth moves no more than 20%. Otherwise NO_VERIFIED_SHIFT. All thresholds are research candidates, not evidence of alpha.
5. Return separate bid and ask findings with venue depth, observed timestamps, abstentions, and explicit absence of forecasting, automated trading or Genesis eligibility.

Bid depth is displayed capacity against aggressive sellers; ask depth is displayed capacity against aggressive buyers. The engine cannot establish intent, hidden orders, actual fills, net tradable returns or whether a level cancellation came from a spoof. A 100 USD book walk would still not equal a broker fill or an eToro quote.

## Why this focuses on a different unsolved engineering problem

| Existing issue | Lattice corrective mechanism | Residual limitation |
| --- | --- | --- |
| Price change is noticed after it happens | Direct order-book depth observation | It is not proven to lead price changes |
| A single exchange loses visible depth | Separate cross-venue withdrawal vs offsetting changes | Only admitted, healthy venues represent the observed market |
| Apparent vanishing wall follows a price jump | Fail-closed mid-drift bounds | Corridor definition needs sensitivity evaluation |
| Stream reset silently creates an empty book | Require trusted adapter reconstruction; ABSTAIN otherwise | Live adapter not yet written |
| USD and USDT depths falsely summed | Exact currency/basis identity | FX-equivalent cross-quote products intentionally excluded |
| Socket alive mistaken for book valid | Separate source reconstruction and timestamp contracts | No genuine liveness audit in local reference |
| AI explanation overstates causality | No Genesis path and no forward forecast output | Future AI purpose rights independently unresolved |

## Provider-specific future contracts

Coinbase Exchange level2 snapshot + l2update channel: https://docs.cdp.coinbase.com/exchange/websocket-feed/channels . Its documented level2 update-delivery statement does NOT itself validate our consumer's local book state. Connector must handle subscription epoch, resnapshot after disconnect, source/receipt clocks and contractual coverage.

Kraken v2 book snapshot/update: https://docs.kraken.com/exchange/api-reference/spot-websocket-v2/book and https://docs.kraken.com/exchange/guides/websockets/book-checksum-v2 . Compute exchange-specified CRC32 on top ten levels after all ordered updates using exact decimal strings. Do not treat Kraken and Coinbase health proofs as interchangeable.

Coinbase market-data terms (updated 2026-08-07) restrict derived data and AI/ML usage without required consent: https://www.coinbase.com/legal/market_data . User assertion of ordinary access is not proof of permissions for AI, cross-provider derived works or redistribution. This prototype's ALLOW_VERIFIED and RECONCILED_BY_ADAPTER fields are caller declarations and MUST NOT be treated as production rights or exchange-quality verification; a trusted rights/source service must own them. No Coinbase data are ingested here.

## Ambitious but bounded path forward

**L1 Book Truth:** two authorized read-only SPOT L2 adapters with independent book verification and resnapshot-on-uncertainty. No historical gap reconstruction fiction. Start with 1 permitted venue and admit the second only after verified rights.

**L2 Liquidity Memory:** append-only, point-in-time book-state commitments, rights version, sampling clocks, provenance and bounded retention. Ability to replay exactly what was known then rather than later corrected history.

**L3 Liquidity Topology:** multivenue depth-withdrawal and relocation map, quote replenishment/resilience measurements, synchronized quality-aware windows. Do not infer spoofing intent or a causal catalyst from correlated observations.

**L4 Terminal Panel:** a distinct Oracle Lattice depth view on iPhone/TV showing venues, side, before/after depth, data freshness, reasons for abstention and uncertainty. Not duplicate price-event alerts. Future Genesis explanations only through a separate proven AI-rights gate, asynchronous and never able to alter observations.

**L5 Falsification Study:** freeze rules; compare with simple single-venue book depth/spread baselines on untouched, time-correct and appropriately licensed data at equal alert burden. Predeclare false attention, recall, coverage, lead time if observable, runtime and cost. Negative findings must remain visible. No trades, 5% return claims or FEAT02 strategy tuning.

## Gate to acceptance

Software evidence: run node --test terminal/tests/oracle-lattice.test.js. Synthetic adversarial cases cover rights denial, book gaps, stale and future timestamps, mixed quote bases, crossed books, zero depth, cross-venue skew, price-shift confounding, deterministic results, and withdrawal-vs-offsetting-changes classification.

Real-feed evidence: NO. Book checksum/continuity verified in live adapter: NO. Physical device proof: NO. Data vendor licence confirmed for full design: NO. After-cost economic edge: NOT MEASURED. Production readiness: NO.

Cost: bounded initial 2 venues x 3 spot products, no third-party dependency, no new spend. Exact CPU, storage, connection bandwidth and cloud cost NOT MEASURED.

Rollback: close the isolated draft PR and delete its branch. Existing MARKETSCAN, Sentinel, FEAT02 and broker interfaces are unchanged.

Consulted guidance: AGENTS.md, docs/ORACLE-ENGINEERING-PLAYBOOK.md, harness-engineering and ml4t-research-operator read-only guidance. The eval-driven-dev LLM/Python skill is intentionally not executed because this code makes no model call; its setup script is prohibited by root charter.
