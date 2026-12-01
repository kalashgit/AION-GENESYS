# Voice control of the TV with Siri (sweep 5)

Status: built and tested in controlled tests (C157); not yet tried on the founder's iPhone and TV.

What it does: you speak to Siri on the iPhone; a Shortcut sends the words to Genesis on the TV over the home Wi-Fi;
Genesis turns fixed phrases into view commands (market, timeframe, layout, page, alerts, sound, and optionally the
snapshot key) and Siri reads back what it did. It never places, edits or closes a trade, and it reads no account or
journal data.

## 1. On the TV (Termius), one command at a time

1. `cd ~/AION-GENESYS`
2. `scripts/termux/genesis.sh lan --enable` (only if phone access is off; it prints the TV address)
3. `scripts/termux/genesis.sh restart`
4. `scripts/termux/genesis.sh voice new iPhone`
   - add `--snapshot` at the end if you want "mark my entry" / "mark my exit" to press the snapshot key
   - it prints the address and a token line, `Authorization = Bearer ...`, ONCE. Keep the token only in the Shortcut.

## 2. On the iPhone: the Shortcut (about two minutes)

Shortcuts app → `+` → name it **Genesis**. Add these actions in order:

1. **Dictate Text** (Language: English; Stop Listening: After Pause).
2. **Get Contents of URL**
   - URL: the Address printed on the TV, e.g. `http://192.168.1.20:8814/api/voice/command`
   - Method: **POST**
   - Headers: add `Authorization` with the value `Bearer ...` exactly as printed
   - Request Body: **JSON**, add field `text` (Text) = **Dictated Text**
3. **Get Dictionary Value**: Value for key `said` in **Contents of URL**.
4. **Speak Text**: **Dictionary Value**.

Say "Hey Siri, Genesis", then speak a phrase. A second Shortcut **Genesis status** can call
`GET http://<TV>:8814/api/voice/status` with the same header and speak `said`.

## 3. Phrases (fixed list; anything else is answered "Not understood")

| Say | The TV does |
|---|---|
| "show bitcoin on the five minute chart" | selects BTC and the 5-minute frame |
| "ethereum macro" / "news layout" / "execution" | selects ETH and the Macro layout / News / Execution |
| "S&P 500 on the 15 minute" | selects SPY, 15-minute frame |
| "open the charts page" / "radar" / "portfolio" | switches page ("chart" alone is a timeframe, not the page) |
| "clear alerts", "sound on", "sound off" | clears the corner alerts / switches the alert tone |
| "what's the status" / "what's bitcoin" | reads price, hour move, spread state and the next release |
| "mark my entry" / "snapshot" | presses the snapshot key, only for a device created with `--snapshot` |

Markets: bitcoin, ethereum, solana, nvidia, apple, tesla, S&P (SPY), nasdaq (QQQ), and when enabled gold, dollar,
volatility, treasuries (the sweep 3 proxies). A market the TV does not serve is answered, not guessed.

## 4. For a watch or any small device

The same token works from anything that can send HTTP on the home network:

- `POST http://<TV>:8814/api/voice/command` with header `Authorization: Bearer <token>` and JSON `{"text": "clear alerts"}`
  (any phrase from the table). The reply has `said` (a sentence), `commands` and `refused`.
- `GET http://<TV>:8814/api/voice/status` with the same header. The reply has `said` plus short fields for a small screen:
  `instrument`, `last`, `change60m` (a fraction: 0.004 = +0.4%), `state` (LIVE, STALE, SESSION_CLOSED, SIMULATED),
  `spread` (NORMAL, WIDENING, STALE or null) and `nextRelease` (`title`, `at`, `inMinutes`).

Create a separate device for the watch (`genesis.sh voice new watch`) so it can be revoked on its own.

## 5. Safety

- The token is 32 random bytes; Genesis stores only its SHA-256 hash. 90-day expiry, at most 4 voice devices,
  30 requests a minute each. `genesis.sh voice list` shows them; `genesis.sh voice revoke <id>` stops one at once.
- Plain HTTP on the home network, like phone pairing: someone on the same Wi-Fi who captured the token could switch the
  TV's view or read the status sentence, nothing more. Revoke and create a new one if in doubt.
- Managing voice devices is TV-only (loopback); a voice token can reach only the command and status routes.

## 6. The Kepler S25 watch

The only listing found (biomed.gr, "Kepler S25 Powerpharm Biometric Smartwatch") describes a wellness watch: activity,
sleep, heart rate, blood pressure, call handling and phone notifications. No app store, programmable platform or web
browser was found, so the watch cannot send commands to Genesis by itself. It can show iPhone notifications: once
Genesis alerts reach the iPhone as notifications, they appear on the wrist. Genesis has no free, private route to iPhone
notifications yet (the TV page is plain HTTP, which iOS web push does not allow); options such as a self-hosted
notification app need the founder's decision before anything is installed. Voice through the iPhone (above) is the
supported control path.

Update 1 Dec 2026: the founder reports having reverse-engineered the watch and plans to connect it. The intended route is
section 4: a separate voice device for the watch, phrases to `/api/voice/command`, and the short status fields from
`/api/voice/status` for its screen. Nothing watch-specific is built or verified in Genesis.
