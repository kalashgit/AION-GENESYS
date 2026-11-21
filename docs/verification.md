# PR #1 remediation verification

Starting audited commit: `6f3d9160c9c54e8b0120cdd67fc8e9bd8ea98f26`. Current branch: `feature/oracle-genesys-extraction`. Remote CI is **PENDING EXECUTION** for this remediation at the time of this source update; no remote success is claimed here.

## Local remediation evidence

* 168 imported-source hash checks: PASS, unchanged; captured synthetic baseline fixture hash: PASS.
* Python core: 393 run, exactly 3 optional ML skips, no failures/errors, 134.035 seconds. No ML packages installed.
* Oracle adapter: 11 tests, no skips/failures.
* Node HTTP/network/identity/candle tests: 23 tests, no skips/failures; 2.252 seconds through the recorded check runner.
* Chromium: 23 tests, no skips/failures in the initial remediation run (16.9 seconds), including snapshot mutation/out-of-order responses, malformed identities, actual Python path and worker outage.
* Vite build and `npm ci` from the unchanged lockfile: PASS. No new package dependency.
* npm lockfile SHA-256: `2d02427034fbda854d8a4452c06c6910445f52112d97bc920015260bb8f689ca`.

A local rerun initially collided with the browser server because Vite treats a zero port as its default. The failed test output was retained. Security test servers now allocate separate temporary ports and close on failure; the full 23-test Node suite passed on rerun. An earlier test-only Vite dependency-scan shutdown diagnostic was removed by disabling prebundling for those isolated server tests; application dependency scanning is unchanged. No failing test is ignored. The imported baseline record is retained in `verification-import-baseline.md` as historical evidence only.

## Exact-commit remote CI protocol

The workflow runs only on pushes to this draft feature branch or explicit manual dispatch, with `contents:read`, non-persisted checkout credentials, bounded job timeouts and no model/broker/deploy step. Each runner checks its checkout against `GITHUB_SHA`. Source, Oracle, core, lockfile install, production build, Node/network and Chromium results include the actual source SHA, command, exit status, duration, test and skip counts, lockfile hash and complete stdout/stderr.

After both test jobs, the report job creates **`docs/verification.md` inside the exact-SHA `oracle-verification-<SHA>` artifact**, alongside all JSON result records and complete logs. This avoids the impossible claim that a Git commit contains its own resulting SHA. This tracked document will also record the first completed remote execution when observed; any subsequent documentation commit must receive its own green CI and exact-SHA artifact before final acceptance. Local results are not remote CI results.

## Limits and approval boundary

Single-user local development only; authenticated LAN/phone pairing is not implemented. Browser market data remains UNVERIFIED. A constant NO_TRADE response is a scope guard: no financial strategy, fees, risk or profitability was evaluated. No durable market capture/replay, independent market holdout, causal-learning improvement or physical TV/iPhone validation is claimed. Model inference, training, broker writes, credentials, merge and deployment remain disabled/unauthorized. See `SECURITY-BOUNDARY.md`, `SNAPSHOT-IDENTITY.md` and `NEXT-WORK-UNITS.md`.
