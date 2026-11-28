# Regenerates docs/omega/MVP-CROSSWALK.json. Usage: python3 scripts/build_mvp_crosswalk.py <candidate-sha> docs/omega/MVP-CROSSWALK.json
# Holds requirement summaries and section locators only; no licensed source text.
import json, sys

CAND = sys.argv[1]
OUT = sys.argv[2]
DOCS = {
  'SENTINEL_V4': ('Project Oracle Final Crypto Market Event Scanner — Independent Adversarial Review and V4 Upgrade', '5fc75a8631f5b303bea712a29fbbd1472d7c60bb39f7952817f078ab30487874'),
  'OIB_V2': ('Oracle Intelligence Bureau v2 — Enhanced Event-Driven Market Intelligence', '04a2558f56df6590925b254879c550066befe43512b72425212ae2b5ce83a7a2'),
  'PATTERN_GUIDE': ('Comprehensive Guide to 100+ Bullish & Bearish Candlestick Patterns', 'ad6ec6e48e0cc9c251337c4ae17cab63fdaf5083b4d5aabdbb8fc56495ca274c'),
  'TECH_REGISTER': ('Genesis Technology & Capability Register v1.0', '569852664ccc048b1e6b7e302b39b0e573f947e3a87d1f4783d64cb65f0b7f36'),
  'FREE_SOURCES': ('Free Market & Social Data Sources', 'dcb7dc2adecfeea6386d1e5447e28c43a9efa7ef4cb281f207504c05acde431d'),
  'MCP_BLUEPRINT': ('Unified Trading MCP Blueprint (broker specification)', '8ae9dbfee3ee8df17068c86a17108b11c75d7807f6faec0a73af2bb291590a3b'),
  'DRIVE_UX': ('Drive UX specification', None),
  'DRIVE_SLO': ('Drive document 15 Engineering KPI, SLO & Research Acceptance Scorecard', None),
  'DRIVE_ETORO': ('Drive Data/eToro specification', None),
  'FOUNDER': ('Project Oracle MVP Founder Directive', 'e110f5bdd871a3acb2f04a570f07b5c1c2198e235dc43d456b8491846cce1d28'),
  'BENCHMARK': ('Project Oracle Personal Market Intelligence Benchmark', 'fd67a2ff1b9cf003aaa15deec9cbdf79af5ecdea2ce7d0356d8b468e7486f4c9'),
}
GATE_DOC = {'S': 'SENTINEL_V4', 'I': 'OIB_V2', 'U': 'DRIVE_UX', 'B': 'MCP_BLUEPRINT', 'T': 'TECH_REGISTER'}

rows = []
def r(rid, text, tier, status, code=(), tests=(), evidence=None, blocker=None, doc=None, threshold=None):
  gate = rid.split('.')[0]
  key = doc or GATE_DOC[gate[0]]
  rows.append({
    'id': rid, 'gate': gate, 'requirement': text,
    'source': {'constitution': f'MVP-CONSTITUTION.md v1.1 {gate}', 'original_document': DOCS[key][0], 'original_sha256': DOCS[key][1],
               'original_section': None},
    'threshold': threshold, 'required_evidence': tier, 'code': list(code), 'tests': list(tests),
    'evidence': evidence, 'status': status, 'blocker': blocker,
    'review': 'PENDING_INDEPENDENT_REVIEW' if status.startswith('VERIFIED') else None,
  })

MS = 'radar/tests/market-structure.test.js'; CV = 'radar/tests/claim-verification.test.js'; EG = 'radar/tests/evidence-grounding.test.js'; AD = 'radar/tests/attention-delivery.test.js'; EP = 'radar/tests/etoro-preflight.test.js'
SL = 'radar/tests/sentinel-live.test.js'; LI = 'radar/tests/live-intelligence.test.js'; ET = 'radar/tests/etoro-runtime.test.js'
ATT = 'radar/tests/opportunity-attention.test.js'; OPP = 'radar/tests/opportunities.test.js'; HUR = 'radar/tests/net-hurdle.test.js'
BR = 'radar/tests/browser/terminal.spec.js'; TA = 'tests/terminal_analysis'
REP = f'Reproduced locally this session at {CAND} (Node 22.23.5, not the pinned Node 24 engine)'
def rep(note=''): return {'basis': 'REPRODUCED_CONTROLLED', 'pointer': REP + (f'; {note}' if note else '')}
def reported(cp, note=''): return {'basis': 'REPORTED_PRIOR_CHECKPOINT_NOT_REINSPECTED', 'pointer': f'docs/omega/CHECKPOINT.md {cp}' + (f'; {note}' if note else '')}
def live(note): return {'basis': 'OBSERVED_LIVE_THIS_SESSION', 'pointer': f'docs/omega/CHECKPOINT.md C54 live smoke; {note}'}
CRED = 'GENESIS_ETORO_CREDENTIAL_FILE read-only apiKey/userKey not provisioned on any reachable host'
GUIDE = 'Original 100+ pattern guide: parsed text in docs/omega/project-sources (the binary attachment stays in the founder archive)'
LABELS = 'Independently curated, predeclared event labels and reviewer not yet designated (the harness is ready: radar/alert-evaluation.js, scripts/evaluate_alerts.mjs; protocol PROPOSED in docs/omega/EVALUATION-PROTOCOL.md)'
SOAK = 'Requires uninterrupted version-pinned 72-hour private host; cloud workspace is ephemeral (genesis.sh soak start / report pins the commit and measures continuity; it never passes the gate)'
PS = 'radar/tests/pattern-structures.test.js'
ALP = ['radar/tests/alpaca-client.test.js', 'radar/tests/alpaca-worker.test.js', 'radar/tests/alpaca-api.test.js', 'radar/tests/equity-bars.test.js', 'radar/tests/browser/equities.spec.js']
TV = 'Founder TV run with the provisioned 0600 Alpaca key and the founder retain/derive attestation; no Alpaca receipt observed by the agent (keys only on the TV; host not reachable from the cloud session)'
def live_at(cp, note): return {'basis': 'OBSERVED_LIVE_THIS_SESSION', 'pointer': f'docs/omega/CHECKPOINT.md {cp}; {note}'}

# ---- S01 Universe and feed
r('S01.01', 'Real authorized Coinbase BTC, ETH and SOL live feed', ['live'], 'VERIFIED_LIVE', ['radar/coinbase-stream.js', 'radar/sentinel-live.js'], [SL], live_at('C110 live smoke', 'pinned a695290 on the existing private store: 2,749 BTC/ETH/SOL trade receipts in the first ~3 minutes with healthy stream and REST polls; SIGTERM restart live again within ~20 s (644 trades in the next ~50 s); earlier C54: 14,463 receipts in ~5 minutes'))
r('S01.02', 'Authorized eToro universe including eligible NVIDIA, Apple, Tesla and S&P 500 instruments monitored live', ['live'], 'BLOCKED', ['radar/etoro-runtime.js'], [ET], reported('C44'), CRED)
r('S01.03', 'Add eligible forex, commodities, ETFs and other liquid instruments', ['live'], 'BLOCKED', ['radar/etoro-runtime.js', 'radar/watchlist.js'], [ET], reported('C44/C52 connector reads only'), CRED)
r('S01.04', 'Discover and continuously scan the largest sustainable authorized universe beyond the watchlist cap by measured capacity', ['live', 'controlled'], 'IN_PROGRESS', ['scripts/alpaca-resource-probe.mjs', 'radar/alpaca-worker.js'], ALP[:2], rep('issue #105 equity expansion: predeclared TV envelope and 5/10/20/30 resource probe implemented, not yet run on the TV'), 'Resource probe on the founder TV during the US regular session; broker discovery not measured')
r('S01.05', 'Per-instrument venue, currency, price basis, session constraints and provider IDs', ['controlled', 'live'], 'IN_PROGRESS', ['radar/etoro-runtime.js', 'radar/broker-evidence.js', 'radar/api.js', 'radar/equity-session.js', 'radar/equity-bars.js'], [ET, *ALP[2:4]], rep('Alpaca equities carry IEX venue, USD, single-venue trade basis, NYSE 2026-2027 session state and SYMBOL.IEX ids; eToro session constraints absent: no public schedule route'))
r('S01.06', 'Coverage reported as actual eligible/monitored/stale/unavailable counts', ['controlled', 'live'], 'IN_PROGRESS', ['radar/opportunity-attention.js', 'radar/opportunities.js'], [ATT, OPP, ALP[2]], rep('Coinbase products and IEX equities (rights, session and stream gated); broker universe counts open'))
r('S01.07', 'Authorized Alpaca IEX US-equity trade feed (founder issue #105): NVDA, AAPL, TSLA, SPY, QQQ first, measured expansion towards the 30-symbol plan limit; labelled single venue, never the consolidated tape or an eToro quote', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/alpaca-client.js', 'radar/alpaca-worker.js', 'radar/equity-bars.js', 'radar/equity-conditions.js', 'radar/equity-session.js', 'scripts/termux/genesis.sh', 'scripts/alpaca-preflight.mjs'], ALP, rep('owned synthetic prints, scripted socket and fake fetch; founder probe on the TV authenticated and subscribed five symbols with zero trades in 30 s'), TV, doc='FREE_SOURCES')

# ---- S02 Time and rights
r('S02.01', 'Immutable source event ID, provider time at full precision, first-observed, receipt and processing time, provenance hash', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/evidence.js', 'radar/market-receipt-chain.js'], [SL], rep())
r('S02.02', 'Explicit clock uncertainty per observation', ['controlled'], 'IN_PROGRESS', ['radar/sentinel-live.js'], [SL], rep('sub-millisecond disagreement flagged; no clock-uncertainty bound field'))
r('S02.03', 'ALLOW required per distinct use; UNKNOWN/DENY fail closed; observation/retention/derivation/display/export/AI separately enforced', ['controlled'], 'TESTED_CONTROLLED', ['radar/provider-rights.js'], ['radar/tests/poller.test.js', SL, ATT], rep())
r('S02.04', 'Model/AI access denied by default; no derived bundle or external AI handoff bypasses rights', ['controlled'], 'TESTED_CONTROLLED', ['radar/provider-rights.js', 'radar/genesis-review.js'], ['radar/tests/fixture.test.js'], rep())
r('S02.05', 'Revocation blocks further processing and applies the retention/deletion policy with permitted audit outcome', ['controlled'], 'TESTED_CONTROLLED', ['radar/rights-revocation.js', 'radar/rights-purge.js', 'radar/provider-rights.js'], ['radar/tests/rights-revocation.test.js'], rep('founder policy 2026-11-25: revoked retention deletes the source and everything derived (lineage closure, profiles, indexes) with secure_delete; triggers restored; audit keeps counts and an id digest only; dry run on a live-store copy deleted 177,579 Coinbase records in 4.6 s with integrity ok'))
r('S02.06', 'Connection liveness never equated with complete market coverage', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/coinbase-stream.js', 'scripts/verify_sentinel_soak.mjs'], [SL, LI], rep())

# ---- S03 Transport
r('S03.01', 'Distinct sequence and trade-ID gaps with monotonic high-water marks', ['controlled'], 'TESTED_CONTROLLED', ['radar/trade-continuity.js', 'radar/coinbase-stream.js'], [SL], rep())
r('S03.02', 'Heartbeat versus trading activity; quiet market distinct from outage', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/coinbase-stream.js'], [SL, LI], rep())
r('S03.03', 'Out-of-order and duplicate handling, sampled reconciliation with exact precision', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js'], [SL], rep('live overlap sample reported at C38'))
r('S03.04', 'Future/late timestamp quarantine', ['controlled'], 'TESTED_CONTROLLED', ['radar/market.js', 'radar/news.js'], ['radar/tests/market.test.js', 'radar/tests/news.test.js'], rep())
r('S03.05', 'Rate limiting, REST recovery, reconnect and backpressure; no silent gap filling or cross-venue substitution', ['controlled', 'live'], 'IN_PROGRESS', ['radar/coinbase-stream.js', 'radar/etoro-client.js'], [SL, ET], rep('10/10 injected disconnect target (SLO B4) not measured'), threshold='SLO B4: 10/10 injected disconnects recover or become STALE/OFFLINE')

# ---- S04 Causal bars
r('S04.01', 'Shared event-time engine for 15s, 1m, 5m, 15m, 1h, 4h, daily, weekly', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/equity-bars.js'], [SL, 'radar/tests/equity-bars.test.js'], rep('equities: 15s, 1m, 5m, 15m, 1h and the ET trading day from one engine; no 4h or weekly frame is claimed for equities'))
r('S04.02', 'Provisional/confirmed labels, missing coverage and correction revisions', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js'], [SL, 'radar/tests/market-context.test.js'], rep())
r('S04.03', 'Never invent ticks, volume or sessions; warmup and contiguous data required', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/opportunity-attention.js'], [SL, ATT], rep())
r('S04.04', 'Historical charts cannot create retrospective live alerts', ['controlled'], 'TESTED_CONTROLLED', ['radar/coinbase-history.js'], ['radar/tests/market.test.js'], rep())
r('S04.05', 'Recompute only affected bounded state', ['controlled'], 'IMPLEMENTED_UNVERIFIED', ['radar/sentinel-live.js'], [SL], reported('C37'))

# ---- S05 Mathematical breadth
r('S05.01', 'Map every original 100+ guide entry to definition, inputs, timeframe, warmup, confirmation, invalidation, implementation and tests, or a named unresolved dependency', ['controlled', 'founder_disposition'], 'IN_PROGRESS', ['docs/omega/PATTERN-GUIDE-MAP.json', 'scripts/terminal_market_analysis.py', 'radar/pattern-structures.js', 'radar/guide-conventions.js', 'radar/alternative-charts.js', 'radar/regime-routing.js'], ['tests/terminal_analysis/test_pattern_guide_map.py', PS], rep('162 entries: 91 mapped, 44 mapped from a cited published definition or a declared Genesis rule where the guide names the pattern without a rule (radar/pattern-structures.js, radar/session-patterns.js, radar/guide-conventions.js incl. TA-Lib mirror forms, radar/alternative-charts.js), 15 session-gated, 4 partial (range bars on trade sequences only), 6 engine capabilities outside the registry (incl. guide VIII tagging, composite score and regime routing in radar/regime-routing.js), 2 unresolved with a named dependency (Bullish Vanguard: no published definition; Hook Reversal: conflicting definitions, founder choice)'), 'Independent review of the 44 convention definitions and the agent-authored per-rule cases is pending; 2 entries stay unresolved (Bullish Vanguard: no published definition; Hook Reversal: conflicting definitions, founder choice); range bars need the stored trade sequence wired in', doc='PATTERN_GUIDE')
r('S05.02', 'Candlestick, chart/harmonic, trend, momentum, volatility, S/R, compression, breakout, reversal, pullback and continuation rule families', ['controlled'], 'IN_PROGRESS', ['scripts/terminal_market_analysis.py', 'radar/opportunity-attention.js', 'radar/pattern-structures.js'], [TA, ATT, PS], rep('harmonic, chart-structure (incl. emerging formations and classical triangles), tape, combo and Sakata families in radar/pattern-structures.js; gap and opening-range family on the verified NYSE session in radar/session-patterns.js; trend strength (ADX/EMA), session VWAP, BOS/CHoCH structure and liquidity in radar/market-intelligence.js'), 'Founder or independent review of the convention definitions; range-bar live wiring to stored trades pending', doc='PATTERN_GUIDE')
r('S05.03', 'TA-Lib, talipp and native detectors share inputs, deduplicate aliases, separate match from directional implication', ['controlled'], 'TESTED_CONTROLLED', ['scripts/terminal_market_analysis.py', 'radar/technical-analysis.js'], [TA], rep('6 pinned analysis tests'), doc='PATTERN_GUIDE')
r('S05.04', 'ATR14-normalized geometry; separate closed-candle match, context-qualified and follow-through-confirmed interpretations', ['controlled'], 'TESTED_CONTROLLED', ['scripts/terminal_market_analysis.py', 'radar/market-structure.js'], [TA, MS], rep('detectors emit ATR14-normalized body/wick context; lifecycle confirms on a later close beyond the signal extreme with RVOL >= 1.5, invalidates on a close beyond the opposite extreme + 0.25 ATR or a breakout without volume, expires after 3 bars; confluence reported separately; causal prefix test'), doc='PATTERN_GUIDE')
r('S05.05', 'Independently reviewed positive/negative/boundary cases per distinct rule and causal prefix invariance', ['controlled'], 'IN_PROGRESS', ['radar/pattern-structures.js'], [PS], rep('agent-authored positive, near-miss and boundary cases for the structure, harmonic, tape, combo and Sakata detectors; causal prefix invariance on a 900-bar seeded walk and the fixtures'), 'No independent reviewer; TA-Lib registry rules lack a per-rule boundary set', doc='PATTERN_GUIDE')
r('S05.06', 'Unsupported variants (volume, order flow, session, transformed) reported individually', ['controlled'], 'TESTED_CONTROLLED', ['docs/omega/PATTERN-GUIDE-MAP.json', 'scripts/terminal_market_analysis.py'], ['tests/terminal_analysis/test_pattern_guide_map.py'], rep('each unresolved or gated entry names its dependency'), doc='PATTERN_GUIDE')

# ---- S06 Episodes
r('S06.01', 'Immutable first detection, deterministic IDs, versioned state/evidence revisions', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/market.js'], [SL, 'radar/tests/market.test.js'], rep())
r('S06.02', 'Explicit reversal, split, merge and invalidation transitions', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'terminal/radar-app.js'], ['radar/tests/episode-transitions.test.js', SL], rep('REVERSED with two-way links, SUBSIDED, INVALIDATED, EXPIRED, SPLIT by coverage gap with continuation link, MERGED_SIGNAL once per detector; first detection unchanged'))
r('S06.03', 'One evolving episode instead of repeated notifications', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js'], [SL], rep())
r('S06.04', 'Early developing indication never retrospectively promoted to an earlier confirmed signal', ['controlled'], 'TESTED_CONTROLLED', ['radar/market.js', 'radar/sentinel-live.js'], ['radar/tests/market.test.js', SL], rep())
r('S06.05', 'Venue-qualified confirmation distinguished from universal market truth', ['controlled'], 'IMPLEMENTED_UNVERIFIED', ['radar/sentinel-live.js', 'radar/broker-evidence.js'], [ET], None, 'No cross-venue confirmation rule')

# ---- S07 Opportunity intelligence
r('S07.01', 'Cross-asset live movers and evolving attention leaderboard ranked by disclosed versioned factors', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js', 'radar/opportunities.js', 'terminal/radar-opportunities.js'], [ATT, OPP, ALP[2]], rep('live board observation recorded at C54; eligibility needs 61 contiguous closed 1m bars; IEX equities ranked on the same model and ineligible outside the regular session'))
r('S07.02', 'Reject stale/invalid/unavailable inputs; missing data never rewarded', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT, OPP], rep())
r('S07.03', 'Surface initial momentum, pullbacks and potential reversals; distinguish confirmed from tentative swing lows', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT], rep())
r('S07.04', 'No signal quota; explicit no-qualified-opportunities state', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT], rep())
r('S07.05', 'Frozen feature definitions, normalizers, eligibility, missingness, weights, tie-breaks and version', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT], rep('sentinel-attention/1 frozen 2026-11-24'))
r('S07.06', 'Separate urgent-alert budget and observation list; correlated deduplication with preserved suppressed reasons', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT], rep('per-board budget; not yet wired to the notification outbox'))
r('S07.07', 'Cap repeat interruptions per instrument/episode over time', ['controlled'], 'TESTED_CONTROLLED', ['radar/attention-history.js'], ['radar/tests/attention-history.test.js'], rep('one urgent interruption per instrument per 30 minutes with REPEAT_INTERRUPTION_CAP preserved (57be86e); not yet wired to the outbox'))
r('S07.08', 'Evaluate false attention and detection lead at matched alert burden', ['comparative_prospective'], 'OPEN', [], [], None, LABELS)
r('S07.09', 'Cross-asset comparison accounts for sessions, liquidity, price basis and volatility', ['controlled', 'live'], 'IN_PROGRESS', ['radar/opportunity-attention.js'], [ATT], rep('volatility normalization done; session and liquidity factors absent; Coinbase-only universe'))
r('S07.10', 'Catalyst relevance and broker feasibility compared', ['controlled', 'live'], 'IN_PROGRESS', ['radar/opportunities.js'], [ATT, OPP], rep('live broker feasibility blocked'), CRED)
r('S07.11', 'Ranking is attention priority, never win probability without calibration', ['controlled'], 'TESTED_CONTROLLED', ['radar/opportunity-attention.js'], [ATT], rep())
r('S07.12', 'Preserve first detection and later deterioration; show competing opportunities, counterevidence and invalidation', ['controlled', 'live'], 'IN_PROGRESS', ['radar/attention-history.js', 'radar/opportunity-attention.js', 'terminal/radar-opportunities.js', 'radar/notification-delivery.js', 'radar/counterevidence.js'], [ATT, 'radar/tests/attention-history.test.js', AD, 'radar/tests/counterevidence.test.js'], rep('controlled parts done incl. counterevidence; live observation waits for an eligible directional opportunity after warm-up'))

# ---- S08 Durability
r('S08.01', 'One canonical append-only evidence fabric, typed streams, immutable hashes/revisions', ['controlled'], 'TESTED_CONTROLLED', ['radar/store.js', 'radar/evidence.js', 'radar/migrations'], ['radar/tests/foundation.test.js', 'radar/tests/migration.test.js'], rep())
r('S08.02', 'Transactional outbox, destination dedupe, restart-safe dispatch receipts and worker leases', ['controlled'], 'TESTED_CONTROLLED', ['radar/notification-delivery.js', 'radar/store.js'], [LI, 'radar/tests/store-crash.test.js'], rep())
r('S08.03', 'SQLite WAL crash/restore', ['controlled'], 'TESTED_CONTROLLED', ['radar/recovery.js'], ['radar/tests/store-crash.test.js', 'radar/tests/fixture.test.js', BR], rep())
r('S08.04', 'Capacity checks under a measured storage envelope', ['controlled', 'live'], 'OPEN', ['radar/coinbase-stream.js'], [SL], reported('C33 projection 11.6 GiB/72h; C37 -56.2%'), 'Production envelope not measured')
r('S08.05', 'Original PostgreSQL production-storage requirement validated or founder-approved equivalence', ['controlled', 'founder_disposition'], 'OPEN', ['scripts/verify_terminal_postgres.py'], [], reported('C39 owned comparison'), 'Founder decision on SQLite equivalence or production PostgreSQL deployment')

# ---- S09 Acceptance
r('S09.01', 'Genuine episodes reach chart, radar and OIB', ['live'], 'IMPLEMENTED_UNVERIFIED', ['radar/sentinel-live.js', 'radar/live-investigations.js'], [SL], reported('C32 natural provisional episodes'))
r('S09.02', 'Correction and invalidation flow end-to-end', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/live-investigations.js'], [SL], rep())
r('S09.03', 'Full deterministic replay covers receipts, bars, episodes, technical context, OIB links and notifications', ['controlled'], 'IN_PROGRESS', ['scripts/verify_sentinel_live_replay.mjs', 'scripts/sentinel_replay.mjs'], [SL], reported('C33 replay excludes technical lineage'))
r('S09.04', 'Adversarial restart, loss, gap, duplicate/reorder, quiet-market, clock, rights revocation, overload and storage failure tests', ['controlled'], 'IN_PROGRESS', [], [SL, 'radar/tests/store-crash.test.js'], rep('clock, revocation and overload cases absent'))
r('S09.05', 'Frozen PR #89 comparison on identical causal inputs with independent labels at matched alert burden', ['comparative_prospective'], 'OPEN', ['scripts/compare_sentinel_observations.mjs'], [], reported('C42 diagnostic: unequal burden, no labels'), LABELS)
r('S09.06', 'Hard gates: zero unexplained replay mismatches, unsupported confirmed events, unauthorized Genesis invocations, silent corrections; honest health through faults', ['controlled', 'live'], 'OPEN', [], [], None, 'Requires the full replay and fault suite')
r('S09.07', 'Uninterrupted prospective version-pinned 72-hour soak, capacity and review', ['comparative_prospective', 'live'], 'OPEN', ['scripts/verify_sentinel_soak.mjs'], [LI], reported('C48 interrupted; C51 not continuous'), SOAK, threshold='72 h uninterrupted, no splicing')

# ---- I01 Source coverage
r('I01.01', 'Corporate filings and earnings via verified EDGAR access', ['live'], 'BLOCKED', ['radar/sec-submissions.js', 'radar/company-fundamentals.js'], [LI], reported('C29 Company Facts HTTP 403'), 'GENESIS_SEC_CONTACT fair-access identity not provisioned')
r('I01.02', 'Issuer investor-relations sources', ['live'], 'OPEN', [], [], None, 'Not implemented')
r('I01.03', 'Authorized financial news', ['live'], 'OPEN', [], [], None, 'No authorized zero-cost news source reviewed')
r('I01.04', 'Attributed analyst opinions and targets', ['live'], 'OPEN', [], [], None, 'No authorized source')
r('I01.05', 'Official macro, economic calendar and releases (Fed, BLS, BEA, ECB)', ['live'], 'VERIFIED_LIVE', ['radar/official-intelligence.js', 'radar/economic-calendar.js', 'radar/bea-facts.js', 'radar/bls-indicators.js'], [LI], live('Fed 20, ECB 3, BEA 10 and BLS indicator records ingested; BLS calendar HTTP 403 retained as negative evidence'))
r('I01.06', 'Regulatory decisions (SEC press releases)', ['live'], 'VERIFIED_LIVE', ['radar/official-intelligence.js'], [LI], live('25 SEC press records ingested'))
r('I01.07', 'Crypto, exchange and on-chain context', ['live'], 'OPEN', [], [], None, 'No on-chain or exchange-announcement source')
r('I01.08', 'Cross-asset and sector implications', ['controlled', 'live'], 'OPEN', [], [], None, 'Not implemented')
r('I01.09', 'Eligible social and sentiment signals', ['live'], 'OPEN', [], [], None, 'Listed free-tier social APIs (Finnhub, StockGeist, CoinGecko Demo) need keys and terms review; none provisioned')
r('I01.10', 'Explicit coverage register with access/cost/rate/retention/processing policies; unavailable categories recorded', ['controlled'], 'IN_PROGRESS', ['docs/omega/source-register.json', 'radar/provider-rights.js'], [], None, None)

# ---- I02 Intake and registry
r('I02.01', 'Bitemporal event-sourced claims with valid/publication and record/first-seen times, revisions and source URLs', ['controlled'], 'TESTED_CONTROLLED', ['radar/official-intelligence.js', 'radar/evidence.js'], [LI, 'radar/tests/news.test.js'], rep())
r('I02.02', 'Explicit lifecycle detected/unverified, corroborated or disputed, confirmed, closed, corrected/reopened, withdrawn with evidence-backed transitions', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js'], [CV], rep('replayed per-arrival history keeps earlier states; correction, withdrawal, stale and closed transitions tested'))
r('I02.03', 'Embargo/release constraints and preliminary/revised macro vintages', ['controlled'], 'IN_PROGRESS', ['radar/bea-facts.js', 'radar/bls-indicators.js'], [LI], rep('vintages tested; embargo constraints absent'))
r('I02.04', 'Structured entities, claims, quantities, units and periods by validated parsing', ['controlled'], 'TESTED_CONTROLLED', ['radar/bea-facts.js', 'radar/bls-indicators.js'], [LI], rep())
r('I02.05', 'Bounded optional reasoning returns source IDs and passes deterministic checks', ['controlled'], 'TESTED_CONTROLLED', ['radar/evidence-grounding.js', 'radar/intelligence-brief.js'], [EG], rep('every served statement cites existing, pre-cutoff, display-permitted evidence and only grounded numbers; no reasoning model is connected, the gate applies to the deterministic brief'))

# ---- I03 Verification
r('I03.01', 'Source authority, independent corroboration and syndication-family deduplication', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js'], [CV], rep('authority from the registry only; syndicated copies count as one origin'))
r('I03.02', 'Conflicting claims; fact vs attributed opinion vs rumor; verification status', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js'], [CV], rep('metric/period conflicts, vintage revisions, official refutation of secondary claims, content types; only official sources exist live'))
r('I03.03', 'Alternative explanations, evidence gaps and explicit abstention', ['controlled'], 'TESTED_CONTROLLED', ['radar/live-investigations.js', 'radar/claim-verification.js', 'radar/counterevidence.js'], [SL, LI, CV, 'radar/tests/counterevidence.test.js'], rep('competing catalysts, counterevidence with not-assessed gaps, attribution abstains'))
r('I03.04', 'Untrusted content grants no permissions or prompt authority; injection, misinformation, incomplete release and temporal-leak guards', ['controlled'], 'TESTED_CONTROLLED', ['radar/news.js', 'radar/official-intelligence.js', 'radar/evidence-grounding.js'], [LI, EG, 'radar/tests/adversarial-intelligence.test.js'], rep())

# ---- I04 Market to news
r('I04.01', 'Meaningful Sentinel episodes trigger bounded contextual investigation', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/live-investigations.js'], [SL, ALP[1], ALP[2]], rep('live natural cases reported at C32; equity episodes link issuer and macro claims under the Alpaca rights profile'))
r('I04.02', 'Link relevant claims without implying causation from correlation', ['controlled'], 'TESTED_CONTROLLED', ['radar/live-investigations.js'], [SL, LI], rep())
r('I04.03', 'Relevant cross-asset effects and competing hypotheses displayed', ['controlled'], 'IN_PROGRESS', ['radar/claim-verification.js', 'terminal/radar-intelligence.js'], [CV, 'radar/tests/browser/intelligence.spec.js'], rep('competing catalysts within 24 h (macro competes for all assets) shown per development; mechanism graph absent'))
r('I04.04', 'Versioned directed mechanism/hypothesis graph with expected direction, assumptions, competing events, temporal order, contradictory outcomes and explicit unmeasured base rates', ['controlled'], 'TESTED_CONTROLLED', ['radar/mechanism-graph.js', 'terminal/radar-intelligence.js'], ['radar/tests/mechanism-graph.test.js', 'radar/tests/browser/intelligence.spec.js'], rep('mechanism-graph/1; surprise and base rates declared UNMEASURED; nothing scored or causal'))

# ---- I05 News to market
r('I05.01', 'Fresh eligible release opens prospective observation with venue/basis, first/last receipt, window, coverage and uncertainty', ['controlled'], 'TESTED_CONTROLLED', ['radar/live-investigations.js'], [SL, LI], rep())
r('I05.02', 'Late or historical intake cannot backdate a live event', ['controlled'], 'TESTED_CONTROLLED', ['radar/live-investigations.js'], [LI], rep())
r('I05.03', 'Genuinely fresh official release demonstrated through the real end-to-end reverse pathway', ['live'], 'OPEN', ['radar/live-investigations.js'], [], reported('C40-C53 no qualifying release'), 'Requires a naturally occurring qualifying release during a live session')

# ---- I06 Attention and UI
r('I06.01', 'Source-linked timeline, searchable cases and watchlists', ['controlled'], 'TESTED_CONTROLLED', ['radar/intelligence-controls.js', 'radar/watchlist.js'], [LI], rep())
r('I06.02', 'Relevance-based triage, real-time and digest modes, review/mute', ['controlled'], 'TESTED_CONTROLLED', ['radar/intelligence-controls.js'], [LI], rep('relevance is recency priority'))
r('I06.03', 'Human flag/withdrawal and recorded override', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js', 'terminal/radar-intelligence.js'], ['radar/tests/development-review.test.js'], rep('append-only founder reviews beside the unchanged machine status; withdrawn developments raise no alert'))
r('I06.04', 'Correction updates and delivery receipts; at least one permitted notification path', ['controlled', 'physical_device'], 'TESTED_CONTROLLED', ['radar/notification-delivery.js'], [LI], rep('device-level receipt open'))
r('I06.05', 'Remaining source-required notification channels', ['controlled', 'physical_device'], 'OPEN', [], [], None, 'Original channel list not restored')
r('I06.06', 'Timestamped analyst disagreement shown separately from market prices', ['controlled'], 'OPEN', [], [], None, 'No analyst source')
r('I06.07', 'Inspect dossier, provenance and prior revisions from radar or news and return to the chart', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-app.js', 'radar/api.js'], [BR], reported('C51 Chromium paired controls'))

# ---- I07 Evaluation
for n, (text, thr) in enumerate([
  ('Held-out independently curated major-event coverage', '>=80%'), ('False-alert fraction', '<20%'), ('Duplicate fraction', '<5%'),
  ('Displayed factual claims traceable to actual source records', '100%'), ('Primary-source coverage and adversarial verification accuracy', 'approach 100% primary provenance'),
  ('Publication-to-intake and intake-to-alert latency measured separately', 'filings <5 min; eligible social <1 min'),
  ('Keyword baseline comparison, adversarial true/false claims, triangulation and usefulness', 'predeclared'),
  ('OIB V2 section 11 Phase 4: two weeks stable real-time operation, monitoring and zero data-policy violations', '14 days'),
], 1):
  r(f'I07.{n:02d}', text, ['comparative_prospective'], 'OPEN', ['scripts/verify_sentinel_soak.mjs'] if n in (6, 8) else [], [], None, LABELS if n < 8 else 'Requires two-week private host observation', threshold=thr)
r('I07.09', 'Comparative paper decision-impact study', ['comparative_prospective', 'founder_disposition'], 'BLOCKED', [], [], None, 'Deferred under FEAT02; requires separate founder authorization')

# ---- U01 Live cockpit
r('U01.01', 'Dark legible TV-first chart with phone-responsive controls', ['controlled', 'physical_device'], 'TESTED_CONTROLLED', ['terminal/radar.html', 'terminal/radar-style.css', 'terminal/radar-chart.js'], [BR], rep('Chromium widths only'))
r('U01.02', 'Automatic market, leaderboard and news updates', ['controlled', 'live'], 'TESTED_CONTROLLED', ['terminal/radar-app.js', 'terminal/radar-opportunities.js'], [BR], rep('leaderboard added C54'))
r('U01.03', 'Selectable instruments/timeframes, indicators and pattern filter', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-app.js'], [BR], reported('C47'))
r('U01.04', 'Zoom, pan and crosshair', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-chart.js', 'terminal/chart-geometry.js'], ['radar/tests/chart-drawings.test.js', 'radar/tests/browser/drawings.spec.js'], rep('wheel/+/- zoom, drag/arrow pan, Home return, price crosshair tag; c34ea6f'))
r('U01.05', 'Drawings, support/resistance and Fibonacci with persistence', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-chart.js', 'terminal/radar-drawings.js', 'radar/chart-drawings.js'], ['radar/tests/chart-drawings.test.js', 'radar/tests/browser/drawings.spec.js'], rep('levels, Fibonacci and trendlines persist per instrument and basis with undo'))
r('U01.06', 'Watchlists, data/market health, cost and account strip, linked dossiers and alerts', ['controlled', 'live'], 'IN_PROGRESS', ['terminal/radar-app.js', 'terminal/radar-broker.js', 'terminal/radar-opportunities.js'], [BR], rep('account strip needs live broker'))
r('U01.07', 'Explicit live, delayed, stale, offline, unsupported, historical, replay and fixture labels; no dummy live content', ['controlled'], 'IN_PROGRESS', ['terminal/radar-app.js'], [BR], rep('delayed/replay labels not verified'))
r('U01.08', 'Broker quote never shown as exchange trade or vice versa', ['controlled'], 'TESTED_CONTROLLED', ['radar/broker-evidence.js', 'terminal/radar-broker.js'], [ET], rep())

# ---- U02 Secure device workflow
r('U02.01', 'Secure short-lived QR pairing, expiry, revoke and isolated sessions', ['controlled', 'founder_disposition'], 'TESTED_CONTROLLED', ['radar/pairing.js', 'radar/server.js', 'terminal/radar-pairing.js'], ['radar/tests/pairing.test.js', 'radar/tests/browser/pairing.spec.js'], rep('founder disposition 2026-11-25 (session message): QR not usable; six-digit single-use two-minute code with a five-failure lockout replaces it; HttpOnly sessions, cap, revoke, expiry, least-privilege remote guard, zero commands after revocation'), 'Founder sign-off of the QR-to-code disposition in the crosswalk review')
r('U02.02', 'Founder selects opportunity, inspects chart/evidence, assesses cost/risk, switches manually to eToro', ['controlled', 'live'], 'IN_PROGRESS', ['terminal/radar-opportunities.js'], [OPP], rep('selection drives chart and hurdle card'), doc='DRIVE_UX')
r('U02.03', 'Remote/focus navigation, accessible labels, touch targets, reconnect and persistent drawings', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-shell.js', 'terminal/radar-style.css'], ['radar/tests/browser/navigation-audit.spec.js', 'radar/tests/browser/drawings.spec.js', 'radar/tests/browser/terminal.spec.js'], rep('all nine pages at phone and TV widths: names, 44/24 px targets, arrow-key roving nav, visible focus; physical devices pending under U02.02'))
r('U02.04', 'Actual TV and iPhone acceptance beyond Chromium emulation', ['physical_device'], 'BLOCKED', [], [], None, 'Physical founder devices required', doc='DRIVE_UX', threshold='SLO B2 p95 <=150 ms on >=2,000 candles; B3 p95 <=500 ms')

# ---- U03 Session lifecycle
r('U03.01', 'Reproducible private startup', ['live'], 'VERIFIED_LIVE', ['scripts/unified-radar.js'], [BR], live_at('C110 live smoke', 'LIVE_INTELLIGENCE startup of pinned worktree a695290 on the existing private store (schema 11, 191,035 evidence records); SIGTERM exit 0, quick_check ok, no evidence lost, restart live within ~20 s; Alpaca enabled without a key stayed CREDENTIALS_UNAVAILABLE with rights closed; earlier C54 restarts onto f7e08c9 and fc12c29'), doc='DRIVE_UX')
r('U03.02', 'Recover and validate authoritative state; restart without duplication', ['controlled'], 'TESTED_CONTROLLED', ['radar/recovery.js', 'radar/fixture.js'], [BR, 'radar/tests/fixture.test.js'], rep(), doc='DRIVE_UX')
r('U03.03', 'Eligible backfill without fake continuity', ['controlled'], 'TESTED_CONTROLLED', ['radar/coinbase-stream.js'], [SL], rep(), doc='DRIVE_UX')
r('U03.04', 'Stale/offline when the runtime stops; safe shutdown and restore', ['controlled'], 'IN_PROGRESS', ['scripts/unified-radar.js', 'terminal/radar-app.js'], [BR], rep('client shows API unavailable; stale label not asserted'), doc='DRIVE_UX')

# ---- U04 Cost and risk
r('U04.01', 'Observed displacement shown', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js', 'radar/opportunity-attention.js'], [SL, ATT], rep(), doc='FOUNDER')
r('U04.02', 'Gross move needed for +5% net on allocated capital under declared all-in (A) or pre-fee notional (N) convention', ['controlled'], 'TESTED_CONTROLLED', ['radar/net-hurdle.js'], [HUR, OPP], rep('exact rational reconciliation'), doc='FOUNDER', threshold='R_net >= 0.05')
r('U04.03', 'Solve from actual broker bid/ask and fee model without double counting spread', ['controlled', 'live'], 'IN_PROGRESS', ['radar/net-hurdle.js', 'radar/opportunities.js'], [HUR, OPP], rep('live eToro quote blocked'), CRED, doc='FOUNDER')
r('U04.04', 'Label slippage/FX/financing assumptions and abstain when inputs unknown', ['controlled'], 'TESTED_CONTROLLED', ['radar/net-hurdle.js'], [HUR], rep(), doc='FOUNDER')
r('U04.05', 'Estimated downside/invalidation and account constraints where supported', ['controlled', 'live'], 'IN_PROGRESS', ['radar/net-hurdle.js', 'radar/opportunity-attention.js'], [HUR, ATT], rep('account constraints need live broker'), doc='FOUNDER')
r('U04.06', 'No trading endpoint, forced frequency, sizing or re-entry advice', ['controlled'], 'TESTED_CONTROLLED', ['radar/server.js'], ['radar/tests/api.test.js', OPP], rep(), doc='FOUNDER')

# ---- B01..B06
r('B01.01', 'Current official capability and entitlement matrix verified', ['live'], 'IN_PROGRESS', ['radar/etoro-client.js', 'scripts/etoro-preflight.mjs'], [ET, EP], rep('preflight maps each read operation to its scope and gates and refuses non-read scopes; live verification needs the key pair'), CRED)
r('B01.02', 'Dedicated read-only apiKey/userKey via GENESIS_ETORO_CREDENTIAL_FILE (0600, service ownership), never exposed', ['live'], 'BLOCKED', ['radar/etoro-client.js'], [ET], None, CRED)
r('B01.03', 'Semantic endpoint allowlist including documented read-only POST; no order mutations', ['controlled'], 'TESTED_CONTROLLED', ['radar/etoro-client.js'], [ET], rep())
r('B02.01', 'Real authenticated streaming subscriptions with rate/timestamp/bid/ask identity', ['live'], 'BLOCKED', ['radar/etoro-stream.js'], [ET], None, CRED)
r('B02.02', 'REST fallback, reconnect, health, expiry and revalidation', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/etoro-runtime.js'], [ET], rep('owned upstream; live open'))
r('B02.03', 'Exact instrument search, metadata, eligible history and watchlist discovery per entitled asset class', ['live'], 'BLOCKED', ['radar/etoro-runtime.js'], [ET], reported('C44 connector'), CRED)
r('B03.01', 'Profile, balance/currency, portfolio, positions/P&L, account mode reconciled with broker', ['live'], 'BLOCKED', ['radar/etoro-runtime.js'], [ET], reported('C18 connector'), CRED)
r('B03.02', 'Secure ephemeral handling of sensitive records; no fabricated balances', ['controlled'], 'TESTED_CONTROLLED', ['radar/etoro-runtime.js'], [ET], rep())
r('B04.01', 'Open/close eligibility, order constraints, minimums and precision', ['controlled', 'live'], 'IN_PROGRESS', ['radar/etoro-runtime.js'], [ET], reported('C48'), CRED)
r('B04.02', 'Documented fee/financing estimates, spreads and FX; unknown values unknown', ['controlled', 'live'], 'IN_PROGRESS', ['radar/etoro-client.js', 'radar/net-hurdle.js'], [ET, HUR], reported('C49'), CRED)
r('B04.03', 'No public session schedule inferred from eligibility; API gaps marked', ['controlled'], 'IMPLEMENTED_UNVERIFIED', ['radar/etoro-runtime.js'], [], reported('C48'))
r('B05.01', 'Broker chart/analysis, entitled radar, OIB links and cost card in the real private runtime with host-authenticated data, outage recovery and no-write contract', ['live'], 'BLOCKED', ['radar/etoro-runtime.js', 'terminal/radar-broker.js'], [ET], None, CRED)
r('B06.01', 'All applicable read capabilities in the original broker specification mapped, implemented and exercised', ['live'], 'BLOCKED', [], [], None, 'Original broker specification attachment absent; ' + CRED)
r('B06.02', 'Unavailable API/entitlement fields documented precisely and not claimed', ['controlled'], 'IN_PROGRESS', ['radar/etoro-client.js', 'docs/omega/MVP-REQUIREMENTS.md'], [EP], rep('entitlement matrix reports ENTITLED / NOT_ENTITLED / NEEDS_KEY_PAIR per operation'))

# ---- T01..T21 (evidence from docs/omega/technology-register.json and docs/omega/benchmarks/)
TR_TEST = 'radar/tests/technology-register.test.js'; INV = 'radar/tests/reference-invariants.test.js'; FD = ['role_specific', 'founder_disposition']
HELD = 'Founder approval of the held/reference disposition'
tech = {
  'T01': ('TA-Lib active closed-bar math, CDL mappings, warmup, parity, chart and episode evidence', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/terminal_market_analysis.py', 'radar/technical-analysis.js', 'radar/market-intelligence.js'], [TA, 'tests/terminal_analysis/test_talib_reference_parity.py', 'radar/tests/js-talib-parity.test.js'], rep('71,190 values within 3.9e-15 of independent references; live worker wrote TECHNICAL_OBSERVATION evidence in the C54 smoke; the Python-free Genesis JS engine reproduces pinned TA-Lib 0.6.8 EMA/ADX/DI/RSI/ATR/BBANDS within 1e-9 with identical warm-up (fixture built by scripts/build_js_talib_reference.py)'), None),
  'T02': ('talipp incremental calculations, bounded state, correction rebuild and measured savings vs batch', ['role_specific'], 'TESTED_CONTROLLED', ['genesis_knowledge/market_replay/upstream_indicators.py', 'scripts/terminal_market_analysis.py', 'terminal/radar-app.js'], ['tests/terminal_analysis/test_talipp_incremental.py'], rep('incremental update ~45 us vs talipp rebuild ~4.5 ms; native TA-Lib batch ~25 us is faster (negative speed result kept)'), None),
  'T03': ('Langfuse redacted investigation trace with real receipt; local trace continuity', ['role_specific'], 'BLOCKED', ['radar/investigation-trace.js', 'radar/langfuse-export.js'], ['radar/tests/investigation-trace.test.js', 'radar/tests/langfuse-export.test.js'], rep('local redacted lineage trace served at /api/trace; radar/langfuse-export.js sends structural traces to the founder\'s own Langfuse Cloud project only while the export purpose is attested (fake-fetch tests: fixed hosts, redaction, rights at queue and send time, receipts)'), 'Needs the founder\'s Langfuse Cloud project keys and a real receipt (genesis.sh langfuse-key, attest-export, langfuse-test)'),
  'T04': ('FinanceToolkit-compatible ratios on matched periods/accessions/currencies in OIB', ['role_specific'], 'BLOCKED', ['radar/company-fundamentals.js', 'scripts/financetoolkit_parity.py'], ['radar/tests/financetoolkit-parity.test.js', LI], rep('FinanceToolkit 2.3.5 formulas equal native ratios on owned matched fact sets'), 'Live issuer facts need the GENESIS_SEC_CONTACT fair-access identity'),
  'T05': ('Polars activated where representative benchmark shows advantage; negative benchmark preserved', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/audit_bars_polars.py', 'radar/bar-audit.js', 'scripts/benchmark_polars_aggregation.py'], ['radar/tests/polars-audit.test.js', 'radar/tests/bar-audit.test.js'], rep('bounded runtime audit every 15 min in a low-priority process; live run 41/41 closed bars matched; earlier 201/201 and the extraction-path negative result kept'), None),
  'T06': ('CCXT eligible secondary venue coverage with rights', ['role_specific'], 'BLOCKED', [], [TR_TEST], rep('registry identity only (4.5.94, MIT); not installed'), 'No rights-cleared secondary venue; founder approval of a venue market-data agreement required'),
  'T07': ('Lightweight Charts measured UI performance/feature parity decision', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/benchmark_chart_renderers.mjs', 'terminal/radar-chart.js'], ['radar/tests/browser/drawings.spec.js'], rep('frame-tied pan p95 33.5 vs 34.1 ms headless at 2,000 candles; Canvas kept for Fibonacci, persisted drawings and episode semantics'), None),
  'T08': ('Pydantic AI typed reasoning gap evaluation', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/evaluate_agent_frameworks.py', 'radar/evidence-grounding.js'], ['scripts/evaluate_agent_frameworks.py', EG], rep('the gap it exposed is now closed natively and stricter (existence, cutoff, rights, numeric grounding) in the live brief; package not adopted'), None),
  'T09': ('Backtrader MCP isolated install/transport/catalog preserved; no runs under FEAT02', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/setup_backtrader_mcp.py'], ['scripts/setup_backtrader_mcp.py'], rep('isolated install and doctor passed at pinned server ad6312a and runtime 3c967ed; no backtests'), None),
  'T10': ('LangGraph durable workflow gap evaluation', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/evaluate_agent_frameworks.py'], ['scripts/evaluate_agent_frameworks.py'], rep('interrupt/resume reproduced; not adopted: a checkpointer would be a second state authority'), None),
  'T11': ('hftbacktest L2/L3 reference role', FD, 'IN_PROGRESS', [], [TR_TEST], rep('MIT licence at 5f3ec40; no eligible depth data'), HELD),
  'T12': ('Wickra streaming parity, performance, supply chain and licence', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/benchmark_wickra_parity.mjs'], ['scripts/benchmark_wickra_parity.mjs'], rep('SMA/EMA/RSI parity with TA-Lib; ATR seed convention differs; not adopted'), None),
  'T13': ('QuantConnect LEAN accounting/portfolio/risk invariants traced in tests', ['role_specific'], 'TESTED_CONTROLLED', ['radar/net-hurdle.js'], [INV, HUR], rep('bid/ask-sided fills and separate fee amounts traced to LEAN adac927'), None),
  'T14': ('TraderWAI Charts hosted access/rights/fees', FD, 'BLOCKED', [], [TR_TEST], rep('repository CC-BY-4.0 at fd1ce1d; hosted terms unverified'), 'Hosted TraderWAI terms, rights and fees unverified; founder confirmation required'),
  'T15': ('Repo Radar engineering provenance vs existing GitHub tools', ['role_specific'], 'TESTED_CONTROLLED', ['scripts/evaluate_repo_radar.py', 'scripts/upstream_licence_check.py'], [TR_TEST], rep('9 tools return popularity metadata, no commit SHA or licence hash, and need a GitHub token; not adopted as duplicative'), None),
  'T16': ('Market Data MCP identity/rights/coverage/read-only contract', FD, 'BLOCKED', [], [TR_TEST], rep('only a name-matched PyPI package found; identity unverified'), 'Upstream identity and data rights unverified; founder must identify the intended server'),
  'T17': ('NautilusTrader architecture invariants tested, licence review', FD, 'TESTED_CONTROLLED', ['radar/sentinel-live.js'], [INV], rep('event versus init time separation traced to 6702552; LGPL-3.0, not imported'), HELD),
  'T18': ('Freqtrade GPL review, isolated reference', FD, 'IN_PROGRESS', [], [TR_TEST], rep('GPL-3.0 at 7fcb509; not activated'), HELD),
  'T19': ('Backtesting.py AGPL review, accounting reference', FD, 'IN_PROGRESS', [], [TR_TEST], rep('AGPL-3.0 at ca2e261; not activated'), HELD),
  'T20': ('VectorBT held pending exact-version licence', FD, 'IN_PROGRESS', [], [TR_TEST], rep('Apache-2.0 with Commons Clause at 9ac1b69; not imported'), HELD),
}
for gid, (text, tier, status, code, tests, ev, blocker) in tech.items():
  r(f'{gid}.01', text, tier, status, code, tests, ev, blocker)
  r(f'{gid}.02', 'Register record: exact source, upstream revision, licence, purpose, decision, integration path, benchmark/negative result, receipt, limitation, owner, rollback, next action', ['role_specific', 'founder_disposition'], 'TESTED_CONTROLLED', ['docs/omega/technology-register.json', 'scripts/build_technology_register.py'], [TR_TEST], rep('all T21 fields present and evidence files exist'), 'Founder or independent acceptance of the recorded decision pending')
r('T21.01', 'Programme gate: every T01-T20 resolved with separate counts of resolved roles, connected packages, verified reference invariants, isolated research tooling and held/blocked items', ['role_specific', 'founder_disposition'], 'IN_PROGRESS', ['docs/omega/technology-register.json', 'radar/technology-status.js', 'terminal/radar-sources.js'], [TR_TEST, 'radar/tests/crosswalk.test.js', 'radar/tests/browser/shell.spec.js'], rep('20 recorded decisions: 10 resolved pending review, 5 awaiting founder disposition, 5 blocked; 2 active packages, 2 reference invariants, 2 isolated tooling, 5 not adopted, 4 held'), 'Five founder dispositions, five external blockers and independent review')
r('T21.02', 'Preserve 16 imported Lab skills and integrity checks', ['controlled'], 'TESTED_CONTROLLED', ['scripts/verify_codex_skills.py', 'scripts/check_skill_dependencies.py'], ['scripts/verify_codex_skills.py', 'scripts/check_skill_dependencies.py'], rep('16 skills, 0 errors; 16 installed, 0 missing or mismatched'))


V4 = 'SENTINEL_V4'; O2 = 'OIB_V2'; TR = 'TECH_REGISTER'
r('U01.09', 'Multi-timeframe market pressure matrix and selected-asset context from real closed bars, with unconnected sources explicit', ['controlled', 'live'], 'VERIFIED_LIVE', ['radar/pressure-matrix.js', 'radar/opportunities.js', 'terminal/radar-pressure.js'], ['radar/tests/pressure-matrix.test.js', 'radar/tests/browser/pressure.spec.js'], live_at('C110 live smoke', 'mtf-pressure/1 at a695290 served real BTC/ETH/SOL 15s classes from closed bars after the idle-gap warm-up (1m bars contiguous across the SIGTERM restart, still warming up), IEX rows explicit RIGHTS_NOT_ALLOWED and eToro rows pending credential; 1m classes previously observed at fc12c29 (C54)'), doc='BENCHMARK')
r('U01.11', 'GUI pack: one design system with light/dark/system themes sharing identical layout, inventory, text and chart geometry', ['controlled'], 'TESTED_CONTROLLED', ['terminal/radar-style.css', 'terminal/radar-shell.js', 'terminal/radar-chart.js'], ['radar/tests/browser/shell.spec.js'], rep('parity within 1 CSS px at 1536x864, 1920x1080 and 390x844 (6bb7593 onward)'), doc='BENCHMARK')
r('U01.12', 'GUI pack: Radar, Charts, Intelligence and Strategies follow the founder visual masters with real data or explicit unavailable states', ['controlled', 'founder_disposition'], 'IN_PROGRESS', ['terminal/radar.html', 'terminal/radar-intelligence.js', 'terminal/radar-strategies.js'], ['radar/tests/browser/intelligence.spec.js', 'radar/tests/browser/shell.spec.js'], rep('live renders at eca4306; probabilities, targets and validated-strategy figures replaced by Not evaluated or recorded evidence'), 'Founder visual review and region-tolerance overlay against the masters pending')
r('U01.13', 'GUI pack: Portfolio, Sources, alerts, calendar and settings pages within the same shell', ['controlled', 'live'], 'IN_PROGRESS', ['terminal/radar-sources.js', 'terminal/radar.html'], ['radar/tests/browser/shell.spec.js'], rep('Sources registry, rights and technology tabs, alert inbox with receipts and official calendar timeline tested (76a6ec5); Portfolio shows the disconnected state; settings beyond theme pending'), CRED)
r('U01.10', 'Opportunity radar rows show market structure and investigation state; investigation panel shows technical structure, catalyst, contradictory evidence, invalidation and broker feasibility', ['controlled', 'live'], 'IN_PROGRESS', ['terminal/radar-opportunities.js'], [ATT, OPP], rep('phase, catalysts, invalidation and feasibility shown; contradictory evidence and investigation state absent'), doc='BENCHMARK')
# Additional subrequirements surfaced by reading the restored attachments (2026-11-24, hashes verified).
r('S02.07', 'Genesis gate separately requires ai_inference=ALLOW; Coinbase-derived data blocked from Genesis by default', ['controlled'], 'TESTED_CONTROLLED', ['radar/provider-rights.js', 'radar/genesis-review.js'], ['radar/tests/fixture.test.js', 'radar/tests/poller.test.js'], rep(), doc=V4)
r('S03.06', 'Never expose complete=true; strongest coverage language is bounded (reconciled through provider trade ID X under adapter contract version Y)', ['controlled'], 'TESTED_CONTROLLED', ['radar/trade-continuity.js', 'radar/api.js'], [SL], rep('no complete boolean in radar/ or the Terminal; bounded wording not asserted by a test'), doc=V4)
r('S03.07', 'Provider-specific source-time plausibility bounds: future-time rejection and maximum-lag quarantine', ['controlled'], 'TESTED_CONTROLLED', ['radar/sentinel-live.js'], [SL], rep('future event time rejected; lag bound 30 s WebSocket, 600 s REST'), doc=V4)
r('S06.06', 'Episode identity derives from frozen provider/product/direction/detector version/inception trade ID, not mutable price anchors', ['controlled'], 'IN_PROGRESS', ['radar/sentinel-live.js'], [SL], rep('identity uses provider, product, direction, version and bar start (plus detector); inception trade ID not used'), 'Deviation: bar-start anchor instead of inception trade ID', doc=V4)
r('S08.06', 'Outbox idempotency key covers destination, episode, revision, policy and kind', ['controlled'], 'TESTED_CONTROLLED', ['radar/notification-delivery.js', 'radar/migrations/011-attention-delivery.sql'], [AD, SL, LI], rep('migration 011 adds destination and policy; attention keys hash destination, policy, kind and revision row; pre-011 receipts keep deduplicating; rollback tested'), doc=V4)
r('S08.07', 'Database triggers reject updates and deletes of receipts and episode revisions; hash-chain predecessor verified on replay', ['controlled'], 'TESTED_CONTROLLED', ['radar/migrations', 'radar/market-receipt-chain.js'], ['radar/tests/foundation.test.js', SL], rep(), doc=V4)
r('S09.08', 'Genesis outside the hot path: episode revision, deterministic evidence bundle, executable rights gate, Genesis only if authorized, structured claim validation', ['controlled'], 'IN_PROGRESS', ['radar/genesis-review.js', 'radar/advisory.js'], ['radar/tests/fixture.test.js'], rep('fixture path only; live Genesis invocation correctly denied'), doc=V4)
r('S09.09', 'Measure detection lead, event recall, false-attention rate, memory/CPU cost, source recovery time and human usefulness', ['comparative_prospective'], 'OPEN', [], [], None, LABELS, doc=V4)
r('I01.11', 'EDGAR via registered user-agent within 10 requests/second with caching', ['controlled', 'live'], 'BLOCKED', ['radar/sec-submissions.js', 'radar/poller.js'], [LI], reported('C17'), 'GENESIS_SEC_CONTACT fair-access identity not provisioned', doc=O2, threshold='<=10 req/s')
r('I01.12', 'Social signals stored as counts/sentiment without PII; single social claims default to unverified rumor', ['controlled'], 'OPEN', [], [], None, 'No eligible social source', doc=O2)
r('I02.06', 'Event linking merges multiple sources about one development (entity, key terms, date proximity) into one event', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js'], [CV], rep('same event, shared metric and period, or text overlap within 36 h with compatible entities; live store: 60 official claims, no cross-source links'), doc=O2)
r('I02.07', 'Scanner contract answers what intelligence was known before a given price move', ['controlled'], 'TESTED_CONTROLLED', ['radar/live-investigations.js', 'radar/intelligence-controls.js'], [LI, SL], rep('as-of reconstruction and causal linking'), doc=O2)
r('I03.05', 'Claim status Tentative/Confirmed/Refuted; Confirmed only with two independent sources or an official document; Disputed on conflict', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js'], [CV], rep(), doc=O2, threshold='>=2 independent sources or official document')
r('I03.06', 'Adversarial injection of fake releases and rumors; retraction detection (an 8-K correcting a prior 8-K)', ['controlled'], 'TESTED_CONTROLLED', ['radar/news.js', 'radar/claim-verification.js'], ['radar/tests/adversarial-intelligence.test.js'], rep('spoofed hosts rejected, injected instructions inert, rumours refuted, temporal leaks excluded, 8-K/A linked as correction'), doc=O2)
r('I03.07', 'Confidence or uncertainty presented only with calibration; below-threshold events logged, not urgently alerted', ['controlled', 'founder_disposition'], 'OPEN', [], [], None, 'OIB V2 specifies percentage confidence; constitution I06 forbids uncalibrated numerical confidence. Calibration evidence or founder disposition required', doc=O2)
r('I04.05', 'Temporal-order check: did the price move before the information was public', ['controlled'], 'TESTED_CONTROLLED', ['radar/mechanism-graph.js', 'radar/live-investigations.js'], ['radar/tests/mechanism-graph.test.js', SL, LI], rep('moves that began before publication are EXCLUDED_BY_TEMPORAL_ORDER with the lag in minutes'), doc=O2)
r('I04.06', 'Quantified links require authorized historical base-rate evidence and separate calibration', ['comparative_prospective'], 'OPEN', [], [], None, 'No authorized historical event study under FEAT02', doc=O2)
r('I06.08', 'Staleness downgrade (e.g. unresolved after 12 h) and correction push updates', ['controlled'], 'TESTED_CONTROLLED', ['radar/claim-verification.js', 'radar/notification-delivery.js'], [CV, 'radar/tests/alert-clustering.test.js'], rep('unresolved developments become STALE_UNRESOLVED after 12 h; corrections, disputes and withdrawals always alert'), doc=O2)
r('I06.09', 'Deduplicate and cluster related reports into at most one summary alert', ['controlled'], 'TESTED_CONTROLLED', ['radar/notification-delivery.js', 'radar/claim-verification.js'], ['radar/tests/alert-clustering.test.js'], rep('one alert per development; one receipt acknowledges the cluster; later reports in an alerted development are held'), doc=O2)
r('I06.10', 'Event detail timeline with highlighted corrections, analyst notes/flags, and per-asset dossiers charting price versus events', ['controlled'], 'IN_PROGRESS', ['terminal/radar-app.js'], [BR], reported('C51'), 'Notes, flags and price-versus-event dossier absent', doc=O2)
r('I06.11', 'Annotate price charts with OIB event markers', ['controlled', 'live'], 'TESTED_CONTROLLED', ['terminal/radar-chart.js', 'terminal/chart-geometry.js'], ['radar/tests/chart-drawings.test.js', 'radar/tests/browser/releases.spec.js'], rep('markers at publication time with first-receipt readout and late-intake flag'), doc=O2)
r('S05.07', 'Location context from the guide: volume-profile high-volume nodes, POC and value area, swing support/resistance and supply/demand zones, causal and gap-bounded', ['controlled', 'live'], 'TESTED_CONTROLLED', ['radar/market-structure.js', 'radar/technical-analysis.js', 'terminal/radar-chart.js'], [MS, 'radar/tests/browser/structure.spec.js'], rep('traded-at-price profile from deduplicated Coinbase trades in the exact contiguous window (live probe: 11,510 trades, 41 ms); OHLC approximation declared as fallback'), doc='PATTERN_GUIDE')
r('U01.14', 'Conditional scenarios: past-dispersion envelope and condition-named levels drawn in a separate labelled projection region, never as candles or probabilities', ['controlled'], 'TESTED_CONTROLLED', ['radar/price-scenarios.js', 'terminal/radar-chart.js'], ['radar/tests/price-scenarios.test.js', 'radar/tests/browser/structure.spec.js'], rep())
r('U01.15', 'One shared selected-asset state across leaderboard, pressure matrix, chart, dossier, Intelligence and shell', ['controlled'], 'TESTED_CONTROLLED', ['terminal/selection.js'], ['radar/tests/browser/selection.spec.js'], rep('selection persists per viewer; Intelligence and picker changes now reach every view'))
r('T21.03', 'Register status vocabulary DISCOVERED/APPROVED/STAGED/TESTED/CONNECTED/DEFERRED/REJECTED/BLOCKED; CONNECTED only with end-to-end Terminal evidence', ['role_specific'], 'TESTED_CONTROLLED', ['docs/omega/technology-register.json'], [TR_TEST], rep('full vocabulary; CONNECTED limited to TA-Lib and talipp, whose values reach the Terminal'), doc=TR)
r('T21.04', 'Custom detectors for harmonic, chart-structure and microstructure patterns unsupported by TA-Lib; seven-source pattern reference collection mapped', ['controlled'], 'IN_PROGRESS', ['radar/pattern-structures.js', 'radar/technical-analysis.js', 'docs/omega/PATTERN-GUIDE-MAP.json'], [PS], rep('harmonic and chart-structure detectors implemented and controlled-tested, mapped against the guide text in the project source library (parsed from the original attachment, sha256 ad6ec6e4 recorded in the map); also served by the Python-free Genesis JS engine'), 'Microstructure (order-flow) detectors need authorized depth data; the seven-source reference collection is not restored; independent review pending', doc=TR)

LOC = {
  # Sentinel V4 (section headings of the restored attachment)
  'S01.01': 'Final production architecture: authorized provider adapter', 'S02.01': 'Concrete V4 upgrades: append-only evidence journal with tamper-evident chaining',
  'S02.03': 'Concrete V4 upgrades: purpose-specific fail-closed rights enforcement', 'S02.04': 'Adversarial findings: rights metadata; Final architecture: Genesis gate',
  'S02.05': 'Concrete V4 upgrades: rights revocation immediately blocks processing and model access', 'S02.06': 'Adversarial findings: heartbeat health vs market freshness',
  'S02.07': 'Final production architecture: Genesis remains outside the hot path', 'S03.01': 'Concrete V4 upgrades: separate transport and market-event reconciliation',
  'S03.02': 'Concrete V4 upgrades: correct quiet-market semantics', 'S03.03': 'Adversarial findings: sequence numbers vs trade IDs', 'S03.04': 'Concrete V4 upgrades: timestamp spoofing and causal-time protection',
  'S03.06': 'Adversarial findings (Coinbase disclaimer paragraph)', 'S03.07': 'Concrete V4 upgrades: timestamp spoofing and causal-time protection',
  'S04.01': 'Final production architecture: correction-aware event-time aggregation', 'S04.05': 'Readiness verdict: bounded recomputation',
  'S06.01': 'Concrete V4 upgrades: immutable episode revisions', 'S06.06': 'Concrete V4 upgrades: deterministic event identities', 'S06.03': 'Adversarial findings: event identity',
  'S07.08': 'Market structure: sequential false-positive control and attention burden', 'S08.01': 'Concrete V4 upgrades: database-level invariants',
  'S08.02': 'Concrete V4 upgrades: transactional outbox with user-visible deduplication', 'S08.03': 'Concrete V4 upgrades: restart-safe state', 'S08.05': 'Readiness verdict: PostgreSQL production storage',
  'S08.06': 'Concrete V4 upgrades: transactional outbox', 'S08.07': 'Concrete V4 upgrades: append-only journal; database-level invariants',
  'S09.04': 'Final evaluation gate: failure injection', 'S09.05': 'Final evaluation gate: frozen PR #89 head-to-head', 'S09.06': 'Final evaluation gate: four hard gates',
  'S09.07': 'Final evaluation gate: prospective observation soak', 'S09.08': 'Final production architecture: Genesis path', 'S09.09': 'Final evaluation gate: unmeasured properties',
  # OIB V2 (numbered sections of the restored attachment)
  'I01.01': '§2 SEC/Regulatory Filings', 'I01.02': '§2 Corporate Press Releases', 'I01.03': '§2 Licensed News Feeds', 'I01.05': '§2 Economic Releases',
  'I01.06': '§2 SEC/Regulatory Filings', 'I01.07': '§2 Cryptocurrency and Blockchain', 'I01.09': '§2 Social Media & Alternative Data', 'I01.10': '§2 Data Catalog (Access & Costs)',
  'I01.11': '§2 SEC/Regulatory Filings (rate limit)', 'I01.12': '§2 Social Media & Alternative Data', 'I02.01': '§3 Bitemporal, Event-Sourced Architecture',
  'I02.02': '§9 System Specification and State Model', 'I02.03': '§2 Economic Releases (embargo, preliminary vs revised)', 'I02.04': '§3 Claims/Aspects; §11 Phase 2 NLP parsing',
  'I02.05': '§4 Prompt-Injection Mitigation (cite source IDs)', 'I02.06': '§3 pipeline: Event Linking', 'I02.07': '§7 Integration Contracts: To Market Scanner',
  'I03.01': '§4 Source Triangulation', 'I03.02': '§4 Source Triangulation (Disputed)', 'I03.03': '§4 Uncertainty and Abstention', 'I03.04': '§4 Prompt-Injection Mitigation; Bot/Misinformation Detection',
  'I03.05': '§3 Verification Status; §3 two-source confirmation rule', 'I03.06': '§4 Adversarial Testing; §11 Phase 2 retraction detection', 'I03.07': '§4 Uncertainty and Abstention; §6 Personalization',
  'I04.01': '§7 Integration Contracts', 'I04.02': '§5 Avoiding Coincidence', 'I04.03': '§5 Avoiding Coincidence; Mechanism Mapping', 'I04.04': '§5 Causal Impact Modeling; Mechanism Mapping',
  'I04.05': '§5 Temporal Order', 'I04.06': '§5 Quantification; No Guaranteed Alpha', 'I05.01': '§5 Temporal Order; §3 dual timestamps', 'I05.02': '§3 dual timestamps (no retroactive labelling)',
  'I06.01': '§8 Search and Alerts', 'I06.02': '§6 Relevance Filtering; Severity Scoring; §8 Priority and Digest Modes', 'I06.03': '§4 Human-in-the-Loop Checks; §6 Human Override (Kill)',
  'I06.04': '§11 Phase 3 basic alerting channel', 'I06.05': '§8 Search and Alerts (email/mobile)', 'I06.07': '§8 Event Detail View; provenance chain',
  'I06.08': '§6 Freshness and Staleness Kill', 'I06.09': '§6 Deduplication & Clustering', 'I06.10': '§8 Event Detail View; Company/Asset Dossiers', 'I06.11': '§11 Phase 4 annotate price charts',
  'I07.01': '§10 Coverage; §11 Phase 3 check', 'I07.02': '§10 Precision; §11 Phase 3 check', 'I07.03': '§10 Event Deduplication', 'I07.04': '§13 auditable outputs; §10 Source Provenance',
  'I07.05': '§10 Source Provenance; Verification Accuracy', 'I07.06': '§10 Latency', 'I07.07': '§10 Baselines; Verification Accuracy; User Usefulness', 'I07.08': '§11 Phase 4 check',
  'I07.09': '§10 Impact on Decisions',
  # Technology register
  'T21.01': '04 Integration verification protocol', 'T21.02': 'Existing Oracle components to recover: Oracle Lab skills', 'T21.03': '04 Required record; Acceptance gates',
  'T21.04': 'Primary feed and knowledge references',
}
TECH_LOC = {**{f'T0{i}': '01 Priority product technologies' for i in range(1, 9)}, **{f'T{i:02d}': '02 Research and workflow candidates' for i in range(9, 17)},
            **{f'T{i}': '03 Held candidates & existing assets' for i in range(17, 21)}}
LOC.update({
  'S05.01': 'Visual Pattern Reference Index; Parts I-V', 'S05.02': 'Parts I-V; Part VI.1 Candlestick + Indicator Combos', 'S05.03': 'Part VI.3 Custom Scan Rules',
  'S05.04': 'Part VIII.1 ATR-Normalized Geometry; Part VIII.4 Execution & Invalidation Logic; Quick-Reference 3', 'S05.06': 'Part VI.2 Session- & Asset-Specific Nuances; Part VIII.1 Asset-Class & Session Tagging',
  'U04.01': '01 The daily trading workflow', 'U04.02': '02 Financial success target', 'U04.03': '02 Financial success target', 'U04.04': '02 Financial success target',
  'U04.05': '01 The daily trading workflow (invalidation, downside)', 'U04.06': '03 Product boundaries',
  'U01.09': '04 Terminal layout and daily workflow; 05 Proposed implementation contract', 'U01.10': 'Opportunity Radar; 04 Terminal layout and daily workflow',
})
ALSO = {
  'I01.01': ('FREE_SOURCES', '2. Regulatory Filings & Corporate Catalysts'), 'I01.05': ('FREE_SOURCES', '3. Macro & Economic Event Calendars'),
  'I01.07': ('FREE_SOURCES', '8. Supplementary Calendar, Options Flow, On-Chain & Provenance Sources'), 'I01.09': ('FREE_SOURCES', '5. Social & Crowd Sentiment Layer'),
  'I01.10': ('FREE_SOURCES', '4. Practical Architecture Tips; 7. Data-Quality & Operational Telemetry Checks'), 'S01.01': ('FREE_SOURCES', '1. Multi-Asset OHLCV, Price & Volume Feeds'),
  'S07.01': ('BENCHMARK', 'Opportunity Radar (cross-asset attention queue)'), 'S07.11': ('FOUNDER', '01 The daily trading workflow (no invented probabilities)'),
}
for row in rows:
  if row['id'] in ALSO:
    key, section = ALSO[row['id']]
    row['source']['also'] = [{'document': DOCS[key][0], 'sha256': DOCS[key][1], 'section': section}]
for row in rows:
  loc = LOC.get(row['id']) or (TECH_LOC.get(row['gate']) if row['id'].endswith('.01') else ('04 Required record for each technology' if row['gate'] in TECH_LOC else None))
  if loc and True:
    row['source']['original_section'] = loc

# Isolated technology evaluations that were not re-run at this candidate keep their earlier reproduction, labelled as such.
NOT_RERUN = {'scripts/benchmark_wickra_parity.mjs': 'c2a152d', 'scripts/evaluate_agent_frameworks.py': 'c2a152d', 'scripts/setup_backtrader_mcp.py': 'c2a152d'}
for row in rows:
  stale = sorted({NOT_RERUN[t] for t in row['tests'] if t in NOT_RERUN})
  if stale and row['evidence'] and row['evidence'].get('basis') == 'REPRODUCED_CONTROLLED':
    row['evidence']['pointer'] = row['evidence']['pointer'].replace(REP, f'Reproduced at {stale[0]} (isolated tool environment; not re-run at {CAND}, the cited script is unchanged since)', 1)

baseline = json.load(open('docs/omega/MVP-GATE-BASELINE.json'))
gates = [g['id'] for g in baseline['gates']]
doc = {
  'schema': 'GenesisMvpCrosswalk/1',
  'constitution_version': '1.1',
  'gate_baseline': 'docs/omega/MVP-GATE-BASELINE.json',
  'candidate_commit': CAND,
  'roster_state': 'DRAFT_SOURCE_MAPPED_UNREVIEWED',
  'source_custody': {
    'state': 'MOSTLY_RESTORED',
    'restored': [{'document': DOCS[k][0], 'sha256': DOCS[k][1], 'hash_verified': k not in ('FOUNDER', 'BENCHMARK')} for k in ('SENTINEL_V4', 'OIB_V2', 'TECH_REGISTER', 'PATTERN_GUIDE', 'FREE_SOURCES', 'FOUNDER', 'BENCHMARK')],
    'still_absent': [DOCS[k][0] for k in ('MCP_BLUEPRINT', 'DRIVE_UX', 'DRIVE_SLO', 'DRIVE_ETORO')] + ['Seven-source pattern reference collection'],
    'detail': 'The founder supplied the controlling attachments in session and in the Project Oracle source pack. Five match the SHA-256 values recorded in MVP-REQUIREMENTS.md; the founder directive and benchmark had no recorded hash, so their pack hashes are recorded here. Extracted text is in the founder-committed private library docs/omega/project-sources/ (0e20204); original binaries are in the founder source archive. Rows for still-absent documents keep original_section null.',
    'founder_action': 'Supply the Unified Trading MCP Blueprint (SHA-256 8ae9dbfe...), the seven-source pattern reference collection and the Drive UX, SLO and Data/eToro documents.',
  },
  'status_vocabulary': ['OPEN', 'IN_PROGRESS', 'IMPLEMENTED_UNVERIFIED', 'TESTED_CONTROLLED', 'VERIFIED_LIVE', 'VERIFIED_REQUIRED', 'BLOCKED', 'FAILED'],
  'scoring_rule': 'A gate passes only when every mandatory subrequirement is verified at each required evidence tier and independently reviewed. An agent cannot approve its own closure. No row here is reviewed; therefore P=0 and X=0 by construction.',
  'rows': rows,
}
missing = [g for g in gates if not any(row['gate'] == g for row in rows)]
assert not missing, missing
json.dump(doc, open(OUT, 'w'), indent=1, ensure_ascii=False)
open(OUT, 'a').write('\n')
print(len(rows), 'rows', len(gates), 'gates')
