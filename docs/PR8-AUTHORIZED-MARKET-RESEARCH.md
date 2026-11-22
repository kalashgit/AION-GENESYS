# PR8 — rights-aware historical strategy evaluation

**Delivered status: VERIFIED BLOCKED PATH. REAL_EVALUATION_NOT_EXECUTED.**
No new real market dataset was fetched, imported or scored. No real provider rights
were approved. The runnable synthetic import/replay/UI path is verified; it is not
an authorized real-market result or a trading advantage.

Implementation: `4cba71a47f504e6ef4a8dffad6baaa73889a8fb6`.
Rights policy, fixture profile and initial acceptance tests were registered in
`11af18e` before implementation/scoring. Started clean at `b425175` on requested
`feature/pr8-authorized-btc-strategy-eval`, with PR7 ancestor/head
`968a5202e65ee72e1d00f330bbdce58741fcc558`. Final transport SHA, draft PR URL and
exact-head remote CI are recorded in the PR. Target: `feature/pr7-real-market-paper-terminal`.

## Official provider review, 2026-11-22

| Provider | Official evidence reviewed | Scope and actual blocker |
| --- | --- | --- |
| CandleFeed | [Terms](https://candlefeed.ai/terms/), version **2026-10-18**, §§5.3, 6; [API docs](https://candlefeed.ai/docs/) | Internal research/backtests/models are described, but §6 leaves applicable exchange terms to the user. Docs distinguish Binance perpetual from `binance_spot`, require an API key, and describe Free limits of 30 days/100 calls daily. No owner account, free-plan entitlement, key, licensed spot file or upstream permission was verified. **BLOCKED_DATA_RIGHTS**. |
| CoinAPI | [Customer Agreement](https://www.coinapi.io/legal), effective **2025-08-18**, §§1.2, 2.3, 2.6; [official commercial-use guidance](https://www.coinapi.io/blog/coinapi-data-commercial-use-policy), **2025-11-26**; [current API docs](https://www.coinapi.io/products/market-data-api/docs) | Guidance describes internal research/backtesting/ML, but the agreement leaves external-source licenses to the user and allows usage billing. No account order, plan/credit scope, key, upstream license or licensed file was verified. No charge was authorized or incurred. **BLOCKED_DATA_RIGHTS**. |

The [Binance terms page](https://www.binance.com/en/terms) returned navigation/
regional material without an affirmative dataset-specific permission in the
retrieved text. It did not resolve CandleFeed's upstream condition. Failed guessed
CoinAPI terms URLs were replaced with its official Legal link; the old OHLCV docs
URL redirects to its current documentation. Public guidance alone is not account-
or exchange-specific permission. No API data request was made to either provider;
this is **not** a claim that their data endpoints failed or that their services
are unavailable. Neither provider key was configured in this environment.

Coinbase's existing AI-evaluation block remains intact, including in the shared
arithmetic helper as a defense against future misrouting. eToro is denied too;
no provider profile grants broker rights. Existing `source-register.json`, all
39 quarantined Gemini claims, GRD1 synthetic contracts and 168 vendor files are
unchanged. No training authority, model call or broker operation was added.

## Trust boundary and exact next input

`rights-reviewed.json` is a separate, checked-in control plane. It records the
dated provider reviews above and **only one approved fixture profile**:
`synthetic-spot-contract-1`, status `VERIFIED_SYNTHETIC_ONLY`. That status cannot
be used for real evaluation. It is an engineering fixture registration, not a
human license approval or signed legal opinion.

`SourceRightsProfile/1` binds provider, upstream venue, symbol, base/quote,
spot type, last-trade basis, interval and volume units; origin URI; account/plan
scope; checked/expiry UTC; separate backtesting/internal-evaluation flags;
no ML-training approval; redistribution restriction; and five evidence references
(provider terms, upstream terms, account scope, backtest permission, internal-AI
evaluation), each with version, URL and evidence hash.

An independent review catalog entry must pin the **entire profile hash**, identity,
reviewer, verification UTC, expiry and scope. Profile/data JSON cannot add its own
approval; unknown fields, a self-declared verified flag or changed profile hash
fail closed. Real execution requires `VERIFIED_INTERNAL_RESEARCH` in that separate
catalog. Both Python and the UI use the same catalog. There is no import-time
approval flag, alternate rights registry argument or automatic source promotion.
Hash validation establishes correspondence to the reviewed record, not the legal
truth of an unreviewed claim. Same-user Git/files are not sealed independent custody.

**Next input:** an actual licensed **BTC-USD or BTC-USDT unleveraged spot / last-trade**
JSON file, its acquisition/provenance evidence, and owner account/plan plus applicable
upstream rights evidence for personal backtesting and internal strategy/AI evaluation.
A qualified human review must then sign off and separately register the completed
profile's hash in the catalog. A catalog update is a reviewed code change, not a
market-file instruction. No such real signoff exists in this PR. The supplied
`rights-profile-template.json` is deliberately unapproved, expired, and has false
permission flags; copying it cannot grant rights. ML permissions remain outside
this task even where provider guidance discusses them.

Perpetuals, leverage, funding/liquidation mechanics, mark/index prices, FX conversion,
Coinbase/eToro evaluation and mixed identities are excluded. USDT is never called
USD; risk cash and portfolio values use the series' actual quote currency. A human
review must establish the original source of a file; hashes do not authenticate
an exchange response or detect a deliberate same-user relabeling of copied prices.

## Run the verified slice

From the repository root, create a new ignored output directory:

```sh
python -m genesis_knowledge.market_replay.authorized demo \
  --out .market-replay/pr8-demo-002
cd terminal
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`, select **Load local replay JSON**, and choose
`.market-replay/pr8-demo-002/feed.json`. It shows **SYNTHETIC_FIXTURE**,
**VERIFIED_SYNTHETIC_ONLY**, **REAL_EVALUATION_NOT_EXECUTED** and
**HISTORICAL / STALE**. Research source/currency, rights, sample count, comparisons,
equity/drawdown and stress are separate from the Coinbase live chart/manual paper
account and eToro brokerage. Import never changes the live symbol or account.

After the missing real evidence has been independently reviewed/registered, the
same pathway supports local files (these commands currently block):

```sh
python -m genesis_knowledge.market_replay.authorized prepare \
  --input .market-replay/owner-licensed-bars.json \
  --profile .market-replay/owner-reviewed-rights.json \
  --out .market-replay/pr8-prepared-002 --assumed-spread-bps 10
python -m genesis_knowledge.market_replay.authorized evaluate \
  --prepared .market-replay/pr8-prepared-002 --out .market-replay/pr8-results-002
```

Prepare verifies rights **before reading market data**, then imports and locks raw/
profile hashes, receipt, source identity, rule/policy/simulator/adapter versions,
1000 quote-units PAPER, 10% entry cap, chronology, fixed 60/40 time split and cost
assumptions, without scoring. Evaluate separately checks that lock/current rights
and re-parses frozen bytes; no rule tuning or final-window selection occurs there.
Changing costs, code, risk, input or dates requires a new preparation/run, not
silently modifying a previous result. Local files can still be rewritten by their
owner; this is exploratory rather than sealed preregistration.

JSON only, maximum 512 KiB/300 rows. `LicensedOHLCV/1` has exactly:
`schema`, `profile_id`, `identity`, `origin_uri`, `start_utc`, `end_utc`, `bars`.
Each row repeats all identity fields and supplies whole-second UTC `start_utc`/
`end_utc`, `completed: true`, finite positive decimal-string `open/high/low/close`,
and nonnegative decimal-string `volume` or null. Times must be interval-aligned;
fixed window is at most 300 intervals. Out-of-order/mixed markets reject; malformed,
partial or contradictory duplicate bars quarantine; identical duplicates deduplicate;
gaps remain missing. Every typed bar hash includes source identity; the original
bytes, local receipt/first-observed time and exclusion reasons are retained.
Historical bar-close availability is explicitly an assumption, never a backdated
ingestion timestamp. Candles provide no spread or executable broker quotes.

CLI paths must resolve inside ignored repository `.market-replay/`; raw/profile/
protocol/lock/quality files are exclusive-create, read-only, with private output
directories. `performance.json` retains full journals/curves; compact `feed.json`
is version 2. No real prices, outcome files or reconstructable derived results go
into Git or CI artifacts. Provider access/fetch/key handling is intentionally not
implemented in this blocked local-file slice. No new dependency/service was added.

## Actual synthetic evidence, not market performance

Final local demo receipt: **2026-11-22T02:49:56Z**. Invented fixture cutoff:
**2026-11-21T07:30:00Z**. 90 invented five-minute bars from `SYNTHETIC_LAB /
SYNTHETIC_SPOT / BTC-USD SPOT TRADE_LAST`; 54 development / 36 later evaluation;
100% fixture coverage, no gaps/quarantine/duplicate conflicts in the positive demo.
The fixture includes declining and recovering periods. No real sample bars: **0**.

Fee 10 bps/side, slippage 5 bps/side, full spread 10 bps are assumptions; missing/
zero spread yields `INSUFFICIENT_EXECUTION_DATA`, with no numerical net claim.
The reused wick geometry and fixed three-bar exit, SMA 10/30, capped buy/hold and
cash share dates, currency, starting cash, risk cap and modeled costs. Signals get
completed prefixes only; fills use the next contiguous bar open (the touching UTC
boundary can equal decision-close UTC); gaps/no-next-open produce rejections.
Open equity includes hypothetical liquidation costs. Pattern matches are not
profitable outcomes; closed-trade net outcomes are counted separately.

| Invented fixture comparator | Entries / exits | Net hypothetical return | Max drawdown |
| --- | --- | --- | --- |
| Genesis wick | 2 / 2 | 0.094150% | 0.195183% |
| Capped buy/hold | 1 / 0 | 2.331527% | 0.474029% |
| Cash | 0 / 0 | 0% | 0% |
| SMA 10/30 | 1 / 0 | 0.442019% | 0% |

Genesis has two closed fixture trades, one nonpositive after costs. Its 2×/5×
stressed net returns are **0.013934% / -0.224801%**. This tiny invented sample
supports neither significance nor advantage; Genesis trails both active comparators
at ordinary modeled costs. No geometric-pattern false-positive rate is invented.
All outcomes carry an insufficient-small-exploratory-sample warning. Capped buy/hold
is 10% invested, not a fully invested market benchmark.

20 frozen-input runs produced one normalized result hash:
`3bf5620ead6bb8a35e9a5aa437ba9bc4128fbca15a8e1be27c7f09cc455af9ff`.
Full local proof is `.market-replay/pr8-committed-demo/{prepared,feed.json,performance.json}`.
Receipt is part of the frozen journal, so a newly prepared run has a different hash;
20 repetitions of the same preparation must match. Repeatability is not success.

## Verification and delivery

Baseline passed: 155 Python / 28 Node / 27 Chromium, build, vendor integrity.
Final local results: **176 Python / 31 Node / 29 Chromium passed**, build passed,
**168 vendor files unchanged**. Python 3.12.14 / Node 24.22.3 / installed Chromium.
21 new Python, three Node and two browser tests cover rights/self-approval/expiry,
Coinbase denial even at the shared seam, source/product/basis/currency isolation,
malformed/partial/out-of-order/gapped/duplicate inputs, receipt preservation,
unknown spread, stress, next-bar chronology, prefix isolation, fixed-window locks,
raw tampering, 20× determinism, ignored data, gate-before-read and v2 UI corruption.

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/grd1-pr8-regression-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/grd1-pr8-outcome-new
cd terminal && npm test && npm run build
npm run test:browser
```

Both original regression hashes are preserved:
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434` and
`4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`.
Existing network/security and manual paper tests remain intact. A local CLI attempt
with the unreviewed profile stopped before reading its market input, returned 2,
and created no evaluation directory. Screenshot proof at 390×844/1920×1080 is
ignored `terminal/artifacts/pr8-synthetic-{390,1920}.png`, visually inspected.
These are browser viewport tests, not physical phone/TV or provider availability.

Changed implementation: isolated authorized importer/fixture/rights catalog/template,
small source-neutral extraction of existing arithmetic with the Coinbase denial
preserved, v2 validator/renderer hooked into the existing panel, focused tests,
README and existing CI branch triggers. No vendor/source-registry/GRD1/broker or
network-boundary rewrite. CI uses only synthetic fixtures/mocks and uploads no
provider data. Remote CI is reported only after observing the exact final head;
see draft PR evidence. No merge/deployment, LAN gateway, paid API, credentials,
inference or training. External service spend was zero; assistant token metering
is not measured by the repository.

Rollback: revert the PR8 documentation/implementation/policy commits in reverse
order on this feature branch. No migration is required. Export local journals
before clearing browser storage; do not delete private captured files casually.
Next work is independent account/upstream rights signoff plus a licensed spot file;
secure phone/TV access and eToro read-only shadow mode remain separate milestones.
