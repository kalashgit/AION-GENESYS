# MASTER ORACLE Ω⁶ checkpoint

C67 is the latest tested application checkpoint. It is on branch
`claude/oracle-genesis-terminal-resume-baoojd`, which fast-forwards from
the PR #103 integration head `5e2d20a` (documentation-only constitution
commits after the C53 engineering baseline `389998a`). The
[Claude Code handoff](HANDOFF.md) records the run and remaining release gates.
C53 and earlier entries below are preserved unchanged.
The implementation commit named
`feat(omega): restore one persistent synthetic Genesis Terminal` is the first
runnable commit. The exact SHA is in the draft consolidation PR and Git history.

From the repository root on Node 24.5 or newer:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:8787 from the same host. `GENESIS_PORT` changes the
loopback port. `GENESIS_DB` selects a dedicated synthetic SQLite file.
The default is `data/genesis-synthetic.sqlite`. The app rejects existing
unmarked databases before migration. Use a private SSH forward if the app is
running on a machine you control. Phone and TV verification used Chromium
viewports, so physical devices remain unverified.

`npm run build && npm start` separates build and launch. SIGTERM or Ctrl+C
closes the listener and the SQLite connection. `GET /api/health` reports
the synthetic runtime. Live providers and broker actions are disabled.

## Verification

- Clean `npm ci` and `npm ci --prefix terminal` succeeded.
- `npm run check` passed 19 Radar tests and ESLint.
- `npm --prefix terminal test` passed 160 inherited Node tests.
- `CHROMIUM_PATH=/usr/bin/chromium GENESIS_SCREENSHOTS=docs/omega npm run test:browser`
  passed two tests using the production build. See [phone](phone.png) and
  [TV](TV.png).
- `python scripts/check_skill_dependencies.py` and
  `python scripts/verify_codex_skills.py` verified 16 local skills.
- `python -m unittest discover -s tests` passed 11 tests.
- `python -m unittest discover -s genesis_knowledge/tests` passed 246 tests.
- Initial recovered build failed because the HTML entry was missing.
  After restoring it a repository-relative Rollup entry also failed.
  The final build uses an absolute source entry resolved from its config.
- GitHub billing and Actions administration endpoints returned 403 for
  the integration token. Do not dispatch additional hosted work if the
  included allowance cannot be checked. Local and GitHub receipts are separate.

## Source lineage and next work

The new branch fast-forwarded Sentinel #92 to recovered checkpoint
`f58fb0b1f8d83b2513a3165feec52dc05688c1d8`. #68 and #83 are already
ancestors. PR #101 retained its independent history. The integration
selectively restores `terminal/index.html` as `terminal/radar.html`
and `terminal/app.js` as `terminal/radar-app.js` from #101
`8bef8c092bbf9c5af9808666af166c95215e0d32`. It reuses the recovered
Canvas and styles. The inherited unapproved live chart and legacy
research routes remain source-only at the canonical entry point.

Read [consolidation.json](consolidation.json) for refs, issues and original
receipts. The required exact-title capability register and two new guides
were not located. The consulted Drive references were Architecture &
Integration Contracts, Market Data & Technical Stack, Reference
Architecture, and MARKETFLOW Candlesticks. The controlling Notion
documents were Genesis Terminal Math Proofing 2 and AION Genesis Control
Group. Those references inform boundaries and do not supply missing
provider rights.

C03 next: connect the trusted owned trade receipt seam to the actual
Sentinel core and persist its event lineage, revisions and notification
intents. Exercise same-host backup and restore. Preserve the simple
Radar detector as a comparison baseline. Then integrate fixture-backed
investigations, rights and broker identity validation before any live
activation. FEAT02 and historical negatives stay frozen.

Rollback: stop the runtime and open a separate detached worktree at a
prior runnable SHA. Use a separate database path or an intact offline
snapshot verified against that SHA. Never downgrade a migrated file or
overwrite the current database. The canonical branch advances only
through normal fast-forward pushes.

## C03 evidence checkpoint

The runtime now calls the inherited Sentinel detector with a versioned,
owned trade fixture. The same SQLite file holds the raw receipts,
rights decision, validated market observations, trade-ID gap and
transport integrity events, late bar corrections, episode revisions,
and one transactional local notification intent. The 2% Radar rule
remains a separate baseline. Sentinel keeps its detector version and
provisional status. Duplicate fixture startup preserves the same
receipt lineage and notification count.

`npm run check` passed 20 tests. The updated production UI passed both
browser sizes and displayed the persisted Sentinel revision. The
same-host recovery test copied a running WAL database, rejected an
existing destination, restored into a new path, and reopened it with
equivalent Sentinel evidence. The inherited vendor Python suite ran
393 tests with three optional skips.

```sh
node radar/recovery.js backup data/genesis-synthetic.sqlite data/backup.sqlite
node radar/recovery.js restore data/backup.sqlite data/restored.sqlite
GENESIS_DB=data/restored.sqlite npm start
```

A same-host snapshot does not establish independent disaster recovery.
This store is bounded for one local process and owned fixtures.
The I04 Python custody store is preserved for its separate research
authority, and does not start or open a database from the Terminal.

Opening the draft triggered inherited CI at `1983e1d`. The FEAT02
run [45309338369](https://github.com/kalashgit/AION-GENESYS/actions/runs/45309338369)
was cancelled and GitHub reports the 630-case step skipped. The
paired economics and reachability workflow runs were also cancelled.
Canonical PR and branch events skip these frozen experiment jobs
going forward. Their historical workflows and results are retained.

## C04 provider checkpoint and C05 source register

`npm run observe:coinbase` performed one founder-approved BTC-USD
observation. The receipt reported 299 closed rows, with retention and
display both false. No prices or timestamps from that request were
written to the worktree, SQLite, PR, or UI. No continuous live poller is
enabled. The provider policy makes every other purpose a separate
decision and currently denies all of them for live Coinbase data.
See [source-register.json](source-register.json) and issue #90.

The eToro adapter uses the documented `LiveRatesResponse` shape and a
separate synthetic instrument mapping. Its fixtures exercise provider
identity, price basis, crossed prices, source clocks and age. Verified
read-only credentials, account mapping and account fees remain
unavailable. The adapter does not fill those values from Coinbase.

C05 records authoritative endpoint evidence for the four priority
providers and every named candidate. Remaining candidates are
unverified and disabled. The specified exact source guide was not
located. The observed Coinbase request had no API key, one network
call and no retries. Multi-provider quotas, caching and backoff remain
gated on activating a reviewed continuous provider.

`npm run check` passed 22 tests and lint. The production build and two
browser widths passed again. GitHub returned thirteen successful and
three skipped inherited checks for C03 SHA
`163fcbac492df0c485850c542166ea60f82ad3df`. This is inherited CI
coverage, not a hosted run of the new integrated browser suite.

## C06 market context checkpoint

The Terminal exposes source-labeled 15s, 1m, 5m, 15m, 1h, 4h, 1d and
1w coverage from the Sentinel synthetic trade stream. A numeric move
requires two adjacent buckets closed by later observed trades. It
remains provisional until reconciliation. Missing volume stays unknown
and no sentiment score is inferred from prices.

The pinned native and talipp implementations remain inherited.
The 100-pattern MARKETFLOW reference corpus at
`genesis_knowledge/seeds/marketflow-patterns.json` stays descriptive.
The supplied exact-title 100+ guide was not located. A production
taxonomy, definitions, warmup validation and a pinned TA-Lib comparison
remain deferred. TA-Lib is separate from talipp and was not installed.

`npm run check` passed 23 tests and lint. Both production browser
viewports passed. Next connect the recovered Verity advisory boundary
and a bounded, source-linked OIB fixture investigation.

## C07 advisory checkpoint

The Terminal now runs the recovered Verity V2 contract against
Sentinel evidence, journals the advisory verdict and displays its
abstention. The separately validated synthetic broker bid/ask has
no account entitlement or fee profile and does not enter Verity as
a verified quote. Lattice and Cascade remain source-only, with
inherited unit coverage and no authorized venue or depth transport.
Firstlight FL-001 is a research specification and falsification plan
in `projects/oracle-firstlight/`, not a runtime. A separate Guardian
implementation was not established. No external telemetry is enabled.
The 23-test suite includes assertions on Verity's persisted abstention.

## C08 investigation checkpoint

Owned Fed RSS and SEC submissions-shaped inputs produce claims in the
same evidence store. The BTC market-to-news path considers only a
same-instrument release already known by detection. The news-to-market
path records a five-minute observation window and returns the actual
synthetic displacement when samples exist. Both paths share the release
case ID. The unmatched synthetic NVDA filing records insufficient
market coverage, with no invented return. The advisory review links
back to the stored investigation. All case paths abstain on causation.

The 24-test Radar suite and two production Chromium widths passed.
This is a bounded owned-fixture implementation of the issue #102
contract. Full OIB v2 source, retractions and multi-publisher
syndication, unknown alternatives, live market responses, and
independent validation of real catalysts remain open.

## C09 Genesis checkpoint

Canonical startup invokes the existing Python Genesis review worker
through its versioned and hash-validated request interface. The worker
receives only eligible owned OHLC candles from SQLite. It returns
`NO_TRADE` and an unverified evidence assessment using the inherited
EvidenceGate. Its validated receipt links to the OIB advisory review
and the exact candle receipts. On restart it reuses the stored review.
An invalid result or unavailable worker leaves the chart operational
and the review status unavailable. No claim text reaches the worker
and model inference, training, promotion and broker writes remain false.

For the full review path install Python 3.12 on PATH. No Python package
install is required for this worker. Existing worker tests and the
synthetic source identity test passed. `npm run check` passed 25 tests
and lint, `npm --prefix terminal test` passed 160 tests, and the Oracle
Python suite passed 11. The two production Chromium viewports rendered
Genesis evidence review and the OIB results.

Corrective memory, the fast/deep model routing and evaluator promotion
work remain inherited or research-only. The enabled path performs a
deterministic evidence review and creates no training or research runs.

## C10–C12 integrated acceptance checkpoint

Consolidated software readiness is verified for the owned synthetic
core. Separately, the Coinbase observation command has a bounded live
receipt. Continuous live readiness is blocked by operation-specific
rights and broker entitlement. Scientific predictive validity and
financial performance have not been measured in this campaign.

The UI's one verified watchlist instrument is synthetic BTC-USD.
The SEC-shaped NVDA fixture demonstrates an unmatched event with zero
eligible quotes. It does not establish an equity feed. Same-origin
phone and TV-width browser tests show price, episode, evidence,
investigation and advisory review. Physical devices and remote pairing
are pending. There is no public listening address.

The current economic research target from #98 is +5% realized net
return on allocated capital of an individual qualifying closed trade,
after applicable costs. The historical +5% portfolio return over a
72-hour experiment remains separate. This campaign contributes observed
synthetic displacement and advisory abstention only. It generates no
prospective trade instruction, simulated return or realized return.
FEAT02 code, frozen trial configurations and prior negative results
have been retained.

The local production restart test launches the actual server, verifies
its Genesis health, acknowledges an event in Chromium, shuts down via
SIGTERM, launches a new process and confirms the receipt and exact
Sentinel, OIB and Genesis results. It verifies that the order route
returns 404. The new browser suite passed all three checks.

The inherited I04 suite ran 29 tests with one separate-UID test skipped
because sudo was unavailable. The 16-skill checks passed. Inherited
GitHub checks execute through the PR's existing workflows. Look up the
head-specific receipts on PR #103. No additional hosted verification
was dispatched because remaining included minutes could not be read.
The canonical production browser suite's receipt is local.

## Dependencies and continuation

Runtime uses Node 24.5+, Python 3.12, the bundled Genesis worker,
`node:sqlite`, `fast-xml-parser` and `entities`. Vite builds a single
canonical page. Playwright and ESLint remain development dependencies.
The root npm lockfile resolves the product build. The inherited
`terminal/package-lock.json` supports separate regressions and historical
tools. Research dependency lockfiles and vendored hashes stay pinned.

The single draft PR is [#103](https://github.com/kalashgit/AION-GENESYS/pull/103).
Continue on `integration/genesis-terminal-omega5`; do not recreate it.
The last independently committed runnable implementation before this
acceptance change was `daf0f3d516342248b5a3be1b707596d1259ecd55`.

1. Confirm Coinbase retention duration, private display and derived
   features under the applicable founder agreement. Then add continuous
   rights-safe collection, revocation, expiry and retention enforcement.
2. Verify eToro read-only account entitlements and instrument mapping
   privately. Collect a separate admissible fee and quote receipt.
3. Recover the exact C05 and C06 source documents and actual OIB v2
   artifacts. Extend source-policy review, gap coverage, retraction and
   independent publisher handling before adding live providers.
4. Add multi-asset chart and source verification only for entitled
   instruments. Verify physical iPhone and TV privately.
5. Keep advanced evidence-backed evaluation and corrective research
   within the existing laboratory protocols and the FEAT02 freeze.

After founder-approved integration, branch future changes from main
and apply required checks and founder review. Administrative branch
protection has not been changed. Use a manual founder gate until the
repository can verify the protection capabilities at zero additional cost.

## C13 live official release metadata

The production entry point supports `GENESIS_MODE=LIVE_INTELLIGENCE`. It uses
the same application and schema with `data/genesis-live.sqlite` per default.
The live database marker rejects owned fixture databases. Each run uses one
authoritative SQLite database. Run `npm run build` and then
`GENESIS_MODE=LIVE_INTELLIGENCE npm start`. In an environment that requires
its HTTPS proxy, start with `node --use-env-proxy scripts/unified-radar.js`.

Board press-release titles, URLs and publication/receipt times reach the
Terminal with attribution. The initial live run returned 20 entries. The
two Chromium viewports displayed the real source links and an unavailable
market chart. A source lease fences expired workers, and publication metadata
corrections append to the same stable event ID. The timeline uses the receipt
and processing cutoff. Metadata verification attests to official publication.
No market response or causal attribution was established.

`npm run check` passed 27 tests and lint. The inherited suite passed 160
tests. The production build and all three Chromium regression tests passed.
The C13 implementation is the commit named
`feat(omega): ingest and display live Federal Reserve release evidence`.
The earlier fixture release remains runnable at `1167c1f` with its own store.
See [requirements](MVP-REQUIREMENTS.md) for the recovered sources and gates.

## C14 eToro read-only runtime

The Terminal can poll eToro on the server when `GENESIS_MODE=LIVE_INTELLIGENCE`
and `GENESIS_ETORO_CREDENTIAL_FILE` point to a provisioned read-only credential
file owned by the service user and readable only by that user. Use a JSON
object with either `accessToken` or the two fields `userKey` and `apiKey`.
Provision credentials through the server's private secret channel. The
runtime validates the scopes returned by `/api/v1/me` and accepts only
read scopes. The existing eToro connector's authentication is scoped to
that connector.

Connector checks returned HTTP 200 for profile, balance, portfolio,
positions, instrument metadata, batched quotes, and both candle endpoints.
The requested symbols resolved to BTC, ETH, SOL, NVDA, AAPL, TSLA, SPY,
and the broker's SPX500 product. The direct portfolio had zero open
positions. The dedicated portfolio summary tool returned 200. The raw
aggregate-portfolio request returned 415, so the application's aggregate
route remains unverified with a real server credential.

The Terminal was tested with an owned broker upstream at both Chromium
viewport sizes. Quotes, account fields, provider health, bid candle chart
and timeframe selection reached genuine application routes. The full
regression run passed 29 Radar tests and lint, the production build and
three Chromium tests. The runtime keeps broker data in memory at this
checkpoint. Persistent receipts and live Sentinel/OIB consumers require
the applicable eToro data-use permission and a live runtime test.

## C15 live Coinbase and OIB investigation paths

Run `GENESIS_MODE=LIVE_INTELLIGENCE GENESIS_COINBASE_LIVE=1 npm start` after
building. In the proxy-enabled environment use
`node --use-env-proxy scripts/unified-radar.js` with the same environment.
The opt-in is for the founder's private deterministic research. Issue #90
asserts rights for this scanner, including its custody workstream. Coinbase's
market-data terms permit internal personal/research use and restrict external
display, redistribution and AI. The Terminal uses loopback, a private SQLite
journal, and explicit purpose gates. Its existing Genesis AI path receives
owned fixtures only.

From 03:13:53 to 03:17:53 UTC, the accepted live journal contained 12,067
BTC-USD trades, 1,228 ETH-USD trades and 613 SOL-USD trades. BTC, ETH and SOL
source heartbeats and the Federal Reserve feed were visible in the same app.
SQLite quick check was clean and the live chart and releases rendered on both
Chromium viewport sizes after a real process restart. There were zero Genesis
research evaluations in the live store. Figures describe the private smoke
window, with no prediction or trade evaluation.

Market-to-news and news-to-market now use the live evidence journal and share
the case identity for a matching development. Both pathways passed a controlled
receipt test, including timestamp cutoff, deduplication, and abstention. A
naturally occurring qualifying case was not captured during the smoke window.
Bars are provisional; filtered transport sequence jumps and observed trade-ID
coverage are recorded separately. The source's 72-hour stability, full failure
injections, complete reconciliation, detector comparison, and notification
delivery gates remain open. The original PR #89 detector and FEAT02 remain
unchanged. The 33 Radar tests, lint, build and three browser regressions passed.

## C16 technical analysis and technology verification

With a dedicated Python 3.12 environment installed using
`pip install --only-binary=:all: -r requirements/terminal-analysis.txt`,
set `GENESIS_ANALYSIS_PYTHON` to its interpreter in the C15 live runtime.
Expand **Indicators and candlestick patterns** in the asset chart. The
bounded, network-free worker calls TA-Lib and the inherited talipp class
on contiguous closed candles for the selected timeframe. The chart
shows pattern markers and talipp moving averages. A broker bid chart
keeps its separate price basis.

A live BTC-USD 15-second sample used 33 contiguous candles, registered 61
TA-Lib recognizers and six custom rules, returned 64 pattern matches,
and computed talipp SMA5. The API and chart were verified on the phone
and TV Chromium widths. The focused Python regression verified warm-up,
gap handling, SMA parity and absent-volume behavior. The 33 Radar tests,
lint, build and three browser regressions passed.

Backtrader's pinned server and runtime installed into the existing
gitignored research root. The local Codex CLI lists the registered
stdio server, and an MCP client initialized that transport and invoked
only doctor and catalog tools. Doctor passed and the catalog returned
1,155 entries. No experiment ran. An active host needs to reload its
tool list to pick up a new registration. The research server stays
outside Terminal runtime authority.

The 20-entry [technology register](TECHNOLOGY-REGISTER.md) records
the current roles and outstanding verification.

## C17 intelligence controls and storage recovery

The live Terminal now supports official release keyword and asset filters,
a five-item digest, immutable review actions and per-event mute/unmute.
Search and the event timeline can reconstruct visibility as of a receipt
cutoff. Digest, mute and unmute passed in Chromium against the live Board
feed.

The SEC EDGAR adapter projects submission metadata and amendment indicators
for AAPL, NVDA and TSLA through the same registry and UI. Set a fair-access
project contact in `GENESIS_SEC_CONTACT` to activate it. The official NVDA
submissions endpoint returned HTTP 200 to a HEAD probe. The active filing
pipeline was verified with owned receipts. Live SEC ingestion remains open
until the contact is set.

The Coinbase worker pauses at the local evidence capacity limit or when the
filesystem has less than 128 MiB available. `GENESIS_EVIDENCE_MAX_MIB`
sets the local observation limit (default 2048 MiB). The application reports
storage pressure and continues exposing previously committed evidence.
An injected SQLite full error rolled back the whole receipt batch while an
independent WAL reader retained the prior view. A retry committed after
raising the test limit. The evidence supports the single-host store
decision. It leaves independent disaster recovery, multi-host writer
requirements and a PostgreSQL production acceptance comparison open.

The C16 hosted I01 run failed because its exact 11-case Oracle suite counted
the new optional analysis test as a twelfth case. The test now lives under
`tests/terminal_analysis`, preserving both suites. The original Oracle
check passed locally with all 11 tests and zero skips. The 35 Radar tests,
lint, build and three Chromium regression tests also passed.

## C18 eToro instrument discovery and account detail

Search uses the current eToro v2 read endpoint. The position table can
display provider-reported exposure, liquidation value, P&L, fees and net
overnight fees/dividends. Missing fields remain unavailable. The two v2
routes returned HTTP 200 through the authorized connector. The detailed
direct account response had zero open positions. The Terminal API and
phone-width UI passed with owned responses including a nonempty position
example and instrument search. The 35 Radar tests, lint, build and three
browser regressions passed. The separate application credential binding,
session/calendar coverage and streaming verification remain open.

## C19 durable technical context

The opted-in analytics worker now processes each enabled asset across 15s,
1m, 5m, 15m and 1h. Each immutable technical observation references the
closed bar revisions used in the calculation. Sentinel and OIB use eligible
technical context only when it was available at the episode's first
detection. The Terminal displays that evidence by timeframe. The worker
computes structure, SMA/EMA, momentum, volatility change and available
patterns, leaving warm-up fields empty. These are provisional observations.

Live BTC-USD context reached the existing Terminal at 15s, 1m and 5m,
including both Chromium viewport sizes. The lineage and point-in-time
episode-to-OIB projection passed a regression using owned inputs. The full
local suite passed 36 Radar tests, lint, build and three Chromium tests.
The current detector, pattern taxonomy and live evaluation gates still
have open requirements in the MVP matrix.

## C20 local notification delivery

The live Terminal can send browser-session alerts after the founder selects
**Enable browser alerts** and grants permission. Existing transactional
outbox markers remain the source of eligible episodes and fresh official
releases. Delivery has a bounded lease, a stable browser tag per alert
revision, an expiry retry and a durable dispatch receipt. Dispatch and
inbox acknowledgement remain independent. Muted and expired releases
stay out of browser delivery, while the in-app evidence remains accessible.

A live-mode application populated with one owned release invoked Chromium's
Notification API and recorded the dispatch receipt through the production
routes. The controlled test verified expired-worker fencing, the same
delivery identity on retry and duplicate suppression. The 37 Radar tests,
lint, build and three browser regressions passed. The dispatch receipt
records successful browser API submission. Device-level delivery and
email/mobile push remain unverified.

## C21 durable trade-ID reconciliation

Coinbase trade-ID gap ranges are derived from the authoritative receipt
journal and remain available after restart. Each subsequent trade
acceptance atomically updates the range projection and records gap opens
and repairs in immutable evidence. A bounded recent-gap REST request
uses the provider's older-trades cursor, with a shared cooldown for
provider throttling. The source panel shows three distinct diagnostics
for each instrument: filtered WebSocket transport sequence, observed
trade-ID coverage and REST repair attempts.

Two real Coinbase REST pages verified older trade-ID cursor behavior.
The previous live database migrated, initially showed WebSocket
reconnect state, recovered heartbeats and returned active REST status for
all three crypto instruments. Both Chromium viewports displayed the
three independent diagnostics. The 38 Radar tests, lint, build and three
browser regressions passed. Persistent open ranges indicate coverage
gaps. Production confirmation remains gated on broader verification.

## C22 episode and investigation corrections

A late receipt that affects an episode's premise now appends a revision
under the original episode ID and first-detection time. When the revised
bars fail the original rule, the live projection closes the provisional
episode. The same transaction retains the corrected bar lineage, updates
the original OIB investigation case and queues a correction notice. The
controlled regression verified a duplicate late receipt creates no second
revision or correction notification. The 39 Radar tests, lint, build and
three Chromium regression tests passed.

The extended authorized smoke journal contained 59,811 accepted BTC-USD,
8,089 ETH-USD and 5,201 SOL-USD trades over approximately 55 minutes,
including deliberate application restarts. The live store's SQLite quick
check returned OK. It used approximately 168 MiB at that checkpoint and
recorded zero live qualifying episodes and zero Genesis research calls.
Price observations and REST repairs do not establish detector recall or
live causal evaluation. The source-defined 72-hour soak, a qualifying
real case in each investigation direction, independent labels and
matched-alert-burden comparison remain open. Local free storage and
evidence retention must support the full soak on its chosen host.

## C24 economic calendar and Coinbase historical candles

The Terminal retrieves and records the official U.S. Bureau of Labor
Statistics release calendar. Scheduled timestamps and calendar receipt
time are distinct. The live run showed 14 upcoming entries and linked to
the source at both Chromium viewport sizes. Tests cover Eastern daylight
time conversion and cutoff behavior. An upcoming date does not enter the
release or market-event investigation queue.

The canonical chart now switches between the live trade-derived series and
official historical REST candles. The historical window uses supported
Coinbase granularities, excludes still-open candles and records known time,
source basis and immutable revision lineage in the same authoritative store.
The real BTC-USD 1h request returned 150 closed candles. Both Chromium widths
switched between actual REST and live-trade series. Tests verify historical
candles do not backdate Sentinel episodes. The 41 Radar tests, lint, build
and three Chromium regressions passed.

## C25 SEC regulatory and crypto release metadata

The live OIB registry now ingests the public SEC press-release RSS after
validating SEC publication links. The Terminal attributes the agency and
includes eligible crypto publications in its filter. One live poll
yielded 25 official SEC entries, including two tagged crypto. The links
and filter passed in both Chromium viewport sizes. An owned regression
proved acceptance-to-receipt cutoff and an asset-targeted observation
request for an Ethereum announcement. Verification covers publication
metadata. Cross-source claim corroboration and naturally occurring
market-response cases remain open.

The 42 Radar tests, lint, production build and three browser regressions
passed. The separate EDGAR issuer-submissions worker still uses the
deployment's `GENESIS_SEC_CONTACT`.

## C27 guide formulas and technology compatibility

The chart now executes the candlestick guide’s explicit geometry and volume
rules as distinct registry entries. An authorized live BTC-USD 15s analysis
used a 72-entry registry and returned guide matches with ATR-normalized
geometry and preceding trend. The phone Chromium viewport displayed those
contexts. Session-gap-dependent recognizers are ineligible for continuous
crypto. The two dedicated Python tests, 42 Radar tests, lint, build and
three Chromium regressions passed.

The [technology register](TECHNOLOGY-REGISTER.md) records the isolated Polars
1.44.2 and Lightweight Charts 5.1.0 compatibility results and exact-source
licence readings for the listed reference projects. Measurements supported
keeping a single, existing renderer and the SQLite-backed product queries.
The original FEAT02 research remains frozen.

## C29 structural market episodes and company fundamentals

Sentinel can open a provisional volume-supported range breakout or
breakdown after 20 contiguous prior observed one-minute bars. The signal
requires volume at least 1.5 times the prior mean and a close at least
0.25 times the prior mean true range outside the prior range. A continuing
move retains a single episode and identity. Corrections to the historical
reference window recompute the original decision with both lineage and
local notification preserved. The original displacement rule remains
available. The private live process enabled both rules and showed healthy
market sources. This checkpoint did not observe a qualifying live episode.

The contact-gated SEC Company Facts adapter attaches current ratio and
annual net margin for AAPL, NVDA and TSLA using values from the same filing,
currency and period. The Terminal shows source links and receipt time.
Owned XBRL facts passed through the production dossier UI. The workspace’s
NVDA Company Facts probe returned HTTP 403. Live activation and operational
verification still require a working SEC fair-access deployment identity.
The selected formula meanings match the reviewed FinanceToolkit reference.

The 44 Radar tests, lint, build and three Chromium regressions passed.

## C30 watchlist and release alerts

The Terminal now records follow and unfollow as immutable local
preferences. The same watchlist filters official evidence in the OIB
watchlist view and eligible in-app browser notification dispatch.
The live Board feed passed follow, reload, watchlist filtering and
unfollow in Chromium. Owned receipts verify named asset matching, early
as-of exclusion and notification filtering. The 45 Radar tests, lint,
build and three browser regressions passed.

## C31 eToro quote evidence path

A server-side read-only eToro credential still enables the existing
quote, chart and account views. The broker quote evidence path also
accepts provider-timestamped bid/ask samples when the actual scope
permits private retention and derivation and the host sets
`GENESIS_ETORO_QUOTE_CUSTODY=ALLOW`. The store retains source identity
and price basis. Account balances and credentials stay outside evidence
custody. Missing or stale quotes do not become observed responses.

Owned receipts exercised both broker investigation directions. A quoted
NVDA move opened a provisional Sentinel episode and OIB case. The same
case measured a subsequent sampled broker bid response. Browser verification
displayed the broker basis in the episode ledger and OIB. The market API
keeps Coinbase trade observations and eToro bid-based measurements distinct.
The 46 Radar tests, lint, build and three browser regressions passed.

Live acceptance remains pending a read-only credential file on the
Genesis host and verification of any additional provider use rights
for custody. The connected eToro tool’s real read responses verify the
connector's entitlement. The host does not inherit its credential.

## C32 observed live Sentinel-to-OIB cases

The authorized live database recorded two naturally occurring provisional
range-break cases, one for ETH-USD and one for BTC-USD, and hosted both in
the Terminal. OIB found no contemporaneous official item for either case
and abstained. A late ETH receipt also appended a structural correction to
the same Sentinel episode and OIB case. Both Chromium viewport sizes
displayed the real cases and correction.

Measured bar-close-to-first-detection delay was 9.561 seconds for ETH and
2.270 seconds for BTC. At inspection the database held 99,697 accepted live
Coinbase trades, and SQLite quick check was OK. There were zero Genesis
research invocations in that live database. These two samples leave
matched-alert-burden recall and false-attention evaluation open.

Live verification identified an OIB correction valid-time mismatch. New
case corrections retain the original case observation time and price
basis. Earlier smoke records remain immutable. The updated local suite
passed 46 Radar tests, 160 inherited Terminal tests, two technical-analysis
Python tests, lint, build and three Chromium regression tests.

The live news-to-market acceptance run, the 72-hour soak, full claim
verification, and additional eligible capabilities remain open. The
separate eToro credential remains pending.

## C33 national releases, evidence revisions and bounded real replay

The existing OIB worker now reads the official BEA national release RSS at
its 17-minute cache interval. The first deployment reported HTTP 406. A
`text/xml` request returned HTTP 200 in 254 ms and parsed ten eligible
release records. The corrected runtime header is deployed. Its next
scheduled poll will verify Terminal projection. The adapter stores agency
metadata and maps eligible GDP, income and trade releases to the monitored
crypto assets for post-receipt observation. Older releases do not create
backdated market response cases.

A contemporaneously published official release that arrives late now adds
evidence to the existing Coinbase case while preserving its prior as-of
history. The same claim may start a forward observation under its official
event ID. Both case paths retain explicit abstention. A controlled test
verified a late release, repeat receipt and source metadata correction.

The read-only replay command exercises the production detector twice in
memory and compares the resulting core records with the retained live
prefix. It emits only counts, cutoff times and digests.

```sh
node scripts/verify_sentinel_live_replay.mjs "$GENESIS_DB" ETH-USD 25000
```

The three runs covered 47,678 authorized Coinbase trade receipts and
30,632 bar revisions. All runs matched both repeated execution and the
recorded projections. The ETH run matched three episode revisions and
two notification intents. Episode technical-context attachment and its
lineage are outside this replay comparison. The 72-hour acceptance and
matched-alert-burden baseline evaluation remain open.

The same Terminal WAL path passed reader isolation, bounded writer
contention and process kills before and after commit on owned data. Evidence
and alert outbox survived together after commit. Separate receipt coverage
verified sub-millisecond timestamp conflicts on a duplicate trade ID.
This verifies the tested single-host invariants. Multi-host failover and
the full production storage envelope remain open. At 260.6 MiB after
roughly 95 minutes, the 72-hour linear projection is about 11.6 GiB at the
observed mix. The default 2 GiB cap and about 6 GiB of workspace free space
cannot sustain that projection.

`npm run check` passed 50 Radar cases and lint. The 160 inherited Terminal
tests, production build and three Chromium checks passed. The live runtime
reopened the original evidence file after process interruptions. These
interruptions disqualify the work session as an uninterrupted soak.

## C34 evidence chain and episode inspection

Each newly accepted Coinbase batch commits its ordered receipt hashes,
predecessor digest and raw-receipt lineage in the same transaction as the
bars, episodes and alert intents. The replay command verifies available
chain links and their source clocks. A controlled test detected altered
payloads even after deliberately removing an in-memory immutability
trigger. The first live check verified 3,413 trade receipts across 159
BTC, ETH and SOL batches. Older receipts precede the live chain.

The live ledger's Evidence button opens the selected episode's revision
history, first-detection time, recorded technical context and source-linked
OIB investigation. The private API gates lookup on the enabled source and
evidence rights profile. Chromium verified the recorded ETH range break,
its correction and the OIB abstention at phone and TV widths. Owned
receipts also verified a linked official source.

On its next scheduled poll the live OIB worker ingested ten BEA national
release records. The release search, source attribution and canonical link
worked in both Chromium layouts. These historical publications retained
their live receipt times and opened zero news-to-market windows.

Terminal snapshot reads now share a consistent WAL view without claiming
the write lock. The controlled process-crash test verified a Terminal
snapshot succeeded while a separate writer held its transaction.
`npm run check` passed 51 Radar cases and lint. The production build and
three Chromium checks passed.

## C35 eToro quote stream and REST fallback

The canonical broker runtime uses eToro's documented market WebSocket when
the server credential file contains a permitted read-only key pair.
The existing account and history reads stay on REST. The fixed stream
endpoint authenticates server-side, subscribes only to verified
`instrument:<id>` topics, and validates acknowledgements, quote
timestamps, bid and ask, instrument identity and duplicate rate IDs.
It exposes stream freshness and backs off on disconnect or provider
rejection. The REST quote worker remains available for fallback and for
bearer-only credentials. Both transports feed the same display contract.

Where authorized custody is enabled, the worker samples each instrument
at most once every 15 seconds and prefers a fresh streaming quote. The
sample retains its transport and provider rate identity and feeds the
existing Sentinel and OIB pathways. Auth failures close the active market
stream. Credentials, account balances and unselected broker messages stay
outside the evidence journal.

The official eToro WebSocket opened from the workspace without an
authentication or subscription request. The documented message flow,
deduplication, rejection of foreign or future observations, snapshot and
REST fallback passed with an owned upstream. The owned quote reached the
canonical Terminal in both Chromium layouts. Local checks passed 52
Radar tests, lint, build and three production browser regressions. The
founder's authenticated Terminal check still requires its private
credential file. For live streaming use the eToro read-only key pair
documented by the provider. Public market schedules remain unavailable
in the reviewed API catalog.

## C36 technical guide variants

The existing analyzer exposes 82 registry entries. It adds five explicit
guide variants derived from pinned TA-Lib functions and five geometry
rules. Reflected rules restore the original price direction. Both Mat
Hold directions require a session-verified contract. Exact high/low
tweezers avoid an unverified venue-equivalence tolerance. The three-bar
Fakey and prior-20-bar sweep use closed extremes and preserve their
observation semantics. Analysis evidence has a new producer version.
The actual Coinbase BTC 15-minute API returned the 82-entry registry.
Owned analysis tests verified selected novel rules. All three Python
analysis tests, 52 Radar tests, lint, build and three Chromium
regressions passed.

## C37 durable developing bars and compact closed evidence

Developing candles now keep a restart-safe projection in the same SQLite
transaction and store as the accepted raw trade batch. The Terminal chart
and detector consume closed candle revisions. Every closure and late
correction still appends immutable bar evidence. The compact records link
their input batch, prior revision and opening and closing observations.
Receipt-window boundaries and an ordered digest let the verifier recover
the exact newer receipts without repeating their IDs across eight frames.
The first write records a policy boundary for causal replay. Existing
developing evidence is inherited when an occupied bucket crosses the
migration. Previously committed journal entries are unchanged.

On 42,320 authorized retained trades in 3,433 batches, the same in-memory
SQLite workload used 55,918,592 bytes versus 127,787,008 bytes for the
prior storage policy, a 56.2% reduction. It persisted 1,043 closed
revisions versus 28,489 total prior bar writes. Closed OHLCV and quality,
three episode revisions and two alert intents matched. Intake elapsed
8.0 seconds versus 18.7 seconds in this single sample. These figures
exclude independent intelligence, live WAL growth and traffic variability.
The prior 11.6 GiB projection and current filesystem do not establish a
72-hour capacity result.

The private live database was backed up with SQLite and the backup passed
quick check and foreign-key validation. The migrated live store resumed,
served the SOL chart and created all 24 developing projections. A live
SOL replay spanning the transition matched 15,951 receipts, 25,782 bar
revisions, four episode revisions and two alert intents, including six
verified compact windows. The replay had initially started the receipt
chain before its historical activation. It now honors both cutover
boundaries. The 53 Radar tests, lint, build and three Chromium regressions
passed. Exact-head C36 ran 13 hosted checks with three frozen skips.

## C38 Coinbase transport reconciliation

Duplicate trade IDs now compare exact decimal amounts and full source
timestamp precision. When REST and WebSocket differ only below the
millisecond, Sentinel preserves that result separately from an amount or
larger timestamp conflict. Canonical accepted observations stay immutable.
The checked REST overlap records the compared IDs, exact matches, timestamp
differences and conflicts. Those checks describe the sampled overlap.
They do not promote a bar or episode to confirmed.

The WebSocket now distinguishes the opening handshake and partial
instrument loss. Fresh heartbeats must advance source time and keep
sequence and trade-ID high-water marks monotonic. A stale product can
trigger a reconnect while the other products' last heartbeat status
remains visible. Owned checks rejected a future heartbeat and verified
same-sequence heartbeat renewal in a quiet market.

Before the change, one live REST sample overlapped 93 canonical BTC
WebSocket receipts with no amount or millisecond differences. Twenty-four
differed below the millisecond. After the change, separate sample pages
covered 100 receipts for each live Coinbase instrument. BTC, ETH and SOL
had 53, 46 and 49 exact matches respectively. The remaining pairs had
sub-millisecond timestamp differences, with zero harder conflicts in
those pages. Both Chromium widths showed the three source rows.
The 54 Radar tests, lint, build and three Chromium regressions passed.
Exact-head C37 ran 13 hosted checks with three frozen skips.

## C39 PostgreSQL comparison on owned storage fixtures

The disposable, Unix-socket-only comparison used the signed Debian
PostgreSQL 17.12 package at `17.12-0+deb13u1`. No market or account
data entered the fixture server. With fsync, synchronous commit and
full-page writes enabled, an overlapping reader saw only committed
records. A second worker acquired a different queue row while the
first row was locked. Immediate server shutdown rolled back an
interrupted write and preserved a committed receipt and its outbox
together. Eight concurrent retries produced exactly one new receipt
and one outbox row. Two observed server restarts took 210 and 213 ms in
this small owned workload.

`scripts/verify_terminal_postgres.py` initializes and destroys its own
local cluster and can reproduce these invariants on installed binaries.
The canonical private Terminal continues to use the existing SQLite WAL
store. Its tests cover the corresponding single-writer crash, concurrent
reader and retry invariants, and C37 measured compact storage over
retained trades. Production scale, backup from another host, failover and
the 72-hour retention evidence remain open.

## C40 typed economic release evidence

OIB now extracts Real GDP, personal income, nominal consumption and the
goods and services balance from the national BEA release RSS fields.
Each value has a metric-period identity, explicit measurement unit and
current or prior-period role. GDP claims identify the estimate vintage.
The same official event ID preserves publication and receipt times across
metadata, fact enrichment and corrections. A missing value does not
retract an earlier official report. Historical metadata enrichment opens
no market-response window and generates no new alert.

The actual BEA response contained ten eligible releases and 27 valid
values. The release pages agreed with the checked primary figures and
units. The new Timeline UI exposes these facts with source attribution.
Owned regressions verified as-of visibility, historical enrichment,
preserved values during an incomplete update and an explicit correction
alert. The 55 Radar tests, lint, build and three Chromium regressions
passed. The restarted private Terminal keeps the 17-minute BEA poll
interval. The first scheduled ingestion on this version is still pending.

## C41 causal market-response dossiers

The release Evidence history now shows its own linked OIB investigations
and recorded market responses, with source, time window, sample count
and explicit causal abstention. The case route reads the same existing
timeline and basis permissions. It exposes only evidence known by its
as-of cutoff. The original timeline endpoint remains compatible.

Response settlement uses trades available to processing by the end of
the response window. Coinbase endpoints are ordered by full source
timestamp precision when several trades share a millisecond. Broker
responses require edge coverage and a maximum gap between retained
samples. The chosen broker gap limit is 90 seconds for the five-minute
post-receipt window. The first and last sample times are preserved.

Owned receipts verified the actual HTTP case route and rejected a
backdated, late-processed trade. A production-build Chromium run in
both viewport sizes displayed the owned, provisional response in its
source release. The 56 Radar tests, lint, build and three browser
regressions passed. A qualifying new release with a measured real market
response still awaits live observation.

## C42 active observation window and frozen detector diagnostic

The prospective capture on the existing private Terminal opened
`2026-11-24T10:47:38.000Z` with a target cutoff of
`2026-11-27T10:47:38.000Z`. The process was running C41
`8a3f7dddf60caf6c3d1ab714c523600c80fa9808`. This workspace uses a
4,608 MiB evidence cap against the currently available disk. The
72-hour run still needs a verified continuous host and sufficient
capacity. A later host outage remains visible in the report.

The read-only verifier reports source poll and healthy-poll gaps,
market receipts and time bounds, fresh official intake and measured
responses, research invocation count and current storage capacity.
After 105.2 seconds it found 1,437 retained trades across BTC, ETH and
SOL, seven healthy polls per asset, no error polls and a largest
healthy-poll gap of 15.3 seconds. No research evaluations ran.

```sh
node scripts/verify_sentinel_soak.mjs "$GENESIS_DB" 2026-11-24T10:47:38.000Z
```

The frozen PR #89 implementation matched Git blob
`fa7b2834695d0614e316842e5ccbd4af9004d6cb`. Its original tests passed.
The diagnostic feeds causally visible, contiguous closed-bar prefixes
from private Coinbase evidence to that exact observer and counts
Sentinel's recorded first detections over the same period. In the
162-minute comparison window it screened 150, 160 and 160 cutoffs for
BTC, ETH and SOL. Baseline observations were zero in all three assets.
Sentinel recorded four, three and two first detections with median
bar-close delay of 1,395.5, 1,534 and 1,885.5 ms respectively.
Independent event labels and a matched alert burden are still required
to assess recall, attention or comparative detection delay.

## C43 shared eToro technical analysis

The existing, bounded TA-Lib and talipp worker now analyzes authorized
closed eToro bid candles through the canonical Terminal chart. The app
uses the existing permitted deterministic quote-custody setting before
opening the broker analysis route. It preserves broker instrument
identity and price basis. The analysis uses a session-unverified
contract and excludes volume-dependent outputs while the meaning of the
broker's reported volume is unverified. The cache fingerprints each
retained response window and reloads bounded REST history periodically.

Owned candles exercised the actual adapter API, shared Python worker,
82-entry registry, native indicators and the phone and TV Chromium UI.
The route regression verified scope gating and that a broker-only
configuration does not expose Coinbase analysis. The 57 Radar tests,
three applicable Python tests, lint, build and three browser regressions
passed. The authorized live eToro host credential remains pending.

The 12:54 Athens scheduled BEA poll also produced a live source-linked
revision for 2026 Q3 advance GDP. The API and both Chromium layouts showed
3.4% annualized, and that historical publication opened no market-response
window. A newly published release remains the prospective acceptance gate.

## C44 additional eToro instruments

The founder can add or remove 12 additional eToro instruments beyond the
eight default entries. The picker uses eToro search, validates the exact
broker ID and symbol through its instrument endpoint and saves the local
preference in the canonical SQLite evidence ledger. On startup and each
metadata refresh the runtime verifies identities before subscribing.
REST and WebSocket rates feed the same broker snapshot. Historical bid
candles, technical analysis and enabled deterministic custody use the
same verified ID. Additional broker products keep an explicit
`ETORO-<id>` analytical identity, including instruments with dots in
their symbols. The action sends only reads to the broker.

The authorized connector returned HTTP 200 for the Gold search and for
batch metadata and rates for GOLD, GLD and WGLD.L. Its instrument types
catalog confirmed the provider’s category IDs. Owned provider and actual
Terminal HTTP tests verified exact matching, wrong-identity rejection,
repeat submissions, persistence across restart, quotes, candles and
unfollow. The owned WebSocket test verified an additional GLD topic and
the REST fallback. Both Chromium layouts passed the WGLD.L search to bid
chart flow. The actual Genesis host credential is still pending.

## C45 BLS major indicators in OIB

The official BLS digest enters the existing intake worker and event registry.
All nine values retain the reported period, unit, series, preliminary flag
and official release link. OIB preserves digest publication and first
receipt, assigns immutable revisions and rejects out-of-order or partial
snapshots. The aggregate digest is context only. It raises zero release
alerts and does not open market-response windows for earlier releases.

The real public RSS returned HTTP 200. A private canonical-runtime smoke
at 13:08 Athens acquired all nine numbers and showed their source-linked
evidence in both Chromium layouts. The 59 Radar tests, ESLint, production
build and three standard Chromium regressions passed. The separate ongoing
market observation ran without a restart during this verification.

## C46 retained historical chart analysis

The canonical Coinbase historical chart now analyzes the exact retained
closed-candle window it displays. The route validates the instrument,
native timeframe, basis and content hash against the evidence store and
does no extra provider fetch. The 250-candle request enables native daily
EMA200 when coverage is contiguous. Historical OHLCV stays explicitly
labeled and does not seed live Sentinel episodes or trades.

The private smoke read 250 real contiguous Coinbase BTC-USD daily
candles, calculated EMA200 and volume-sensitive indicators through the
pinned worker, and displayed them in both Chromium layouts. It produced
zero episodes. Tests also verified wrong-instrument hash rejection and
no repeated fetch. The 59 Radar tests, ESLint, three standard Chromium
regressions and three pinned Python tests passed.

## C47 contextual candle rules and chart pattern filtering

The registry includes 85 entries. Heikin-Ashi continuation marks the
third same-direction transformed candle without an opposing wick.
Volume climax requires pin-shaped rejection and at least twice the mean
genuine volume of the prior 20 candles. Bullish daily EMA confluence
requires a qualifying bullish formation intersecting a rising daily
EMA50 or EMA200. The one-time Heikin-Ashi and volume rules use bounded
contiguous candles. The durable technical worker records new outputs
under producer version 4.

The chart can filter any observed pattern, including matches older than
the short unfiltered list, and highlights its candles. Five real Coinbase
windows of 250 candles each yielded ten Heikin-Ashi transitions and one
BTC daily EMA match. Both selected pattern views passed in phone and
TV Chromium. The volume rule passed the owned threshold and missing-data
regressions and had no qualifying match in those sampled real windows.
These are rule observations without performance calibration.

Local verification passed 59 Radar and 160 inherited Terminal tests,
three standard Chromium regressions, six pinned analysis tests, 11
other Python tests, 246 Genesis knowledge tests and 16 skill integrity
checks. GitHub reported a billing or spending-limit startup block for
the earlier C44 through C46 hosted jobs. The last fully green hosted
head was C43. Account spending settings were untouched.

## C48 read-only eToro account eligibility

The account view shows broker-reported eligibility flags and their
source health. The client calls the documented read-only eligibility
endpoint with up to 20 verified instrument IDs. The POST body is built
within the client for that single operation. Missing scope, wrong
returned identity and stale observations withhold the flags. Eligibility
is separate from exchange session status.

The authorized connector returned HTTP 200 with five matching product
identities. The owned adapter regression verified the request and
behavior on obsolete flags. The actual account view displayed the flags
at phone and TV Chromium sizes using an owned provider. The 59 Radar
tests, lint, production build and three standard browser tests passed.
Authenticated verification on the Genesis host is pending.

## C49 eToro fee and financing estimates

The broker panel submits a private read-only cost estimate for a
verified instrument, size, currency, side and leverage. The adapter
builds the exact eToro cost request, validates response identity and
freshness, and keeps scenario results out of the persistent ledger.
The estimate lists only reported components and preserves zero values.

The authorized connector returned a real read-only BTC estimate with
three components. Owned tests exercised the fixed provider request,
read-only host API, stale observations, throttling and both Chromium
layouts. The 59 Radar tests, lint, production build and three standard
Chromium regressions passed. Actual host credentials are pending.

The private Terminal runs from an isolated checkout of exact C48
(`3ac199947e05b4e1e72db005d0e10f11599a6d29`). Its prospective market
acceptance window started 24 November at 13:21:44 Athens and is due
27 November at 13:21:44 Athens. The prior 35,489 trade sample remains
engineering evidence. Its process could reload Python analysis from
the mutable checkout while retaining the old producer label, so that
sample was excluded from the exact-version acceptance window.

## C50 prospective OIB acceptance reporting

Run the read-only report against the private live file with
`node scripts/verify_sentinel_soak.mjs "$GENESIS_DB" 2026-11-24T11:21:44.000Z`.
It separates fresh release latency from digest context and secondary
revisions, reports provenance field completeness, distinguishes queueing
from recorded browser delivery, and reconciles the reverse investigation
windows against the inspection cutoff. A window can be awaiting
settlement, unavailable, insufficient, or measured on a named price
basis. Coverage, alert precision and verification accuracy still
require independently reviewed labels.

Owned receipts verified ordering, browser delivery latency and no
look-ahead across the report cutoff. The real pinned C48 sample reached
4,444 trades and 57 healthy polls at almost five minutes, with zero
failed polls, qualifying new releases or Genesis review invocations.
The 60 Radar tests, ESLint and upstream integrity check passed.

## C51 release-to-episode evidence navigation

When private broker quote custody is enabled, a contemporaneous official
release can append source-linked context to an existing eToro bid episode.
The evidence keeps the broker price basis and original knowledge cutoff.
The release and market episode dossiers expose the same link, with a
direct Terminal control to inspect the episode. An as-of episode
inspection selects the latest revision known at that cutoff.

Owned ordered receipts verified that the link appears after official
intake, is withheld outside permitted broker custody, and never rewrites
the earlier episode. The paired release and episode controls passed in
both Chromium layouts. The 61 Radar tests, ESLint, build and three
standard Chromium regressions passed locally. Real broker eligibility for
this path still requires the host credential and permitted quote custody.

The isolated C48 prospective run had 6,160 real trades and 90 healthy
polls with zero failures at the C51 check. There was no qualifying fresh
official release in that sample.

## C52 European Central Bank institutional releases

OIB polls the ECB's official press feed on the shared leased worker.
Canonical institutional release URLs retain ECB attribution, publication
time and first receipt. The intake covers official title and link
metadata and excludes speeches and named-author documents. Monetary
policy decision URLs can open prospective windows for the monitored
crypto assets and the verified eToro EURUSD spot market if available.
General announcements and collateral-policy context do not imply an
affected trading instrument. Controlled tests verified exact URL
identity, causal timing and the absence of an external model grant.

The real feed returned three eligible institutional releases at the
private smoke. Both Chromium layouts displayed the DLT collateral
release with ECB attribution and its canonical link. The historical
release opened zero observation windows. The authorized eToro connector
verified spot EURUSD ID 1 separately from a dated EURUSD contract.
The 62 Radar tests, lint, build and three Chromium regressions passed.

The workspace stopped the exact C48 live soak at about 13:35 Athens
after 11,116 BTC, ETH and SOL trades. The authoritative database retained
the sample. A new isolated C51 window opened 24 November at 14:06:26
Athens, with a provisional cutoff of 27 November at 14:06:26 Athens.
The previous run does not count toward the new window. The host's
observed suspension remains a continuous-acceptance blocker.

## C53 explicit market continuity in the prospective report

The read-only report now displays each product's longest interval
between healthy source-poll receipts, including the leading and trailing
edges of the inspection window. It uses the existing 60-second Terminal
health limit. A later recovery cannot erase an earlier health gap from
the report. Elapsed wall time remains separate from the gap status
and from acceptance review.

The interrupted C48 sample reported a 31-minute interval on all three
products even after C51 restored the feed. The separate C51 sample
included 5,905 real trades and a longest healthy interval of 15.667
seconds at the comparison. The controlled regression verified the
freshness boundary, as-of cutoff and resumed polling. All 63 Radar
tests, ESLint, build and three Chromium regressions passed.

## C54–C60 Claude Code session (24 November 2026)

Constitution v1.1, gate baseline `MVP-GATE-BASELINE.json`. Session start:
remote PR #103 head `5e2d20a` was documentation-only; the last tested
application head was C53 `389998a`. No uncommitted earlier patch was
accessible; the previous Codex 12-file diff remains unrecovered.

Baseline reproduced on `5e2d20a` before changes, on Node 22.23.5 (the
package declares Node 24.5; installing Node 24 was not permitted in this
workspace, so these are local Node 22 results): 63 Radar tests, ESLint,
160 Terminal tests, 3 Chromium checks, 6 pinned analysis tests and 11
Oracle Python tests passed.

| Checkpoint | Commit | Change | Requirement IDs |
| --- | --- | --- | --- |
| C54 | `c1dc811` | S07 `sentinel-attention/1` cross-asset leaderboard and U04 `u04-net-hurdle/1` exact rational +5% net hurdle, read-only routes and Terminal panel | S07.01–S07.06, S07.11, U04.02, U04.04 |
| C55 | `1e5b21f`, `055c3c8` | Audited requirement-to-evidence crosswalk; restored Sentinel V4, OIB V2 and register locators | 47-gate roster |
| C56 | `c34ea6f` | Chart zoom, pan, keyboard control and persisted S/R and Fibonacci drawings | U01.04, U01.05 |
| C57 | `e18d93e` | All 162 pattern-guide entries mapped to registry keys or named dependencies | S05.01, S05.06 |
| C58 | `f7e08c9`, `fc12c29` | Live multi-timeframe market pressure matrix and selected-asset context; TV layout fix | U01.02, U01.09, U01.10 |
| C59 | `a0a2595` | Official release markers on the price chart at publication time with late-intake flags (OIB V2 Phase 4) | I06.11 |
| C60 | `57be86e` | Append-only attention history (first detection, deterioration, re-detection) and a 30-minute per-instrument urgent interruption cap; live recorder worker | S07.07, S07.12 |

Exact-head local verification at `57be86e` (Node 22.23.5, Python 3.12.3,
Chromium 1243): 101 Radar tests, ESLint, build, 160 Terminal tests, 8
Chromium checks (phone and TV for the synthetic radar, drawing persistence
and the pressure matrix, release markers, plus process restart), 8 pinned analysis tests,
11 Oracle tests, 246 Genesis knowledge tests and 16/16 skill integrity
checks. Hosted CI was not dispatched (zero additional spend).

### Live session evidence (not acceptance)

The workspace network policy initially refused every live source host
(proxy HTTP 403). The founder-approved personal environment
`AION Oracle Genesis Terminal` allows exactly the Coinbase, Federal
Reserve, SEC, BLS, BEA, ECB and eToro hosts the runtime uses. The private
runtime then ran `LIVE_INTELLIGENCE` with Coinbase BTC, ETH and SOL and the
official feeds from a private database outside the repository.

- First ~5 minutes: 14,463 Coinbase trade receipts, 54 healthy polls,
  20 Federal Reserve, 25 SEC, 3 ECB, 10 BEA and 1 BLS-indicator records,
  9 TA-Lib/talipp technical observations. The BLS calendar returned
  HTTP 403 and is retained as negative evidence.
- The attention board served live and correctly abstained with
  `INSUFFICIENT_COVERAGE` during its 61-bar warmup.
- Four graceful SIGTERM restarts moved the runtime onto isolated pinned
  worktrees of `f7e08c9`, `fc12c29`, `a0a2595` and `57be86e`; the 1-minute
  bar series stayed contiguous across them. At `57be86e` the attention
  recorder appended live `INITIAL_STATE` revisions for BTC, ETH and SOL. SQLite `quick_check` returned ok
  with 45,476 retained trades; a later read-only check found 51,041 trade
  receipts with 51,041 distinct product/trade-ID pairs (zero duplicates).
- The live pressure matrix returned real BTC, ETH and SOL 15s and 1m
  classes (for example ETH 1m bullish) with higher frames correctly
  warming or without closed bars, and NVIDIA, Apple, Tesla and S&P 500
  rows unavailable pending the eToro credential. Live phone and TV
  Chromium renders had zero page errors and zero non-loopback requests.
  Screenshots contain private provider prices and are not committed.

This is an ephemeral cloud workspace. It does not satisfy the
uninterrupted 72-hour soak, physical-device or production gates.

### Sources restored

The founder supplied Sentinel V4, OIB V2, the technology register and a
source pack. SHA-256 matched the recorded custody values for Sentinel V4,
OIB V2, the register, the pattern guide and Free Market & Social Data
Sources. The Unified Trading MCP Blueprint (`8ae9dbfe…`), the seven-source
pattern reference collection and the Drive UX, SLO and Data/eToro
documents are still absent. The founder then committed the extracted text
library at `docs/omega/project-sources/` (`0e20204`), merged into this
branch as `fb09793`; original binaries remain in the founder's archive.

### Gate status

`node scripts/mvp-crosswalk.mjs`: 202 subrequirements, 139 with original
section locators. Status counts: 60 TESTED_CONTROLLED, 5 VERIFIED_LIVE
(pending independent review), 56 IN_PROGRESS, 8 IMPLEMENTED_UNVERIFIED,
58 OPEN, 15 BLOCKED, 0 FAILED. P = 0/47, X = 0/47, remaining 47/47; per
objective 0/20, 0/6, 0/21. No row has an independent non-agent review, so
no gate can pass yet. These counts are a draft roster, not a score.

Recorded deviations and corrections: Sentinel episode identity uses the
bar start rather than V4's inception trade ID (S06.06); notification
intent keys omit destination and policy (S08.06); OIB V2's percentage
confidence conflicts with the constitution's calibration rule (I03.07).

## C61–C65 founder GUI pack (24 November 2026)

Source: the founder's Genesis GUI implementation pack v1.0 (archive SHA-256
`1adaac47…`; four reference images with hashes in its manifest). The pack
is presentation only; the constitution remains normative and illustrative
numbers are not implemented as results.

| Checkpoint | Commit | Change | Requirement IDs |
| --- | --- | --- | --- |
| C61 | `6bb7593`, `a26c7fe` | Token design system (light, dark, system), shared shell and the Radar master layout | U01.11, U01.12 |
| C62 | `e1c26a2`, `02d9a9d` | Cross-asset correlation abstains on stale windows and never spans an outage | U01.09 |
| C63 | `429e013` | Intelligence page: workflow, direction, founder plan, pulse, summary, risks, scenarios; probabilities and targets 'Not evaluated' | U01.12 |
| C64 | `f31d3f5` | Sources page: registry, purpose-specific rights matrix, 20 technology roles from the crosswalk | U01.13, T21 |
| C65 | `cffe407`, `eca4306` | Strategies research library limited to recorded historical evidence under FEAT02 | U01.12 |

Exact-head local verification at `eca4306` (Node 22.23.5): 104 Radar
tests, ESLint, build, 160 Terminal tests and 15 Chromium checks, including
light/dark parity within 1 CSS px at 1536×864, 1920×1080 and 390×844,
route and page checks. Live renders of Radar, Charts, Intelligence,
Strategies and Sources in both themes had zero page errors and zero
non-loopback requests. Founder visual review against the masters is
pending; no pixel-overlay tolerance check has been run.

Negative evidence recorded in this stage:

- The workspace was suspended between about 13:48 and 22:22 UTC and the
  live runtime ended. After restart the attention board reported
  SOURCE_STALE and INSUFFICIENT_COVERAGE rather than bridging the gap.
- Live review found the cross-asset watch showing pre-outage correlations
  as current; fixed in `e1c26a2` and `02d9a9d` with regression tests.
- `cffe407` was pushed with one failing unit test (an ASCII hyphen against
  the source's Unicode minus sign); fixed in `eca4306`. Suites are now
  verified by exit status.

Crosswalk: 205 rows, P = 0/47, X = 0/47, remaining 47/47.

| C66 | `05e9ab7` | Neutral selection colour (green reserved for positive market meaning, per the pack's colour semantics) | U01.11 |
| --- | --- | --- | --- |
| C67 | `76a6ec5` | Alert inbox (urgent vs observational, unread, suppression, receipt acknowledgement) and official calendar timeline (UTC or device time) | U01.13, I06 |

The re-sent GUI pack upload was byte-identical to the implemented one
(archive SHA-256 `1adaac47…`); its Word specification matches the
Markdown. Verified at `76a6ec5`: 104 Radar tests and 16 Chromium checks
by exit status.


## C68–C77 Objective 3 technology stage (24 November 2026)

Founder direction: "Continue working on the technology until finished."
Constitution v1.1, gates T01–T21. Every result below is controlled or
role-specific engineering evidence on this cloud workspace (Node 22.23.5,
Python 3.12, headless Chromium). None is founder-approved or
independently reviewed, so no T gate passes.

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C68 | `c6c9f43` | talipp correction parity and measured incremental savings | T02 |
| C69 | `50e0603` | Polars independent bar audit and re-benchmark | T05 |
| C70 | `41b42eb` | Native fundamentals checked against FinanceToolkit 2.3.5 formulas | T04 |
| C71 | `63773b8` | Wickra parity, registry identity and declared licences | T12, T21 |
| C72 | `c7ecdfe` | Local redacted investigation trace from evidence lineage | T03 |
| C73 | `64d99ee` | Isolated Backtrader MCP install and doctor reproduced | T09 |
| C74 | `878186e` | Offline gap tests for Pydantic AI and LangGraph | T08, T10 |
| C75 | `d010ccd` | LEAN and NautilusTrader invariants traced; upstream licence pins | T13, T17, T11, T14, T15, T18–T20 |
| C76 | `8cc4a3d` | T21 machine register, Repo Radar evaluation, Sources technology view | T15, T21 |
| C77 | this commit | Crosswalk regenerated at `8cc4a3d` | T01–T21 |

Separate counts from `docs/omega/technology-register.json`:

- 20 recorded decisions: 10 resolved pending independent review, 5
  awaiting a founder disposition (T11, T17, T18, T19, T20) and 5 blocked
  on an external dependency (T03, T04, T06, T14, T16).
- By role: 2 active product packages (TA-Lib, talipp); 2 reference
  invariant sets verified in code (LEAN, NautilusTrader); 2 isolated
  research tools (Polars audit, Backtrader MCP); 5 evaluated and not
  adopted (Lightweight Charts, Pydantic AI, LangGraph, Wickra, Repo
  Radar); 4 held references (hftbacktest, Freqtrade, Backtesting.py,
  VectorBT); 5 blocked.

Negative and limiting results kept on record:

- talipp incremental updates are slower than one native TA-Lib batch call
  on the same window. Its role is correction-aware state and an
  independent cross-check, not throughput.
- The earlier Polars result (slower once rows are extracted from SQLite)
  is preserved. The new batch benchmark favours Polars end to end, but
  Polars stays out of the live Node path.
- Wickra's ATR uses a different Wilder seed, so it does not match TA-Lib.
  It was not adopted.
- Lightweight Charts and Canvas are frame-tied at the same p95. Canvas is
  kept because Lightweight Charts lacks Fibonacci, persisted drawings and
  episode semantics.
- Langfuse has no receipt because no permitted instance exists.
  FinanceToolkit live facts wait on GENESIS_SEC_CONTACT.
- Repo Radar returns popularity metadata only (no commit SHA or licence
  hash) and would need a GitHub token, which may not be repurposed.

Verified at `8cc4a3d` by exit status: 116 Radar tests, ESLint, 16 Python
analysis tests, 16 Chromium checks; Lab skills 16/16 with 0 errors and 0
missing dependencies. Crosswalk: 205 rows, P = 0/47, X = 0/47,
remaining 47/47. Technology rows: 33 TESTED_CONTROLLED, 5 BLOCKED,
5 IN_PROGRESS (founder dispositions and T21.01), 1 OPEN (T21.04, the
seven-source pattern reference collection).

## C78–C87 continuation directive: capability slices (25 November 2026)

Founder C77 continuation directive. Constitution v1.1. Each row was
verified by exit status before commit. Evidence is controlled unless it
is marked live.

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C78 | `e966c66` | Capped urgent attention reaches the outbox once; migration 011 (destination and policy in the delivery key) with a reviewed rollback and an append-only `schema_rollbacks` ledger | S07.12, S08.06 |
| C79 | `15f6875` | Market structure (POC, value area, swing S/R, supply/demand), guide Part VIII setup lifecycle, conditional scenarios and a labelled projection region on the chart | S05.04, S05.07, U01.14 |
| C80 | `44af60a` | One shared selected-asset state across every view | U01.15 |
| C81 | `60d35b1` | Fix found live: structure must not bridge a coverage gap | S04, S05.07 |
| C82 | `94acb86` | OIB claim verification, development linking, lifecycle and competing catalysts on Intelligence | I02.02, I02.06, I03.01–I03.05, I04.03, I06.08, I06.09 |
| C83 | `3fc71e4` | Evidence-grounding gate and grounded brief | I02.05, I03.04, I07.04, T08 |
| C84 | `3e50a22` | Polars bar audit as a bounded runtime check | T05, S09 |
| C85 | `8246ed7` | eToro credential preflight and entitlement matrix | B01.01, B01.02, B06.02 |
| C86 | `a24596d` | Fix found live: brief prose digits must be grounded | I02.05 |
| C87 | this commit | Crosswalk regenerated at `a24596d` (208 rows) | all |

Live runtime: the pinned worktree at `a24596d` runs on port 8814
(loopback only) against the private store. Observed on the live runtime:
- Store migrated from 10 to 11; the rollback was first exercised on a copy.
- The bounded Polars audit matched 41/41 closed bars.
- The grounded brief served 6 of 6 statements.
- Claim verification covered 60 official claims (60 confirmed
  single-claim developments, 0 links, 0 conflicts) in 20 ms.
- Structure abstained until 16 contiguous bars existed after the restart.
- TV and phone, light and dark: zero page errors, zero non-loopback
  requests, no horizontal overflow.

Negative and limiting evidence:

- Defect found live: structure analysis spanned a nine-hour outage gap.
  Fixed in C81.
- Defect found live: the brief composer wrote "EMA5" and the gate
  correctly withheld 2 of 6 statements. Fixed in C86.
- `bls-calendar` returns HTTP 403 to this client. The Terminal shows it as
  failing rather than hiding it.
- The volume profile spreads bar volume across each bar's range. It is
  not traded-at-price volume, and it says so.
- The scenario envelope is past dispersion only. No probability, target
  or expected return is computed.
- The workspace worker restarted once. The runtime stopped and was
  relaunched, and every restart leaves a real coverage gap.
- Node 24: a 24.5.0 binary was fetched into scratch, but the permission
  classifier denied running the suite with it. All results above are
  Node 22.23.5. The engine gap remains open; the founder can allow that
  command or run `npm run check` under Node 24 on the private host.

Verified at `a24596d`: 147 Radar tests, ESLint, build, 19 Chromium
checks; at `3e50a22` the Python analysis suite was not re-run (no Python
change since 16/16 at `8cc4a3d`). Crosswalk: 208 rows, P = 0/47,
X = 0/47, remaining 47/47; 103 TESTED_CONTROLLED, 42 IN_PROGRESS,
37 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE, 4 IMPLEMENTED_UNVERIFIED.

## C88–C93 founder "continue until finished" (25 November 2026)

The re-uploaded source pack is the same source set: every original's
SHA-256 matches the recorded hashes and only the text extraction differs.
The MCP Blueprint and the Drive UX, SLO and Data/eToro documents are
still absent.

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C88 | `36f5a7c` | One summary alert per claim development; corrections, disputes and withdrawals always alert | I06.08, I06.09 |
| C89 | `1f13aa6` | Adversarial intelligence suite; SEC issuer filings classed as official; 8-K/A amendment linking | I03.04, I03.06, I02.02 |
| C90 | `658b5ba` | Founder flag, withdrawal and recorded override, append-only beside the machine status | I06.03 |
| C91 | `4000529` | Counterevidence for every directional opportunity | S07.12, I03.03 |
| C92 | this commit | Crosswalk regenerated at `4000529`; live runtime redeployed at `4000529` | all |

Defects found while writing tests and fixed in C89:
- SEC issuer filing sources (`sec-edgar:<ticker>`) were classed as
  secondary.
- Templated filing titles were text-linked into one development.

Verified at `4000529`: 158 Radar tests, ESLint, build, 19 Chromium
checks (Node 22.23.5). The live board with counterevidence builds in
22–48 ms. Crosswalk: 208 rows, P = 0/47, X = 0/47, remaining 47/47;
109 TESTED_CONTROLLED, 38 IN_PROGRESS, 35 OPEN, 17 BLOCKED, 5
VERIFIED_LIVE, 4 IMPLEMENTED_UNVERIFIED.

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C93 | `7bdb171` | Secure TV/phone pairing: single-use two-minute links, HttpOnly device sessions, revoke, expiry, private-address LAN mode and a least-privilege remote guard | U02.01 (in progress: QR image) |
| C94 | `5f026a1` | Persisted free-form trendlines | U01.05 |
| C95 | this commit | Crosswalk regenerated at `5f026a1`; live runtime redeployed at `5f026a1` | all |

Blocked in this workspace:
- Adding the `qrcode-generator` 1.4.4 package (MIT) for the pairing QR
  image was not permitted. The TV shows the single-use link as text.
- Physical TV and iPhone acceptance needs the founder's devices.

Verified at `5f026a1`: 163 Radar tests, ESLint, build, 20 Chromium
checks (Node 22.23.5). On the live runtime, /api/pairing/session returns
local mode, and pairing start without the action header is refused.
Crosswalk: 208 rows, P = 0/47, X = 0/47, remaining 47/47; 110
TESTED_CONTROLLED, 38 IN_PROGRESS, 34 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE,
4 IMPLEMENTED_UNVERIFIED.

## C96–C101 founder queue: S06.02, S02.05, I04.04, U02.03 (25 November 2026)

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C96 | `2634fb8` | Episode transitions: reversed (two-way links), subsided, invalidated, expired, split by coverage gap (continuation link), merged second-detector signal | S06.02 |
| C97 | `1cbe324` | Rights revocation register replayed into providerRights; blocks intake, processing, claims and grounded statements; audit outcome; Sources control | S02.05 (deletion open) |
| C98 | `a130b92` | Mechanism and competing-hypothesis graph; temporal-order exclusion | I04.04, I04.05 |
| C99 | `f41eceb` | Keyboard, TV-remote and touch audit on all pages; 44 px phone targets; arrow-key roving navigation | U02.03 |
| C100 | this commit | Crosswalk regenerated at `f41eceb`; live runtime redeployed at `f41eceb` | all |

Open:
- S02.05 deletion: retained evidence is append-only and hash-chained, so
  physical deletion is not performed. The audit outcome states this; the
  retention/deletion policy needs a founder decision.
- U02.03 physical TV-remote and iPhone validation is still needed
  (tracked under U02.02).

Verified at `f41eceb`: 175 Radar tests, ESLint, build, 23 Chromium
checks (Node 22.23.5). Live runtime: the revocation register is empty,
and the hypotheses route serves the real developments. Crosswalk: 208
rows, P = 0/47, X = 0/47, remaining 47/47; 114 TESTED_CONTROLLED, 38
IN_PROGRESS, 30 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE, 4
IMPLEMENTED_UNVERIFIED.

## C101–C105 founder decisions: deletion on revocation, code pairing (25 November 2026)

Founder decisions, recorded verbatim in session on 25 November 2026:
- "Free qr code wont work as i cant scan qr codes with my tv". Pairing
  uses a six-digit TV code instead of a QR image.
- "Revoked source is revoked approvingly just deleted". Revoking
  retention deletes the source's data.

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C101 | `f3a50b4` | Revoking retention purges the source and everything derived from it; secure_delete; triggers restored; counts-and-digest audit | S02.05 |
| C102 | `315327b` | Six-digit single-use pairing code (two minutes, five-failure lockout) replaces the QR | U02.01 |
| C103 | `c2a152d` | Traded-at-price volume profile from deduplicated Coinbase trades | S05.07 |
| C104 | this commit | Crosswalk regenerated at `c2a152d`; live runtime redeployed at `c2a152d` | all |

Purge dry run on a copy of the private live store (the live store itself
was not purged):
- 177,579 Coinbase-derived evidence records deleted in 4.6 s, along with
  14 episode rows, 2,135 polls and 2,069 bar heads.
- Other sources were untouched, integrity_check returned ok, and the
  append-only triggers were restored.
- The file keeps its size until a VACUUM; freed pages are zero-filled.

Verified at `c2a152d`: 179 Radar tests, ESLint, build, 23 Chromium
checks (Node 22.23.5). The live runtime serves a six-digit pairing code.
Crosswalk: 208 rows, P = 0/47, X = 0/47, remaining 47/47; 117
TESTED_CONTROLLED, 35 IN_PROGRESS, 30 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE,
4 IMPLEMENTED_UNVERIFIED.

## C106–C111 eToro OAuth and issue #105 Alpaca IEX equities (25 November 2026)

Constitution v1.1. Founder directives: the eToro OAuth registration (Authorization Code + PKCE, callback
`http://localhost:8814/auth/etoro/callback`, permissions 230/260/211) and "GENESIS LIVE DEPLOYMENT" (issue #105:
Alpaca IEX equities on the Android TV under Termux, Node 24.17.0, ARMv7, 1.7 GiB).

| Checkpoint | Commit | Slice | Gates |
| --- | --- | --- | --- |
| C106 | `e9d47ef` | eToro OAuth 2.0 Authorization Code + PKCE connection, Sources › Connect, relay callback; API-key path kept as fallback. Built, not live: client-authentication method, scope format, ID-token signature and Bearer acceptance on REST remain unverified | B01, B05 |
| C107 | `0d07da8` | Founder fixture replay for #105 (kept as an independent oracle) | S04 |
| C108 | `0ba088c` | NYSE 2026–2027 session calendar, provisional condition policy, causal 15 s equity bar engine, Alpaca rights entry, founder attestation register | S02.03, S04.01, S04.02 |
| C109 | `35323c7` | Read-only Alpaca IEX client, continuous worker, Sentinel and OIB shared across venues (Coinbase golden digest unchanged) | S01.07, S03, S06, I04.01 |
| C110 | `4f5b9e2`, `a695290`, `f94b06b`, `00d26fb` | Equities in the running Terminal (chart, provider history, analysis, ranking, pressure, dossiers, rights control); Termux control script (built-commit tracking, `lan --enable`), preflight and TV resource probe | S01.04–S01.07, S07.01, U01, U03 |
| C111 | this commit | Crosswalk regenerated at `00d26fb`; [ALPACA-105.md](ALPACA-105.md) runbook | all |

Rights:
- Alpaca's published market-data terms allow personal, non-commercial use and forbid redistribution. They do not
  settle local retention. So `observe` and `private_display` are ALLOW, and `retain` and `derive` are
  FOUNDER_ATTESTATION (closed).
- The founder's own attestation (`genesis.sh attest`, or Sources › Rights on the TV) is the only way to open them.
  It is append-only evidence, and a revocation deletes the data.
- No equity data has been retained or derived anywhere yet.

Controlled evidence at `00d26fb`, re-run after the last commit:
- `npm run check`: 226 tests and ESLint. `npm --prefix terminal test`: 160 tests. Chromium: 26 checks, including
  three new equity picker and label checks.
- New suites: alpaca-client (7), alpaca-worker (8), alpaca-api (5), equity-bars (11) and rights-attestation (2).
- Node 22.23.5, not the pinned Node 24.
- The TV update flow ran in a scratch clone. `start` refused a missing build. `update` installed, built, passed 34
  focused tests and started. A second `update` did not rebuild.

Live evidence (this cloud session):
- The pinned worktree at `a695290` ran on the existing private store: schema 11, 191,035 evidence records before
  start, `quick_check` ok.
- Coinbase:
  - 2,749 real BTC, ETH and SOL trade receipts arrived in the first ~3 minutes, with healthy stream and REST
    reconciliation polls.
  - BTC, ETH and SOL 15 s pressure cells classified from real closed bars after the 4.6 h idle-gap warm-up. The 1 m
    bars stayed contiguous across the restart and were still warming up (10–11 of 21 bars).
  - SIGTERM gave exit 0 and `quick_check` ok, with no evidence lost. The restart was live within ~20 s, and 644 new
    trades arrived in the next ~50 s, with no identity conflicts.
- Alpaca was enabled without a key and stayed `CREDENTIALS_UNAVAILABLE`, with rights closed, no evidence, and
  equities ineligible (`SOURCE_STALE`, `RIGHTS_NOT_ALLOWED`, `OUTSIDE_REGULAR_SESSION`, `NO_CLOSED_BARS`).
- Alpaca hosts are not reachable from this session, and the key exists only on the TV. No Alpaca receipt has been
  observed by the agent.

Open for #105 (founder TV):
- First managed start.
- The founder's rights decision.
- A regular-session run with received IEX trades, closed `PROVISIONAL_IEX_SINGLE_VENUE` bars and a recorded
  disconnect gap.
- The 5-symbol resource probe before expansion.
- Physical TV and iPhone pairing.

Not claimed: the consolidated tape, calibrated equity thresholds, a 72-hour soak, or eToro data.

Crosswalk at `00d26fb` (C111):
- 209 rows; S01.07 was added for the Alpaca IEX feed.
- P = 0/47, X = 0/47, remaining 47/47.
- By status: 118 TESTED_CONTROLLED, 36 IN_PROGRESS, 29 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE, 4 IMPLEMENTED_UNVERIFIED.
- Re-verified live at `a695290`: S01.01, U03.01 and U01.09, whose code changed in this slice.
- Reproduced at `00d26fb`: the Radar, Terminal and Chromium suites, `tests/terminal_analysis` (16, unittest) and the
  two skill checks.
- Not re-run: T08, T09, T10 and T12 isolated tool evaluations. They keep their `c2a152d` reproduction, labelled as
  such; their scripts are unchanged.

## C112–C116 TV deployment fixes and guide pattern detectors (25–26 November 2026)

Constitution v1.1. Evidence tier: controlled, plus founder-reported TV screenshots; nothing here is live-verified by
the agent or independently reviewed.

| Checkpoint | Commit | Slice | Requirement IDs |
| --- | --- | --- | --- |
| C112 | `ea74940` | Equity bar engine 3x faster (per-minute Eastern-time memo, deferred day-bar refresh) after the TV failed the "bounded cost" test (20,000 prints in 57.8 s); `genesis.sh` installs with `--ignore-scripts` for the TV's newer npm | S04.01, U03.01 |
| C113 | `69545d7` | Coinbase intake tolerates a provider clock up to 2 s ahead of the host (the TV ran ~1 s behind; every message was dropped) | S02.01, S03.06 |
| C114 | `01a3705` | Evidence store accepts the same 2 s tolerance (C113 alone made every write throw `EVIDENCE_TIME_ORDER`: "Coinbase observation could not be persisted") | S02.01, S08 |
| C115 | `2a396a9` | `radar/pattern-structures.js`: structure, harmonic, tape, combo and Sakata detectors; pattern-extreme invalidation; Python-free GENESIS_JS analysis engine; guide map unresolved 52 → 32 | S05.01, S05.02, S05.05, T21.04, U01.01 |
| C116 | this commit | Crosswalk regenerated at `2a396a9` | all |

Founder-reported from the TV (Termux, Node 24.17, ARMv7):
- `ea74940`: install, build and all 34 focused tests passed; first Node 24 / Android ARMv7 run. Attestation recorded
  (retain, derive). Alpaca `SUBSCRIBED` in the extended session with 0 trades; RSS 63 MiB.
- `69545d7` / `01a3705`: Coinbase still cycled `CONNECTING`/`STALE` with "could not be persisted" until `01a3705`; the
  TV opened the Coinbase WebSocket directly (`OPEN`). The `01a3705` focused-test run stalled for over 40 minutes while
  the Termius session was suspended; a direct rerun was in progress at this checkpoint.

C115 detail:
- One causal forward pass; a detection at bar t uses bars 0..t and pivots confirmed by t and is never revised. Prefix
  invariance tested on a 900-bar seeded walk and the fixtures; coverage gaps restart detection.
- Definitions the guide does not give are cited published conventions with declared thresholds (status
  `MAPPED_CONVENTION`, 18 entries), kept separate from guide-defined rules (RSI divergence is `MAPPED`).
- Real stored Coinbase bars (read-only): BTC-USD 1m (125 bars) produced 2B, ABCD, RSI divergence, wedge, Darvas, key
  reversal, flag and BB squeeze matches, each lifecycled; ~9 ms per 350-bar window on this host.
- Still unresolved (32): rare candle variants, gap/ORB rules on a verified session basis, alternative-chart transforms,
  hook reversal (conflicting definitions), the 0-100 composite score and regime routing.

Tests at `2a396a9`: `npm run check` 244/244 + ESLint; terminal 160/160; Chromium 26/26; map contract tests 2 OK; TA-Lib
registry tests skipped (pinned venv absent in this container; the Python worker is unchanged). Node 22.23.5.

Crosswalk at `2a396a9` (C116): 209 rows; P = 0/47, X = 0/47, remaining 47/47. 118 TESTED_CONTROLLED, 38 IN_PROGRESS,
27 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE, 4 IMPLEMENTED_UNVERIFIED. S05.05 and T21.04 moved OPEN → IN_PROGRESS.

## C117–C123 Founder executive directive: intelligence, synthesis, DEVELOPMENT mode, terminal (26 November 2026)

Constitution v1.1, founder executive directive "uninterrupted MVP development". Evidence tier: controlled
(deterministic fixtures and the DEVELOPMENT synthetic market). Nothing here is live-verified, independently reviewed
or a scientific result. The founder's mockups carried invented figures (probabilities, expected returns, a validated
strategy table, options flow); every one is replaced by an engine output or an explicit "not evaluated/unavailable".

| Checkpoint | Commit | Slice | Requirement IDs |
| --- | --- | --- | --- |
| C117 | `6857049` | Emerging formations, classical triangles, drawable trendline geometry; genesis-market-intelligence/1 (EMA20/50, Wilder ADX/DMI, session VWAP, HH/HL/LH/LL with BOS/CHoCH, liquidity pools and sweeps, trend state, multi-timeframe agreement); cross-asset beta, Fisher interval, lead-lag; JS–TA-Lib parity fixture (≤ 1e-9; observed ≤ 3e-14) | S05.01, S05.02, S05.04, S07.01, I04.02, T01, T21.04 |
| C118 | `86d6f70` | genesis-synthesis/1: per-instrument evidence investigation (trend, structure, formations, VWAP, liquidity, attention, counterevidence, pressure, cross-asset, developments, releases, scenarios, feasibility, freshness) with cited lineage, count-based stance, abstention, counter-trend rule and deterministic conclusion; `GET /api/genesis/investigation` | S07.01, S07.12, I03.03, I04.01, I04.02, U04 |
| C119 | `c21ece9` | DEVELOPMENT mode: deterministic synthetic .SIM market (crypto 24/7, equities on the NYSE calendar) through the same engines, own database type, honest labels; IEX drawing basis fix | U01.01, U03, S07.01 |
| C120 | `9b52f4c` | Terminal: formation/VWAP/liquidity overlays with label placement, emerging-pattern chip, Intelligence page on the synthesis, Charts workspace sizing, SIMULATED tickers | U01.01, U01.03, S05.04, I03.03 |
| C121 | `523ae05` | genesis-session-patterns/1: breakaway, runaway, exhaustion gaps, island reversal, three-gap downside, gapping plays, 15-minute ORB on the verified session; guide map unresolved 32 → 25 | S05.01, S05.02, S05.06, T21.04 |
| C122 | `c8b570e` | `genesis.sh dev` (DEVELOPMENT beside live, clean environment, port 8815); broker runtime only in live mode | U03.01, U03.04, B01.01 |
| C123 | `23545c9` | Crosswalk regenerated at `c8b570e` | all |
| C124 | `f36ba9e` | genesis-memory/1: synthesis history recorded on change with lineage and the source's rights profile; `/api/genesis/history`; Intelligence "Investigation memory" | S06, S07.07, I03.03, S02 |
| C125 | `d7f2d7d` | Crosswalk regenerated at `f36ba9e` (npm run check 274/274, terminal 160/160, Chromium 31/31) | all |
| C126 | `b76ebc2` | `genesis.sh update` keeps the TV awake (wake lock re-taken after stop), runs focused tests under a 15-minute limit with progress every 15 s | U03 |
| C127 | `581afa7` | Coinbase stream logs socket open/error/close with timings to the Genesis log (diagnostic only) | S03 |
| C128 | `030f2d2` | One host clock tolerance (`radar/clock-tolerance.js`, 5 s) shared by Coinbase intake, the evidence store and equity bars. Measured on the founder TV: 2.4 s behind Coinbase (26 Nov), which at the former 2 s bound rejected every heartbeat (STALE) while a direct socket test received 440 matches and 87 heartbeats in 30 s. Not yet confirmed live on the TV after this change; the clock is drifting, so a larger offset would stall the feed again | S02, S03 |
| C129 | `1cfafdc` | Chart on the TV: the analysis for the previous bar stays drawn (at most 3 bars behind, same live series) while the next bar's analysis loads, which removes the flash between the plain and annotated chart; new Clean (default) and Full detail presets, Clean draws the two nearest support/resistance levels each side and one label per structure. Browser regression test fails without the fix. npm run check 274/274, terminal 162/162, Chromium 32/32. Not yet seen on the TV | U01 |
| C130 | `d726cfc` | Chart labels live in a reserved column right of the last candle; every horizontal line stops at its edge; labels wrap at ' · ', stack at their price, avoid each other and the current-price line, and are left out (counted in the chart description) rather than overlapped. The projection 'NOT A FORECAST' note is placed first. Pure slot finder with unit tests. npm run check 274/274, terminal 164/164, Chromium 32/32. Not yet seen on the TV | U01 |
| C131 | `c009be0` | Chart labels restyled as tags like the founder's reference (dark tags with light text for support, resistance and POC; tinted tags for formations, zones with name and range, projection note), centred on their line's price in the label column. npm run check 274/274, terminal 164/164, Chromium 32/32. Not yet seen on the TV | U01 |
| C132 | `0cec8f5` | Pattern names are drawn above their pattern in the free space over its candles (clear of every candle, horizontal line and other name; label column as fallback); level tags spell out Support/Resistance with the price (touch count removed from the tag); POC tag reads Most traded / Value area. npm run check 274/274, terminal 164/164, Chromium 32/32. Not yet seen on the TV | U01 |
| C133 | `a812846` | Live push (scorecard B1): stored Coinbase and Alpaca trades are published on an in-process bus after persistence and streamed to the Terminal as server-sent events (/api/stream, at most one per instrument per 250 ms, 16 streams); the header and ticker strip update at once with an honest label, and a trade past the next bar refreshes the chart (0.4 s Coinbase, 2.5 s IEX grace) instead of waiting for the 15 s poll. Coinbase intake drains every 1 s while healthy (was 3 s). Latency recorded in two parts on two clocks (receipt-to-send on the host, arrival-to-paint in the browser; transit unmeasured), shown by genesis.sh status. Alpaca pushes only stored, price-eligible stream prints with display rights. Tests: bus, latency recorder, SSE route, Alpaca publish rules, browser push and bar-close refresh (fails without the trigger). npm run check 280/280, terminal 164/164, Chromium 33/33. TV latency not yet measured | U01, B1/S03, S08 |
| C134 | `4f95bfc` | S02 clock uncertainty: genesis-clock-monitor/1 measures the host clock against Coinbase's public time endpoint (fixed REST origin, NTP-style shortest round trip of 3, every 5 min), records HOST_CLOCK_OBSERVATION evidence and reports it in /api/health and genesis.sh status; receipt times are never adjusted. The fixed intake tolerance is now 8 s (Android resynchronises only once several seconds off; the TV measured 1 s then 2.4 s behind) and stays a versioned constant so replay applies the live rule. npm run check 284/284, terminal 164/164, Chromium 33/33. TV measurement pending | S02, S03 |
| C135 | `d6e2daa` | I05 on IEX equities: with the Alpaca runtime on, a fresh macro release (FOMC, CPI, payrolls, GDP) also opens SPY.IEX/QQQ.IEX observation windows and an issuer release the configured stock (added to the request, never to the claim content). Settlement measures on stored 15 s IEX bars known by the deadline: baseline the last priced bar closed before receipt, end the last closed by the deadline; needs regular-session, connected, correction-free bars without holes over 90 s, otherwise INSUFFICIENT_COVERAGE or SESSION_CLOSED; attribution ABSTAIN; rights fail closed. Terminal labels the basis. npm run check 288/288, terminal 164/164, Chromium 33/33. Live demonstration still requires a genuinely fresh release during the US regular session on the TV | I05, I04, S02 |
| C136 | `cdce3ca` | Guide entries: 23 of the 25 remaining resolved (map 162: MAPPED 91, MAPPED_CONVENTION 44, MAPPED_SESSION_GATED 15, MAPPED_PARTIAL 4, IMPLEMENTED_OUTSIDE_REGISTRY 6, UNRESOLVED 2). New: radar/guide-conventions.js (TA-Lib mirror forms with TA-Lib default candle settings; breakaway 3-core, morning pin bar, collapsing doji star, towers, dumpling top / fry pan bottom, slow trends, VWAP pin rejection; concealing baby swallow start as emerging only), radar/alternative-charts.js (close-based Renko, Kagi, P&F; range bars on trade sequences only), radar/regime-routing.js (asset/session tagging, causal per-bar regime routing, uncalibrated 0-100 guide score on last-bar detections). Unresolved: Bullish Vanguard (no published definition), Hook Reversal (conflicting definitions, founder choice). Agent-authored cases; independent review pending. npm run check 298/298, terminal 164/164, Chromium 33/33, TA-Lib suite 17/17 | S05.01, S05.02, S05.05, S05.06 |
| C137 | `b881e82` | Crosswalk regenerated at `cdce3ca` | all |
| C138 | `d9d6d17` | genesis-synthesis/2 with genesis-pattern-outcomes/1: base rates of the patterns active now on the instrument's own stored history (up to 2000 primary-frame bars; +1 ATR before -1 ATR within 6 bars; causal, non-overlapping, ambiguous bars credited to neither side; Wilson 95% interval; any-bar baseline). Counts as evidence only when the interval clears the baseline with >= 20 decided samples (against when below); descriptive and uncalibrated, no costs or positions modelled, nothing trained (FEAT02 frozen); no multiple-comparison correction, stated. Primary-frame candle conventions count when recent and not suppressed by regime routing; a release within 60 min or published in the last 30 min adds a first-close-after condition; measured release reactions listed without attribution. Intelligence: Pattern history panel and regime. On the synthetic random walk every pattern reads not different from baseline. npm run check 302/302, terminal 164/164, Chromium 33/33, TA-Lib 17/17. Live base rates on the TV pending | S07, I03, I04, I05, S05.02 |
| C139 | `86bdac2` | genesis.sh sec-contact and etoro-key (hidden prompts, owner-only files, never printed); status shows the eToro reads | I01, B01, B02 |
| C140 | `32f7ff4` | T03: radar/langfuse-export.js, structural traces only (identifiers, kinds, times, versions) to the founder's Langfuse Cloud project, fixed hosts, new separately enforced 'export' purpose denied until attested and re-checked at send time, no derived content (Alpaca terms forbid sharing derivatives; Coinbase permission unconfirmed for it), eToro has no export path, LANGFUSE_RECEIPT evidence, genesis.sh langfuse-key / attest-export / langfuse-test. Tested on a fake fetch with mutation checks; no real receipt yet | T03, S02 |
| C141 | `32c2eb2` | Register: founder dispositions recorded for T07, T08, T10, T12, T15 (duplicates; condition: native AI modules stay active), pending independent review; T03 and T06 text updated | T21 |
| C142 | this commit | Crosswalk regenerated at `32c2eb2` (npm run check 311/311, terminal 164/164, Chromium 33/33) | all |
| C143 | this commit | Langfuse skill (github.com/langfuse/skills, MIT, pinned commit) installed in .claude/skills/langfuse with UPSTREAM.json hashes and its allowed-tools pre-approvals removed; offline hash test; the 16 Lab skills unchanged. The skill's docs-first rule could not be followed: langfuse.com was unreachable from this session (host added to the environment allowlist with the founder's approval; the fetch tool still could not resolve it), so the exporter's wire format (legacy /api/public/ingestion, written from memory) is UNVERIFIED against current docs; genesis.sh langfuse-test with the founder's keys will show whether Langfuse accepts it | T03 |
| C144 | this commit | Langfuse best practices applied to the exporter (docs/omega/LANGFUSE-TRACING.md): verb-first stable observation names pinned by a test, readable content-free trace input/output, session per instrument per day, environment and release (running commit), fixed tags, flush on shutdown; no generations because Genesis makes no model calls. Mutation-checked. Wire format and the skill's real-trace audit still pending the founder's keys. npm run check 316/316, terminal 164/164, Chromium 33/33 | T03 |
| C145 | `d7b9c58` | Pattern base rates: Bonferroni-adjusted interval over every pattern tested (MASTER AUDIT critical finding 1, previously uncovered anywhere); same 14-of-20 result clears the baseline alone and not among 30 patterns; mutation-checked. Global trial registry still absent. npm run check 317/317 | S07, I04, S05 |
| C146 | `7c7a49e` | docs/omega/GAP-ANALYSIS.md: MVP measured against the audits, vision and sources (P=0/47, X=0, remaining 47/47; 5 of 209 rows verified live, none independently reviewed); crosswalk regenerated at `d7b9c58` with two stale blockers corrected | all |
| C147 | `5de1251` | Evaluation harness (radar/alert-evaluation.js, scripts/evaluate_alerts.mjs): recall, false attention, duplicates, delay and non-inferiority at matched burden from the evidence store; refuses labels without an independent reviewer and a pre-window freeze time; protocol PROPOSED in docs/omega/EVALUATION-PROTOCOL.md. Soak continuity (radar/soak.js, scripts/soak-report.mjs, genesis.sh soak start/report/clear). Both measure only and never pass a gate; no labels or soak exist yet. npm run check 325/325 | S07.08, S09.05, S09.07, S09.09, I07 |
| C148 | this commit | Crosswalk regenerated at `5de1251` | all |
| C149 | this commit | U04 hurdle reality check (radar/move-frequency.js, `/api/genesis/move-frequency`, phone-readable): how often the instrument's own stored price touched the plan's T1 move (or 5% with no plan) within 4h/1d/3d/1w in non-overlapping windows from a bar close, with Wilson intervals, minimum sample 20, target-before-invalidation order (same-bar touches credited to neither), 24/7 gaps skipped and never bridged, equity sessions continued; same rights gate as the synthesis. Unconditional and touch-based: labelled not the chance a trade works, not a win rate or capturable return; no costs, fills or sizing (FEAT02 frozen). npm run check 331/331, terminal tests pass, Chromium 33/33 + development spec 5/5 with new assertions | U04, S07 |
| C150 | this commit | Founder trade journal (radar/trade-journal.js, `/api/journal` loopback-only, Portfolio panel, `genesis.sh trade` over SSH): the founder's own manual eToro trades as append-only FOUNDER_TRADE revisions (OPEN/CLOSE/CORRECT/VOID, history kept), scored with the constitution's ALL_IN_BUDGET R_net = (E - other costs - A) / A against +5% net and the 1.5% minimum; cost-unconfirmed trades shown but excluded from every rate; Wilson intervals, thin-sample flags (<20), net P&L and max drawdown per currency, losing streak, plan discipline (exits beyond the planned invalidation), splits by setup/side/instrument and by whether the trade went with or against the Genesis evidence lean captured at entry (same instrument only). Never readable or writable by a paired phone (test). No order path; descriptive history, not a forecast, strategy test or model (FEAT02 frozen). npm run check 338/338, terminal 164/164, Chromium 34/34 | U04, B03 (manual until eToro read flow), I06 |
| C151 | `1d391e2` | Sweep 1A (docs/omega/COCKPIT-SWEEPS.md), founder direction 1 Dec: the Radar page becomes the single-screen cockpit (other pages unchanged). True black OLED dark theme with green/red reserved for direction and magenta/cyan for alerts, enforced by a CSS test (health states moved to muted tokens); one 1920×1080 screen with no page scroll: session bar (New York with the NYSE holiday calendar, London, Tokyo with lunch, Sydney, crypto 24/7; DST from IANA data; other markets' holidays labelled unchecked), next-release countdown (stored BLS schedule plus FOMC dates copied from the Fed calendar page, retrieved 1 Dec, statement time labelled as the usual 14:00 ET because the page does not state it), market strip with last-hour sparklines and exact 15/60-minute changes (null when the bar is missing), regime badge from the Genesis synthesis with measures and invalidation (no confidence number), corner alert zones (≤3 flashes/s, reduced motion, optional tone), workspace presets Execution/Macro/News on keys 1-3. Fixed: the shared selection now follows the chart's instrument when nothing valid is remembered (the dossier and intelligence could describe a different market). npm run check 341/341, terminal 169/169, Chromium 36/36 | U01, U03, I06, S07 |

V| C152 | `43df664` | Sweep 1B in the Radar cockpit's bottom bar. Position size: arithmetic of the founder's own equity, risk %, entry, invalidation and target (exposure, units, cash at X1/X2/X5/X10 flagged when above equity, R:R, gross at target, stop in ATR14 of the synthesis frame), nothing defaulted or filled, gross and no-guaranteed-fill caveats; it edits the same per-asset plan as the Intelligence page and both screens re-read it on change. Tilt guard: the founder's own daily loss, trades-a-day and losses-in-a-row limits over the private journal (TV local day, cost-unconfirmed trades counted and disclosed, other currencies excluded and named), amber at 75 %, red at the limit with a risk-corner alert; warning only. Snapshot key (S or button): FOUNDER_SNAPSHOT with price row, synthesis stance/regime/event risk/conditions, drawings revision and linked releases, loopback-only, auto-linked to the next journal OPEN/CLOSE of the same instrument within 30 min. npm run check 343/343, terminal 172/172, Chromium 37/37 | U04, U01, I06 |
| C153 | `0b6899d` | Sweep 1C. Catalyst wire: a fixed, versioned Tier-1 keyword rule (Fed and rates, CPI, payrolls, GDP, PCE, retail sales, PPI, earnings/8-K, halts, sanctions, tariffs, defaults, enforcement) as a news-desk filter and tag, publication-to-intake time on first revisions (live mode), and a catalyst-corner alert for a Tier-1 item first recorded in the last 15 minutes; Tier-1 assigns no impact. Divergence: each pair's last-hour correlation against the same pair over up to 240 aligned returns just before it, DIVERGING only when the two 95% Fisher intervals separate; correlation sign is no longer coloured green/red (not a price direction). Stop clusters: prior-day and today's high/low on the chart's own bars, only for days whose start is inside the loaded bars (today labelled 'so far'), plus the nearest round numbers, drawn faint with labels in the gutter under the 'Liquidity & stops' switch kept in the cockpit; labelled plausible, not observed orders. Not done in sweep 1: a THIN_VOLUME regime flag and release-window fast polling (needs a per-source terms and rate check). npm run check 345/345, terminal 174/174, Chromium 37/37 | I06, S07, U01 |
| C154 | `e61b86a` | Sweep 2 order flow (founder confirmed 1 Dec that the Coinbase approval covers bid/ask and order-book data; recorded in source-register.json as founder-reported). Intake keeps Coinbase's maker side (aggressor = opposite) and the taker order id, only when sent, so older evidence and the golden run are byte-identical. In-memory engine (radar/order-flow.js): one print per aggressive order (fills grouped by taker order id; REST fills single), large prints at the founder's notional or the top 1% of the last 20,000 prints (warming up below 500), per-minute delta and CVD with unknown-side volume kept apart, a descriptive absorption state, a tick-rule self-check of the side convention that withholds delta when contradicted, spread from the ticker channel (widening at 3x the 5-minute median), optional level-2 depth within 1% of mid with walls at 4x the median level. Ticker and depth run on their own sockets (radar/coinbase-quotes.js): a Coinbase rejection is shown with Coinbase's text and never touches trade intake; depth is off until genesis.sh depth on. /api/orderflow (seeded from the last stored hour after a restart; synthetic and labelled in DEVELOPMENT; equities say why not). Cockpit Tape panel with spread badge, delta/CVD chart, side-check state, Large filter and threshold; spread widening and absorption raise market-corner alerts. Not verified here: Coinbase channel authentication (docs host and WebSocket blocked from this sandbox); equity order flow (needs IEX quotes). npm run check 357/357, terminal 174/174, Chromium 38/38 | S03, S07, U01, U04 |
| C155 | `d6ef435` | Sweep 3 market internals. Shared proxy registry (terminal/market-proxies.js): UUP (dollar, follows DXY futures), IEF (7-10y Treasuries, a price: up = yields down), VIXY (VIX futures, decays), GLD (gold) and the 11 SPDR sector ETFs, each labelled as a proxy on one venue, never as the index. Tiers follow the resource probe's predeclared steps: genesis.sh internals macro (5 -> 10 symbols) and sectors (10 -> 20) only after the latest probe passed (EXPAND_OK) at the current size, shrinking always allowed, --force is the founder's override (scripts/internals.mjs; steps tested equal to the probe's). radar/market-internals.js on bars already loaded: session change (NYSE regular session from the 5-minute bars, partial when the opening bar is missing; crypto from 00:00 UTC), z15 = last 15-minute log return over (1-minute volatility x sqrt 15, 60+ returns), relative strength vs SPY and ETH/SOL vs BTC as differences of percentage change. Cockpit: Macro rows with what each proxy stands for and the measured correlation to the selected market, a sector heatmap with leaders and laggards vs SPY and the session date, both first in the Macro preset (key 2); the market strip keeps tradeable markets; a fresh proxy beyond 3σ raises a market-corner alert. DEVELOPMENT gains synthetic proxies appended after the existing series (their values unchanged) and a third picker group; live IEX gets the same split. Not built: official end-of-day 10-year yield (Treasury) and crypto dominance (source terms unchecked). npm run check 363/363, terminal 174/174, Chromium 39/39 | S01, S07, U01 |
| C156 | `4e72805` | Sweep 4 wired ahead of the eToro keys (founder: keys not ready). Status IMPLEMENTED_UNVERIFIED until the read-only keys are bound: every eToro value comes from the existing read-only runtime (rates, eligibility, balances, aggregates, positions); nothing new is fetched. Cockpit Tape line: eToro bid/ask and spread with its recent typical (median of the last quotes seen on this screen), mid premium in bps against the Coinbase best bid/ask mid or the venue's last closed minute, only when the two prices are within 60 s (else 'not compared'), open eligibility, and a market-corner alert at 3x the typical eToro spread. Calculator: 'Use eToro equity' from the account total with its time, and an eToro eligibility line. Tilt guard: open P&L from eToro shown as unrealized and outside the founder's limits. Journal: open positions on eToro against OPEN journal trades both ways (record the entry / record the exit). Without keys each place says so (browser test). Fixed: a journal-load race in the tilt guard (status set before the body was parsed). Not built: reconciliation with eToro closed-trade history (endpoint not in the client; needs the keys and the API documentation). npm run check 364/364, terminal 178/178, Chromium 40/40 | B02, B03, B04, B05, U04 |
| C157 | `f9633f2` | Sweep 5 voice control (docs/omega/VOICE-CONTROL.md). Founder's watch: Kepler S25 — the only listing found describes a wellness watch (activity, sleep, heart rate, blood pressure, calls, phone notifications) with no app platform or browser found, so it cannot command the TV; it can show iPhone notifications (no free private iPhone notification route yet: founder decision). Built: voice devices for Siri Shortcuts (migration 012 voice_devices; 32-byte tokens shown once, SHA-256 at rest, constant-time check, 90-day expiry, max 4, 30 requests/min, revocable; scopes control+status, snapshot only with --snapshot), a fixed phrase list (no model) for market, timeframe, layout, explicit page phrases, clear alerts, sound, snapshot, status; /api/voice/command and /api/voice/status are the only routes a voice token reaches from the home network, management is TV-only; commands share the TV's pairing queue, which the TV now polls whenever it runs and to which it reports its selection; new view commands SELECT_WORKSPACE, ACK_ALERTS, SOUND, SNAPSHOT (a phone may not send SNAPSHOT; the TV page performs the local snapshot). genesis.sh voice new/list/revoke. Also: the cockpit chart header stays one row (long pattern chips shortened, full text on hover) after a long synthetic pattern name cut the chart to 358 px; the tape panel may shrink so the news desk keeps room. npm run check 370/370, terminal 178/178, Chromium 41/41 | U02, U01 |
| C158 | `c17ed67` | Stock order flow (founder: yes), off until genesis.sh stock-flow on, which needs the latest resource probe to have passed at the current symbol count (--force is the founder's override). With it, the Alpaca stream also subscribes to IEX quotes (memory only, never stored); each live regular print (volume-eligible conditions) takes its side from the prevailing IEX quote: at or beyond the ask a buy, at or beyond the bid a sell, otherwise the midpoint side; exactly at the midpoint, with a quote older than 1 s or one that came after the trade, the side stays unknown; one-sided or crossed quotes are not used. The same order-flow engine as Coinbase gives the stock tape, delta/CVD, spread badge and absorption, labelled 'IEX only; side from the prevailing IEX quote (approximate)', spread basis 'IEX quotes: one venue, not the NBBO'; corrections and cancels are not removed from this display. The tick-rule self-check applies. Spread basis is now carried per quote (Coinbase or IEX), and the eToro premium names its venue. Voice status gains short fields for a small screen (instrument, last, change60m, state, spread, nextRelease); the founder reports having reverse-engineered the Kepler S25 and will connect it through the voice-device API. npm run check 373/373, terminal 178/178, Chromium 41/41 | S07, U01, U02 |
| C159 | `8768b01` | iPhone notifications (founder decision 1 Dec: yes; docs/omega/NOTIFICATIONS.md). New warning/critical corner alerts on the TV (loopback only) are relayed through ntfy (default https://ntfy.sh, a free public third-party relay; https origin enforced) to a random 24-character secret topic, shown by the free ntfy iPhone app and mirrored by the Kepler S25. Text is built from the alert key, never its text: minimal by default ('Market alert on the TV'), named on request (symbol and a fixed label, no numbers); never prices, account, position or journal data. At most 6 an hour, the same alert once per 30 minutes, PUSH_DELIVERY receipts without text, a notify line in genesis.sh status; genesis.sh notify on [--named]|off|test. Not yet received on the founder's iPhone. npm run check 377/377, terminal 178/178, Chromium 41/41 | I06, U02 |
| C160 | `cad508d` | docs/omega/PRODUCT-COMPLETION-PLAN.md: founder source pack (24 Nov snapshot) compared with project-sources (same word content) and with the terminal at `8768b01`; remaining product work ordered as sweeps 6-10 plus acceptance work | all |
| C161 | `f3be48e` | Sweep 6 pre-trade check (source: Personal Pre-Trade Terminal Checklist, 30-second rule) in the cockpit bottom bar: stop and target with the founder's minimum R:R; target clears the founder's net target after the founder's own round-trip cost assumption at the founder's leverage; venue or eToro spread as a share of the stop; market open and feed live (synthetic is never live); no scheduled release inside the founder's window (earnings not tracked); within the losing-streak limit from the journal; no overlapping eToro position (unknown without keys); overnight cost unknown until eToro fees. PASS / FAIL / UNKNOWN, failed first, nothing passes without a threshold; only the constitution's +5% net target is prefilled; labelled not advice. npm run check 377/377, terminal 181/181, Chromium 42/42 | U04, U01 |
| C162 | `fc2b154` | Sweep 7 volume and catalyst alerts. radar/volume-signals.js on each market's closed 1-minute bars: RVOL = mean volume of the last 5 minutes over the median minute of up to the 120 before (30 needed; equities only within the current NYSE regular session; unknown with a gap in the last 5 minutes or when the latest bar is over 3 minutes old); surge at RVOL 3, breakout = close beyond the prior 60-minute range, volume-confirmed at RVOL 2. Market-corner alerts and push labels ('volume surge', 'volume-confirmed breakout') on live or synthetic markets, RVOL in the strip and a founder-floor row in the pre-trade check. EDGAR: insiders' Form 4 reports (XML document under a stylesheet folder; an unaddressable insider row is skipped alone) and 8-K item numbers, with Item 2.02 titled as an earnings release only for filings accepted from 2 Dec 2026 so no stored record is revised. Not built: trading halts (Nasdaq Trader halt RSS is free, once a minute, but its terms PDF could not be read from this session; founder must read and accept first). npm run check 383/383, terminal 182/182, Chromium 42/42 | I01, I06, S07, U04 |
| C163 | `fe9c333` | Sweep 8, Intelligence Bureau sources from the founder's Master Codex (2 Dec). New official feeds: Fed Board speeches (id federal-reserve:speeches, Fed rights policy, so a Fed revocation purges them), Bank of England news (statistical notices excluded; re-dated old pages tagged as updates) and Bank of Japan releases (http links accepted only as the same https path). A fixed relevance rule (genesis-central-bank-relevance/1) keeps routine items as quiet context: no notification outbox, no market observation window, tag 'quiet context', never Tier-1 in the catalyst wire. GDELT DOC 2.0 news mentions (radar/media-mentions.js): one English query every 15 minutes for the six tracked markets; a headline must name the market; first-seen times more than 5 min ahead of receipt are quarantined; each URL recorded once as MEDIA_MENTION evidence (UNVERIFIED, training_eligible false, GDELT citation); syndication families, and a per-market last-hour pace shown only after 6 h of polling while the feed is current. Intelligence page 'In the news' panel; Sources page 'Coverage' tab and `genesis.sh sources`: radar/source-catalog.js gives all 39 Codex and connected sources a decision (9 connected, 5 founder-enabled, 8 need a free key, 4 founder terms, 1 partly built, 5 later, 5 held, 2 excluded) with live poll health. Terms read on 2 Dec: GDELT (open, citation), Bank of England (personal non-commercial), Bank of Japan (non-commercial, credit), FRED (free key, notice, copyrighted series excluded; adapter not built). Feeds for Fed speeches, BoE and BoJ were fetched live in the dev sandbox and parsed by the adapters; GDELT replied HTTP 429 from the shared sandbox address, so its JSON shape is from its documentation until the TV's first poll. The Codex's research bundle was rejected by the offline intake (created_at 05:02Z after receipt 03:27Z; no clock repair). npm run check 394/394, terminal 182/182, Chromium 43/43 | I01, I02, I03, I06, S02 |
| C164 | `625b105` | Guardian v2 folded into the one terminal (founder asked for the side projects finished, 3 Dec; constitution v1.1 section 4 forbids new named projects without an amendment, so the rights-clear parts go into existing gates). Pre-trade gate (terminal/pretrade-gate.js) gains three rows on the founder's own thresholds: invalidation outside the current bid/ask (eToro quote when bound, else the venue's best bid/ask), related open exposure (open positions from eToro and the founder's journal, counted once; same-direction positions with measured \|ρ\| ≥ 0.5 against the founder's limit; a position without measured co-movement is UNKNOWN, never assumed unrelated), and gap risk (crypto 24/7; shares: time to the NYSE close and the shut period after it, and an earnings window). The overlap row now also reads the journal. radar/earnings-cadence.js: from each SEC submissions poll, the company's Item 2.02 releases give an estimated next window (last release + min/max of the last four 60–120 day gaps), stored once per release as EARNINGS_CADENCE evidence (ESTIMATE_FROM_FILING_HISTORY_NOT_A_CALENDAR), served with /api/genesis/investigation as UPCOMING, IN_WINDOW, OVERDUE or NOT_KNOWN. Journal OPEN records keep the gate as the cockpit showed it (REPORTED_BY_COCKPIT: counts and rule ids; malformed is NOT_CAPTURED); the summary groups outcomes by ALL_PASSED, CHECKS_OPEN, CHECK_FAILED, with thin-sample wording, never relabelling a past decision. Side-project map: PRODUCT-COMPLETION-PLAN.md section 6. Not verified on the TV; the earnings window has not yet been computed from a live SEC reply. npm run check 399/399, terminal 186/186, Chromium 43/43 | U04, B04, S07, I01 |
| C165 | this commit | Sweep 9 REPLAY (founder: "Do sweep 9", 3 Dec). A separate read-only process (scripts/replay-radar.js; `genesis.sh replay start [UTC time]`, port 8816 on the TV, loopback only) opens the live evidence store with SQLite readOnly (writes throw; DEVELOPMENT/fixture stores refused by application_id) and serves only /replay.html and /api/replay/{view,state,control}; every live, account, journal and write route answers 404 there, and the live runtime does not serve the replay page. radar/bars-at.js: bars as known at a moment T, a bar shown only when a closed revision was first stored at or before T (later corrections walk back to the revision then current; bars stored late are absent before their storage time; a bar closed by a trade received 50 ms after T is not shown at T). The same boards and synthesis run at the frozen T: sentinelMarketView, the pressure and attention boards, equity bars, episodes (latest revision recorded by T), official releases (as_of T), news mentions and source-poll staleness are all read as of T; the investigation cache is bypassed in REPLAY so a later bucket cannot leak. Clock: play/pause, speeds 1/10/60/300/900x, steps ±1 min/15 min/1 h, seek, clamped to the stored span, stops at the end. Labelled REPLAY in every payload, ticker state and screen; not replayed and said so: order flow and quotes (never stored), eToro, notifications, pre-trade check and journal. Found through the replay page and fixed: a pre-existing live bug since d7b9c58 where a relevant pattern with no decided sample (no interval) made the whole Genesis synthesis throw for that market; regression test fails before, passes after. Not a backtest and no strategy evaluation (FEAT02 frozen); independent labels can now be built by stepping through stored sessions, none built yet. Not run on the TV. npm run check 406/406, terminal 186/186, Chromium 46/46 | S09, S04, I02, U03 |
erification at `c8b570e` (Node 22.23.5 here): `npm run check` 272/272 + ESLint; terminal 160/160; Chromium 31/31
(two web servers: fixture and DEVELOPMENT); pinned TA-Lib suite `tests/terminal_analysis` 17/17 OK in a venv rebuilt
from `requirements/terminal-analysis.txt` (Python 3.12, TA-Lib 0.6.8). DEVELOPMENT smoke: health, snapshot,
opportunities (3 ranked, equities ineligible outside the session), pressure, analysis (GENESIS_JS) and synthesis
served; screenshots reviewed in light and dark at 1920×1080.

Open: live TV evidence for `01a3705`+ (Coinbase persistence, IEX trades in a regular session), the 25 unresolved
guide entries, independent review of convention definitions and synthesis rules, persistence of synthesis history,
eToro credentials, physical devices, 72-hour soak. Crosswalk at `c8b570e`: 209 rows; P = 0/47, X = 0/47, remaining
47/47 (118 TESTED_CONTROLLED, 38 IN_PROGRESS, 27 OPEN, 17 BLOCKED, 5 VERIFIED_LIVE, 4 IMPLEMENTED_UNVERIFIED).
