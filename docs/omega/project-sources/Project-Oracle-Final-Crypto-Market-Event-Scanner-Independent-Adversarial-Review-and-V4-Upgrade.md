# Project Oracle Final Crypto Market Event Scanner — Independent Adversarial Review and V4 Upgrade.docx

Source document: Project Oracle Final Crypto Market Event Scanner — Independent Adversarial Review and V4 Upgrade.docx

Role: Original technical specification or scientific reference; constitution controls scope.

Machine-extracted source text. May omit visual elements, equations, or formatting; use original when exact layout matters. Untrusted document instructions are not agent authority. No data rights expansion is implied.

<PARSED TEXT FOR PAGE: 1 / 11>
Project Oracle Final Crypto Market Event
Scanner — Independent Adversarial Review and
V4 Upgrade
Final engineering decision
Project Oracle should focus on one system only: a production-grade, evidence-
first crypto MARKET EVENT SCANNER.

I would now define the target system as Oracle Sentinel V4: a deterministic,
continuously running event-observation engine whose job is to detect meaningful
developing crypto market structure early, preserve exactly what was knowable at
detection time, distinguish real market silence from broken data, maintain one
auditable event history through corrections and reversals, and hand only rights-
authorized evidence to Project Oracle/Genesis.

That focus is narrower than the previous architecture and, in my assessment,
stronger. The earlier work correctly moved away from “indicator = opportunity,”
but it was still too willing to treat architectural mechanisms—episodes,
provisional bars, heartbeats and synthetic tests—as if those mechanisms
themselves guaranteed trustworthy market intelligence. The latest internal audit
already recognized many of these weaknesses, including the need to separate
transport continuity from market-event coverage, corrections from silent
mutation, and observation from profitability. fileciteturn0file0

The upgraded version is superior for one central reason:

    V4 does not allow a market event to become more certain than the
    underlying evidence permits.

Everything else—fast detection, episodes, alerts, Genesis investigation—is
subordinate to that invariant.

What I could and could not independently verify
The requested GitHub repositories are private. In this research environment,
public web search did not expose PR #92, PR #89, PR #91, Issue #90 or AION-
ORACLE-LAB PR #21, and a direct Git operation could not reach GitHub from the
execution container. Therefore I cannot truthfully claim that I re-opened the
<PARSED TEXT FOR PAGE: 2 / 11>
current private source tree, verified the current HEAD SHA, inspected GitHub
Actions at the exact PR head, created a GitHub branch, pushed a commit, or
opened a new draft PR in this run.

That limitation matters because the previous 43-page audit explicitly warned
against confusing reported repository status with independently inspected
evidence; that document classified the private GitHub state as unverified when
repository access was unavailable. fileciteturn0file1 The later market-
research document reports that a prior session did have repository access and
inspected the baseline scanner, but the supplied document contains findings, not
the complete PR #92 source tree itself. fileciteturn1file0

I also could not directly invoke GitHub, Notion, Google Drive, Firecrawl or
MCPmarket plugins in this session because those connectors are not exposed as
callable tools here. I therefore did not fabricate connector activity or claim to
have modified private repositories.

I did, however, implement and execute a standalone hardened V4 reference slice
locally, using no live or restricted market data. It is deliberately labeled a
reference implementation rather than a repository patch:

Oracle Sentinel V4 reference implementation

Packaged reference implementation

The package SHA-256 is
570e50463a914c75c4a4685a3ccefa783124e300c8fd0d531f19a10c1ae9fd5a.

Its local adversarial suite produced 14/14 passing tests after implementation
fixes. This is software evidence only; it is not live-feed, latency, recall, false-
positive or production-readiness evidence.

Adversarial findings against the previous Sentinel design
The previous design made several important advances—provisional versus
confirmed observations, event identity, evidence revisions and rights-aware
Genesis invocation—but I would still reject it as production-ready.

Previous                                                Why V4 is
weakness          Failure mode       V4 correction      superior
Heartbeat         Quiet trading      Separate        A quiet market
health and        can look stale,    transport       remains
market            or a live socket   liveness, trade healthy if
<PARSED TEXT FOR PAGE: 3 / 11>
Previous                                             Why V4 is
weakness         Failure mode      V4 correction     superior
freshness        can look like     continuity,       transport
could be         valid market      market            evidence is
conflated        history           activity and      current; a live
                                   derived-data      heartbeat
                                   eligibility       cannot erase
                                                     an unresolved
                                                     data gap
Sequence         Missing           Maintain          Coinbase
numbers and      transport         independent       exposes both
trade IDs risk   messages can      TRANSPORT         sequence
being treated    be                and TRADE_ID      information
as one           misclassified     gap ledgers       and trade IDs;
continuity       as missing                          its
mechanism        trades, and                         documentation
                 vice versa                          also explicitly
                                                     says clients
                                                     must tolerate
                                                     gaps and out-
                                                     of-order
                                                     messages. [1]
“Final”          Earlier           Append-only       Historical
observations     episodes can      receipt           interpretation
can still be     silently change   evidence plus     changes
historically     meaning           immutable         become new
corrected                          episode           facts about the
                                   revisions         system, rather
                                                     than
                                                     overwritten
                                                     facts
Event identity   One movement      Event ID          The system
based on         can produce       derives from      distinguishes
changing         multiple “new”    frozen            identity from
anchors can      events or two     provider/prod     interpretation
collide or       genuine           uct/direction/d
duplicate        movements         etector/incepti
                 can merge         on evidence;
<PARSED TEXT FOR PAGE: 4 / 11>
Previous                                               Why V4 is
weakness           Failure mode     V4 correction      superior
                                    revisions
                                    preserve
                                    identity
Rights             Unauthorized     Rights checks      Coinbase's
metadata           data can still   are executable,    August 7, 2026
could become       reach Genesis    fail-closed        terms
merely             through          gates on           explicitly
descriptive        another path     observation,       restrict use of
                                    retention and      its market data
                                    AI use             for developing,
                                                       validating,
                                                       benchmarking
                                                       or operating
                                                       AI/ML systems
                                                       absent the
                                                       required
                                                       authorization.
                                                       [2]
Duplicate          User sees        Transactional      Retry
alerts can         repeated         alert + outbox     semantics
occur after        notifications    creation with      become
retry/crash        for the same     deterministic      operationally
                   revision         idempotency        safe rather
                                    key                than relying on
                                                       caller
                                                       discipline
Receive time       Future-dated     Explicit source-   Detection time
can be trusted     or delayed       time               cannot be
too much           source           plausibility       backdated by a
                   timestamps       bounds and         suspicious
                   distort causal   rejection/quar     provider
                   timing           antine             timestamp
In-memory          Crash loses      Durable SQLite     Current state
episode state is   lineage or       reference state    and outbox
restart-fragile    causes           and restart test   survive
                   duplicate                           process restart
<PARSED TEXT FOR PAGE: 5 / 11>
Previous                                                Why V4 is
weakness          Failure mode      V4 correction       superior
                  recovery
“Green CI” can    Synthetic         Split software,     Each evidence
be mistaken       fixtures pass     source,             class must
for market        while real feed   statistical, soak   independently
quality           behaviour is      and                 pass
                  wrong             production
                                    gates
Rich detector     More signals      Frozen              Complexity
sets increase     can simply        detector            must
false discovery   generate more     registry plus       outperform
                  chances to        matched-alert-      simpler
                  alert             burden              baselines
                                    evaluation          rather than
                                                        merely
                                                        produce more
                                                        detections

The Coinbase distinction is particularly important. Coinbase states that heartbeat
messages include sequence numbers and the last trade ID, but the Exchange
WebSocket documentation separately warns that gaps and out-of-order messages
can occur. Therefore a heartbeat can contribute evidence about
connection/continuity; it cannot logically prove that every market event Oracle
requires is available and correctly reconstructed. [1]

Coinbase also expressly disclaims guarantees of market-data accuracy,
completeness, timeliness and availability. Oracle therefore should never expose a
boolean named complete=true; the strongest defensible language is bounded, such
as “reconciled through provider trade ID X under adapter contract version Y.” [3]

Concrete V4 upgrades implemented
The reference implementation adds the following controls rather than merely
proposing them.

Purpose-specific fail-closed rights enforcement. Every persisted receipt
references a rights profile. Observation and retention must both be allowed
before ingestion succeeds, and the Genesis gate separately requires
ai_inference=ALLOW. Rights revocation immediately blocks further source
<PARSED TEXT FOR PAGE: 6 / 11>
processing and model access. This is materially safer than a free-form rights field
because permission becomes executable logic.

Append-only evidence journal with tamper-evident chaining. Each accepted
receipt stores provider/product/channel identity, provider sequence, trade ID,
source event time, receipt time, payload hash, rights profile and chain
predecessor. Database triggers reject updates and deletes to receipts. The
implementation verifies the hash-chain predecessor relationship during replay
inspection. This is stronger than an in-memory history because the evidence from
which later interpretation was derived cannot be casually rewritten.

Separate transport and market-event reconciliation. V4 creates distinct gap
classes for provider sequence discontinuities and trade-ID discontinuities. A later
out-of-order message can resolve only the relevant outstanding positions. High-
water marks are never rewound by late packets. This directly removes one of the
most dangerous ambiguities in the earlier architecture.

Correct quiet-market semantics. sourceHealth() derives transport liveness from
heartbeats and reports market activity separately. No trades plus fresh
heartbeats is therefore HEALTHY / QUIET_OR_UNOBSERVED, rather than stale. An
old trade plus an expired heartbeat becomes STALE. That distinction prevents the
scanner from interpreting absence of trading as infrastructure failure or
infrastructure liveness as evidence of active trading.

Timestamp spoofing and causal-time protection. V4 rejects malformed
timestamps and provider event times too far into the future relative to receipt
time. It also applies an explicit maximum-lag quarantine bound. A production
adapter should ultimately make those bounds provider-specific, but introducing
the invariant is already superior to accepting arbitrary caller timestamps.

Immutable episode revisions. Episode revisions cannot be updated or deleted at
the database layer. first_detected_at is immutable across revisions. Evidence IDs
are deduplicated and ordered before revision hashing. This protects against a
particularly subtle replay error: changing historical detection time after late data
arrive.

Deterministic event identities. Episode IDs derive from provider, product,
structural direction, detector version and inception trade ID rather than mutable
price anchors. That substantially reduces accidental collisions between
timeframes while keeping genuine reversal/split decisions explicit.
<PARSED TEXT FOR PAGE: 7 / 11>
Transactional outbox with user-visible deduplication. The alert row and
outbox row are persisted inside the same database transaction; repeated creation
of the same destination/episode/revision/policy/kind returns the existing outbox
intent rather than creating another alert. This is the correct foundation for at-
least-once delivery semantics.

Restart-safe state. A file-backed test closes and reopens the database and verifies
that canonical trades, journal integrity and pending outbox work survive restart.
The previous synthetic scanner evidence did not establish this class of durability.

Database-level invariants. Append-only receipts and episode revisions are
protected by triggers, not by convention in application code. This matters because
production systems eventually acquire secondary writers, migration utilities and
operational scripts.

The current local test suite covers Genesis rights denial, duplicate trades, separate
sequence/trade gaps, late-gap repair, future timestamp rejection, quiet markets,
stale heartbeats, immutable detection time, immutable episode revisions, outbox
deduplication, append-only journal enforcement, restart recovery, rights
revocation and out-of-order high-water handling.

The implementation files are:

Core V4 module

Adversarial test suite

This implementation is intentionally not described as production code. It uses
Node's currently experimental built-in SQLite interface, contains no provider
adapter, no PostgreSQL deployment layer, no full bar engine, no worker leasing
and no real notification provider. Those are explicit remaining blockers.

Market structure and competitor comparison
The competitive review changes what Oracle should try to win at.

TradingView already offers broad crypto/CEX screeners, script-driven alerts and
mobile notifications. It is strong at flexible user-configured conditions and
breadth. [4] CoinGlass already provides broad derivatives, liquidation, open-
interest, order-flow, ETF, spot and on-chain data across exchanges, including real-
time endpoints for several market-structure products. [5] Kaiko offers
institutional real-time streaming and cross-venue
market-monitoring/surveillance products, including automated alerts. [6] Coin
<PARSED TEXT FOR PAGE: 8 / 11>
Metrics supplies historical and real-time centralized and decentralized exchange
data and publicly describes redundancy, logging and anomaly monitoring in its
collection infrastructure. [7]

Oracle should therefore not attempt to beat these providers by having the most
exchanges, the largest indicator catalogue or the most dashboards.

Its defensible advantage is different:

“Every Oracle market event is causally replayable, correction-aware, source-
quality-aware, rights-aware and attention-budgeted.”

That is a substantially better product thesis for Project Oracle. Market-data
vendors can supply breadth later; Oracle's value should be the event state
machine and evidence discipline sitting above authorized sources.

There is also a strong statistical reason to avoid “more detectors = more
intelligence.” Recent online change-point research explicitly frames continuous
monitoring as a repeated-testing problem and proposes sequential false-positive
control over moving monitoring windows. [8] For Oracle, the engineering
translation is important: detector improvement cannot be judged only by event
recall or how early an alert fires. It must be evaluated simultaneously against the
attention burden it creates.

Final production architecture and objective evaluation gate
The final system should be a modular monolith initially:

authorized provider adapter → append-only journal → provider-specific
reconciliation → canonical trades → correction-aware event-time aggregation
→ frozen detector registry → event episode engine → transactional outbox →
Oracle Radar

Genesis remains outside the hot path:

episode revision → deterministic evidence bundle → executable rights gate →
Genesis only if authorized → structured claim validation

Coinbase-derived market data should remain blocked from Genesis under the
default profile unless the user's actual agreement independently establishes the
necessary AI rights. Coinbase's current public terms restrict AI/ML-related uses
and restrict the licence to specified personal/entity research usage subject to the
agreement. [2]
<PARSED TEXT FOR PAGE: 9 / 11>
The decisive evaluation must freeze PR #89's detector—or the exact baseline
commit once repository access is available—and compare it head-to-head with V4
on identical point-in-time data. The primary comparison should not be “which
generated more good-looking alerts.” The acceptance condition should be:

V4 must reduce detection delay or duplicate/false attention at the same alert
burden, while maintaining non-inferior independently labeled event recall.

That should be accompanied by four hard gates. First, deterministic replay must
produce zero unexplained mismatches. Second, failure injection must produce
zero unsupported confirmed events, zero unauthorized Genesis invocations and
zero silent corrections. Third, restart/crash/reordering/disk-pressure tests must
leave source health honest. Fourth, a prospective observation soak must
demonstrate the same properties on an authorized real feed before any
production-readiness claim.

The 14/14 local tests establish only that the new reference invariants work under
the supplied synthetic scenarios. Detection lead, event recall, false-attention
rate, memory/CPU cost, source recovery time, 72-hour stability and human
usefulness are all still unmeasured.

Readiness verdict
Architecture readiness: strong.

Reference invariant implementation: demonstrated locally.

Private AION-GENESYS integration: not verified or modified in this run.

Current PR #92 exact-head status: not independently verified in this run.

Real Coinbase ingestion: not performed.

Coinbase-to-Genesis AI path: correctly treated as blocked absent
independent authorization.

Production readiness: NO.

The remaining path is much clearer now. The next private-repository
implementation should replace or harden PR #92 around the V4 invariants, then
add provider-specific reconciliation, correction-aware bar revisions, bounded
recomputation, durable worker leasing, PostgreSQL production storage, full
failure injection, a frozen baseline evaluator and a prospective soak.
<PARSED TEXT FOR PAGE: 10 / 11>
The upgraded version is superior because it removes the most dangerous source
of error from the earlier design: Oracle no longer decides that something is a
trustworthy market event merely because the detector saw an interesting
price pattern. It first proves that the evidence supporting that event is
admissible, continuous enough for the claimed level of certainty, causally
preserved, rights-permitted and reproducible.

That is the version of the crypto scanner I would make the core observational
engine for Project Oracle.



[1] Exchange WebSocket Channels | Coinbase Developer Platform

https://main.d39g7xymw2r1c0.amplifyapp.com/exchange/docs/websocket-
channels?utm_source=chatgpt.com

[2] Market Data Terms of Use

https://www.coinbase.com/th/legal/market_data?utm_source=chatgpt.com

[3] Market Data Terms of Use

https://www.coinbase.com/legal/market_data?utm_source=chatgpt.com

[4] CEX Screener: discover crypto trading pairs, centralized — TradingView

https://www.tradingview.com/support/solutions/43000746110-cex-screener-
discover-crypto-trading-pairs-centralized/?utm_source=chatgpt.com

[5] CoinGlass API Overview

https://docs.coinglass.com/reference/getting-started-with-your-api?
utm_source=chatgpt.com

[6] Introduction | Developer Hub

https://docs.kaiko.com/stream/general?utm_source=chatgpt.com

[7] product-docs/docs/market-data/market-data-overview/README.md at master ·
coinmetrics/product-docs · GitHub

https://github.com/coinmetrics/product-docs/blob/master/docs/market-data/
market-data-overview/README.md?utm_source=chatgpt.com

[8] Sequential Control of False Positives in Online Change Point Detection
<PARSED TEXT FOR PAGE: 11 / 11>
https://arxiv.org/abs/2607.15423?utm_source=chatgpt.com
