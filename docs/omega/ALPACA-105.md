# Issue #105 — Alpaca IEX US equities in Genesis (built, not yet live)

Constitution v1.1. Affected requirements: S01.04–S01.07, S02.03, S03.02, S03.05, S04.01, S04.02, S06, S07.01, S07.05, I04.01, I04.04, U01.01, U03.01–U03.04.
Evidence tier: controlled only. No Alpaca message has been received by the agent. The keys exist only on the founder's TV, and this cloud host cannot reach Alpaca. The founder's earlier probe authenticated and subscribed. It received zero trades in 30 seconds.

## What was built

| Commit | Slice |
| --- | --- |
| `0d07da8` | Founder fixture replay (kept as an independent oracle in the tests) |
| `0ba088c` | NYSE 2026–2027 session calendar, provisional condition policy, causal 15-second equity bar engine, Alpaca rights entry and founder attestation |
| `35323c7` | Read-only IEX client, continuous worker, and Sentinel and OIB code shared across venues (Coinbase golden digest unchanged) |
| `4f5b9e2` | Equities in the running Terminal: chart, history, analysis, ranking, pressure, dossiers and the rights control |
| `a695290` | Termux control script, preflight and TV resource probe |
| `f94b06b` | The control script records the commit it built. `start` refuses a stale build, and `update` rebuilds after a manual checkout |
| `00d26fb` | `genesis.sh lan --enable` turns on paired-phone access without a text editor. **This is the commit to deploy** |

- **Hosts and access.** The client uses `stream.data.alpaca.markets/v2/iex` and `data.alpaca.markets` only. Both are GET or market-data only. There is no trading endpoint, and the client cannot be given an arbitrary URL.
- **Credentials.** The key file is `~/.config/genesis/alpaca.json`, with mode 0600 and owned by the Termux user. Genesis never prints it, never shows it in the UI and never sends it anywhere except those two hosts.
- **Stream.** One bounded connection subscribes to trades only.
  - Liveness is checked by re-sending the subscription every 60 seconds. If there is no reply within 15 seconds, the stream counts as stalled.
  - Codes 402, 405 and 409 are fatal and wait 15 minutes; Genesis never retries them in a loop. Code 406 (connection limit) waits at least 60 seconds.
- **Bars.**
  - Trades build 15-second buckets in nanosecond event order.
  - 1m, 5m, 15m and 1h bars are composed from those buckets, and the Eastern-time trading day from the hours. No 4h or weekly frame is offered for equities.
  - A bar closes at its end plus 2 seconds. After that it changes only through a recorded revision: a late trade, a correction, a cancel or a recorded gap.
  - Empty intervals are never invented. 15-second bars are never rebuilt from 1-minute bars.
- **Rights, per purpose.** Alpaca's published terms permit personal, non-commercial use and forbid redistribution. They do not settle local retention.
  - `observe` and `private_display` are ALLOW.
  - `retain` and `derive` stay closed until the founder attests. Until then Genesis only counts trades.
  - AI use, model training, redistribution and broker writes stay denied.
  - A revocation always wins, and revoking retention deletes the data.
- **Evidence.**
  - Receipts are stored as chained batches.
  - Bar revisions are deduplicated by content and cite their children.
  - Disconnects, restarts and retention holes are recorded as `COVERAGE_GAP` evidence. Bars that overlap a gap are flagged, never filled.
  - A restart replays receipts from an hour-aligned floor and seeds earlier hours from the store, so the trading day is never recomputed from a partial replay.
  - Bounded REST backfill is labelled `BACKFILLED`. It cannot open an episode.
- **Sentinel and OIB.**
  - Equities use the same displacement and range-break detectors as Coinbase.
  - Contiguity is consecutive connected regular-session minutes. Coinbase trade-ID logic is never applied to equities.
  - Episodes are `alpaca-iex` / `SYMBOL.IEX`. Each is linked to claims about its issuer (and macro releases for SPY and QQQ), with attribution `ABSTAIN`.
  - A cancel that voids a minute closes the episode without inventing a percentage.
- **Terminal.**
  - The chart picker groups crypto and IEX equities, and shows frames per market.
  - Every equity view is labelled "IEX single venue … not the consolidated tape and not an eToro quote".
  - Provider history is shown as "provider-aggregated IEX bars · context only". It is not stored and never used for detection.
  - TA-Lib and talipp run on regular-session IEX bars, with the session marked unverified.
- **Ranking.** Equities use the same volatility-normalised attention model and pressure matrix as crypto.
  - An equity is ineligible outside the regular session, when the stream is not subscribed, or without rights.
  - Bars flagged with a gap do not count as coverage.

## Known limits (honest)

- **Coverage.**
  - IEX is one exchange. Prices and volume are a partial view of US trading. They are never the consolidated (SIP) tape or an eToro quote.
  - Extended hours are labelled but not ranked.
- **Condition policy.** The trade-condition policy (`genesis-equity-conditions/1`) is modelled on CTA/UTP last-sale principles. It is not the official matrix. Unknown codes are excluded and counted.
- **Calendar.** It covers 2026–2027 only. Other years give `UNKNOWN`, and nothing ranks or alerts then.
- **Restart edge case.** An hour that held only volume-only prints is not stored. After a restart it is missing from the day's volume, and the day bar is then gap-flagged.
- **Detector thresholds** are the Coinbase ones: a 2% adjacent-minute displacement, and a range break at 1.5 times volume. They are not calibrated for equities, so attention scores are not probabilities.
- **Acceptance runs.** No 72-hour soak and no independent comparison have been run for equities.
- **eToro** remains blocked by its own credential path. Alpaca does not substitute for it.

## TV deployment (copy into Termius, one block at a time)

The Basic plan allows one stream connection. Stop any Genesis you started by hand before the first managed start.

1. Go to your checkout and pin the tested commit. If you cloned elsewhere, `cd` there instead.

   ```sh
   cd ~/AION-GENESYS
   pkill -f scripts/unified-radar.js || true   # or press Ctrl+C where you started it
   git fetch origin claude/oracle-genesis-terminal-resume-baoojd
   git checkout --detach 00d26fb52d566d46e8aa13457a77ebafc1904758
   bash scripts/termux/genesis.sh setup
   ```

2. Check the key file without showing it. It must show `-rw-------`.

   ```sh
   ls -l ~/.config/genesis/alpaca.json
   chmod 600 ~/.config/genesis/alpaca.json
   ```

3. Install, build and run the focused regression tests on that exact commit. `update` starts Genesis only if the tests pass, and `start` refuses a build that came from a different commit.

   ```sh
   bash scripts/termux/genesis.sh update 00d26fb52d566d46e8aa13457a77ebafc1904758
   ```

4. Run the preflight while Genesis is stopped, so the stream probe can take the single connection. It needs the packages that step 3 installs. Before step 3 it stops with `ERR_MODULE_NOT_FOUND`, which does not mean anything is broken.

   ```sh
   bash scripts/termux/genesis.sh stop
   bash scripts/termux/genesis.sh preflight --online --seconds=30
   bash scripts/termux/genesis.sh start
   bash scripts/termux/genesis.sh status
   ```

5. **Your rights decision.** Only you can make it. It opens retain and derive for Alpaca IEX on this TV. Read the statement, then type `ATTEST`:

   ```sh
   bash scripts/termux/genesis.sh attest
   ```

6. **Open the Terminal on the TV:** `http://127.0.0.1:8814`. In the chart picker, choose *US equities · IEX via Alpaca → NVDA · IEX*. The US regular session is 14:30–21:00 UTC. Thursday 26 November 2026 is a holiday. Friday 27 November closes at 18:00 UTC.

7. **Pair the iPhone** on the same Wi-Fi.

   ```sh
   bash scripts/termux/genesis.sh lan --enable
   bash scripts/termux/genesis.sh restart
   ```

   On the TV, open Settings → Start pairing. In Safari on the iPhone, open `http://<TV address>:8814` and type the six-digit code within two minutes. The phone can read the Terminal, but it cannot change rights or settings.

8. **Measure before adding symbols**, during the regular session and at least 5 minutes after the last start or restart. The first CPU reading covers startup and the restart replay, so an earlier probe can report a false `HOLD` on CPU.

   ```sh
   bash scripts/termux/genesis.sh probe 15
   ```

   `EXPAND_OK` means you may raise `GENESIS_ALPACA_SYMBOLS` in `~/.config/genesis/genesis.env` to the next step (5 → 10 → 20 → 30), restart, and probe again. `HOLD` names the limit that failed. The envelope is provisional: RSS 450 MiB, mean CPU 35%, 512 MiB free, 95% subscribed, receipt-minus-event p95 2 s, no dropped retention.

9. **Keep it running.**
   - `start` holds `termux-wake-lock` while Genesis runs.
   - Optional start on boot, with the free Termux:Boot app:

     ```sh
     mkdir -p ~/.termux/boot && cp scripts/termux/boot-genesis ~/.termux/boot/ && chmod 700 ~/.termux/boot/boot-genesis
     ```

   - Day to day: `genesis.sh status`, `genesis.sh logs`, `genesis.sh stop`.
   - Update to a newer tested commit: `genesis.sh update <commit>`.
   - Return to the commit that ran before the last update: `genesis.sh rollback`. This works from your second update on. The first deployment pins the commit by hand, so no earlier managed commit is recorded.

## What counts as live verification (not yet done)

Report these from the TV, by pasting the `genesis.sh status` and probe output. Do not paste keys.

1. A `SUBSCRIBED` phase.
2. At least one received IEX trade during the regular session.
3. Closed 15-second and 1-minute `PROVISIONAL_IEX_SINGLE_VENUE` bars in the Terminal.
4. A disconnect recorded as a `COVERAGE_GAP`.
5. A probe report from 5 symbols.

Until then, S01.07 stays `TESTED_CONTROLLED` with its live evidence pending. No equity row is claimed as verified live.
