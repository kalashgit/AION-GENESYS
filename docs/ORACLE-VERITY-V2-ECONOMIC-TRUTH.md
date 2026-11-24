# ORACLE VERITY V2 — Account-Bound Spot Execution-Cost Truth

**Status: SOFTWARE ONLY / UNMERGED / NO LIVE BROKER / NO TRADING / NO RETURNS PROVEN**
**2026-11-23 — founder research implementation, subject to independent review**

## The one thing

VERITY answers **one question** for BTC-USD, ETH-USD and SOL-USD underlying spot research observations:

> What is the minimum future *broker bid* needed to cover the observed *broker ask*, this account's verified fee rule, the already-observed spread, and separately declared slippage stress — and do we have enough timely, matching evidence to calculate that hurdle without claiming a fill?

It is **not** a movement detector, alpha predictor, alert generator, multi-venue liquidity platform, strategy optimizer, AI trader or order router. It does not import, modify or extend any excluded earlier project.

## Why the existing approach is not enough

| Evidence from connected Project Oracle work | Drawback | V2 correction |
| --- | --- | --- |
| ORACLE VERITY V1 draft PR #95, 14 synthetic tests | Broker and fee identity mainly match instrument and broker; fee basis and quote size remain implicit | Bind broker entity, jurisdiction, account fingerprint, environment, spot instrument, currency, receipt and fee rule |
| V1 cost model | Uses bid/ask and integer fee/slippage but cannot demonstrate account fee semantics or quote-size coverage | Separate observed spread from modeled slippage; explicit percent-only cash/proceeds fee basis and minimum-fee rule; size state |
| V1 quote/source timestamps | A quote can be individually fresh yet far from the actual observation time | Compare scanner-local observation detection time and broker receipt time under a 3-second cap, while separately checking provider source time |
| Attached independent VERITY audit | 14/14 software tests are not a line-level independent code certification or broker proof | Added separate adversarial V2 tests, calculation digest and explicit unverified adapter assertions; still no live claim |
| Attached +5% Mathematical Acceptance Standard | 15 synthetic worlds × 3 cost settings are a proposed 45-cell target; actual FEAT02 mean net results were negative | Keep 5% as separate research target; never equate a cost hurdle with +5% account return |
| Attached chart screenshots | Retrospective +10.33% or +1.87% chart spans do not establish prospective entry or broker execution | Observed chart move is deliberately absent from the cost calculation |
| Founder Coinbase-approval note | Founder asserts permission, but a note is not a machine-verifiable, purpose-specific rights contract | Rights flags fail closed; independently reviewed scope is a later live gate, not a fabricated legal approval |

The attached independent audit and the original Project Oracle market-research reports informed these choices. All data and account provenance in V2's synthetic tests is invented fixture material.

## Implemented in this PR

- `terminal/oracle-verity-v2.js`: pure deterministic Node ESM evaluator; no HTTP, API keys, brokerage methods, AI inference, signal generation or network dependencies.
- `terminal/tests/oracle-verity-v2.test.js`: adversarial synthetic tests of fees, spread, quote basis, identity, source/receipt clocks, rights, provenance, quote size, lot steps, notional cap, fee rules, policy relaxations, digest, deterministic batch and no-order boundary.
- `.github/workflows/oracle-verity-software-only.yml`: checks both V1 and V2 modules/tests. Green CI means only that synthetic software fixtures passed.
- V1 remains present as a comparison baseline. V2 is not silently swapped into the existing UI or any order system.

### Identity contract

Observation must identify an underlying-spot BTC/ETH/SOL USD instrument, original provider, venue, reconciled source state, purpose rights, event/decision/receipt clocks, receipt ID and payload SHA-256.

Broker quote must identify the *same* instrument as an account-bound broker bid/ask with broker, legal entity, jurisdiction, account fingerprint, read-only environment, USD quote basis, source/receipt clocks, reviewed rights, account-verification assertion, receipt ID and payload hash. **A Coinbase last trade cannot be an eToro account bid/ask.** A CFD cannot be underlying spot.

Fee profile must match all eight broker/account/instrument identity fields. It must state an account-specific source, effective interval, verification time, buy and sell percentage rates, min/max notional, and the explicit rule `PERCENT_ONLY_NO_MINIMUM` with `BUY_ADDED_TO_CASH_SELL_DEDUCTED_FROM_PROCEEDS`. Unverified fixed/minimum fee rules are not silently treated as zero.

Quote sizes are optional. If both bid and ask size and a verified quantity step exist and cover the requested fee-adjusted quantity, output `CURRENT_TOP_OF_BOOK_SIZE_OBSERVED`. Otherwise output `UNKNOWN_SIZE_FEASIBILITY`. **Neither state guarantees a future fill.** An insufficient visible size explicitly abstains.

### Economic identity

With current broker ask `A`, bid `B`, buy fee `fb`, sell fee `fs`, modeled adverse buy slip `sb` and sell slip `ss`, as fractions:

```text
minimum_future_bid = ceil_8dp(A * (1 + fb) * (1 + sb) / ((1 - fs) * (1 - ss)))
required_bid_rise_bps = ceil(10000 * (minimum_future_bid / B - 1))
```

The broker's bid/ask **already contain the observed spread**. No separate spread is charged again. Slippage is an explicit *modeled* stress assumption, not observed broker slippage. Buy fees are modeled as added to cash cost; sell fees as deducted from sale proceeds. A different broker fee basis must abstain until implemented and independently tested.

For equal bid/ask at $100 and 1% buy + 1% sell fees, the minimum future bid is $102.02020203 and the displayed whole-basis-point hurdle is 203 bps. That is a break-even threshold, **not a forecast**.

V2 uses decimal strings to 8 places and BigInt arithmetic, with conservative ceiling at the future-bid and whole-bps reporting boundaries. Quantity is rounded down to the declared broker lot step where available. It never treats a large retrospective observed move as net account profit.

### Output taxonomy

- `ABSTAIN`: source/quote/fee identity, rights, clocks, provenance, decimals, minimum fee rule, budget/notional, lot step or visible size cannot be validated.
- `COST_HURDLE_MEASURED_SIZE_UNVERIFIED`: hurdle computed, but quote size is unknown; not proof of executable size.
- `COST_HURDLE_MEASURED_TOP_OF_BOOK_SIZE_OBSERVED`: hurdle computed and current displayed size covers modeled quantity; still no guarantee of execution.
- `COST_EXCEEDS_POLICY_BUDGET`: hurdle computed, but exceeds the frozen research attention budget; not a trade instruction.

Every non-abstained output includes a SHA-256 calculation digest of a canonical, explicitly whitelisted record. **A hash proves neither broker authenticity nor permission.** The adapter remains an unverified assertion source until separately audited. Secret-looking input keys cause abstention and are never emitted in the output.

The software-only policy is intentionally nonrelaxable: at most $100 new notional, at most 5 seconds broker source-quote age, at most 3 seconds local observation-to-quote skew, at most 120 seconds observation age, at most 24 hours fee age, and at most 350 bps attention budget. An authorized future policy change requires code review and a new version, not caller-supplied larger limits. These values are engineering research gates, not market-validated universal limits.

## What is still NOT built or proven

1. **Actual eToro read-only broker adapter.** The current module consumes synthetic adapter assertions; it cannot authenticate a live account, credential scopes, broker entity, account tier, fee source, executable depth or instrument eligibility. Official API documentation must be revalidated before building an adapter. Never store keys in GitHub, artifacts or prompts.
2. **Immutable receipt journal and independently verified payload hashes.** A provided SHA-256 string is not proof of origin. Build an append-only store with verified source and receipt clocks, raw response custody where permitted, fee-version revisions and replay.
3. **Source-rights attestation.** The founder's Coinbase approval assertion is recorded, but actual permissions by observation, storage, derived data, AI use and external display require independent scope verification.
4. **Real broker fill calibration.** No observed slippage, partial fills, fee rounding, broker minimum fees, liquidity guarantees or future exit quote is known. Unsupported fee rules must abstain.
5. **Operational availability.** No live collector, 401/403/429 handling, retry budget, durable restart, monitoring, device UI or prospective observation soak has been implemented.
6. **Return evidence.** No live, paper, forward, out-of-sample or profitable trading outcome has been established. The 5% in 72 hours / 45-cell acceptance target remains an untested separate research goal.

## Ambitious but bounded acceptance gates

| Gate | Evidence required | Current state |
| --- | --- | --- |
| V0: software economic contract | Clean CI, independent arithmetic check, identity/fee/spread/size/time/rights adversarial tests, zero order routes | Code and tests proposed; verify exact CI run |
| V1: broker read-only authority | Scope-limited eToro credentials, broker-entity and account identity, read-only key verification, 401/403/429/timeout and secret-redaction tests | NOT BUILT |
| V2: fee and quote provenance | Actual account-specific fee schedule, source-time bid/ask, fee basis/minimum/rounding evidence, rights record, immutable receipt journal | NOT BUILT |
| V3: deterministic replay | Bit-for-bit replay from persisted receipts, clock skew, duplicate/stale payloads, fee revisions, outages and schema-drift injection | NOT BUILT |
| V4: prospective observation | Predeclared BTC/ETH/SOL quote-capture window; report eligible, abstained, stale, fee-unknown, insufficient-size and above-budget counts | NOT BUILT |
| V5: Oracle read-only presentation | Authenticated iPhone/TV view of hurdle, quote age, size status and explicit abstention; no buy/sell control | NOT BUILT |

A prospective observation period measures quote and cost-evidence quality. It does not demonstrate profitable strategy expectancy. No deployment, trading, model training or research-freeze override is authorized by this draft.

## Why V2 is superior — and where it is not

V2 improves **economic accounting, identity safety, explicit uncertainty and falsifiability** relative to V1 and historical chart-based opportunity language. It can expose missing account fees, stale quotes, incompatible CFD/spot products, quote-size uncertainty and noncontemporaneous evidence instead of turning them into a green opportunity card.

Its disadvantages are stricter abstention, additional account/provenance requirements, more complex fixtures and a dependence on broker quote semantics that still must be independently proven. It does **not** improve demonstrated returns, forecast accuracy or broker fill rates, and it is not yet a live system.

**Research rule:** a measured break-even hurdle is a *necessary economic constraint* for later research, never sufficient evidence to buy.
