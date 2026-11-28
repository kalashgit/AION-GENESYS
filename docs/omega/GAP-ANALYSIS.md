# Genesis MVP gap analysis

Measured 28 November 2026 against the controlling sources (constitution v1.1, the 47-gate baseline, the original specifications, the audits and the founder
directive and benchmark in `project-sources/`). Application candidate: `d7b9c58` (documentation commits after it change no behaviour). This is a measurement
of what is *verified*, not of what exists: much more exists than is verified, and the difference is the work left.

## 1. Where it stands under the constitution's own scoring

**P = 0/47 passed, X = 0/47 resolved by an approved non-applicability, remaining 47/47.** That is not "0% built". The rule is that a gate passes only when every
mandatory subrequirement is verified at each required evidence tier and independently reviewed, and **no row of the 209 has an independent reviewer**. A coding agent
cannot approve its own closure, so P stays 0 until someone other than the author reviews.

The four statuses the constitution asks for, kept separate:

| Status | Now |
|---|---|
| Software-ready | Broad: 118 of 209 rows have controlled-fixture tests; 317 unit/integration checks, 164 Terminal tests, 33 Chromium tests and 17 TA-Lib tests pass at the candidate. Controlled evidence is not live evidence. |
| Live-session-ready | Partly. Coinbase BTC/ETH/SOL streams live on the founder TV; Alpaca IEX is subscribed (market closed when last seen). eToro is not connected. Not yet observed over a full session. |
| Full specification acceptance | No. Needs the independent reviews, labelled comparisons, live and physical-device evidence below. |
| 72-hour / scientific | Not started. The C48 window was interrupted and the C51 window must not be assumed continuous. |

## 2. Evidence ledger

| Scope | Rows | Verified Live | Tested Controlled | Implemented Unverified | In Progress | Open | Blocked |
|---|---|---|---|---|---|---|---|
| Objective 1: Sentinel V4 + OIB V2 + Terminal (20 gates) | 151 | 5 | 82 | 3 | 28 | 27 | 6 |
| Objective 2: eToro read-only (6 gates) | 14 | 0 | 3 | 1 | 4 | 0 | 6 |
| Objective 3: technology fusion (21 gates) | 44 | 0 | 33 | 0 | 6 | 0 | 5 |
| **All** | **209** | **5** | **118** | **4** | **38** | **27** | **17** |

Rows needing each evidence tier (a row can need several): controlled 131, live 53, founder disposition 34, role-specific 42,
comparative/prospective 14, physical device 4.
Only 5 rows are verified live: S01.01 (Coinbase live feed), I01.05 (Fed/BLS/BEA/ECB releases), I01.06 (SEC press releases), U03.01 (reproducible startup),
U01.09 (pressure matrix). 13 rows marked tested still also need live, device or comparative evidence.

## 3. What is missing, by what it waits for

### 3.1 Held by you or a provider (founder or external action)
- **eToro read-only key pair**: blocks 14 rows (S01.02, S01.03, S07.10, U04.03, B01.01, B01.02, B02.01, B02.03, B03.01, B04.01, B04.02, B05.01, B06.01, U01.13), i.e. the whole of Objective 2 (B01-B06), the eToro universe and instruments (S01.02-S01.03), broker feasibility
  and the cost hurdle on real bid/ask (U04.03, B04), and the GUI pages that need account data. Command: `genesis.sh etoro-key`. The original broker specification attachment is also absent (B06.01).
- **SEC fair-access contact**: I01.01, T04.01, I01.11 (EDGAR filings, the 10-requests-per-second rule, FinanceToolkit on live facts). Saved on the TV on 27 Nov; needs live verification.
- **Langfuse project keys**: T03.01 (a real receipt). Exporter built and tested on a fake fetch; its wire format is unverified against current docs.
- **Decisions only you can make**: SQLite versus the original PostgreSQL production-storage requirement (S08.05); a second venue's data terms (T06); hosted terms for TraderWAI Charts and the
  identity of Market Data MCP (T14, T16); the four held references T11, T18, T19, T20; Hook Reversal and Bullish Vanguard definitions; the original notification channel list (I06.05);
  whether OIB V2's percentage confidence (I03.07) is allowed given the constitution forbids uncalibrated confidence; eToro quote-retention rights; whether the paper decision-impact study
  (I07.09) is ever authorised under FEAT02.
- 34 rows ask for a founder disposition of a technology role; 5 are recorded (27 Nov), the held ones await you.

### 3.2 Needs an independent reviewer and independently curated labels (the largest structural gap)
Nobody other than the agent has reviewed anything. 10 rows are blocked on **predeclared, independently curated event labels plus a designated reviewer**: S07.08, S09.05, I07.01, I07.02, I07.03, I07.04, I07.05, I07.06, I07.07, S09.09.
These are the held-out coverage, false-alert, duplicate, traceability, latency, keyword-baseline and Sentinel-versus-PR-#89 comparisons that decide whether Genesis is *good*, not merely working.
The agent can build the harness but cannot label events or review itself.

### 3.3 Needs elapsed time on a private host
72-hour uninterrupted version-pinned soak (S09.07), two-week OIB stability (I07.08), a measured storage envelope (S08.04), the full replay and fault suite as hard gates (S09.06, S09.03-S09.04),
and a genuinely fresh official release observed end to end (I05.03). The cloud workspace is ephemeral; the TV (or another private host) must run one pinned commit without interruption.

### 3.4 Not built yet (OIB V2 source coverage)
Issuer investor-relations pages (I01.02), authorised financial news (I01.03), attributed analyst opinions and targets (I01.04, and the analyst-disagreement panel I06.06), crypto and on-chain context
(I01.07), cross-asset and sector implications (I01.08), social and sentiment signals (I01.09, I01.12). None has an authorised zero-cost source reviewed yet, so each needs a source choice
(rights first). The vision's "separate intelligence panel with news, filings and analyst views" is therefore only partly present: official releases and SEC press releases are live; news and analyst views are not.

### 3.5 Physical devices
I06.04, I06.05, U01.01, U02.04: actual TV and iPhone acceptance beyond Chromium emulation (pairing, remote navigation, touch targets, reconnect, the real founder workflow).

## 4. Cross-check against the audits and the vision

**MASTER AUDIT (five critical findings)**

| Finding | Status |
|---|---|
| Researcher degrees of freedom / multiple testing | **Was not covered anywhere** (crosswalk, constitution, code). Found and partly fixed in this measurement: pattern base rates now use a Bonferroni-adjusted interval over every pattern tested. Still missing: a global trial registry, preregistration and online false-discovery control across instruments and windows. |
| Feature independence overvalued | Not applicable yet: no learned feature promotion exists and FEAT02 forbids training. Reopens if a model is trained. |
| Event-conditioned evaluation can leak | Detections and outcomes are causal with prefix-invariance tests; the labelled prospective evaluation (3.2) is the open part. |
| "Truth" too strong for one exchange feed | Venue-qualified labels throughout; no second venue yet (S06.05, T06). |
| Information advantage conflated with economic advantage | The net-hurdle solver (exact rational arithmetic) abstains with `REQUIRED_INPUT_UNKNOWN` or `COST_COMPONENT_UNKNOWN` when inputs are missing, counts the spread once and claims no profit; the real cost inputs wait for eToro (U04.03, B04). |

**Independent Deep-Research Audit (VERITY) recommendations**: the economic-contract correction (bid/ask separation, no double-counted spread, hand-checkable break-even) is in the tested hurdle solver, not live;
the eToro read-only adapter exists but has never run against eToro (waiting on keys). Open: account-specific fee evidence with explicit provenance and a `FEE_UNKNOWN`-style state (the solver takes fees as inputs and does not track
where they came from), the prospective observation-only soak, and 100% deterministic replay of stored observations (3.3). Recovering PR #95 and comparing against VERITY are historical and deferred by the constitution, not MVP.

**Founder directive and benchmark (vision)**: live multi-timeframe charts with overlays, an evidence-ranked attention radar, a Stock-Race style leaderboard, 15-second screening, the +5% net hurdle display,
the investigation dossier, memory and a DEVELOPMENT mode exist (controlled evidence). Missing from the vision: a **REPLAY mode** (the directive asks for DEVELOPMENT, REPLAY and LIVE on the same engines; the app runs only SYNTHETIC, DEVELOPMENT and LIVE_INTELLIGENCE, and only a Sentinel receipt replay verifier script exists), eToro as the entitled universe and cost source, the news and analyst panel,
manual-trade workflow validated on the real devices, and any measured proof of detection quality.

## 5. Defects found while measuring (own work)
- Two statements in the first draft of this document were unsupported (fee provenance in the solver; a REPLAY mode) and were corrected after checking the code.
- Multiple testing in pattern base rates: fixed (`d7b9c58`), with a mutation-checked test.
- Two crosswalk rows carried stale blockers (S05.01, S05.02): corrected.
- T03: the Langfuse wire format was written from memory; the skill's docs-first rule could not be met in the cloud session (network). Verify with `langfuse-test`.
- The crosswalk reviewer fields are all empty by design; no number in this document should be read as a pass.

## 6. Order that unlocks the most, dependency first
1. Provision the eToro key pair (unblocks 14 rows and every broker-specific number).
2. Designate an independent reviewer and agree label rules (unblocks 10 rows and is the precondition for any pass).
3. Start the pinned 72-hour soak on the TV once the above are stable (S09.07, S08.04, I07.08 groundwork).
4. Langfuse receipt, SEC verification, decisions in 3.1.
5. Source choices for news and analyst views (rights first), then build I01.02-I01.09.
6. Physical-device acceptance, PostgreSQL decision, second venue.
