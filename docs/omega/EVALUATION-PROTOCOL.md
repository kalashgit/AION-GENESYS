# Alert-quality evaluation protocol: PROPOSED, not frozen

Status: **PROPOSED by the engineering agent.** Only the founder or the designated independent reviewer can freeze it (constitution S09, I07). An agent
cannot label events, approve this protocol or act as the independent evaluator. Once frozen, a change needs a new protocol version; results from an
older version are kept, never overwritten. Nothing here claims Genesis passes any gate.

Gates served: S07.08, S09.05, S09.09, I07.01 to I07.07 (and the label-dependent part of I04). Harness: `radar/alert-evaluation.js`,
`scripts/evaluate_alerts.mjs`, `radar/tests/alert-evaluation.test.js`.

## What the reviewer provides
A labels file, written **before** looking at Genesis's alerts for the window, by a person who is not the author of Genesis:

```json
{ "protocol": "genesis-evaluation-protocol/1-PROPOSED", "reviewer": "<your name>", "frozenAt": "2026-12-01T00:00:00Z",
  "window": { "fromMs": 1796083200000, "toMs": 1796169600000 },
  "events": [ { "id": "e1", "instrument": "BTC-USD", "onsetMs": 1796090000000, "kind": "MOVE", "direction": "UP" } ] }
```
The harness rejects labels with no reviewer name (or an agent-like name), a freeze time after the window starts, duplicate ids or events outside the window.
What counts as an event is the reviewer's judgement, written down as a rule before labelling (for example "a move of at least X times the 5-minute ATR14 within 30 minutes" or
"a release that the reviewer judges material"). Event rules must not use Genesis's own output.

## Proposed parameters (to approve or change before the window starts)
| Parameter | Proposal | Meaning |
|---|---|---|
| Match window | onset minus 5 min to onset plus 30 min | an alert in this window for the same instrument detects the event |
| One alert, one event | nearest onset wins | later alerts for a detected event are duplicates |
| Alerts counted | first detection of each episode, and urgent attention interruptions | stored at their first-known time |
| Matched burden | at most 6 alerts per instrument per UTC day, first in arrival order | outcome-blind cap applied equally to both arms |
| Primary metric | event recall at matched burden | detected events divided by labelled events |
| Secondary | false-attention fraction, duplicate fraction, median detection delay | each with its denominator |
| Non-inferiority margin | 10 percentage points on recall | lower bound of the difference interval must stay above minus 10 points |
| Minimum sample | 30 labelled events | fewer is reported as inconclusive, never as a pass or a fail |

Uncertainty: Wilson 95% intervals for each proportion; Newcombe hybrid interval for the recall difference (conservative: it treats the two arms as independent
although they share events). No result is rounded into a pass; a thin sample is labelled inconclusive.

## Running it
```
node scripts/evaluate_alerts.mjs --db ~/.local/share/genesis/genesis-live.sqlite --labels labels.json
node scripts/evaluate_alerts.mjs --db <db> --labels labels.json --alerts-b comparator-alerts.json    # Genesis against a comparator
```
The comparator (for example frozen PR #89) supplies `[ { "instrument": "...", "timeMs": 0, "kind": "..." } ]`, produced from the same causal inputs.

## What this does not do
It does not choose events, set thresholds after seeing results, or measure profit. Detection quality and usefulness are measured; profitability is not (FEAT02 stays frozen).
Hard gates for S09 (zero unexplained replay mismatches and the rest) and the 72-hour soak are separate; see `genesis.sh soak`.
