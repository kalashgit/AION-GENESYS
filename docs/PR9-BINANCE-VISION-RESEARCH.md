# PR9 — actual Binance Vision personal historical backtest

**Status: real historical capture and restricted personal replay VERIFIED locally.**
This is a negative research result, not a live strategy or evidence of market edge.
No orders, broker connection, training, deployment or merge were performed.

Started clean at `6d75316` on the requested existing
`feature/pr9-binance-vision-personal-backtest`; parent PR8 head:
`bca0077cfdfec0fcfe385e0c30de251b6307f749`.
Rights profile/negative tests were committed before data access in `f9feb32`;
archive/parser/replay implementation was committed in `87a9158` before download.
UI/test implementation: `968f45226cacfdb8ebd174d6b148a630926afe92`.
The final documentation/transport SHA and exact-head CI are recorded in the draft
PR, targeting `feature/pr8-authorized-btc-strategy-eval`.

## Acceptance and limited source permission

The owner explicitly reviewed and accepted the dataset terms in this conversation.
The agent used the required **`--accept-vision-terms`** for both actual CLI commands.
Private versioned `opt-in.json` and `acceptance.json` record owner-supplied acceptance,
terms version/URL/snapshot hash, actual UTC requests/receipts, source/profile/plan
hashes, official checksum verification and the restricted scope.

Primary sources reviewed:

- [Binance Vision Dataset Terms](https://github.com/binance/binance-public-data/blob/master/TERMS_AND_CONDITIONS.md), **v1.0, August 26, 2026**. §4.1 permits the limited personal historical backtest; §§2.4/4.2 constrain derived outputs and live execution. Official Git blob: `d47bf55acfd83456d6fe57b31f400b42bda83c19`.
- [Official archive README](https://github.com/binance/binance-public-data/blob/master/README.md), blob `e01e34a0b0cd91d62386a5a237190a3167138bae`: spot CSV columns, 2025+ microsecond timestamps, monthly URLs, published checksums and possible later revisions.
- [Issue #502, contributor clarification](https://github.com/binance/binance-public-data/issues/502#issuecomment-6659651822), read with surrounding questions. It supports private individual research, not a production/training license; later live-use questions do not establish permission.
- The terms incorporate [Binance Terms of Use](https://www.binance.com/en/about-legal/terms) and [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The repository helper-code MIT notice is not the dataset license.

The profile is **PERSONAL_NONPRODUCTION_BACKTEST_ONLY**, never unrestricted
`VERIFIED_INTERNAL_RESEARCH`. It authorizes no live signals/execution, commercial
usage, model training or automatic third-party distribution. The separate reviewed
catalog pins its exact hash and identity; generic PR8 file import does not turn
this restricted profile into a general source approval. Imported CSV/feed metadata
cannot widen permissions. Coinbase/eToro denials, original source register,
39 quarantined research claims and GRD1 synthetic-only contracts are unchanged.

Private normalized Markdown terms snapshot SHA-256 (formatting/newlines as retained
by the retrieval tool):
`e0e663011b5aca448b0076fd09724491352a5dec6bcd50d8059c9cc1bf0cdedd`.
The official Git blob above separately identifies the upstream terms text.

**Attribution for the derived research summary below:** Binance Vision /
binance-public-data, Binance Spot BTCUSDT historical klines. Modifications:
validation, chronological slicing and hypothetical cost/portfolio calculations.
This derived summary remains under **CC BY-NC-SA 4.0**, subject to the Binance
Vision Dataset Terms and Binance Terms of Use. No Binance endorsement is claimed.
Original archives, trade journals, reconstructable curves and screenshots remain
private/local; no provider bytes or full result files are committed or uploaded.

## Actual bounded download and provenance

One archive retrieval, one checksum retrieval, no retries/polling/mirrors/keys:

```text
https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/5m/BTCUSDT-5m-2026-10.zip
https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/5m/BTCUSDT-5m-2026-10.zip.CHECKSUM
```

Checksum request/receipt: **2026-11-22T03:12:40Z / 03:12:41Z**, 88 bytes.
ZIP request/receipt: **2026-11-22T03:12:41Z / 03:12:42Z**, **458,437 bytes**.
Collector receipt / first observed by this implementation: **03:12:42Z**.
No historical first-observed time is invented; decisions use a disclosed historical
bar-close availability assumption, not evidence of receipt at that historical time.

| Evidence | SHA-256 |
| --- | --- |
| ZIP, matching Binance's published checksum | `c7f1aaa8f8b709eab248d447c8f54e60dfc2134909db6fe9ec31408fd8d63490` |
| Published CHECKSUM file bytes | `579266c7e8a089fdb32e4c1743c7a72a3b8543b76d0661d5e4e3760f8b12d7c0` |
| Extracted original CSV bytes | `3224c02a29db598de7dff7d11486f98361e3f4f8002aca56207bcaff8a481b2b` |
| Restricted rights profile | `a4de392e8df72a2e06036b1d9e02d8d8491abe641f1d1cf2e1c6f5861202ed72` |
| Private acceptance receipt | `28337d7fca11a720bca0516854e7ac668ced07b60fd5b47ff9c7d7bdefbc2277` |

Identity: **BINANCE_VISION / BINANCE_SPOT / BTCUSDT**, display BTC-USDT,
base BTC, quote **USDT**, SPOT, TRADE_LAST, 300-second interval, base volume in BTC.
It is neither BTC-USD, Coinbase nor an eToro executable quote.

**8,928 rows / 8,928 completed bars** from **2026-10-01T00:00:00Z** through the
exclusive cutoff **2026-11-01T00:00:00Z**. Native opens are microseconds and close
timestamps are inclusive (`open + 300,000,000 - 1` microseconds). Quality:
**0 missing intervals, 0 duplicates, 0 conflicting duplicates, 0 quarantined rows**.
No gaps were filled, prices fabricated or alternate source silently substituted.

Capture lives in ignored/private `.market-replay/pr9-binance-oct2026/`: original
ZIP, official checksum, CSV, opt-in, acceptance, pre-download plan/lock and quality.
HTTPS is restricted to the exact official URLs with redirects rejected, 20-second
request timeouts, 8 MiB ZIP/1 KiB checksum/16 MiB inflated limits and 10,000-row cap.
Exactly one correctly named unencrypted nonsymlink CSV member is accepted; traversal,
multiple members, excessive inflation, checksum/CRC problems and size errors reject.
Files use exclusive creation and read-only permissions inside private directories.
Hashes/chmod establish frozen bytes, not sealed custody against the same OS user.

## Locked protocol and actual negative result

Before any archive request, `plan.json` locked identity/URLs, existing rule/policy
and simulator/scorer/adapter hashes, 1000 USDT PAPER, 10% starting-capital entry cap,
one long/flat position, fixed date split and declared costs. No thresholds, fees,
periods or risk values were retuned after seeing these results. Policy SHA-256:
`b3c600df7d552595b0b3444ff942406670d2f817a21c96fbf27cd3cf2c78df24`.

Chronological 60/40 split: **5,356 development bars**, then **3,572 evaluation bars**
from **2026-10-19T14:20:00Z** to **2026-11-01T00:00:00Z**. Evaluation begins flat;
indicator warmup uses its own prefix. The four comparators share source, dates,
1000 USDT, entry budget and execution assumptions. Capped buy/hold invests at
most 100 USDT, not the whole portfolio. Development does no parameter fitting.

Each signal gets completed prefix bars only; fills use the next contiguous-bar
open, with separate source receipt, historical decision and hypothetical execution
fields. Decision close and next-open timestamps can meet at the same UTC boundary.
Missing/no-next-open orders reject. Every ledger position is SIMULATED / NOT BROKER
FILLED; no order route exists. Candles provide no measured spread, slippage or
executable bid/ask. Costs are explicit **assumptions**: **10 bps fee/side, 5 bps
slippage/side, 10 bps full spread**. Open equity includes modeled liquidation costs.
An absent/zero spread assumption yields no numerical net-return claim.

| Evaluation comparator | Entries / exits | Net hypothetical return | Final equity, USDT | Max drawdown |
| --- | --- | --- | --- | --- |
| Genesis wick, frozen existing rule | 144 / 144 | **−5.910440%** | **940.895599** | **5.920540%** |
| SMA 10/30 | 75 / 75 | −3.085288% | 969.147117 | 3.087434% |
| Capped buy/hold | 1 / 0 | −0.590565% | 994.094349 | 1.022385% |
| Always cash | 0 / 0 | 0% | 1000 | 0% |

Genesis net hypothetical P&L: **−59.104401 USDT**; cash **940.895599**, final units
and open exposure **0**; time in market **12.094065%**; turnover **28,740.863613 USDT**;
modeled charged costs **57.481729 USDT**; skipped fills **0**; no-trade observations
**3,284**. Of 144 closed trade outcomes, **142 are nonpositive net of assumed costs**.
This is a trade-P&L outcome count, not a geometric-pattern false-positive rate.
Genesis trails cash by **5.910440 percentage points**, capped buy/hold by **5.319875**,
and SMA by **2.825152**. Cash is the strongest comparator in this evaluation.

| Net hypothetical return | 1× costs | 2× costs | 5× costs |
| --- | --- | --- | --- |
| Genesis wick | −5.910440% | −11.635354% | −28.673518% |
| SMA 10/30 | −3.085288% | −6.066987% | −14.940948% |
| Capped buy/hold | −0.590565% | −0.628128% | −0.739920% |
| Cash | 0% | 0% | 0% |

No positive trading advantage was observed. One historical month and its later
window do not establish statistical significance or a genuinely independent sealed
holdout. Costs are assumed, execution granularity is OHLC, partial intrabar outcomes
are unavailable, and no real account, order minimum, tick/lot or eToro fill is
modeled. This is a falsifiable negative personal research measurement, not live advice.

The same frozen dataset/protocol was replayed **20 times**, with one normalized
output SHA-256:
`b15e825d5628610d60af1a60ee988a83f6eac668e8be2c1d3ed878e612c0220d`.
This proves deterministic software output, not strategy success. Full private
performance is `.market-replay/pr9-real-evaluation/performance.json` (about 12 MiB).
The compact `feed.json` is about 79 KiB and samples at most 200 equity marks;
full per-strategy curves/journals/stress results remain in the private file.

## Local commands and terminal use

These were the actual capture/evaluation commands; existing output directories
cannot be overwritten:

```sh
python -m genesis_knowledge.market_replay.vision fetch \
  --out .market-replay/pr9-binance-oct2026 --accept-vision-terms --assumed-spread-bps 10
python -m genesis_knowledge.market_replay.vision evaluate \
  --capture .market-replay/pr9-binance-oct2026 --out .market-replay/pr9-real-evaluation \
  --accept-vision-terms
cd terminal && npm ci && npm run dev
```

To repeat **without another provider request**, evaluate the existing capture to a
new output directory with the same opt-in flag. For a new capture, use a new ignored
output directory. The initial archive is fixed to the documented month/product;
no period selection or polling is performed based on outcomes.

Open `http://127.0.0.1:5173`, use **Load local replay JSON**, and select
`.market-replay/pr9-real-evaluation/feed.json`. The existing panel shows:
**BINANCE BTC/USDT SPOT — HISTORICAL PERSONAL BACKTEST — NOT LIVE — NOT ETORO QUOTE**,
period/split, rights, currency, source, equity/drawdown/comparisons, costs and
attribution. Import does not change the Coinbase chart or manual USD paper account.
No snapshot is uploaded to a server. Localhost/Host/Origin/network restrictions remain.

The actual generated feed rendered in local Chromium at **390×844** and
**1920×1080**, with unchanged live chart/account, no horizontal overflow or page
errors. The chart feed was deliberately blocked for this local UI proof to avoid
unrelated provider requests. Private screenshots:
`.market-replay/pr9-real-evaluation/actual-research-{390,1920}.png`, visually inspected.
Physical iPhone/Android TV access and real-time provider WebSocket availability
are unverified. No LAN gateway, pairing, public URL or deployment was created.

## Tests, delivery and next scope

Python 3.12.14, Node 24.22.3, installed Playwright Chromium.
Baseline: **176 Python / 31 Node / 29 Chromium**, build and integrity passed.
Final local: **188 Python / 34 Node / 31 Chromium passed**, build passed;
**168 imported vendor files unchanged**. Twelve new focused Python tests cover
opt-in/use denial, official checksum, ZIP safety/inflation, 12-column/microsecond
schema, alignment/incomplete/nonfinite/OHLC, duplicates/conflicts/gaps, receipt,
frozen plan/receipt, USDT ledger, next-bar fill, stress and 20× replay. Three Node
and two browser tests cover exact restricted source/receipt/scope, refusal of live/
training/unchecked snapshots, month-sized limits and unchanged live state. CI uses
invented archive bytes and mock HTTP only; no real data download or artifact upload.

```sh
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
python -m genesis_knowledge.grd1 --out /tmp/pr9-grd1-new
python -m genesis_knowledge.grd1.replay_experiment --out /tmp/pr9-replay-new
cd terminal && npm test && npm run build && npm run test:browser
```

Original GRD1 and outcome-replay hashes remain respectively:
`65a2fb881a297041400f822789ac9e354f2cb063ccc6bd5e027408bfcccde434` and
`4a5a7067d5d329d128d739b4bf545d50c3a5753fa912aba70a456b4465849465`.
All inherited source/security/rights tests remain. Changed paths: new isolated
`vision.py` and scoped `vision-profile.json`, one restricted catalog entry,
existing v2 renderer/validator and CI triggers, focused tests, README and this
verification. No external SDK/trading engine/dependency was installed.

No current provider blocker occurred. The result itself is unfavorable. Live use,
commercial use, ML training, account/broker permissions and device pairing remain
outside scope. External service spend was zero; assistant metering is not measured
by this repository. Exact-head CI and draft PR are recorded after observing them;
no merge/deployment is authorized.

The [live-stack scout](GITHUB-LIVE-STACK-SCOUT.md) was read. Next isolated task:
official eToro **read-only** quote/portfolio shadow, then separately authorized,
owner-confirmed demo rehearsal and secure private phone/TV views. Real mode needs
separate owner approval, account/risk/eligibility/reliability checks and independently
appropriate production market-data **and derived-strategy** rights. Obtaining new
live quotes alone does not clear restrictions on Vision-derived findings/models.
Keys stay server-side; this PR adds no credentials or order authority.

Rollback: revert this PR's documentation/UI/archive/policy commits in reverse order
on the feature branch; do not merge stacked PRs. There is no broker/database migration.
Preserve private journals/data before clearing storage or deleting local research.
