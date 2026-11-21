# Oracle Genesys extraction — verification record

21 November 2026, local isolated workspace. Upstream Genesys commit: `9606d722eeb9dedf042a7751b381896c4091c6dd`. Destination base: `849b80191d747607ac26490161e9c0328dca4daf`, branch `feature/oracle-genesys-extraction`. This report describes the source tree containing this report; the draft PR provides its resulting commit SHA.

| Check | Exact command / working directory | Observed result |
|---|---|---|
| Source integrity | `python scripts/verify-extraction.py`, root | PASS: all 168 imported Genesys files match their upstream SHA-256 hashes; captured baseline failure fixture hash also matches |
| Oracle and portable intake | `python -m unittest discover -s tests -v`, root | PASS: 9 tests, no skips; includes 20 identical evidence-review runs, future/forming/duplicate/unordered/invalid-price rejection, wrong provider/broker fields, immutable input and non-training intake |
| Extracted core regressions | `python -m unittest discover -s tests -q`, `vendor/genesys/` | PASS: 393 run, 3 optional ML skips, no failures/errors, 135.877 seconds; 390 executed tests passed |
| Terminal data/HTTP tests | `npm test`, `terminal/` | PASS: 14/14, no skips; actual Node→Python invocation, invalid input, nonlocal origin/Host, size and method restrictions, worker unavailable, inherited candle invariants |
| Browser integration/regressions | `npm run test:browser`, `terminal/` | PASS: 14/14 in 12.8 seconds; 11 inherited terminal checks plus 3 Genesys checks, including actual browser→Vite→local Node→extracted Python execution and offline degradation |
| Production bundle | `npm run build`, `terminal/` | PASS: Vite 7.3.8, 13 modules; default terminal bundle ~22.75 kB and separate KLineChart prototype ~242.52 kB before gzip |
| Whitespace | `git diff --cached --check -- . ':!vendor/genesys/**'` | PASS for Oracle/import integration files; vendor whitespace is deliberately unchanged to preserve source hashes |

Environment: Python 3.12.14, Node 24.22.3. `npm ci` installed the supplied lockfile dependencies: KLineChart 10.1.1, ws 8.23.0, Vite 7.3.8, Playwright 1.65.1. No dependency upgrades were introduced. Chromium was installed only to run local browser tests.

The first extracted-core run found one missing ASIL forensic-reference dependency. Five frozen reference files were then included from the same upstream commit without modifications; the complete 393-test suite was rerun and passed as recorded above. The original test tied to the complete TradeFlow app is preserved separately, with portable intake tests using actual upstream baseline output. No failing test was ignored to obtain the final result. The three optional ML tests remain skipped because torch/transformers/peft are not installed.

Desktop 1920px, phone-width 390px and default 1080p TV viewport screenshots were generated. Desktop and mobile images were inspected; layout/overflow and TV focus checks passed. Browser exchange traffic was intercepted with deterministic fixtures. Screenshot LIVE labels belong to those fixture tests; they do not prove a live feed. Real Coinbase availability, physical Android TV/iPhone, pairing, broker quotes and production deployment were not tested.

No model inference, training, protected-holdout experiment, credentials or broker action ran. Historical negative Qwen/ASIL research findings remain documented in `P001-repo-inventory.md` and the upstream source. The branch does not claim market strategy learning or a working trained Oracle model.

Local detailed logs are under ignored `verification/`; generated screenshots/builds are ignored. A manual-only `.github/workflows/oracle-ci.yml` repeats these checks without installing ML dependencies, calling paid/model APIs or deploying. It is not automatically dispatched by publishing this branch/PR; local results above are not represented as exact-commit remote CI results.
