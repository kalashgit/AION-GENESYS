# Langfuse tracing in Genesis (T03)

Applied from Langfuse's best-practices page (last updated 17 Nov 2026, as supplied by the founder) through the pinned `langfuse` skill
(`.claude/skills/langfuse`, see `UPSTREAM.json`). Code: `radar/langfuse-export.js`; tests: `radar/tests/langfuse-export.test.js`.

## What one trace is
One recorded investigation of one instrument (genesis-memory records it when the stance or its leading conditions change).
Session: `<instrument>:<UTC date>`, the instrument's evolving thread for the day. Nothing else is a trace.

## Names are an API
Evaluators, dashboards and saved views match on them: change one deliberately, with a migration note here.

| Evidence kind | Observation name |
|---|---|
| GENESIS_SYNTHESIS (trace root) | `record-investigation` |
| BAR_REVISION | `build-bar` |
| MARKET_OBSERVATION | `receive-trade` |
| EQUITY_RECEIPT_BATCH, MARKET_RECEIPT_BATCH | `receive-trade-batch` |
| INTELLIGENCE_CLAIM | `publish-official-claim` |
| INVESTIGATION | `investigate-event` |
| MARKET_RESPONSE | `measure-market-response` |
| COVERAGE_GAP | `record-coverage-gap` |
| HOST_CLOCK_OBSERVATION | `measure-host-clock` |
| any other kind | `record-<kind-in-kebab-case>` |
| receipt test | `send-receipt-test` |

Rules: verb first, no run-specific value, no model name. Run-specific values (revision, producer, evidence kind) are metadata.

## Attributes
- Trace input: instrument and why it was recorded. Output: number of lineage records and whether the trace was truncated. No market content.
- `environment` (default `production`, `GENESIS_LANGFUSE_ENVIRONMENT`), `release` = running git commit (`GENESIS_RELEASE`, set by `genesis.sh start`).
- Tags (fixed at creation): `genesis`, `investigation`, `structural`. No user id.
- Nesting: each step sits under the step that produced it (lineage).
- Spans carry metadata only (source, producer, revision, evidence kind); they have no input or output by design: they are provenance nodes.

## Deliberately absent
- Generations, models, tokens, cost: Genesis makes no model calls, so none is recorded or faked. A local model step added later gets one generation
  per invocation with its model name and usage, and reasoning captured, as the page requires.
- Derived content (stance, text, prices): see the rights notes in `radar/langfuse-export.js`; export needs the attested `export` purpose.
- eToro quotes and account data: no export path.

## Flushing
The exporter flushes its queue on shutdown within 4 s (`drain`); leftovers are counted as `dropped`.

## Not yet verified
The wire format (the legacy `/api/public/ingestion` endpoint, written before the docs could be read) is unconfirmed against current Langfuse docs
(the supplied page does not cover it). `genesis.sh langfuse-test` shows Langfuse's real response. The skill's required audit (fetch a real trace and
check it against the best-practices page) needs the founder's project keys and has not been done.
