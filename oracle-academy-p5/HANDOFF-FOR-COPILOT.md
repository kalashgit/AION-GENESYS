# P5.5 — GitHub Copilot handoff

The live Academy was deployed to Vercel as a direct file upload; the Vercel project is not connected to a GitHub source repository. This directory captures the P5 core module, its regression contract and release closeout for source-control handoff.

## Source and deployment
- Live route: https://oracle-academy-candle-study.vercel.app/
- Current release: V5.5
- Engine integration: engine-v55.js on Vercel calls window.OracleP5Lab.
- New standalone module: p5-core.js
- Regression suite: tests/p5-regression.test.cjs
- Checklist: p5-checks.json
- The V5.4 route/engine are retained as rollback references on the deployment.

## Copilot instructions
1. Treat the current V5.5 deployed engine as the compatibility baseline. Do not rebuild or replace P1–P4.
2. Keep the P5 evidence view separate from P1/P2 mastery and spaced-retention scoring.
3. Preserve the free-workspace behavior: save/restore is local and ungraded.
4. Run all three commands in P5-CLOSEOUT.md before changing the engine.
5. Add browser tests for interaction and run physical iPhone Safari acceptance before calling P5 device-certified.
6. Before the next release, connect the Vercel project to this repository or import the deployed app source into a proper app repository; do not let an independent direct-upload copy and GitHub source drift.

This handoff is not a claim that the full Vercel engine source has already been migrated into GitHub. It documents the P5 source module and tests plus the integration contract.
