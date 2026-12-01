# Genesis alerts on the iPhone (and the watch)

Status: built and tested with a simulated relay (C159); not yet received on the founder's iPhone.
Founder decision 1 Dec 2026: yes to iPhone notifications.

How it works: when a new warning or critical alert appears in a corner of the TV cockpit (market, catalyst, risk,
system), the TV asks Genesis to notify. Genesis sends a short text to a private topic on the ntfy relay (default
https://ntfy.sh, a free public third-party service); the free ntfy iPhone app shows it, and the Kepler S25 mirrors iPhone
notifications. The TV cockpit must be open for alerts to be raised.

What is sent, built from the alert's key, never its text:
- minimal (default): "Market alert on the TV", "Risk alert on the TV", ...
- named (`--named`): the market symbol and a fixed label, e.g. "Market · BTC-USD · spread widening",
  "Catalyst · release soon: Employment Situation", "Risk · your tilt limit".
Never a price or any number, account, position or journal data. At most 6 an hour; the same alert at most once in 30
minutes. Each attempt leaves a PUSH_DELIVERY receipt without the text.

Privacy: ntfy topics are public by name, so Genesis makes a random 24-character one. Anyone who learns it can read these
short texts; `genesis.sh notify off` then `on` after deleting the topic line makes a new one.

## Setup, one command at a time on the TV

1. `cd ~/AION-GENESYS`
2. `scripts/termux/genesis.sh notify on` (or `notify on --named`) — prints the topic
3. iPhone: install the free **ntfy** app → `+` → server `ntfy.sh`, topic: the one printed → Subscribe; allow notifications
4. `scripts/termux/genesis.sh restart`
5. `scripts/termux/genesis.sh notify test` — a test notification should arrive on the iPhone and the watch

`scripts/termux/genesis.sh status` shows a `notify:` line (on/off, sent, last hour count, last error).
