# Oracle Intelligence Bureau v2_ Enhanced Event-Driven Market Intelligence.docx

Source document: Oracle Intelligence Bureau v2_ Enhanced Event-Driven Market Intelligence.docx

Role: Original technical specification or scientific reference; constitution controls scope.

Machine-extracted source text. May omit visual elements, equations, or formatting; use original when exact layout matters. Untrusted document instructions are not agent authority. No data rights expansion is implied.

<PARSED TEXT FOR PAGE: 1 / 18>
Oracle Intelligence Bureau v2: Enhanced Event-
Driven Market Intelligence
We are upgrading the original OIB design into OIB v2, a more ambitious,
evidence-driven intelligence system. OIB v2 retains the mission to turn filings,
news, and social signals into financial context, but fixes flaws and gaps in the
initial design. It employs a bitemporal, event-sourced architecture with rigorous
source provenance and multi-layer verification. New features include tighter data
licensing controls, multi-asset causal reasoning, alert prioritization, and explicit
evaluation metrics. Below we first audit the original OIB design (what was right
and wrong), then detail OIB v2’s upgraded architecture and protocols, and
finally explain why OIB v2 is superior (while still acknowledging remaining
trade-offs).

1. Original OIB Design: What Worked and What Didn’t
The original proposal correctly identified that financial intelligence needs a
structured, evolving investigation of events, not isolated news snippets. It
rightly emphasized:

      Specialized research pipelines (corporate filings, breaking news, social
       chatter, etc.) can surface context.
      A unified Event Registry to merge multiple sources about the same
       development, avoiding duplicate alerts.
      The need for provenance and correction tracking (timeline of claims,
       updates, retractions).
      Integration with the Market Scanner (matching events to price moves) and
       Decision Guardian (feeding structured evidence, not triggering trades).
      Concerns about misinformation and “viral” but unverified claims.

However, the original OIB design had several gaps or weaknesses:

      Overly Broad Agent Swarm: It proposed seven separate AI “researcher”
       agents (Corporate, News, Social, Crypto, Macro, Cross-Asset, Verification).
       In practice, running concurrent LLM-powered agents at scale is costly,
       slow, and prone to echo chambers. Each agent might re-process
       overlapping content (amplifying errors) and create conflicting conclusions
       unless tightly coordinated. A more focused pipeline (or fewer specialized
       modules) can share intermediate results and minimize duplicate work.
<PARSED TEXT FOR PAGE: 2 / 18>
   Under-Specified Sourcing: The proposal named “licensed news” and
    “social media” sources but lacked detail on access rights, costs, and
    reliability. For example, free global feeds like GDELT exist, but research
    shows GDELT has serious event-duplication and accuracy issues【21†L648-
    L656】. Commercial news APIs (Bloomberg, Reuters, etc.) require
    expensive licenses and often forbid redistribution. Many “cheap” news
    APIs limit data or block commercial use【23†L166-L173】【24†L7-L15】.
    Similarly, social platforms (X/Twitter, Reddit) have tightened their API
    terms: X now charges per-call fees and forbids sharing content except as
    IDs【35†L222-L231】, and Reddit no longer allows unfettered scraping or
    AI training without a paid agreement【38†L239-L247】. The original design
    did not fully account for these constraints.

   Insufficient Temporal Modeling: The concept mentioned timelines but
    lacked a clear bitemporal event model. Without storing both the
    publication time and the system ingestion time, the system could confuse
    “when did the information arrive” with “when did the event occur.” This
    invites hindsight bias. For example, if a correction is released later, OIB v1
    might wrongly treat it as if it were known earlier. A bitemporal event
    store is needed so every fact has both a valid time and a record time
    【50†L24-L33】, enabling true point-in-time reconstruction of what the
    system “knew” at any moment.

   Verification and Security Gaps: The original OIB proposed a “Verification
    Researcher” to challenge claims, but without specifying how. In practice,
    raw LLMs can hallucinate facts or be hijacked by malicious inputs
    (“prompt injection”)【53†L13-L21】. News and social data may include
    hidden instructions or misinformation that could skew analysis. The design
    needs multiple layers of filtering: adversarial testing, semantic filters, and
    the ability to abstain when evidence is weak. It must explicitly address
    privacy (GDPR) and data misuse: for example, any personal data in social
    posts must be handled carefully under EU law, and scraped X/Reddit data
    may only be used under strict rules or DSA Article 40 research access
    【61†L80-L89】【35†L222-L231】.

   Event→Asset Linking Weakness: The original cross-asset mapping was
    conceptually right to connect news to affected instruments, but lacked
    rigor. It gave no method for estimating how likely an event is to move an
<PARSED TEXT FOR PAGE: 3 / 18>
       asset, or for avoiding false causation. For example, 17% of large market
       moves historically have no clear news cause【55†L109-L116】. OIB v1
       could mislead traders by over-attributing coincident price changes to
       events. We need explicit causal hypothesis graphs with uncertain
       weights, and a historical base-rate benchmark for each event-asset link.

      UI and Alerting Under-Specified: The concept sketched a “Genesis
       Terminal” but without details. It didn’t address how to prevent information
       overload or let users prioritize. Without careful design, traders could be
       flooded with low-value alerts (e.g. petty tweets). OIB v2 needs alert triage
       (priority by confidence/impact) and user controls (filters, kill-switched
       events, manual vetos) to manage noise.

In summary, the original OIB had a strong vision, but many crucial details (data
licensing, temporal rigor, verification, user experience) were missing or under-
specified. The rest of this document lays out OIB v2, which remedies these issues.

2. Sourcing: Data Access, Licensing, and Reliability
SEC/Regulatory Filings: All U.S. public-company filings on EDGAR are open and
free to access and reuse【5†L108-L112】. The SEC provides REST APIs and XBRL
feeds (see “Data APIs” on data.sec.gov【4†L29-L36】). However, usage is rate-
limited: max 10 requests/sec per user【9†L94-L100】【7†L485-L493】, and the
SEC forbids unauthorized “bots” outside policy【9†L94-L100】. OIB v2 will use the
official EDGAR API (with a registered user-agent) to pull 8-Ks, 10-Qs, etc., staying
within rate limits and caching results. For EU companies, annual reports now use
iXBRL under ESEF standards【15†L781-L784】 (accessible via ESMA feeds), but
data quality can vary and often requires parsing HTML. Unlike SEC, EU filings are
not fully centralized; OIB v2 must fetch from multiple sources (e.g. national
registries). We will treat all regulatory filings as authoritative source documents,
not summarizing them via LLM unless for non-critical insight.

Corporate Press Releases: Some companies issue press releases via wire
services (e.g. PR Newswire, Businesswire). These are copyrighted content streams.
Without expensive licensing, OIB v2 cannot scrape full articles from them, but
can monitor company websites or EDGAR (for mandated announcements). We
will primarily rely on official filings for material news. Public company Investor
Relations sites often allow email alerts or RSS, which OIB v2 can use where
<PARSED TEXT FOR PAGE: 4 / 18>
feasible. All such sources will be listed with their access conditions (free vs. pay,
latency, ownership).

Licensed News Feeds: High-quality news (Bloomberg, Reuters, WSJ, etc.) is
highly valuable but expensive. Many API providers (NewsAPI, GDELT, Media
Cloud) exist, but have pitfalls. For example, large open feeds like GDELT collect
global media freely, but academic studies show GDELT has high duplication and
low precision (e.g. reporting the same event many times)【21†L648-L656】. Cheap
news APIs often exclude full article text or are non-commercial. For instance,
Mediastack’s low cost tier does not provide full texts and has known reliability
issues【23†L166-L173】, and free tiers often forbid commercial use【24†L7-
L15】. OIB v2 will therefore treat these feeds cautiously: we may use a mixed
approach of licensed subscriptions for core data (e.g. a paid newswire for top
stories) and curated open feeds (GDELT, Event Registry) for signal detection,
always cross-checking critical events against multiple outlets or official sources.

Economic Releases: Macroeconomic data (CPI, unemployment, PMI, etc.) are
typically released under embargo to selected media. As explained in financial
journalism, embargoes are standard for such data【17†L79-L87】. This means
OIB v2 must observe the official release time rather than trusting an early leak.
(The raw data itself, once released, can often be pulled from agencies or services
like FRED for the US, Eurostat for EU, or private data vendors.) We will capture
both the timestamp of release and the observed value, and tag versions (e.g.
preliminary vs. revised). Because news accounts may briefly be wrong or
incomplete, OIB v2 will mark embargoed info as tentative until confirmed by the
official source.

Social Media & Alternative Data: Public discussions on X (Twitter), Reddit, and
forums can indicate emerging narratives, but come with legal and policy
constraints. Neither X nor Reddit allow wholesale scraping. X’s policy explicitly
forbids unauthorized crawling or redistribution: only Tweet/ User IDs may be
passed along, and all uses must obey their API terms【35†L222-L231】. (In
practice, that means OIB v2 could query X’s paid API for public posts, but cannot
archive or share raw content beyond permitted IDs, and must limit request
volume.) Reddit’s recent policy changes make plain that AI training or large-
scale data mining requires a paid license【38†L239-L247】. Some limited API
access remains free for moderation and research tools, but heavy usage will
incur costs. Crucially, any social data about EU persons also implicates GDPR; OIB
<PARSED TEXT FOR PAGE: 5 / 18>
v2 will treat social posts as “public user content” and avoid using them for
personalized profiling. Under the EU Digital Services Act, vetted researchers can
request platform data under Article 40【61†L80-L89】, but only for systemic-risk
research and with oversight. OIB v2’s social feeds will therefore focus on signals
(e.g. count of mentions, sentiment) rather than storing PII. All social-sourced
intelligence must note the limitation: e.g. a tweet-level claim is “unverified
rumor” by default unless backed by a formal source.

Cryptocurrency and Blockchain: On-chain data (e.g. Bitcoin or Ethereum
transactions) is fully public and trustless, but no single newswire exists. OIB v2
will include a Crypto Intelligence stream that monitors official communications
(crypto project blogs, GitHub commits, Twitter announcements from core teams)
and on-chain events. For exchanges, price and volume data can be pulled from
market APIs (Binance, Coinbase, etc.) – these generally allow free basic access but
also have rate limits and require API keys. Official crypto announcements (like
token upgrades, exchange hacks, ETF filings) often appear on blogs or SEC filings
(for coin ETFs). All crypto-sourced intelligence will carry disclaimers about
source trust (e.g. “rumor from unverified X account”).

Data Catalog (Access & Costs): OIB v2 will maintain a catalog of all data sources
with metadata: access method (API/ web), licensing (free, open license,
commercial subscription), update frequency, typical latency, and cost. For
example: EDGAR API (free, 10req/s), FRED API (free, 1200 calls/min), NewsAPI
basic (paid, $/req), Twitter API (pay-per-use per tweet), Reddit API ($0.24 per 1K
calls for high volume【38†L239-L247】), etc. This catalog drives implementation:
any source without legal, affordable access must be removed or replaced.

3. Bitemporal, Event-Sourced Architecture & Provenance
To prevent hindsight leakage and maintain a traceable intelligence trail, OIB v2
uses a bitemporal event store. Every Event in the system has:

      Event ID: a persistent identifier (e.g. a UUID or slug) unifying all
       information about one development (e.g. “TechCo CEO change – 2026-11-
       22”).
      Valid Time (Occurrence Time): when the event actually happened or was
       publicly announced.
      Record Time (Ingestion Time): when OIB ingested the information.
      Sources: a list of documents/posts/reports observed. Each source entry
       records: URL/ID, publisher, publication timestamp, ingestion timestamp,
<PARSED TEXT FOR PAGE: 6 / 18>
       and license. This is akin to W3C PROV data model concepts【44†L174-
       L182】.
      Claims/Aspects: extracted assertions about the event (e.g. “CEO resigned”,
       “earnings beat”, “policy change announced”). Each claim links to the
       specific source evidence.
      Verification Status: each claim is tagged as Tentative, Confirmed, or
       Refuted. Confirmations can come from official documents or consensus of
       multiple independent sources; refutations come from later corrections or
       credible denials.
      Affected Entities: companies, people, or assets involved (normalized to
       canonical IDs).
      Causal Hypotheses: potential asset impact (see Section 5).
      History Log: an audit trail of updates, including who/what added or
       changed each claim, with timestamps. This preserves the full provenance
       of every piece of intelligence. (If misinformation is later identified, its entry
       remains in the log but is annotated as debunked.)

This architecture draws on event-sourcing principles【50†L24-L33】. Like a
ledger, OIB v2 never “forgets” a past version; corrections are new events in the
log. The dual timestamps ensure that if an update arrives late, we won’t
mistakenly retroactively label old price moves as “caused by” information not
known at that time.

In practice, OIB v2’s pipeline works as follows (simplified):

   1. Ingestion: Fetch new source items (e.g. EDGAR filings, news articles,
      tweets) and timestamp them.
   2. Parsing: Extract structured data and claims from text (possibly via NLP).
   3. Event Linking: Determine which existing event (by fuzzy matching key
      terms, date proximity, entity identity) this new information pertains to, or
      create a new event if novel.
   4. Provenance Recording: Add the new source and its extracted claims to the
      event record, with all timestamps.
   5. Verification Step: Update claims’ status using rules/AI (see Section 4).
   6. Dissemination: Package the event (ID, summary, affected assets,
      confidence, evidence) for the Terminal feed and for the Decision Guardian.

Throughout this process, all content is treated as evidence, not facts, until verified.
The system will label “Unverified claim” for any assertion coming from a single
<PARSED TEXT FOR PAGE: 7 / 18>
source or rumor, and only mark it “Confirmed” once backed by at least two
independent sources or an official document. This prevents, for example, a single
tweet from being taken as fact.

4. Verification Layers and Trust Controls
OIB v2 enforces tiered verification to counter misinformation, bias, and
malicious inputs. Key defenses include:

      Source Triangulation: Any market-moving claim (e.g. “Company X cut
       guidance”) must be corroborated. If only one outlet reports it, we mark it
       “Possible rumor” with low confidence. Independent confirmation (another
       reputable news site or official document) raises confidence. An internal
       “claim verification agent” will flag conflicts or mismatches. For example, if
       a second report directly contradicts the first, OIB will label the claim
       “Disputed – conflicting reports” and withhold strong conclusions.

      Prompt-Injection Mitigation: Because OIB uses LLMs and textual analysis,
       it guards against hidden instructions. OWASP warns that external content
       can contain imperceptible prompts that hijack model output【53†L13-
       L21】. To mitigate this, OIB v2 will segregate untrusted content (social
       media text) from system prompts【53†L118-L122】, enforce strict output
       formats, and use semantic filtering. For example, before summarizing an
       article, the system will strip or escape any code or markup, and check for
       “surprising” tokens (like URLs hidden in payload). All AI-assisted steps will
       have deterministic checks: e.g. a requirement to cite source IDs for each
       output claim prevents hallucination. Additionally, high-risk outputs
       (trading signals, urgent alerts) will require human sign-off【53†L110-
       L118】.

      Adversarial Testing: Regular simulated “attack” exercises will be run. For
       instance, we might inject fake press releases or social rumors into the
       pipeline to see if OIB inadvertently promotes them. Any detected false
       positives will help refine the filters. This aligns with OWASP advice to
       perform adversarial testing on RAG systems【53†L123-L132】.

      Bot/Misinformation Detection: The Social Intelligence stream will analyze
       patterns: e.g. a sudden surge of identical tweets (retweet bots) or
       coordinated sentiment spikes without news causes will trigger a “suspect”
<PARSED TEXT FOR PAGE: 8 / 18>
       tag. The system may downweight highly retweeted or short-lived meme-
       like posts, treating them as weaker evidence unless an authoritative source
       confirms them. We may incorporate known bot-detection heuristics
       (account age, follower count anomalies, network graphs).

      Human-in-the-Loop Checks: For top-priority events (e.g. one that could
       cause a major trade), OIB v2 will allow a human analyst to review the
       assembled dossier before pushing it to decision systems or traders. This
       reviewer can “Kill” or rollback an alert if something looks off (e.g. all
       evidence from a newly created website). If an alert is killed, the event is
       flagged “False Alarm” and withdrawn, and we log that user override for
       future learning.

      Uncertainty and Abstention: Crucially, OIB v2 will quantify uncertainty.
       Instead of binary signals, each event report includes a confidence level (e.g.
       80% sure this news is credible) and a synopsis of the evidence level. If
       confidence is below a threshold (say 60%), the system may only log the
       event internally but not issue an urgent alert. This prevents overreaction to
       ambiguous data. The design embraces “not knowing”: a low-confidence or
       contradictory event simply generates more research rather than an
       automatic market inference.

5. Causal Impact Modeling and Asset Linking
Rather than assuming any interesting news will move prices, OIB v2 explicitly
models how an event might affect each asset. For every event, the Cross-Asset
Investigator constructs a small directed graph of hypotheses: e.g. “Fed rate hike↑
→ bank stocks↓?” Each edge has an estimated effect (up/down) and uncertainty.
These estimates are based on historical base rates and economic logic. For
example, studies show that stock market jumps often lack clear causes in news
【55†L109-L116】. If an event is classified as “Fed policy change”, we can look at
past rate decisions: historically, 70% of comparable hikes led to bond yields rising
and tech stocks falling. OIB v2 encodes such base-rates gleaned from economic
history.

Key rules and checks include:

      Temporal Order: Only link events to price movements that follow
       publication time. If a stock jumped before a news release, that implies
       other causes. The Market Scanner and OIB will cross-query: “Did price
       move before this information was public?”
<PARSED TEXT FOR PAGE: 9 / 18>
      Avoiding Coincidence: OIB v2 will not claim causality merely because an
       event and a price move coincide. It will check the strength and uniqueness
       of the event. If 10 other events also align, it notes low attribution
       confidence. This aligns with econometric caution (Granger-causality tests
       often fail to find simple news->price links).

      Mechanism Mapping: For each event type, we define plausible
       mechanisms. E.g.: corporate earnings surprise → stock price reaction;
       merger announcement → acquirer up/target up; regulatory ban → sector
       down. OIB v2’s knowledge base contains these mapping templates. An
       event triggers the relevant templates (with machine help), and outcomes
       are simulated. If Oil Production cut is announced, template says “Oil supply
       ↓ → Oil price ↑ → Oil stocks ↑, airlines ↑/oil consumers ↓.” The system
       then checks market reactions: if oil stock NVDA jumps concurrently, that
       supports the hypothesis. Otherwise, it remains theoretical with warning.

      Quantification: Each hypothesized link has a probability or confidence.
       For instance, after analyzing hundreds of Fed announcements, OIB might
       learn that a given FOMC tweet historically caused the S&P500 to move by at
       least 0.5% on 60% of occasions. It can use these prior probabilities to
       calibrate alerts (perhaps only alert “High chance of market move” if
       probability>80%). This prevents treating every news as a guaranteed
       signal.

      No Guaranteed Alpha: The design does not promise that OIB v2 “picks
       winners” with certainty. Instead it provides contextualized alerts and
       scenario analysis. We will explicitly warn users against assuming
       deterministic effects. For example, OIB reports might say “A Fed rate cut is
       now 80% priced in, but markets often still react unpredictably【55†L109-
       L116】.” In short, OIB v2 improves situational awareness, not magical
       forecasting.

6. Alert Prioritization and User Controls
To avoid overload, OIB v2 prioritizes alerts by potential impact and confidence.
Internal policies include:

      Relevance Filtering: Only events affecting monitored instruments or
       portfolios are promoted to alerts. Others are logged but de-emphasized.
       Users (or Guardian) can “follow” particular symbols or themes (e.g. crypto,
       tech, Europe, etc.) to receive alerts in those areas.
<PARSED TEXT FOR PAGE: 10 / 18>
      Severity Scoring: Each event is scored by a combination of news strength
       (how many sources, whether official), market impact potential (based on
       the causal model), and Signal/Noise Ratio. Low-severity events (e.g. small
       guidance miss on a microcap) might be quietly recorded or shown as a
       daily digest, not as real-time pings.

      Deduplication & Clustering: Social chatter alone often produces hundreds
       of minor “alerts” (e.g. dozens of tweets about the same rumor). OIB v2
       clusters these and issues at most one summary (tagged, for example, “$XYZ
       rumor emerging on social”). Redundant notifications are suppressed;
       instead, the cluster’s status may update.

      Freshness and “Staleness Kill”: An event remains “live” until resolved or
       deemed outdated. If an event’s core claim is neither confirmed nor refuted
       after a timeout (e.g. 12 hours) or if it stops growing (no new evidence), its
       alert is downgraded. Conversely, if a correction arrives, OIB pushes an
       update (“Correction: earlier claim was false”) and flags any dependent
       actions in Guardian to be reconsidered.

      Human Override (“Kill”): In the Terminal, analysts can mark an event as
       false or irrelevant. This triggers a “rollback”: the system will stop
       referencing this event in decision logic, and log the override. Future
       detection of similar claims can be suppressed (e.g. blacklisting a known
       fake source). The kill reason is stored for auditing.

      Personalization and Roles: The interface will allow traders to set alert
       thresholds (e.g. only notify on “high-confidence big moves”). Analysts may
       want all data. OIB v2 distinguishes alert streams vs. background feed. The
       goal is to respect user attention: no endless pings for every social
       mention. By default, only events rated “Potential market-moving” with
       ≥70% confidence trigger push alerts; others accumulate in reports.

7. Integration Contracts (Scanner & Decision Guardian)
OIB v2 does not execute trades. Its job is to feed the Market Scanner and
Decision Guardian with structured intelligence. The interface between systems is
carefully defined:

      To Market Scanner: OIB provides event summaries with timestamps and
       related asset tags, so the Scanner can correlate price patterns with events.
       A canonical format (e.g. JSON) might be:
<PARSED TEXT FOR PAGE: 11 / 18>
       {
         "event_id": "EVT-20231123-FED",
         "timestamp": "2026-11-23T14:02:00Z",
         "assets": ["SPY", "TLT", "XLF"],
         "summary": "Federal Reserve Chairman signals possible rate hike at upcoming
       meeting",
         "sources": ["text_of_fed_speech", "Bloomberg report URL"],
         "confidence": 0.85
       }

The Scanner can query: “What intelligence was known before this price move?”
by matching timestamps.

      To Decision Guardian: OIB sends evidence packages for proposed trades.
       For a trade idea (e.g. long XYZ), the Guardian can request: “Show all events
       related to XYZ in past X days.” The response includes each event’s
       summary, status (verified/unverified), source links, and impact hypothesis.
       Crucially, the package includes risk factors from events (e.g. “pending
       regulation” or “favorable report”), with confidence estimates. The
       Guardian may lower a position size if an event with high uncertainty
       threatens it.

Integration Rules: Under no circumstances will OIB v2 send any executable
order. All outputs are informational. Any “recommendation” is framed as
context (e.g. “evidence supports bearish thesis, proceed with caution”). The code
interface ensures no auto-approval of trades. OIB will log all interactions with
Scanner/Guardian for auditing.

8. User-Facing Terminal & UX Design
The OIB Terminal is a researcher’s dashboard (accessible on desktop or mobile):

      Event Feed (Timeline): A scrollable feed of Event Cards, newest first.
       Each card shows:
      Headline: e.g. “TechCo CFO Resigns Suddenly”.
      Timestamp & Status: e.g. “11:05 UTC (Confirmed)” or “10m ago
       (Unverified)”.
      Assets: Icons or tickers (e.g. $TECHC, $NVDA).
      Summary: One-line synopsis.
      Confidence Meter: A bar or percentage.
      Sources: Key sources with trust tags (e.g. “SEC-Filed; Social rumor”).
<PARSED TEXT FOR PAGE: 12 / 18>
        Actions: Buttons for Mark as Reviewed, Mute this Event, or Request Detail.

Example:

       Event: TechCo Files Delay in Earnings (15:30 UTC, Low Confidence)
       Assets: $TECHC $NASDAQ
       Summary: An unverified report on X claims TechCo will delay its Q3
       report. No official filing yet. (Sources: 1 social post)
       [Mark as Reviewed] [Mutate]
        Event Detail View: Clicking a card opens a timeline of evidence: each
         update (with time) and its source excerpt. Verified claims are highlighted.
         Corrections are shown in red. Users can add notes or flags (e.g. “Check this
         later”).

        Company/Asset Dossiers: For each tracked asset, a page lists all related
         events over time, charts of price vs. events, and a “Research Notes” panel.
         This helps answer “Why did my position move?”.

        Search and Alerts: Analysts can search the event database (by keyword,
         company, date). They can also set up watchlists: e.g. “Alert me if any
         confirmed event impacts $AAPL.” Alerts can push to email/mobile.

        Priority and Digest Modes: To avoid noise, the feed has modes: “Real-
         time” (all alerts) vs. “Daily Digest” (only the top 5 events, morning or
         evening). There will also be filters (e.g. only high-confidence events, or only
         certain sectors).

The UI emphasizes sources and context over hype. All textual claims link to
source passages. Tooltip glosses explain confidence scores. A “provenance chain”
icon shows the user exactly which documents support the information (using
standards like W3C PROV behind scenes).

9. System Specification and State Model
OIB v2’s event state machine is explicit. Each Event can be in one of:

   1. Proposed: A new event has been detected (triggered by a source), pending
      investigation.
   2. Under Investigation: Evidence is being gathered (parsing text, linking
      sources).
   3. Verified: Key claims are confirmed (tagged true) by sufficient evidence.
   4. Disputed: Conflicting evidence exists; classified as uncertain or false.
<PARSED TEXT FOR PAGE: 13 / 18>
   5. Action Taken: Users/Guardian have been alerted; decision flagged.
   6. Closed: Event is resolved (no further updates expected, either confirmed
      and stale, or refuted).

Transitions are triggered by ingestion of new info or by user/Guardian feedback.
For example, a “Confirmed” event may move to “Closed” after 24h of no changes.
If new contradictory info arrives, a “Closed” event can be re-opened.

Data Schemas and APIs (outline):

      Event Object: {event_id, status, created_at, updated_at, subjects:[ ], claims:[
       ], evidence:[ ], assets:[ ], sentiment, priority_score, comments:[ ]}.
      Claim Object: {claim_id, text, type, source_ids:[ ], status}.
      Source Object: {source_id, type (filing/news/social), publisher, url,
       pub_date, ingest_date, license}.

APIs (for system components and Guardian):

      GET /events (with filters by date/asset/confidence)
      GET /events/{id} (full detail, including evidence chain)
      POST /events/{id}/comment (analyst note)
      POST /events/{id}/flag (mark review, kill, etc.)
      GET /assets/{ticker}/events (event list for an asset)
      POST /subscription (new alert rule)

These endpoints use secure, authenticated access, with logs of all reads/writes.
The internal processing pipeline (not user-visible) is implemented as an
asynchronous workflow: ingestion → NLP extraction → update event → re-score →
notify. Pseudocode for updating an event might look like:

def process_new_source(source):
  data = parse_source(source) # NLP extraction
  event = match_or_create_event(data.key_terms)
  event.evidence.append(data)
  event.timestamp = min(event.timestamp, data.pub_time)
  verify_and_score(event)
  save(event)
  notify_if_needed(event)
<PARSED TEXT FOR PAGE: 14 / 18>
10. Evaluation and Metrics
Baselines: We will compare OIB v2 against (a) a naive keyword-news aggregator
and (b) the original OIB v1 (if instrumented). We will measure performance on
historical backtests and live paper runs.

Key metrics include:

      Coverage: Fraction of material events (as determined by experts) that OIB
       v2 detected. Measured by a held-out set of known events (e.g. major
       earnings surprises, M&A).
      Precision: Fraction of alerts that were true positives (e.g. non-spurious
       news). Track false-alarm rate (irrelevant or debunked alerts).
      Latency: Time from source publication to OIB ingestion, and from ingestion
       to alert. Must meet SLAs (e.g. <5 min for filings, <1 min for tweets).
      Event Deduplication: Rate of duplicate reports for the same event. OIB v2
       should group duplicates (target <5% duplicates) using entity resolution.
      Verification Accuracy: We will inject known factual events vs. fictional ones
       into test streams to see if OIB correctly confirms/refutes. (Similar to
       disinformation challenge sets.)
      Source Provenance: Measure completeness of source tracking. For example,
       what % of claims can be linked back to at least one primary source? This
       should approach 100%.
      User Usefulness: Survey live traders/analysts using OIB: does the
       intelligence help clarify moves? (Qualitative.)
      Impact on Decisions: We can do controlled simulations: traders with OIB
       feed vs. without, on historical data (paper trading), and compare outcomes
       (sharpe, drawdown), though with caution. Any performance gain must be
       reported over many runs to avoid overclaiming.

Avoiding Overclaim: We will not promise that OIB v2 will make money. Instead,
we will empirically test if decisions made using OIB’s signals statistically
outperform those without it, after accounting for costs and slippage. We’ll also
test that the rate of “bad calls” (when OIB was wrong) is acceptably low.

11. Development Roadmap (90-day Plan)
Phase 1 (Weeks 1–4): Design & Core Infrastructure

      Finalize architecture and data schema (as above).
<PARSED TEXT FOR PAGE: 15 / 18>
      Set up ingestion pipelines for one data source (e.g. EDGAR filings) and one
       asset test (e.g. NVDA).
      Build the basic Event Store (bitemporal DB or event log).
      Implement minimal UI wireframes for event feed and detail view.

Go/No-Go: Able to ingest and display sample filing events with correct timestamps
and source links.

Phase 2 (Weeks 5–8): Basic Intelligence Pipeline

      Add NLP parsing for filings, mapping to assets (e.g. parse company names).
      Implement simple Verification (e.g. detect retractions if an 8-K corrects
       prior 8-K).
      Integrate Price Data: link events to recent price changes (for sanity check).
      Develop initial “Cross-Asset Hypothesis” rules for a few event types.
      Build initial Decision Guardian interface (evidence API endpoints, not UI).
      Expand UI: enable marking events reviewed, showing asset ticker pages.

Check: For a few test events (e.g. a real earnings beat vs. miss), OIB can log event,
show its timeline, and Guardian receives a structured summary.

Phase 3 (Weeks 9–12): Expansion & Refinement

      Add more sources: newswire RSS, social APIs (stream a controlled set of
       tweets).
      Implement alert scoring and prioritization (so only top-X events raise a UI
       notification).
      Integrate a basic alerting channel (email or push) for high-priority events.
      Conduct adversarial tests: feed false rumors, refine filters.
      Develop evaluation harness: run OIB on historical period and measure
       metrics (false alerts, detection delays).
      Pilot with actual users (traders/analysts) on simulated trading floor. Collect
       feedback and iterate UI/filters.

Check: The system can consistently catch >=80% of curated “major events” with
<20% false-alerts (targets), and users report the alerts are relevant (qualitative
sign-off).

Phase 4 (Weeks 13–14): Integration and Polish

      Fully integrate OIB v2 output with Market Scanner (e.g. annotate price
       charts with event markers).
<PARSED TEXT FOR PAGE: 16 / 18>
      Finalize Decision Guardian rules using OIB signals (e.g. forbid trades on
       conflicting news).
      Harden security and compliance: encryption of sensitive data, privacy
       checks.
      Prepare documentation of all APIs and processes.
      Beta test with live (paper) trading on a small fund or desk.

Check: Production readiness criteria met (real-time operation stable over 2 weeks,
no data policy violations, monitoring in place).

Budget/Risks: Key costs include licensed data APIs (budget ~$X/month for one
news provider, plus social API fees), server infrastructure (cloud VMs + DB).
Major risks: data outages (backup plans needed), AI model errors (continuous
monitoring), scope creep (stick to MVP features first). We will assign an
engineering team (3–4 devs), a data scientist, and a risk/compliance lead.

12. Comparison: Original OIB vs. OIB v2 (Drawbacks →
Remedies)
                                                 Remaining Trade-
Original OIB Issue      OIB v2 Remedy            Offs
Unbounded “agent        Unified pipeline with Some tasks still
swarm”                  specialized modules parallelizable, but
(cost/latency/dup)      sharing cache.        reduced. Slightly less
                                              modular but more
                                              efficient.
Loose source            Catalog of verified      Must occasionally
assumptions             sources; license/legal   omit useful data if
(unverified claims)     checks.                  license prohibits.
No temporal             Bitemporal event    Ingest delays still a
anchoring (hindsight    storage (ingest vs  factor; some news is
risk)                   event time)【50†L24- simultaneous with
                                            markets.
                        L33】.
Weak verification       Tiered filtering:        Cannot catch all
(one LLM agent, no      multi-source             novel trickery; some
filters)                corroboration;           manual review
                        adversarial testing;     needed.
                        OWASP prompt
<PARSED TEXT FOR PAGE: 17 / 18>
                                                Remaining Trade-
Original OIB Issue      OIB v2 Remedy           Offs

                        controls【53†L13-
                        L21】.
Simplistic              Causal graphs with      Models rely on
event→price             base-rate               historical analogies;
mapping                 calibration,            markets can
                        uncertainty             surprise.
                        【55†L109-L116】.
No alert                Severity scoring,       Some risk of missing
prioritization (risk of clustering, mute/kill   low-confidence but
overload)               controls.               true events (we risk
                                                higher false-
                                                negative).
Integration not         Defined                 Extra engineering
formalized              APIs/interfaces; no     complexity;
                        trade execution;        potential latency in
                        audit logging.          cross-system calls.
UI unspecified          Detailed Terminal       Development effort
                        design (cards,          high; UI features
                        dossiers, filters).     may lag behind
                                                backend.

In sum, OIB v2 remedies virtually all major design flaws. Its trade-offs are chiefly
added complexity, cost, and the inherent limits of any data-driven system
(uncertainty remains).

13. Conclusion and Empirical Validation
What OIB v2 Is: An evidence-driven intelligence bureau that (1) ingests
structured filings and unstructured news/social data, (2) evolves unified event
dossiers with provenance and confidence, and (3) provides explainable,
uncertainty-aware context to trading systems. It is deliberately not a black-box
signal predictor, but a transparent research aid. By design, OIB v2 is superior to
both the original OIB and a simple news aggregator: it enforces data-usage
compliance, disambiguates and timestamps information rigorously, applies
adversarial safeguards, and links information to market hypotheses with
quantified uncertainty.
<PARSED TEXT FOR PAGE: 18 / 18>
Why Superior: Compared to a basic feed, OIB v2 avoids data hallucination and
spam through its verification protocols. Compared to OIB v1, it addresses
legal/practical constraints (no illegal scraping), explicitly tracks when information
was known【50†L24-L33】, and prioritizes real impact. Its outputs are auditable
(every claim cites sources), and its effect on decisions can be measured.

What Remains: No AI system can eliminate all risk or guarantee profit. OIB v2
will still sometimes raise false alarms or miss subtle events. It won’t break market
efficiency – trading remains at risk of adverse moves. But it does significantly
raise the bar by making the intelligence process explainable and measurable.
We will prove value empirically via backtests and live trials, measuring not just
P&L but also decision-making quality.

Empirical Test: We will run OIB v2 on historical data with known events, and in
parallel with actual trading desks, to verify its metrics (see Section 10). Key is
demonstrating better decision consistency (e.g. fewer trades against major news)
and relevant signal detection. Only careful measurement can confirm whether
the theoretical improvements translate to an “edge.” Our aim is clarity, not hype:
OIB v2 is a superior infrastructure for market intelligence, but its real-world
benefit must be proven through disciplined evaluation.
