# Oracle Sentinel 01 — Evidence register
**Classification:** SYNTHETIC SOFTWARE-ONLY · **Deployment:** NONE · **Broker authority:** NONE · **Genesis model inference:** NONE.

- Date: 2026-11-23
- Repository: kalashgit/AION-GENESYS (private)
- Base branch: feature/marketscan-01-causal-observer-20261123
- Exact base SHA: 7417240de02f03d44a2a79e0829f6437a074c1c8
- Implementation branch: feature/oracle-sentinel-evidence-core-20261123
- Parent baseline: draft PR #89; separate documentation-only PR #91 is referenced, not merged
- Node runtime: 24 (GitHub Actions runner)
- Source rights: SYNTHETIC_TEST_ONLY in all fixtures; Coinbase real observation rights FOUNDER_ASSERTED / NOT INDEPENDENTLY VERIFIED; AI use DENIED
- Live receipts: NONE
- Source reconciliation: NOT IMPLEMENTED
- Durable journal: NOT IMPLEMENTED
- Authenticated UI / iPhone / TV: NOT IMPLEMENTED
- Physical-device evidence: NONE
- 72-hour live soak: NOT RUN
- Performance/latency benchmark: NOT RUN
- Financial return / predictive accuracy: NOT MEASURED
- Synthetic tests: 16 source/episode contract cases including quiet-market heartbeat semantics
- Verified earlier synthetic CI: successful Node 24 tests and replay at SHA 60bcb070d3e98ff3fd25daff64dd33145ab5e002, GitHub Actions run 45166548150. Latest head must be checked separately in PR checks.
- Test command: node --test terminal/tests/sentinel-core.test.js
- Replay command: node scripts/sentinel_replay.mjs /tmp/sentinel-input.json /tmp/sentinel-output.json
- Replay input: generated synthetic 15-trade BTC fixture in workflow; never a real provider dataset
- Known limitations: in-memory trade storage capped at 100,000 trades/product; O(number of existing buckets) update path; caller-supplied rights are only a trusted adapter interface, not a secure production registry; all bars and episodes provisional; no real collector, no persistent outbox, no provider completeness proof
- Rollback: close this draft PR; delete isolated feature branch only after founder approval. No deployed state to roll back.
- Promotion: prohibited without founder review, provider-rights checks, real-source journal/replay evidence, failure tests, prospective detection usefulness, device tests and an approved 72-hour soak.

No test result, live data, provider entitlement or business value should be inferred from the existence of this document.
