# Project Oracle handoff for Claude Code

**Normative MVP authority:** read [MVP-CONSTITUTION.md](MVP-CONSTITUTION.md) first. The 47 top-level gates and mapped original-source subrequirements govern all sessions; this handoff describes implementation progress, not permission to shrink scope. The constitution and agent entrypoint commits are documentation-only; C53 remains the last inspected engineering checkpoint until actual new implementation evidence is recorded.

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
