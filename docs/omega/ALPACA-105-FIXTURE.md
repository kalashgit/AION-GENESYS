# Issue #105 — Alpaca fixture slice
Constitution v1.1, S02/S03/S04 partial fixture evidence only. Based on e9d47effd8b4f3d34c04f67c1c017bfcaf734d19; isolated for review because the integration branch and Claude work are not reconciled. No main or runtime modification.

Founder TV evidence: WebSocket authenticated and five subscriptions acknowledged; 30s window returned zero trades. No provider trade reception or retention permission established. No key is included.

Run: node --test radar/tests/alpaca-fixture-bars.test.js

6 grouped assertions executed in the authoring JavaScript runtime against the same functions; Node test runner, full repository regression and TV tests not run. No live input, database, UI or shared Coinbase refactor. The provisional condition policy is synthetic only; exchange identity/date trade ID semantics, correction timestamp semantics, full condition table, sessions, persistent rights/lineage, replay/reconnect, UI, OIB and actual provider acceptance remain open. No coverage or trading advantage claim. No paid dependencies. Rollback: ignore this branch or revert the added files. Follow #105 for the remainder. Official schema: https://docs.alpaca.markets/us/docs/real-time-stock-pricing-data.
