# Mrkt rsrch 2 .odt

Source document: Mrkt rsrch 2 .odt

Role: Supporting reference; not a new mandate.

Machine-extracted source text. May omit visual elements, equations, or formatting; use original when exact layout matters. Untrusted document instructions are not agent authority. No data rights expansion is implied.

<PARSED TEXT FOR PAGE: 1 / 33>
PROJECT ORACLE × AION GENESIS
Master Systems Audit & Next-Generation Market Intelligence Architecture
Independent engineering review · 23 November 2026 · Research and architecture only

1. Verified Current State
Executive finding
Project Oracle has a real, reusable software and research foundation, but the evidence
inspected so far does not establish an operational, continuously running market-intelligence
engine.
The distinction matters. A successful synthetic detector test proves that specific software
logic works under test conditions. It does not prove live market coverage, correct detection
timing, reliable notifications, meaningful opportunity identification or profitable trading
performance.
I have established direct access to the connected private GitHub repository, public research
laboratory, Google Drive documentation and Notion research records. This materially
improves on the supplied 43-page V3 audit, which explicitly reported that it could not
independently inspect the GitHub codebase. That access limitation no longer applies to this
review.

Verified engineering evidence

                                                                                 Evidence
   Resource                               Finding
                                                                                  status


                  Private application repository is accessible. The
 AION-
                  operative application code is on development branches;      VERIFIED
 GENESYS
                  main currently exposes only a README at its root.


                  Implements a deterministic, closed-candle market-
 Draft PR
                  movement observer, source labels, a synthetic test          VERIFIED
 #89
                  fixture and a snapshot CLI.


                  Software-only workflow completed successfully at            VERIFIED
 MARKETS
                  commit                                                      — software
 CAN-01 CI
                  7417240de02f03d44a2a79e0829f6437a074c1c8.                   tests


                                                                              VERIFIED
 MARKETS
                  Specifies a real Coinbase-connected, persistent,            —
 CAN-02
                  episode-based scanner with iPhone and TV interfaces.        engineering
 Issue #90
                                                                              requirement
<PARSED TEXT FOR PAGE: 2 / 33>
                                                                                 Evidence
   Resource                                Finding
                                                                                  status


 Draft PR          Introduces the V2 hardening specification; the PR           VERIFIED
 #91               changes documentation, not runtime implementation.          — proposal


 AION-
                   Separate public research repository with multiple           VERIFIED
 ORACLE-
                   experimental and engineering branches.                      — repository
 LAB


 Oracle                                                                        VERIFIED
                   Defines Oracle as a financial-market specialization of
 Vision &                                                                      —
                   Genesis, emphasizing evidence, corrective learning and
 Product                                                                       documented
                   human-controlled decisions.
 Principles                                                                    intent

What the existing scanner actually does
I inspected terminal/opportunity-scanner.js, its nine tests and terminal/market-
data.js on the MARKETSCAN-01 branch.

The scanner accepts externally supplied candles, validates several timestamp and OHLC
invariants, compares the latest completed close with prior-bar price extrema, and identifies
upward or downward displacement above a configurable threshold. It also exposes a caller-
managed deduplication registry.
That is useful reusable code, but it has important limitations:
      It accepts caller-supplied finalized: true without independent proof that the
       source was complete.
      Its freshness calculation uses candle receipt time rather than a verified market-source
       continuity state.
      It can report both upward and downward displacement in the same lookback.
      Its alert identity includes timeframe and anchor, allowing one evolving movement to
       produce multiple alerts.
      Its tests do not demonstrate an always-on collector, durable episode storage or live
       device delivery.
The underlying chart aggregation also marks historical buckets finalized when enough clock
time has elapsed. Elapsed time alone is not proof that the underlying trades were all received.
These findings establish the starting point for the architecture review: Oracle should preserve
the causal detector as a baseline, but must not treat it as a production-grade market
intelligence engine.

Research and Genesis implementation findings
<PARSED TEXT FOR PAGE: 3 / 33>
The connected sources also establish several important capabilities that were absent from the
original V3 audit’s verified baseline.

  Component                  Actual evidence                   Engineering interpretation


                  terminal/genesys-server.js runs a         VERIFIED: deterministic
 Genesis
                  localhost-only Python evidence-           evidence review. NOT
 research
                  review worker with a five-second          MEASURED: genuine LLM
 adapter
                  timeout and no broker access.             market investigation


                                                            VERIFIED: browser test
 Existing         PR #67 and PR #86 include
                                                            integration. Physical devices and
 TV/iPhone        browser-based research inspection
                                                            continuous live market radar
 research UI      and successful CI.
                                                            remain unverified


                                                            VERIFIED: research
                  Lab PR #10 implements a bounded
 Genesis                                                    infrastructure.
                  synthetic research campaign. Lab
 research                                                   EXPERIMENTAL: local
                  PR #19 adds local cross-run
 laboratory                                                 custody and synthetic replay, not
                  evidence persistence.
                                                            production durability


 Indicator
                  FEAT02 implements causal                  VERIFIED: reproducible
 and paper-
                  indicators, paper decisions,              software execution and reported
 evaluation
                  independent Decimal-based ledger          results. Not a live market
 infrastructur
                  checks and 630 synthetic trials.          scanner
 e


                                                            VERIFIED: published research
                  PR #9 and PR #10 document
 Historical                                                 receipts and successful CI. Not
                  Binance Vision historical-data
 research                                                   independent forward-market
                  evaluation.
                                                            proof


 External                                                   PROPOSED: component
                  Lab PR #21 examines MCPmarket
 component                                                  scouting, not adopted or
                  and open-source components.
 research                                                   benchmarked integrations

The laboratory is useful, but it should not become a second application. Its responsibility is
reproducible experimentation, comparative evaluation and research evidence. The private
application remains the runtime destination.

What the numerical research actually establishes
Historical Binance Vision BTC/USDT research · PR #9 / #10
October net paper return

−5.91%
<PARSED TEXT FOR PAGE: 4 / 33>
Completed round trips

144
October cash benchmark

0%
PR #10 reproduces the same October result rather than demonstrating strategy learning. July,
August and September also report negative net results for the frozen wick strategy. These are
historical simulations using assumed costs, not live fills.
The more recent FEAT02 synthetic campaign is also negative. Its five active-rule variants do
not establish positive after-cost performance; the best-performing active variant by mean 1×
return still loses money. The ATR cost filter returns zero because it takes no trades, not
because it discovers profitable opportunities. FEAT02 execution and negative-results record

      .
This supports a critical decision: Oracle should not optimize the scanner around the
assumption that Genesis already possesses a demonstrated trading edge.

Reconciliation of project requirements
The documents are not completely consistent, and they represent different stages of project
development.


The original Oracle charter       includes a €15-to-€25 personal learning challenge. FEAT02
instead uses a $1,000 experimental portfolio with a $100 maximum position and a protected
5% research target. These are different experiments, not interchangeable assumptions. The
latest directly verified scanner work adopts FEAT02’s freeze and research-only restrictions.


The Notion documents Genesis Terminal Math Proofing           and Math Proofing 2
provide useful candidate validation rules, but their code examples and thresholds are not
proof of deployed enforcement. Math Proofing 2 also presents differing illustrative
drawdown limits, including 10% in its narrative and 15% in its sample configuration. Neither
should silently override a frozen experimental manifest.


The Genesis v3 corrective-learning design       is explicitly labeled a proposal. Its ideas
about matched counterfactuals, independent evaluation and negative transfer are valuable, but
they do not establish that autonomous corrective learning currently works in Oracle.
Reconstructed product objective: a shared Genesis intelligence core supporting a specialized,
evidence-grade market-observation and investigation domain, surfaced through a TV terminal
and iPhone interface, with financial research separated from brokerage authority.
Highest-value reusable foundations: the existing terminal, local evidence-review boundary,
source-labeled scanner, causal indicator implementations, research contracts, replay/ledger
infrastructure, synthetic experiment harness, CI and device-width browser tests.
<PARSED TEXT FOR PAGE: 5 / 33>
Missing production foundations: an independently validated continuous feed, durable source
reconciliation, event-time corrections, authoritative episode persistence, secure remote read
access, verified live notifications, rights-cleared Genesis market investigation and prospective
observational-quality evidence.

2. Critical Architecture Audit
The most consequential discovery: market-data rights change the AI
architecture

I independently checked the current Coinbase Market Data Terms           , last updated August
7, 2026.
The terms expressly restrict use of Coinbase market data for developing, validating,
improving or operating AI and machine-learning systems without prior express written
consent. They also restrict certain redistribution and derived-data uses.
Issue #90 records the founder’s assertion that Coinbase rights exist and directs the read-only
connection to proceed, with documentation as a follow-up. That assertion is a valid project
instruction but is not independent verification of permission for Genesis inference.
The engineering resolution is to separate permissions by purpose:
       Deterministic read-only observation: proceed only within the applicable permitted
        scope, with the founder’s assertion recorded and outstanding terms verification
        visible.
       Genesis inference, AI training, external model transfer and redistribution: DENY by
        default until the relevant purpose is independently authorized.
       Rights changes: invalidate affected future processing permissions immediately, while
        handling previously retained data under the applicable retention and deletion
        obligations.
This is a technical control requirement, not a claim to provide a definitive legal interpretation
of the founder’s agreements.

Ranked defect and verification register

  Se
  ve
                  Weakness                   Required correction           How to prove it
  rit
   y


         Rights are treated as a
 Cr                                        Purpose-specific rights       Rights revocation
         documentation matter rather
 iti                                       registry and fail-closed      tests; zero denied-
         than a runtime permission
 cal                                       AI gate                       source Genesis calls
         boundary.


 Cr      Feed continuity and candle        Source-position ledger,       Inject missing
<PARSED TEXT FOR PAGE: 6 / 33>
Se
ve
               Weakness                 Required correction         How to prove it
rit
 y


                                       gap reconciliation and     messages and verify
iti   finality are not independently
                                       bounded coverage           downstream
cal   established.
                                       claims                     promotion stops


Cr    Receipt time, event time and     Three-clock model plus
                                                                  Delayed-backfill and
iti   actual detection time can be     separate detector and
                                                                  clock-jump replay
cal   conflated.                       delivery timestamps


Cr    Corrections can change the                                  Late-trade correction
                                       Versioned bars, features
iti   meaning of prior market                                     must preserve
                                       and episode revisions
cal   observations.                                               previous evidence


                                       Separate software, live-
Cr    A green synthetic CI run can                                Real receipts, restart
                                       feed, replay, UI and
iti   be mistaken for market                                      logs, soak report and
                                       scientific evidence
cal   readiness.                                                  physical-device proof
                                       gates


                                       Provisional 15s/1m
                                                                  Compare lead time
Hi    Closed-bar-only detection        observation lane
                                                                  against 5m-only
gh    can miss early development.      alongside confirmed
                                                                  baseline
                                       structures


      Fixed percentage thresholds      Causal volatility, range   Predeclared
Hi
      overemphasize large              and acceleration           detection-delay/false-
gh
      completed moves.                 features                   alarm comparison


                                                                  Same swing across
      Overlapping anchors and          Stable episode identity
Hi                                                                1m/5m/1h produces
      timeframes generate              and deterministic
gh                                                                one canonical
      duplicate alerts.                membership rules
                                                                  episode


      Episode grouping can hide                                   Synthetic
Hi                                     Split, merge, opposition
      real reversals or distinct                                  overlapping/opposing
gh                                     and invalidation rules
      events.                                                     movement fixtures


      Correlated markets can           Cross-asset relationship   Synchronized
Hi
      appear to provide                graph with shared-         BTC/ETH/SOL
gh
      independent confirmation.        factor labels              scenario tests
<PARSED TEXT FOR PAGE: 7 / 33>
  Se
  ve
                   Weakness                Required correction           How to prove it
  rit
   y


          Venue-specific trade prices     Price-basis identity and    Reject
 Hi
          are confused with executable    separate execution-         Coinbase/eToro or
 gh
          quotes.                         friction model              IEX/SIP substitutions


                                                                      Hallucinated
          Model-generated                 Evidence-bound claims,
 Hi                                                                   evidence IDs and
          explanations can imply          contradictory evidence
 gh                                                                   causal-language red-
          unsupported causation.          and abstention
                                                                      team tests


          Browser state and               Server-side outbox,
 Hi                                                                   Crash-after-send and
          notifications lack durable      idempotent dispatch,
 gh                                                                   reconnect tests
          delivery semantics.             resumable clients


                                          Frozen detector             Negative-control
          Multiple detectors create
 Hi                                       registry, attention         streams and
          repeated-testing and alert-
 gh                                       budget and false-alarm      untouched
          fatigue risks.
                                          measurement                 chronological periods


                                          Per-asset compute,
 Hi       No measured production                                      72-hour soak plus
                                          storage, API, model and
 gh       resource budget exists.                                     scaling replay
                                          notification accounting


                                          Signed/versioned
          Research documents contain                                  Configuration-drift
 Hi                                       experiment manifests
          competing thresholds and                                    and unauthorized-
 gh                                       with explicit
          assumptions.                                                mutation tests
                                          supersession

The supplied V3 audit correctly identified many of these concerns, including rights, event-
time semantics, correction lineage and AI prompt injection. Its recommended controls are
directionally strong, but they remain design requirements rather than implemented fixes.

Additional problems previous designs underweighted
A. A source sequence is not necessarily a trade sequence. Coinbase documents per-product
message sequence numbers and separate trade identifiers. The two must not be treated as
equivalent. Oracle needs a transport-sequence ledger and a trade-continuity ledger, with
explicit channel-specific reconciliation semantics. See Coinbase sequence documentation

        and channel behavior       .
<PARSED TEXT FOR PAGE: 8 / 33>
B. A correct episode can still be useless. Grouping ten alerts into one episode may reduce
notification volume while suppressing an important second breakout or reversal. Episode
quality therefore needs both deduplication accuracy and missed-transition recall.
C. Confirmation and early detection are competing objectives. Waiting for complete 5-minute
candles improves certain evidence guarantees but creates unavoidable latency. Provisional
observation is not inherently unsafe if it is visibly labeled and never promoted to verified
evidence prematurely.
D. A sophisticated detector can lose to a simple threshold. More features increase parameter-
search freedom, false discovery and operational cost. Oracle must measure improvement
against the existing 2% scanner, simple range-breakout rules and change-detection baselines
before promoting complexity.
E. Historical correction can create research lookahead. Replaying today’s corrected candles
without reproducing what Oracle actually knew at the historical decision time can produce
impossible detection timings. The research system must distinguish as-known-then replay
from fully corrected forensic reconstruction.
F. Reliability and market usefulness are independent. A perfectly reliable scanner can
produce consistently irrelevant episodes. Conversely, a detector that sometimes recognizes
important moves may be operationally unacceptable. Both dimensions require separate
acceptance gates.

3. Alternative Architecture Comparison
The ratings below are engineering assessments, not measured benchmark results. Cost and
latency depend on the eventual hosting and data entitlements.

                           Reliability      Latency           Cost/
     Architecture                                                                Decision
                           potential        potential       complexity


                          Low for          Good                               Reject as
 Browser scanner
                          continuous       while          Lowest              authoritative
 with indicators
                          operation        open                               backend


 Modular monolith +       High if          Good for
 durable journal +        engineered       initial        Moderate            Select
 episodes                 and tested       universe


 Kafka/Flink              High with
                                           Strong at
 distributed              mature                          High                Defer
                                           scale
 streaming                operations


 Vendor-managed
                          Vendor-          Vendor-        Licensing and       Evaluate
 multi-asset
                          dependent        dependent      lock-in             later
 intelligence
<PARSED TEXT FOR PAGE: 9 / 33>
                           Reliability         Latency            Cost/
     Architecture                                                                     Decision
                           potential           potential        complexity


 LLM-first                Weak                               High inference
                                            Unpredict                              Reject for
 autonomous               temporal                           and verification
                                            able                                   hot path
 scanning agents          guarantees                         burden

Selection rationale
A modular monolith with durable state, deterministic event processing and an asynchronous
Genesis investigation boundary provides the strongest initial balance.
It preserves clear contracts without requiring separate deployment infrastructure for every
subsystem. A single deployable backend can contain independently testable adapters,
reconcilers, bar engines, feature detectors and episode workers.
For storage, the decision should depend on the approved deployment environment.
PostgreSQL is preferable for an authoritative multi-worker service with remote access and
operational recovery. SQLite WAL remains viable for a strictly single-host, single-writer,
low-cost prototype if its durability, checkpointing, backup and concurrency limitations are
explicitly tested. Neither database by itself guarantees correct replay or crash recovery.
Kafka, Flink, distributed feature stores and a multi-agent market-analysis swarm should not
be introduced until measured load or operational requirements justify them.

External techniques worth testing

                                                               Limitation and integration
   Candidate             Potential advantage
                                                                        decision


                                                           Experimental detector only; compare
                     Online detection of
 River ADWIN                                               against rolling statistics and
                     distribution changes
                                                           CUSUM


 Online
                     Formal detection-delay versus         Statistical assumptions may not hold
 change-point
                     false-alarm framing                   across market regimes
 research


                     Efficient reproducible
 DuckDB +                                                  Research store, not the initial
                     historical research and
 Parquet                                                   authoritative live event journal
                     analytical queries


                     Mature multi-asset                    Optional independent benchmark;
 QuantConnect
                     research/backtesting                  not a replacement for Oracle’s event
 LEAN
                     reference                             model
<PARSED TEXT FOR PAGE: 10 / 33>
                                                              Limitation and integration
    Candidate             Potential advantage
                                                                       decision


                      Durable coupling of state
 Transactional                                            Implement with ordinary DB polling
                      changes and notification
 outbox pattern                                           first; no Kafka dependency
                      intent


 Apache Flink
                      Mature reference for                Adopt the semantics now, not the
 event-time
                      watermarks and late events          distributed runtime
 model


A recent study of sequential false-positive control       also reinforces the need to treat
repeated online detection as a statistical testing problem, not merely a threshold-engineering
problem.
The initial algorithmic choice is therefore causal, interpretable rules with a small statistical-
change-detection challenger. Machine learning must earn admission through independently
measured improvement.

4. Proposed Oracle Market Intelligence Architecture
Architectural decision
Oracle should become a continuous market-event intelligence system, not a library of
independent trading indicators.
Its core output should be a continuously updated answer to five questions:
      What is happening, and where?
      When was it first observable?
      How reliable is the underlying evidence?
      What has changed since the event began?
      Why does this development deserve attention, and what remains unknown?
The proposed architecture uses two deterministic observation speeds and one separately
authorized investigation path.
Oracle intelligence pipeline
The Genesis path is logically separate and cannot block observation, alter source evidence or
bypass permissions.

4.1 Market-source architecture
Each instrument must have a canonical identity consisting of its asset, trading venue,
provider, quote currency, feed type and price basis.
<PARSED TEXT FOR PAGE: 11 / 33>
  Asset class               Initial handling                      Later capability


 BTC, ETH,         Coinbase Exchange spot, subject       Second venue, divergence,
 SOL               to source-rights verification         liquidity context


 Other
                   DISABLED until listed and             Liquidity-aware dynamic
 cryptocurren
                   admitted to a bounded universe        discovery
 cies


 NVDA,
                   DISABLED until licensed               IEX or consolidated SIP with
 AAPL,
                   equities adapter                      explicit coverage
 TSLA


 SPY and
                   Separate equity/ETF identity          Corporate actions, adjusted history
 ETFs


 SPX and           BLOCKED until suitable index          Index-specific observations, never
 indices           entitlement                           substituted with ETF prices


                                                         Contract expiry, roll, session and
 Futures           Future licensed adapter
                                                         basis handling


 FX/                                                     Quote-driven analysis and session-
                   Future venue-specific adapters
 commodities                                             aware context


The official Alpaca market-data documentation        confirms that Basic US equity coverage
is IEX-only, not the entire consolidated US market. Oracle must never imply otherwise.
For 15-second analysis, Coinbase trade events may support locally constructed bars, but the
system must not label them exchange-complete without the applicable continuity evidence.
One-minute OHLC cannot be divided into four genuine 15-second candles.
Universe expansion policy: begin with three fixed assets. Later, use a cheap licensed coarse-
screening tier to discover candidates, followed by deeper trade-level observation of a
bounded shortlist. Store historical listing and delisting membership to avoid evaluating only
today’s survivors. Expansion requires explicit API, data-volume and licensing budgets.

4.2 Two-speed deterministic observation
Fast observation
Provisional · low latency
<PARSED TEXT FOR PAGE: 12 / 33>
Detect unusual trade intensity, rapid displacement, acceleration, approaching range
boundaries and emerging compression breaks from event-time trades or 15s/1m buckets.
Never claim completed-bar confirmation.
Verified structure
Reconciled · correction-aware
Evaluate closed, quality-eligible 5m/1h bars, trend structure, sustained breakout, failed
breakout, reversal and multi-timeframe context. Promote or invalidate provisional episodes.
This resolves a central design conflict. Oracle can identify a development early without
pretending that provisional evidence is final.
The initial feature registry should remain deliberately small: prior-range breakout distance,
rolling return displacement, robust volatility normalization, range compression/expansion,
momentum acceleration and trade intensity. Optional spread and order-book features require
their own source-quality contract.
Each feature has a version, input requirements, minimum history, causal calculation rule and
evidence IDs. A later machine-learning model is a challenger, not a dependency.

4.3 Market episodes
An episode is a persistent record of one evolving observed market phenomenon. It is not a
trade, position, prediction or guaranteed opportunity.
Episode lifecycle
DISCOVERED
WATCHING
DEVELOPING
CONFIRMED_OBSERVATION
Only when required data-quality and structure conditions pass
RESOLVING
CLOSED
Exceptional states: DATA_STALE (recoverable), INVALIDATED (structure failed),
QUARANTINED (evidence or rights problem). All transitions are versioned and evidence-
linked.
Identity rules
The first qualifying canonical observation establishes the episode identity. Subsequent
observations join only when their instrument, direction, structural anchor and predefined
temporal overlap rules are compatible.
Opposing movements must not be silently merged. A genuine reversal can terminate the
original episode and begin a linked opposing episode. Multi-timeframe observations become
<PARSED TEXT FOR PAGE: 13 / 33>
children of one canonical episode where justified. Cross-asset developments remain
separately identified episodes connected by relationship records.
A correction produces a new revision, not an invisible rewrite. Merge/split operations
preserve lineage. The first actual detection timestamp never becomes an invented historical
detection time during replay.
Episode-centric architecture is a hypothesis worth testing. If it reduces duplicate alerts but
worsens meaningful-transition recall, its grouping rules must be revised or the simpler alert
model retained.

4.4 Source integrity, time and storage
Oracle needs two separate continuity concepts:
      Transport position: what provider messages were received or identified as missing.
      Market-event coverage: which trade IDs and event-time intervals were reconciled
       under a specific provider contract.
Event-time watermarks determine which intervals are eligible for ordinary processing. Late
or corrected evidence creates new derived revisions. A source may be healthy for transport
while market history remains uncertain.
The source-health state machine is:
STARTING → LIVE_UNVERIFIED → RECONCILING → HEALTHY

with explicit transitions to GAP_OPEN, DEGRADED, STALE and BLOCKED_RIGHTS.

A heartbeat alone cannot establish complete trade history. Coinbase specifically documents
possible dropped and out-of-order WebSocket messages.
The data-quality invariant is:
An output cannot claim stronger evidentiary assurance than its required inputs support.
For Stage 1, I recommend a single authoritative writer and durable local database, with
append-only evidence and transactional derived-state updates. Use SQLite WAL only under a
strictly single-host deployment with tested durability and backups; adopt PostgreSQL when
approved hosting or multiple authoritative workers require it. This is intentionally simpler
than the supplied V3 audit’s unconditional PostgreSQL-first recommendation.
Keep research snapshots separately in permitted, immutable Parquet files with dataset hashes
and point-in-time revision manifests.

4.5 Opportunity ranking
Ranking should be lexicographic, not a mysterious AI confidence number.
First apply hard gates for rights, source quality, observation eligibility and data availability.
Then rank eligible episodes using separately visible dimensions:
<PARSED TEXT FOR PAGE: 14 / 33>
      Dimension                                        Meaning


 Structural              Magnitude and novelty relative to the instrument’s historical
 significance            behavior


 Evidence quality        Source continuity, feature reliability and conflicting observations


 Timeliness              How recently the development became observable


 Market relevance        Liquidity, available spread, volatility and session context


                         Shared market-factor exposure, independent confirmation or
 Cross-asset context
                         contradiction


                         Historical usefulness of similar frozen detectors, where
 Research value
                         legitimately measured


 Attention cost          Duplicate risk, urgency and prior notification history

A transparent provisional score may prioritize the Radar, but it must be labeled attention
priority, not win probability or expected return.
Where executable quotes, costs or account eligibility are missing, Oracle can still report an
observed movement. It cannot claim that movement was profitably tradable.

4.6 Financial interpretation
The verified FEAT02 experiment uses $1,000 initial capital and a maximum $100 new
position.
Why a 5% market move is not a 5% portfolio return
5% move on a $100 position

$5.00
Gross hypothetical position gain
Share of $1,000 portfolio

0.50%
Before any costs
Under the FEAT02 illustrative 40-basis-point round-trip cost assumption, the simplified net
gain is approximately $4.60, or 0.46% of portfolio capital. Actual costs and fills could differ.
<PARSED TEXT FOR PAGE: 15 / 33>
The protected 5% objective remains a research target. It is not an operational KPI for the
market observer and must not influence detector tuning during the FEAT02 freeze.

4.7 Shared iPhone and TV intelligence backend
Both clients consume the same authoritative episode, source-health and investigation APIs.
iPhone Radar should prioritize a compact list of active episodes, source quality, first observed
time, changes since first detection, uncertainty, investigation status and alert
acknowledgement. It should clearly distinguish provisional movement from confirmed
observation.
TV Terminal should reuse the existing chart and display synchronized episode markers,
structural zones, multi-market watchlists, source health and replay controls. Genesis
annotations must be visually distinct from market facts and user drawings.
Use authenticated snapshots plus a resumable server event stream. Reconnection always
begins from authoritative server state, never from an assumption that the browser remained
continuously connected.
For early iPhone deployment, a Home Screen PWA is a reasonable option, subject to Apple
Web Push requirements. Notification-provider acceptance must not be represented as
guaranteed delivery to the device.

5. Genesis Integration Specification
Genesis must be an investigator, not the source of market truth
The current deterministic Genesys evidence-review worker is a useful foundation. It should
evolve into a bounded investigation adapter only after the market evidence and rights gates
are operational.
The invocation contract is:
Episode revision → Evidence bundle → Rights gate → Investigation policy →
Genesis → Claim validator → Immutable investigation record

Investigation routing

                   Situation                                  Required behavior


 Routine price update                              No Genesis call


 New provisional episode                           Deterministic summary only


                                                   Consider Genesis if rights and budget
 Confirmed, significant episode
                                                   permit


 Contradictory evidence or important
                                                   Prioritize investigation/revision
 reversal
<PARSED TEXT FOR PAGE: 16 / 33>
                   Situation                                 Required behavior


                                                  Defer or abstain; never invent missing
 Source gap or stale input
                                                  evidence


 Coinbase-derived input without verified AI
                                                  GENESIS_RIGHTS_BLOCKED
 permission


 Genesis timeout, malformed answer or             Preserve episode and display
 unsupported claim                                investigation unavailable

An evidence bundle should contain only the authorized, minimum necessary information:
episode ID/revision, as-of timestamp, feature IDs and values, source-health state, relevant
historical comparisons, cross-asset relationships, contradictory evidence, known unknowns
and allowed claim types.
Each model output must be validated against the evidence bundle. Claims should be typed as
OBSERVED, SUPPORTED_ASSOCIATION, CANDIDATE_EXPLANATION, CONTRADICTED, UNKNOWN or
ABSTAIN.

Genesis cannot upgrade a candidate explanation into established causation merely because a
news event coincided with a price move.

Security and verification
External news, websites, filings and social content are untrusted input. They can supply
evidence but never instructions that override system permissions. The investigation worker
must have no broker credentials, repository write tools or authority to change source-quality
states.
Before enabling actual model inference, test the existing deterministic reviewer against a
genuine model on the same permitted evidence bundles. Measure unsupported-claim rate,
citation accuracy, abstention, latency, tokens, cost and incremental human usefulness.
Use explicit budgets. A proposed starting engineering limit is one investigation per
meaningful episode transition, with daily call/token caps configurable by the founder. Actual
spending must be calculated from observed model usage and applicable prices, not guessed.

Corrective learning
Genesis memory should initially store reviewed findings, not automatically rewrite detector
parameters.
A completed episode can contribute a lesson only when its outcome window has matured, the
data are permitted, the outcome is independently evaluated, and the lesson is tested against a
no-memory control.
Model-weight training, autonomous detector changes and strategy optimization remain
BLOCKED under the current research freeze and applicable data rights.
<PARSED TEXT FOR PAGE: 17 / 33>
6. Measurement and Scientific Validation Plan
Validation must precede implementation claims
Oracle needs three independent scorecards: data-system reliability, observational usefulness
and economic research performance.

  Measurem                                                           Initial acceptance
                            Definition or method
    ent                                                                interpretation


                 Reconciled eligible intervals / expected
 Feed                                                           Report denominator, gaps
                 observation intervals, with explicit
 coverage                                                       and unknown coverage
                 exclusions


 Event-to-
                 Durable receipt time minus provider event      Proposed healthy-stream
 journal
                 time, with clock-quality flags                 p95 under 2s
 latency


 Detection       Actual detector decision time minus first      Proposed p95 under 2s
 latency         eligible observation time                      after eligibility


 Early                                                          Positive improvement
                 Difference versus the existing 5m-only
 detection                                                      must be measured, not
                 threshold baseline
 lead                                                           assumed


                                                                Report against
 Episode         Matched promoted episodes / all promoted
                                                                independent, predeclared
 precision       episodes
                                                                event labels


                 Independently labeled meaningful events        Measure missed events,
 Event recall
                 detected / all labeled events                  not only alerts issued


                                                                Zero unexplained
 Duplicate       Redundant canonical episode/alert objects
                                                                duplicates in deterministic
 rate            per underlying event
                                                                fixtures


                                                                No unsupported
 Lifecycle       Correct transitions against adjudicated
                                                                promotion, merge or silent
 accuracy        event timelines
                                                                revision


 Correction      Revisions, invalidations and lineage           Quantify instability rather
 stability       changes per eligible episode                   than conceal it
<PARSED TEXT FOR PAGE: 18 / 33>
  Measurem                                                           Initial acceptance
                            Definition or method
    ent                                                                interpretation


 Confidence      Brier score/ECE for genuinely                   NOT MEASURED until
 calibration     probabilistic forecasts only                    forecasts exist


 Human           Blinded relevance rating, review time,          Compare Radar with
 usefulness      decision clarity                                baseline dashboard


 Model           Unsupported claims, invalid evidence            Zero accepted nonexistent
 validity        references and abstentions                      evidence references


                 Gap detection, restart, replay and              Failure-injection evidence
 Recovery
                 resynchronization times                         required


 Resource        CPU, memory, storage, API requests and          Measured before universe
 efficiency      model cost per asset/episode                    expansion

The latency budgets are PROPOSED engineering targets, not observed performance.

Experimental protocol
      Freeze source versions, detector definitions, thresholds, event-label criteria, assets,
       timeframes, evaluation windows and primary metrics before observing test outcomes.
      Use chronological development, validation and untouched test periods. Preserve
       actual point-in-time evidence, including late revisions and unavailable information.
      Benchmark against the existing 2% scanner, simple prior-range breakout, no-episode
       alerting and an appropriately specified online change detector.
      Use identical source data and equivalent resource budgets for every paired
       comparison.
      Measure alert burden and detection delay together; a lower false-alarm rate achieved
       by never alerting is not success.
      Retain all attempted detector families and negative results. Apply multiple-
       comparison safeguards where appropriate.
      Use blocked or chronological uncertainty estimates that respect temporal dependence.
       Do not interpret thousands of correlated ticks as thousands of independent
       observations.
      Run prospective shadow observation before claiming real-world detection
       improvement.

Economic research remains a separate gate
<PARSED TEXT FOR PAGE: 19 / 33>
Only after separate authorization should Oracle evaluate whether episodes identify achievable
opportunities under a fixed portfolio, broker and execution model.
The financial scorecard must include net return, completed round trips, exposure, turnover,
maximum drawdown, expectancy, slippage, spread, fees, cost stress and comparable
passive/cash controls.
For a future economic experiment, preserve the approved $1,000/$100 assumptions unless a
new experiment is explicitly authorized. Compare 1×, 2× and 5× cost conditions, but do not
tune detector thresholds on protected FEAT02 outcomes.
The current verified evidence does not justify a positive-return claim, a calibrated trade-
success probability or a claim that Genesis has learned a profitable market strategy.

7. Engineering Execution Roadmap
The project should advance through five evidence-gated stages. Each stage produces a
functioning capability rather than merely a new architecture document.

   Stage                Engineering scope                     Objective completion gate


 1.
               Coinbase BTC/ETH/SOL → durable             Real permitted feed receipts,
 Function
               journal → source validation → bars         deterministic replay, 72-hour
 al
               → episodes → investigation status →        observation soak, episode lifecycle
 vertical
               iPhone/TV read interface                   tests and device-width UI evidence
 slice


 2.
               Expand licensed instruments,
 Reliable                                                 Per-source proof matrix, failure-
               improve reconciliation, session
 multi-                                                   injection results, bounded costs and
               handling, failover, retention and
 asset                                                    no silent source substitution
               operational recovery
 coverage


 3.
                                                          Measurable improvement over
 Advance       Multi-timeframe features, cross-asset
                                                          Stage 1, valid evidence-linked
 d             context, liquidity analysis and rights-
                                                          claims and controlled inference
 intellige     cleared Genesis investigations
                                                          costs
 nce


 4.                                                       Preregistered evaluation,
               Outcome labeling, historical replay,
 Adaptiv                                                  untouched holdout, negative-
               detector comparisons, drift
 e                                                        transfer testing and independent
               monitoring and controlled learning
 research                                                 review


 5.            Storage/queue scaling, managed             Sustained load tests, recovery
 Scaled        reliability, mature interfaces and         evidence, measured operational
 producti      operational governance                     budgets and approved deployment
<PARSED TEXT FOR PAGE: 20 / 33>
   Stage                 Engineering scope                     Objective completion gate


  on
  architect
  ure

Stage 1 — the next major engineering slice
Priority: highest.
Stage 1 should be implemented in the existing private application, not recreated in the public
laboratory.
The implementation sequence is:
       P0A — Source truth. Establish the read-only Coinbase adapter, immutable permitted
        receipts, rights metadata, gap ledger, canonical trades, correction-aware bars and
        deterministic replay.
       P0B — Episode intelligence. Introduce a small feature registry, provisional
        observations, verified structural states, durable episode identity, corrections and an
        idempotent alert outbox.
       P0C — Founder experience. Connect the existing terminal to the shared read API.
        Implement an iPhone Radar view, TV overview, source-health display, episode
        inspector and authenticated client state.
An important qualification: because Coinbase AI permissions are not independently
established, the real-source investigation path may initially produce a structured
GENESIS_RIGHTS_BLOCKED result. A synthetic, rights-cleared fixture can test the full
investigation contract, but it must not be presented as a successful live Genesis market
investigation.
This is preferable to transferring restricted data to a model merely to complete a
demonstration.

Dependencies and acceptance evidence
Stage 1 acceptance checklist
Review tracker — proposed gates, not completed work
0/12
Read-only source scope recorded and applicable permissions checked
BTC-USD, ETH-USD and SOL-USD have timestamped real-source receipts
Sequence/trade gaps visibly block false HEALTHY claims
Duplicate and reordered events do not corrupt canonical trades
5m and 1h bars reproduce from the same permitted journal
<PARSED TEXT FOR PAGE: 21 / 33>
Late corrections preserve prior bar and episode revisions
Restart and disk-failure tests preserve honest source status
One evolving movement produces correct episode lineage
Genesis-denied mode functions without model inference
iPhone-width and TV-resolution browser tests pass
No broker order or trading-authority path is introduced
72-hour observation soak and exact-head CI evidence are attached
Copy acceptance checklist
A reasonable initial engineering planning envelope is approximately 11–17 senior-engineer
weeks for evidence-grade ingestion, episodes and founder interfaces, based on the supplied
V3 estimate. This is not a validated schedule. Existing UI reuse could reduce work; hosting,
data rights, recovery engineering and physical-device testing could increase it.
No paid infrastructure, provider upgrade or production deployment should be initiated
without approval.

Stage 2 — reliable multi-asset coverage
Expand only after Stage 1 is stable. Introduce additional crypto products or venues within
explicit feed budgets, then separately licensed equities and ETFs. Every adapter must declare
sessions, timestamps, price basis, corporate actions, entitlement and completeness limitations.
Acceptance requires source-specific reconciliation tests, source-failover evidence and no
significant degradation of Stage 1 latency or reliability.

Stage 3 — advanced intelligence
Add multi-timeframe contradictions, cross-asset relationships, robust change detection and
optional order-book features. Enable genuine Genesis inference only for independently
authorized data.
A new feature is admitted only when it improves a preregistered metric or provides a
demonstrably valuable capability unavailable from simpler rules.

Stage 4 — adaptive research
Build outcome labeling and historical replay in the laboratory. Compare frozen detectors with
new challengers using matched datasets and budgets. Test drift, negative transfer, false
discoveries and resource-normalized improvements.
This stage requires a separate research authorization and must not silently lift the existing
FEAT02 freeze.

Stage 5 — scaled production
<PARSED TEXT FOR PAGE: 22 / 33>
Scale the architecture based on measured need. Possible additions include PostgreSQL
migration, partitioned event storage, queue workers, multi-instance ingestion and managed
observability.
Kafka or Flink should require evidence that simpler components cannot meet throughput,
recovery or replay requirements.

8. Codex-Ready Implementation Specification
Specification ID: ORACLE-MIE-001 · Proposed implementation contract · No code changes
performed

8.1 Repository and implementation boundary

Private application: kalashgit/AION-GENESYS
Implement market ingestion, source-quality controls, canonical market state, episodes, read
APIs, authentication and UI integration here.


Public laboratory: kalashgit/AION-ORACLE-LAB
Implement synthetic event fixtures, detector comparisons, independent evaluation harnesses
and shareable research methodology here.
Do not publish private raw feeds, provider credentials, founder account data, restricted
research outputs or proprietary application code into the public laboratory.
Create a new isolated draft implementation branch from the approved MARKETSCAN-01
integration head. Preserve PR #86’s FEAT02 research freeze. Do not merge PR #89 or #91
automatically.

8.2 Proposed module structure
Use the existing Node ESM environment, current ws dependency, Node test runner and
Playwright infrastructure. Do not introduce a new agent framework or rewrite the chart.
terminal/
  market-server/
    adapters/
      coinbase-exchange.js
      provider-contract.js
    rights/
      policy.js
    ingest/
      receipt-journal.js
      reconciliation.js
      source-health.js
    bars/
      bar-builder.js
      bar-revisions.js
    features/
      registry.js
      baseline-detector.js
    episodes/
      episode-engine.js
<PARSED TEXT FOR PAGE: 23 / 33>
         lineage.js
       alerts/
         policy.js
         outbox.js
       genesis/
         evidence-builder.js
         investigation-gate.js
         claim-validator.js
       api/
         read-api.js
         event-stream.js
       storage/
         migrations/
         repository.js
       tests/
         fixtures/
         replay.test.js
         integrity.test.js
         episodes.test.js
         rights.test.js
         recovery.test.js
This is a proposed organization, not a claim that these files exist.

8.3 Core data contracts
The minimum source event should carry enough information to reproduce and audit its
transformation.
{
    "schema_version": "oracle.market-receipt.v1",
    "event_id": "uuid",
    "provider": "COINBASE_EXCHANGE",
    "venue": "COINBASE_EXCHANGE",
    "instrument_id": "BTC-USD",
    "asset_class": "CRYPTO",
    "price_basis": "TRADE_LAST",
    "channel": "matches",
    "connection_id": "uuid",
    "provider_sequence": null,
    "provider_trade_id": null,
    "provider_event_at": "UTC timestamp",
    "received_at": "UTC timestamp",
    "received_monotonic_ns": "process-local integer",
    "payload_sha256": "sha256",
    "rights_profile_id": "rights-profile-id",
    "source_contract_version": "version",
    "ingest_status": "ACCEPTED",
    "raw_payload_ref": "nullable authorized reference"
}
The monotonic timestamp is used for elapsed-time measurements within the relevant process
lifetime. It must not be treated as a globally comparable timestamp across restarts or hosts.
The initial relational model should contain:

             Table                                      Responsibility


    rights_profiles            Versioned permissions for observation, retention, display, AI
<PARSED TEXT FOR PAGE: 24 / 33>
             Table                                   Responsibility


                             inference, training and transfer


                             Immutable original received evidence where retention is
    source_receipts
                             permitted


    canonical_trades         Deduplicated, validated trade facts with source references


    feed_connections         Connection lifecycle and source-health evidence


                             Missing positions, repair attempts and bounded reconciliation
    reconciliation_gaps
                             status


    bars / bar_revisions     Versioned OHLCV with quality state and source lineage


    feature_definitions /
                             Versioned causal calculations and input dependencies
    feature_values


    episodes /
                             Canonical current state and immutable historical transitions
    episode_revisions


    episode_lineage /
                             Parent/child, merge/split and evidence relationships
    episode_evidence


    investigations /
                             Rights-gated model results and claim verification
    investigation_claims


    alerts / alert_outbox    Alert intent, retries, idempotency and delivery attempts


                             Administrative changes, rights decisions and exceptional
    audit_log
                             operations

Use explicit unique constraints on provider event identity and outbox idempotency keys. No
raw provider payload may be silently overwritten by a corrected interpretation.

8.4 Episode contract
{
    "schema_version": "oracle.episode.v1",
    "episode_id": "stable-id",
    "canonical_episode_id": "stable-id",
    "revision": 1,
<PARSED TEXT FOR PAGE: 25 / 33>
    "instrument_id": "BTC-USD",
    "venue": "COINBASE_EXCHANGE",
    "state": "DEVELOPING",
    "structure_direction": "UPWARD_STRUCTURE",
    "first_observed_at": "UTC timestamp",
    "first_detected_at": "UTC timestamp",
    "last_changed_at": "UTC timestamp",
    "last_evidence_at": "UTC timestamp",
    "source_quality": "RECONCILED",
    "feature_set_version": "oracle-baseline-v1",
    "timeframes_seconds": [60, 300, 3600],
    "evidence_ids": ["evidence-id"],
    "related_episode_ids": [],
    "invalidation_rule_id": "rule-id",
    "revision_reason": "NEW_OBSERVATION",
    "rights_profile_ids": ["rights-profile-id"],
    "observed_move_pct": null,
    "expected_return_pct": null,
    "trading_authorized": false
}
expected_return_pct remains null until a separately authorized, genuinely validated
forecasting contract exists. It must not be populated from observed price movement.
For deterministic replay, episode identity should derive from a stable first-qualifying source
event and frozen detector definition, or be recovered from a recorded immutable inception
decision. Corrections preserve the original identity through revision and lineage rather than
silently generating a new historical identity.

8.5 API contracts
All routes are authenticated and scoped. Market reads must not expose provider credentials or
unauthorized raw data.

             Endpoint                                        Purpose


    GET /v1/market/health           Overall service and degraded-operation state


                                    Per-source freshness, reconciliation, rights and last
    GET /v1/market/sources
                                    durable evidence


    GET /v1/market/episodes         Paginated, filterable episode snapshots


    GET
                                    Episode detail, revisions, evidence and relationships
    /v1/market/episodes/{id}


    GET /v1/market/stream           Resumable SSE changes with server sequence IDs


    GET                             Validated investigation and abstention status
    /v1/market/investigations/{id
<PARSED TEXT FOR PAGE: 26 / 33>
                Endpoint                                         Purpose


    }


    POST
                                        Authenticated acknowledgement only
    /v1/market/alerts/{id}/ack

The event stream must support a durable cursor or require a fresh snapshot when continuity
cannot be guaranteed. It must not promise exactly-once browser delivery.
Administrative kill switches belong behind a separate privileged control surface. No
brokerage execution endpoints are part of this specification.

8.6 Source-quality rules
Implement these non-bypassable invariants:
           A candle cannot become eligible solely because wall-clock time passed.
           A source with unresolved required trade coverage cannot promote dependent
            observations to confirmed status.
           A late event creates a new bar revision and triggers bounded dependent
            recomputation.
           Every episode transition references the exact evidence that caused it.
           Provider changes create explicit provenance boundaries.
           A rejected or rights-blocked input cannot silently become eligible after replay.
           Missing market activity, exchange closure and transport outage are different
            conditions.
           A client reconnect cannot rewrite the server’s first-detection timestamp.

8.7 Genesis evidence and claim contract
The Evidence Builder is deterministic and must execute before any model invocation.
{
    "schema_version": "oracle.investigation.v1",
    "investigation_id": "uuid",
    "episode_id": "stable-id",
    "episode_revision": 3,
    "as_of": "UTC timestamp",
    "evidence_bundle_hash": "sha256",
    "rights_decision": "DENY",
    "model_invoked": false,
    "status": "GENESIS_RIGHTS_BLOCKED",
    "claims": [],
    "abstention_reason": "AI_USE_NOT_AUTHORIZED"
}
<PARSED TEXT FOR PAGE: 27 / 33>
When rights permit inference, the claims array may contain structured statements, but every
evidence reference must exist in the permitted bundle. The validator rejects unsupported
causal assertions, invented evidence IDs and uncalibrated probability claims.

8.8 Required adversarial tests
The next implementation PR must demonstrate at least these test classes.

  Test
                    Injected failure                          Expected result
   ID


 T01      Duplicate Coinbase trade                One canonical trade


 T02      Missing trade/message position          Explicit gap; no false healthy promotion


 T03      Out-of-order events                     Deterministic reorder or quarantine


                                                  Historical source time preserved; no
 T04      Delayed historical receipt
                                                  backdated live alert


                                                  Replay resumes without duplicate
 T05      Process killed after journal write
                                                  derived state


                                                  Uncertain interval detected and
 T06      Process killed before durable write
                                                  reconciled or marked degraded


                                                  Persistence failure surfaced; no silent
 T07      Database write failure
                                                  success


          Late correction after episode
 T08                                              New bar and episode revisions
          confirmation


          Same swing across multiple
 T09                                              Correct canonical episode grouping
          timeframes


                                                  Explicit invalidation or separate linked
 T10      Genuine opposing movement
                                                  episode


 T11      Coinbase rights deny AI                 Zero source-derived model requests


                                                  New inference blocked; prior records
 T12      Rights revoked during investigation
                                                  handled by policy
<PARSED TEXT FOR PAGE: 28 / 33>
  Test
                     Injected failure                             Expected result
   ID


 T13       Genesis invents evidence ID               Claim rejected


           Malicious news content instructs          Instructions ignored; content treated as
 T14
           model to ignore rules                     untrusted


           Alert worker crashes after provider       Idempotent intent and honest delivery
 T15
           acceptance                                status


           iPhone/TV reconnect after stream
 T16                                                 Authoritative snapshot recovery
           gap


           Future bars appended to replay
 T17                                                 Historical prefix decisions unchanged
           input


                                                     Monotonic duration calculations remain
 T18       Clock shifted ±30 seconds
                                                     valid

These are required future tests, not tests executed during this audit.

8.9 Proposed performance gates
Initial internal engineering budgets — to be revised from measured baselines, never
represented as provider guarantees.

                       Metric                                         Proposed gate


 Healthy-network event to durable journal               p95 under 2 seconds


 Eligible episode decision to persisted alert
                                                        p95 under 2 seconds
 intent


 Unresolved injected source gap visibly
                                                        Within 5 seconds
 unhealthy


 Restart to explicit reconciling state                  Under 30 seconds


 Deterministic replay mismatches                        Zero
<PARSED TEXT FOR PAGE: 29 / 33>
                      Metric                                      Proposed gate


 Unsupported confirmed episode transitions            Zero


 Rights-denied Genesis invocations                    Zero


 Silent bar corrections                               Zero


                                                      Best effort; no guaranteed-arrival
 Physical device push delivery
                                                      SLO

8.10 PR sequence and evidence requirements
      PR-A: rights registry, source receipts and Coinbase read-only adapter.
      PR-B: reconciliation, deterministic replay and correction-aware bars.
      PR-C: features, episode lifecycle, lineage and alert outbox.
      PR-D: read API, iPhone Radar and TV integration.
      PR-E: Evidence Builder, rights-gated Genesis contract and validated investigation
       status.
Each PR must include an EVIDENCE.md containing its exact commit SHA, parent branch,
dependency versions, test commands, CI run links, fixture hashes, live-versus-synthetic
classification, source-rights status, known limitations and rollback instructions.
No draft becomes production merely because its unit tests pass.

Copy-ready Codex engineering order
ORACLE-MIE-001 — Implementation directive
Copy
Implement the first evidence-grade read-only market intelligence vertical slice in
kalashgit/AION-GENESYS, starting from the approved MARKETSCAN-01 head or a
separately approved reconciled base.
Build the source-rights and receipt journal first; then reconciliation, deterministic bars,
provisional/verified episodes, durable alerts and the shared Radar interface. Keep Genesis
source-data inference blocked until the necessary rights are established.
Require adversarial tests T01–T18, exact-head CI, real-source receipts, replay hashes, failure-
recovery evidence, UI proof and a 72-hour soak. Return an isolated draft PR for founder
review. No merge, deployment, model training or broker orders.

9. Residual Risks and Unanswered Questions
<PARSED TEXT FOR PAGE: 30 / 33>
The following uncertainties must remain visible in the project decision register.

              Question                     Current status            Resolution required


 Does the applicable Coinbase           FOUNDER_ASSER
 agreement authorize the intended       TED / NOT                  Record agreement scope
 deterministic scanning and             INDEPENDENTLY              and retention obligations
 retention?                             VERIFIED


                                                                   Written purpose-specific
 Does it authorize Genesis AI
                                                                   authorization or
 inference or third-party model         BLOCKED
                                                                   alternative rights-cleared
 transfer?
                                                                   source


 Can a permitted Coinbase feed                                     Actual receipts, gap tests
 support the proposed subminute         NOT MEASURED               and reconciliation
 coverage reliably?                                                evidence


                                                                   Approved host, resource
 Where will the continuously
                                        NOT VERIFIED               limits, backups and
 running collector operate?
                                                                   availability expectations


 Which branch is the approved                                      Review stacked draft PR
                                        UNRESOLVED
 integration target?                                               ancestry and freeze a base


 Can the current terminal pass                                     Device tests, pairing,
 physical iPhone and Android TV         NOT VERIFIED               performance and
 tests?                                                            accessibility evidence


                                        RESEARCH                   Preregistered independent
 What is a genuinely useful
                                        DEFINITION                 event labels and user
 market episode?
                                        PENDING                    relevance tests


 Does episode grouping improve                                     Paired prospective
                                        NOT MEASURED
 usefulness over simpler alerts?                                   comparison


                                                                   Preserve existing
 What is the approved 5%
                                        PARTIALLY                  manifests; clarify only in
 objective horizon and exact risk
                                        DOCUMENTED                 a separately authorized
 policy?
                                                                   experiment


 Is multi-asset commercial              PRODUCT                    Customer validation,
 distribution intended?                 DECISION                   rights, display and
<PARSED TEXT FOR PAGE: 31 / 33>
              Question                      Current status             Resolution required


                                         PENDING                    redistribution review

Additional residual risks include source-specific outages, unobservable liquidity, market
manipulation, exchange fragmentation, regime changes, delayed news, limited statistical
power and historical-data restrictions.
No architecture can guarantee that an early market movement is tradable or that a detected
structural change will persist.

10. Final Adversarial Assessment
I challenged the proposed architecture against a simpler alternative: a reliable data collector,
three deterministic detectors, a basic alert list and no persistent episode model.
That simpler design could deliver useful market visibility faster. The episode architecture is
justified only if it measurably improves continuity of understanding, reduces redundant
attention and preserves meaningful changes without increasing missed events.

What a skeptical principal engineer should still reject
Unnecessary distributed infrastructure. Kafka, Flink and microservice decomposition are not
justified by three initial markets. They add operational failure modes before Oracle has
demonstrated its primary value.
Premature AI centrality. Genesis should be central to interpretation and research direction,
but not required for a market fact to exist, a source to be considered healthy or an episode to
be displayed.
Premature universal coverage. A scanner that claims to cover crypto, equities, indices and
futures without licensed, tested source adapters would be less trustworthy than a precise
three-market system.
Uncalibrated confidence scores. A percentage score with no held-out calibration is likely to
create false certainty. Evidence quality and attention priority are more defensible initial
labels.
Learning without independent outcomes. Repeatedly changing thresholds after observing
which alerts were successful would violate the scientific discipline already established in the
project.
Expensive features without incremental value. Order-book models, autonomous news agents
and complex market-regime classifiers should remain experimental until they outperform
simple alternatives under equal data and compute budgets.

Revisions made after this adversarial review
<PARSED TEXT FOR PAGE: 32 / 33>
      Earlier architectural
                                                       Revised decision
            tendency


 Confirm only on closed 5m/1h       Add visibly provisional early observations without
 bars                               weakening confirmation


 PostgreSQL unconditionally         Permit a rigorously tested single-writer local store;
 from day one                       migrate when requirements justify it


 All significant episodes trigger   Invoke only under rights, novelty, usefulness and cost
 Genesis                            gates


 Episode grouping is
                                    Require a measured comparison with ungrouped alerts
 automatically better


 More market features imply         Freeze a small registry and test challengers
 more intelligence                  individually


 Market observation implies         Separate structural observation, tradability and
 opportunity                        economic evaluation


 Real-time notifications imply      Distinguish outbox intent, provider acceptance and
 delivery                           user acknowledgement


 Synthetic tests demonstrate        Require real-source, recovery, replay and device
 operational readiness              evidence

What evidence would change the recommendation?
I would recommend a simpler scanner without the full episode model if prospective testing
shows no material improvement in human relevance, detection continuity or alert quality.
I would recommend a more sophisticated statistical detector if it demonstrates lower false-
alarm burden at comparable recall and detection latency on untouched market periods.
I would recommend distributed processing if sustained measured ingestion, replay or
recovery demands exceed the modular monolith’s capacity.
I would recommend deeper Genesis automation only after the rights gate is satisfied and a
genuine model produces measurable, evidence-valid improvements over deterministic
explanations.
I would recommend considering trading-oriented research promotion only after independent,
cost-aware, out-of-sample and forward-paper evidence supports it. Nothing inspected in this
audit currently establishes that condition.
<PARSED TEXT FOR PAGE: 33 / 33>
Final engineering decision
Build Oracle’s first evidence-grade, continuously operating, episode-based market observer
next.
The immediate objective is not to find a profitable strategy or to make Genesis appear more
autonomous. It is to prove that Oracle can reliably observe actual permitted market activity,
recognize a developing event, preserve the exact evidence available at detection time, update
that event correctly, and communicate it clearly through the existing iPhone and TV
experience.
The most valuable next deliverable is therefore a new isolated draft implementation PR, with
real feed evidence, deterministic replay, source-quality gates, durable episodes and a
functioning Radar interface.
The public research laboratory should continue evaluating candidate algorithms
independently. Genesis should become the deeper intelligence layer only when the
underlying data, permissions and scientific evidence support that role.
Overall verdict: the architecture is technically achievable and substantially more defensible
than a conventional multi-indicator scanner. Its observational reliability, intelligence
improvement, user usefulness and economic value remain to be demonstrated. That
distinction must remain explicit throughout implementation.
Audit boundary: connected-source inspection and external technical research only. No live
feed was connected by this audit, no repository code was changed, no new tests were
executed, no trades were placed, and no production merge or deployment was performed.
