# Oracle inventory — terminal supplied and Genesys extracted

This supplements the historical [P001 audit](P001-repo-inventory.md). The owner's terminal ZIP resolved the missing **development source** after that audit; the deployed site/commit is still unverified.

| Component | Current source | Provenance/status |
|---|---|---|
| Terminal | `terminal/` | `AION_Terminal_M0_M1_reviewed.zip`; archive/file hashes in `source-manifest.json`; Canvas active, KLineChart prototype |
| Genesys core | `vendor/genesys/aion_genesis/` | Exact unmodified Tradeflow `9606d722eeb9dedf042a7751b381896c4091c6dd:research/aion-v06/aion_genesis/` |
| Genesys core tests | `vendor/genesys/tests/` | Upstream portable tests; optional ML tests visibly skip without dependencies |
| Upstream app-dependent test | `vendor/genesys/upstream-integration-tests/test_genesys_operational_intake.py` | Preserved; requires full TradeFlow app, not run as an Oracle core test |
| Oracle/Genesys adapter | `oracle/genesys_review.py`, `terminal/genesys-server.js`, `terminal/genesys-panel.js` | New local deterministic evidence review using actual imported Genesys modules; no LLM calls/training/broker writes |
| Browser and adapter verification | `terminal/tests/`, `tests/` | Unit, subprocess/HTTP and browser fixtures; see `verification.md` |
| Source integrity | `scripts/verify-extraction.py` | Checks all 168 imported Genesys files against source hashes |

GitHub destination: `kalashgit/AION-GENESYS`, feature branch `feature/oracle-genesys-extraction`, based on `849b80191d747607ac26490161e9c0328dca4daf`. Main remains unchanged. No source or deployment in Tradeflow was modified.

Commands: see root README. Dependencies are installed from the supplied terminal npm lockfile. Python core has no mandatory third-party dependencies. The default work unit does not install torch, transformers, peft, Ollama or model weights. Source hashes are pinned; runtime/ML pinning and production hosting remain future work.

## PR #1 remediation increment

Current access policy: `terminal/local-access.js`, localhost dev/preview, exact research proxy only, inert `terminal/server.js`. Identity contract: `terminal/genesys-contract.js`, `genesys-review.schema.json`, `oracle/genesys_review.py`, browser revision/supersession handling. No financial strategy is evaluated. Upstream source remains unchanged. Exact-head CI evidence is recorded in `verification.md` and the workflow's SHA-named complete-report artifact. Security findings and remaining LAN/device/research limits are in `SECURITY-BOUNDARY.md`; the next three bounded units are designed in `NEXT-WORK-UNITS.md`.
