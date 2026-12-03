# Project Oracle handoff for Claude Code

**Normative MVP authority:** read [MVP-CONSTITUTION.md](MVP-CONSTITUTION.md) first. The 47 top-level gates and mapped original-source subrequirements govern all sessions; this handoff describes implementation progress, not permission to shrink scope. The constitution and agent entrypoint commits are documentation-only; C53 remains the last inspected engineering checkpoint until actual new implementation evidence is recorded.

## Latest: C165 (3 December 2026), sweep 9 REPLAY

- Built: `genesis.sh replay start [UTC time]` opens the live evidence store read-only in a separate process on
  http://127.0.0.1:8816 (TV only, loopback). It shows chart, markets, attention ranking, Genesis synthesis, official releases and
  news exactly as they were known at the replayed moment; play, pause, speed, step and seek. The live runtime keeps running.
- Not replayed (and labelled so): order flow and quotes, eToro, notifications, pre-trade check, journal.
- Fixed on the way: Genesis synthesis failed for a market when a pattern had no decided sample yet (live bug since d7b9c58).
- Verify on the TV after `genesis.sh update <sha>`: `genesis.sh replay start`, open http://127.0.0.1:8816, press Play, then
  `genesis.sh replay stop`. Record if the page is slow (the footer shows compute ms; over 2000 ms is flagged).
- Next build: sweep 10 session view; independent labels (S09) can now be drafted in REPLAY by a reviewer, not by the coding agent.

## C164 (3 December 2026), Guardian v2 checks in the pre-trade gate

- The founder asked for Cascade, Lattice, Guardian and the other side projects to be finished. Constitution v1.1 section 4 forbids new
  named projects without a founder amendment; their rights-clear parts go into the terminal instead. Map and blockers:
  PRODUCT-COMPLETION-PLAN.md section 6.
- Built: gate rows for stop vs bid/ask, related open exposure (measured ρ, journal + eToro) and gap risk (NYSE close/weekend,
  earnings window estimated from SEC Item 2.02 filings); journal keeps the gate state at entry and groups outcomes by it.
- Verify on the TV after `genesis.sh update <sha>`: select NVDA.IEX, open Pre-trade check rules, set "Earnings window days"; the
  gap row should name an estimated earnings window within a few minutes of the next SEC poll (needs GENESIS_SEC_CONTACT). If it
  stays "earnings date not known", record it.
- Still blocked: Lattice (second venue terms), Cascade (derivatives data terms), Verity live (eToro keys), Firstlight and
  Guardian evaluation studies (FEAT02).

## C163 (2 December 2026), sweep 8 Intelligence Bureau sources

- Founder's Master Codex mapped item by item: docs/omega/PRODUCT-COMPLETION-PLAN.md section 5; live map on Sources → Coverage and
  `genesis.sh sources`. New: Fed speeches, Bank of England, Bank of Japan, GDELT news mentions (unverified media, never a signal).
- Verify on the TV after `genesis.sh update <sha>`: `genesis.sh sources` shows boe-news, boj-whatsnew, federal-reserve:speeches and
  gdelt-doc as `ok` within 15 minutes; the Intelligence page "In the news" lists headlines for BTC-USD. If gdelt-doc shows
  LAST_POLL_FAILED (HTTP 429 or a parse error), record it: the JSON shape is unverified until then.
- Founder decisions waiting (in order): FRED free key, Finnhub or FMP free key (earnings calendar), eToro keys, one second crypto
  venue (Binance or Kraken terms), Reddit/Stocktwits terms. Re-export the Codex bundle with its true UTC creation time.
- Next build: sweep 9 REPLAY (independent labels need it), then sweep 10 session view; sweep 11 adapters once keys exist. (Sweep 9 built in C165.)

## Session: C149–C150 (29–30 November 2026)

- C149 hurdle reality check (Intelligence → Execution plan): how often the instrument touched the plan's move within 4h/1d/3d/1w.
- C150 founder trade journal (Portfolio; `genesis.sh trade open|close|summary|list|void` from Termius): real trades scored against +5% net.
- Founder request of 30 Nov for millisecond trading: not achievable on this hardware/network/manual-eToro path and order placement is outside
  the constitution (read-only, no broker writes). Recorded as a founder expectation, not a gate change. Speed work stays on measured
  receipt-to-display latency (B1) and decision support.
- C151–C153: sweep 1 of docs/omega/COCKPIT-SWEEPS.md built into the Radar page (OLED cockpit, sessions, countdown, strip, regime,
  alert corners, presets 1-3, position size, tilt guard, snapshot key S, Tier-1 wire, divergence, stop clusters). Not yet seen on the TV.
- C154: sweep 2 order flow for Coinbase (tape, large prints, delta/CVD, absorption, side self-check, spread; depth behind
  `genesis.sh depth on`). Ticker/depth on separate sockets; authentication need is detected at run time (REJECTED with Coinbase's text).
- C155: sweep 3 market internals (macro proxies, sector heatmap, z15 alerts, RS vs SPY and vs BTC); symbols grow only through
  `genesis.sh internals macro|sectors` after a passing `genesis.sh probe 10` at the current size.
- Next (founder, US hours 14:30-21:00 UTC): `probe 10` → `internals macro` → `restart` → `probe 10` → `internals sectors` → `restart`.
  Then equity quotes for equity order flow, sweep 5 (watch model).
- C159: iPhone notifications via ntfy (founder: `genesis.sh notify on`, subscribe in the ntfy app, `restart`, `notify test`).
- C158: stock order flow behind `genesis.sh stock-flow on` (probe-gated) and watch-ready status fields; founder is connecting the
  Kepler S25 through the voice-device API (docs/omega/VOICE-CONTROL.md section 4).
- C157: sweep 5 Siri voice control (founder: `genesis.sh voice new iPhone` then the Shortcut in docs/omega/VOICE-CONTROL.md).
  Kepler S25 shows iPhone notifications only; a private notification route to the iPhone is a founder decision.
- C156: sweep 4 wired ahead of the eToro keys (founder: not ready). When the founder runs `genesis.sh etoro-key` + `restart`, verify on the TV:
  Tape eToro line (spread, premium, eligibility), calculator equity button, tilt open P&L, journal reconciliation; then mark B02/B03/B05 evidence.

## Previous session: C126–C148 (26–28 November 2026)

- **Latest tested application checkpoint:** C138 `d9d6d17` (genesis-synthesis/2 with pattern history base rates). Founder TV ran `030f2d2`
  with Coinbase `"live":true` after the clock-tolerance fix (TV measured 2.4 s behind Coinbase; a direct socket received 440
  matches and 87 heartbeats in 30 s while Genesis rejected every heartbeat at the 2 s bound).
- **New capability:** `genesis.sh update` keeps the TV awake and shows test progress; chart Clean/Full presets, no overlay
  flashing, labels in a tag column with pattern names above patterns (founder-approved look); live push of stored trades
  (`/api/stream`, B1) with two-part latency in `genesis.sh status`; Coinbase intake drains every 1 s; clock monitor
  (`HOST_CLOCK_OBSERVATION`) and a fixed 8 s host-clock tolerance.
- **Gap analysis (28 Nov):** docs/omega/GAP-ANALYSIS.md measures the MVP against the audits, vision and sources. Largest gaps: eToro key pair (14 rows), an independent reviewer and curated labels (19 rows, precondition for any pass), the pinned 72 h soak, OIB news/analyst sources, a REPLAY mode, physical-device acceptance, a global trial registry (MASTER AUDIT finding 1).
- **Ready for the next external step:** `docs/omega/EVALUATION-PROTOCOL.md` (PROPOSED; an independent reviewer writes labels, then `scripts/evaluate_alerts.mjs`), and `genesis.sh soak start` then `soak report` for the pinned 72 h run. Both measure only; neither passes a gate.
- **Founder decisions 27 Nov:** Langfuse approved (structural traces only; needs the founder's free Langfuse Cloud keys via `genesis.sh langfuse-key`,
  then `attest-export coinbase` and `langfuse-test`); the five duplicates are removed (recorded in the register); a second exchange will be chosen
  (Kraken proposed, terms still to be read; CCXT is 72 MB so the TV would use a native client); eToro keys via `genesis.sh etoro-key`; SEC contact via
  `genesis.sh sec-contact`. Open: T14/T16 answers, eToro quote retention decision, Hook Reversal and Bullish Vanguard definitions.
- **TV next:** `genesis.sh update <latest>` then `genesis.sh status`: read the `push:` and `clock:` lines (B1 p95 and the
  measured offset) during US hours and while crypto trades.
- **Next slices:** S07/S09 comparison harness at matched alert burden (needs independent labels from the founder or a
  reviewer, never the agent); Hook Reversal (founder to choose a definition) and Bullish Vanguard (needs a definition); independent
  review of the 44 convention definitions; eToro once the founder creates a read-only key pair. I05 equity
  windows are implemented (C135): the live I05 demonstration needs a fresh release in US regular hours (e.g. an FOMC
  statement at 14:00 ET) with the TV running; check Intelligence for SPY.IEX/QQQ.IEX responses.

## Previous session: C117–C123 (26 November 2026)

- **Latest tested application checkpoint:** C124 `f36ba9e`. C125 is documentation and the crosswalk.
- **New capability:** genesis-market-intelligence/1, genesis-synthesis/1 (`/api/genesis/investigation`),
  genesis-session-patterns/1, emerging formations and triangles, chart overlays (formations, VWAP, liquidity), the
  Intelligence page on the synthesis, and DEVELOPMENT mode (`GENESIS_MODE=DEVELOPMENT`, or `genesis.sh dev` on port
  8815 beside live).
- **TV:** deploy `f36ba9e` with `genesis.sh update f36ba9e94719e1c3e1355658d8e5619644f38a7d` (it includes the `01a3705` Coinbase persistence fix).
- **Next slices:** the remaining
  25 guide entries (rare candle variants first, in the Python registry and the JS engine); I05 equity response windows;
  independent review of the convention definitions and synthesis thresholds.

## Previous session: C112–C116 (25–26 November 2026)

- **Latest tested application checkpoint:** C115 `2a396a9`. C116 is documentation and the crosswalk.
- **TV:** the founder runs `01a3705`'s update; its focused tests stalled while Termius was suspended, and a direct
  rerun was in progress. Next TV step: finish `genesis.sh update 2a396a9…` (includes the 01a3705 fixes) with the iPhone
  awake and `termux-wake-lock` held, then check `"live":true` for Coinbase and, in the regular session, IEX trades.
- **Patterns:** `radar/pattern-structures.js` resolves 20 guide entries (map unresolved 52 → 32); the TV now gets a
  labelled GENESIS_JS analysis panel without Python.
- **Next slices:** equity gap/ORB rules on the NYSE session basis (S05.06), I05 equity response windows, the remaining
  rare candle variants, independent review of the 18 convention definitions.

## Previous session: C106–C111 (25 November 2026)

- **Latest tested application checkpoint:** C110 `00d26fb`. C111 is documentation and the crosswalk only.
  - Branch `claude/oracle-genesis-terminal-resume-baoojd`. It still fast-forwards from PR #103.
  - Do not merge to main.
- **Live runtime here: stopped.** The pinned worktree `a695290` ran on 127.0.0.1:8814, using the private store at
  schema 11. The application code is identical to `00d26fb`; the later commits changed only `scripts/termux/genesis.sh`.
  - It ran from about 12:48 to 14:48 UTC, when the session's 2-hour background-task limit stopped it.
  - Its log shows nothing after the startup lines.
  - It was not restarted, because continuous operation belongs on the TV and this container is ephemeral.
  - While it ran, Coinbase was live. Alpaca was enabled with no key, so it stayed `CREDENTIALS_UNAVAILABLE` with
    rights closed.
- **TV deployment, founder-reported (25 November 2026, from Termius screenshots):** commit `ea74940` on the founder's
  TV (Termux, Node 24.17, ARMv7).
  - Install, build and all 34 focused tests passed on the TV. It was the first Node 24 / Android ARMv7 run.
  - `00d26fb` had failed one test there: "bounded cost", where 20,000 prints took 57.8 s. That is fixed in `ea74940`.
  - The founder attestation recorded retain and derive (evidence `e8a8bee92701…`).
  - The Alpaca stream reached `SUBSCRIBED` during the extended session, with 0 trades, RSS 63 MiB, CPU 2.5%,
    WAL 2.7 MiB.
  - Still open: received regular-session trades, closed IEX bars, a recorded gap and the 5-symbol probe. The next
    regular sessions are Friday 27 November 14:30–18:00 UTC (early close) and Monday.
  - Health showed `live:false` for Coinbase at that moment. Recheck it.
- **TV sequence re-checked (25 November 2026, docs only):** a scratch clone of `00d26fb` on Node 22, with an isolated
  HOME and no key.
  - The preflight run before `update` fails with `ERR_MODULE_NOT_FOUND`. It imports the news parser packages through
    `alpaca-worker.js` → `coinbase-stream.js` → `poller.js` → `news.js`.
  - In the runbook order (update → stop → preflight → start) it installed, built, passed the focused tests and started.
    `status` worked, and the log had no errors.
  - `rollback` has no earlier commit on a first deployment.
  - The first CPU reading after a start covers startup, so the probe must wait at least 5 minutes after a start.
  - This sandbox's safety check blocked downloading a Node 24.17.0 binary for a local rerun. The TV's own `update`
    will therefore be the first run on Node 24 and on Android ARMv7. The lockfiles do include the
    `@esbuild/android-arm` and `@rollup/rollup-android-arm-eabi` packages.
- **eToro OAuth (C106 `e9d47ef`):** built, not live. It waits for the founder's private virtual desktop. The API-key
  path is unchanged.
- **Issue #105 (Alpaca IEX US equities):** built and tested under controlled conditions. It is not live-verified.
  - Runbook and copy-paste Termius commands: [ALPACA-105.md](ALPACA-105.md).
  - Founder actions, in order:
    1. Pin `00d26fb` on the TV.
    2. Run `genesis.sh update 00d26fb…`.
    3. Run the preflight with `--online`.
    4. Run `genesis.sh attest`. This is your rights decision; only you can make it.
    5. Open the Terminal and use the IEX picker during 14:30–21:00 UTC.
    6. Pair the iPhone.
    7. Run the probe at 5 symbols before adding more.
- **Next slices, by dependency:**
  1. Live #105 evidence from the TV: receipts, closed bars, a recorded gap, the probe.
  2. News-to-market (I05) equity response windows on IEX bars.
  3. Official condition-code matrix review.
  4. Calendar years after 2027.
  5. eToro OAuth live check once the founder has the desktop.

## Previous session: C54–C104 (24–25 November 2026)

- Latest tested application checkpoint: C103 `c2a152d`. C104 only
  regenerated the crosswalk; it is a documentation commit.
- Live runtime (actual): the pinned worktree at `c2a152d` on
  127.0.0.1:8814 with the private store at schema 11. Workers: analysis,
  attention, bounded Polars audit (`GENESIS_AUDIT_PYTHON`).
- Earlier runtimes (C57 `eca4306`/`76a6ec5`, C78 `15f6875`, C79 `60d35b1`,
  C86 `a24596d`, C91 `4000529`, C94 `5f026a1`, C99 `f41eceb`) are superseded.
- Branch: `claude/oracle-genesis-terminal-resume-baoojd`. It started from
  PR #103 head `5e2d20a` and merged the founder's docs-only head `0e20204`
  (`fb09793`), so it fast-forwards from the integration head. This session
  did not push the integration branch. After founder review, run
  `git merge --ff-only origin/claude/oracle-genesis-terminal-resume-baoojd`
  on `integration/genesis-terminal-omega5`.
- Details: [CHECKPOINT.md](CHECKPOINT.md) C54–C104.
- Phone pairing: start the Terminal with `GENESIS_LAN_HOST=<this computer's
  private 192.168/10/172.16-31 address>`, open Settings on the TV, press
  Start pairing, then on the iPhone open the Terminal's private address
  and type the six-digit code within two minutes. Without `GENESIS_LAN_HOST` nothing listens beyond loopback.

New in C78–C87:
- Capped urgent attention delivery (migration 011, rollback ledger).
- Chart structure: POC, value area, auto S/R and zones.
- Guide Part VIII setup follow-through, invalidation and time decay.
- Conditional scenarios in a labelled projection region.
- One shared selected asset across every view.
- OIB claim verification and development lifecycle.
- Evidence-grounded brief.
- Bounded runtime Polars bar audit.
- eToro credential preflight
  (`node --use-env-proxy scripts/etoro-preflight.mjs [--online]`).

Runtime version gap: every result is on Node 22.23.5; Node 24 (the
declared engine) has not been run.

Objective 3 technology stage (C68–C77): every T01–T20 role has a T21
record in [technology-register.json](technology-register.json), rendered in
[TECHNOLOGY-REGISTER.md](TECHNOLOGY-REGISTER.md) and on Sources >
Technology. Separate counts: 2 active product packages, 2 reference
invariant sets, 2 isolated research tools, 5 evaluated and not adopted,
4 held references, 5 blocked. Founder dispositions needed: approve or
reject the held/reference roles for T11, T17, T18, T19 and T20. Blocked
on external inputs: T03 (a permitted Langfuse instance), T04
(GENESIS_SEC_CONTACT), T06 (a rights-cleared secondary venue), T14
(hosted TraderWAI terms and fees), T16 (the intended Market Data MCP
upstream). Rebuild with `python3 -I scripts/build_technology_register.py`.

Founder source library: `docs/omega/project-sources/` (extracted text, founder
commit `0e20204`); originals stay in the founder's archive. Still missing: the Unified
Trading MCP Blueprint (`8ae9dbfe…`), the seven-source pattern reference
collection and the Drive UX, SLO and Data/eToro documents.

Cloud-session launch (the personal environment `AION Oracle Genesis
Terminal` allows the Coinbase, Fed, SEC, BLS, BEA, ECB and eToro hosts):

```sh
git worktree add /tmp/genesis-run <exact-commit>   # pin the runtime code
cd /tmp/genesis-run && npm ci && npm ci --prefix terminal && npm run build
umask 077
GENESIS_MODE=LIVE_INTELLIGENCE GENESIS_PORT=8814 GENESIS_COINBASE_LIVE=1 \
GENESIS_DB=/private/path/genesis.sqlite \
GENESIS_ANALYSIS_PYTHON=/path/to/.local/terminal-analysis/bin/python \
node --use-env-proxy scripts/unified-radar.js
```

The cloud container is ephemeral and cannot host the 72-hour soak. Use the
founder's private host for that, with the same pinned-worktree procedure.

Next dependency-critical slices, in order:

1. Founder actions that unblock the most gates:
   - Provision the eToro read-only `apiKey`/`userKey` file, then run the
     preflight (B01–B06, S01.02, U04.03, the four unavailable matrix rows).
   - Set `GENESIS_SEC_CONTACT` (I01.01, I01.11, T04).
   - Supply the missing specifications.
   - Designate an independent reviewer for the crosswalk; no gate can pass
     without one.
   - Run the suites under Node 24 on the private host.
2. GUI: founder visual review of the five live pages against the masters;
   Portfolio detail once eToro is bound; settings beyond theme; secure QR
   pairing (U02.01); wire urgent attention interruptions to the outbox.
3. Engineering, unblocked now (in order):
   - Clock-uncertainty bound per observation (S02.02).
   - Coverage counts for eligible/monitored/stale/unavailable (S01.06).
   - Explicit delayed/stale/offline/replay labels audit (U01.07).
   - Full deterministic replay coverage report (S09.03) and the
     fault-injection suite (S09.04).
4. Scientific: freeze independent labels and the matched-burden protocol
   before any PR #89 comparison (S07.08, S09.05).

Continue the three founder MVP objectives on `integration/genesis-terminal-omega5`
in `kalashgit/AION-GENESYS`. Start at the current exact head of
draft PR #103. Pull fast-forward only. The retained foundation is PR #103
at `1167c1fc45efe9b72831e8506ca4fcb2f22ca367`. Main stayed at
`849b80191d747607ac26490161e9c0328dca4daf`. Keep one Terminal and one
authoritative store. Preserve FEAT02, PR #89's comparison detector and
negative research evidence. Maintain zero additional spend. The operator
must explicitly approve any merge to main. [Active draft PR](https://github.com/kalashgit/AION-GENESYS/pull/103)

Read [AGENTS.md](../../AGENTS.md), [the Lab skill inventory](../../SKILLS-INVENTORY.md),
the [requirements matrix](MVP-REQUIREMENTS.md), [checkpoint evidence](CHECKPOINT.md),
the [source register](source-register.json) and the [20-technology register](TECHNOLOGY-REGISTER.md).
The attachment hashes in the requirements matrix identify the controlling
Sentinel, OIB, source, pattern, broker and technology documents. Request or
restore those same documents if a new workspace lacks the original
attachments. The current workspace extracted text is under
`/workspace/scratch/oracle-specs`. Keep licensed source text and private
database contents out of the repository.

## Run and verify

```sh
git fetch origin
git switch integration/genesis-terminal-omega5
git pull --ff-only
npm ci
npm run check
npm --prefix terminal test
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
python3.12 -m venv .local/terminal-analysis
.local/terminal-analysis/bin/python -m pip install -r requirements/terminal-analysis.txt
.local/terminal-analysis/bin/python -m unittest discover -s tests/terminal_analysis -v
python -m unittest discover -s tests
```

Use a Chromium installed on the host or Playwright's pinned browser.
The I01 Oracle suite expects exactly 11 cases under `tests`. Terminal
analysis tests live in their dedicated subdirectory. Use [the PR Checks
tab](https://github.com/kalashgit/AION-GENESYS/pull/103/checks) for the
latest exact-head hosted evidence. C37 passed 13 checks and skipped three
frozen jobs.

For an owner-only live run, use a private path with sufficient space and
the active analysis interpreter. The prior workspace used port 8814 and
retained evidence under the directory named by
`/workspace/scratch/oracle-specs/live-db-dir`. That filesystem may be
absent in a new workspace. Use the same authoritative database only when
the existing host and custody are available. Use the default synthetic
mode for a clean fixture run.

```sh
npm run build
umask 077
export GENESIS_MODE=LIVE_INTELLIGENCE GENESIS_PORT=8814 GENESIS_COINBASE_LIVE=1
export GENESIS_DB=/path/to/private/genesis.sqlite
export GENESIS_ANALYSIS_PYTHON="$PWD/.local/terminal-analysis/bin/python"
node --use-env-proxy scripts/unified-radar.js
```

## Remaining release gates, in dependency order

1. **Sentinel and OIB live acceptance.** The runtime has real Coinbase
   BTC, ETH and SOL receipts and actual Fed, SEC, BLS, BEA and ECB inputs.
   Natural Coinbase market episodes reached OIB and the Terminal. The
   ETH case received a live correction, and the Terminal's Evidence
   button exposes the retained revisions and linked findings. The C33
   replay matched 47,678 retained trade receipts and 30,632 bar
   revisions across two passes and the live projections. It includes
   detection and notification state. Technical attachment lineage
   remains outside that comparison. Run
   `node scripts/verify_sentinel_live_replay.mjs "$GENESIS_DB" ETH-USD 25000`.
   The initial live hash chain covered 3,413 newer receipts. Complete the
   full deterministic and fault gates, broader detector coverage and
   bounded venue-qualified confirmation. Compare against frozen PR #89
   with independently labeled, identical time-visible inputs. Measure
   delay, recall, false attention, duplicates, recovery and resources.
   The workspace interrupted the exact C48 window. The new isolated C51
   runtime began its prospective window at `2026-11-24T12:06:26.000Z`.
   Verify duration and actual capacity after `2026-11-27T12:06:26.000Z`
   only if the window stayed continuous. The isolated worktree avoids
   analysis code being reloaded from a changing implementation checkout. The pre-C37 workload projected about 11.6 GiB. C37 reduced a
   bounded replay by 56.2%, and the production storage envelope still
   needs measurement. The app defaults to a 2 GiB evidence cap. Set `GENESIS_EVIDENCE_MAX_MIB` only against verified
   available capacity. Evaluate SQLite single-host durability against
   the PostgreSQL deployment requirement. Existing WAL tests cover
   contention, process kills, disk pressure and atomic outbox. Production
   recovery, performance envelope and failover are still open.

2. **OIB coverage and reverse live pathway.** Observe a genuinely fresh
   authorized release affecting a tracked asset through the existing
   five-minute post-receipt window. Historical BEA intake correctly
   opened zero windows. Confirm a measured response appears in the
   Terminal with basis, time bounds and causal abstention. Owned tests
   cover both directions. Obtain a working `GENESIS_SEC_CONTACT` for
   issuer EDGAR and Company Facts. The workspace Company Facts probe
   returned HTTP 403. Complete eligible news, crypto, cross-asset and
   sentiment sources, claim triangulation, deduplication, retractions,
   source-provenance and alert evaluation. Measure the targets in OIB V2.

3. **Bind the actual eToro credential.** The founder confirmed
   authorization. Their connector returned successful real account and
   market reads. Its credential is scoped to the connector. The founder
   agreed to provision the server credential, and its path is pending.
   Use `GENESIS_ETORO_CREDENTIAL_FILE` for a private file owned by the
   Terminal service account with mode 0600. The documented streaming
   mechanism requires the actual read-only key pair with `apiKey` and
   `userKey`. A dedicated read-only bearer can verify REST. Keep all
   credentials out of chat, logs and GitHub. Enable
   `GENESIS_ETORO_QUOTE_CUSTODY=ALLOW` only where the actual rights cover
   retention and deterministic use. Verify revalidation, reconnection,
   available account and position fields, portfolio, history, quotes,
   eligibility, read-only cost estimates and measured broker responses
   inside the Terminal. The real transport
   opened, while authenticated streaming, account binding and live
   custody await host credentials. The reviewed catalog has no public
   market-session schedule route.

4. **Finish compatible technology and mathematical scope.** TA-Lib and
   talipp already run in the chart and durable technical worker. C47 has
   85 entries with a pattern filter and explicit technical context. The
   retained Coinbase historical and broker bid chart paths share the worker. Complete canonical coverage from
   the full guide for additional compatible variants. Keep session-based,
   harmonic and transformed-bar rules gated on their required data and
   definitions. Resolve product candidates according to the authoritative
   register. Prioritize actual function, licensing, pins and end-to-end
   evidence. FinanceToolkit has a native same-filing ratio path pending
   live issuer access. Langfuse still needs a reviewed existing authorized
   project or local receiver. Polars and Lightweight Charts were tested
   for specific overlaps. Backtrader MCP is installed and exercised in
   isolation. Keep all held, research-only and reference roles within their
   documented scope.

The last fully green hosted head was C43. Subsequent hosted jobs were
blocked before starting by the repository's GitHub billing or spending
limit. Preserve zero additional spend and use local regressions until
the existing hosted allowance is available.

Record verification after each change, commit through the existing
branch, update the consolidation manifest and draft PR, and keep the
three acceptance objectives open until the corresponding live evidence
exists.
