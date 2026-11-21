# PR #1 verification — final implementation evidence

**All implementation gates passed remotely** on exact code commit `a5538b834c55259c93ff53ab43034db03a9ad513`, [run 44947038060](https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060). The preceding remediation commit `780df15bd74a38ed33c0389d3113050a1a0a1fd1` also passed [run 44946607333](https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333). No remote failure is omitted.

This final follow-up archives evidence and assessment only: **no application, test, workflow, lockfile or vendor change**. Its exact-head CI must also finish green before controlled development-branch review. That final head's report is generated as `docs/verification.md` in the SHA-named CI artifact; the full verified report below permanently records the identical implementation tested at `a5538b8`. A Git commit cannot contain its own resulting SHA, so source code, evidence commit and exact-head runtime artifacts are identified separately.

The complete implementation report below was downloaded from [artifact 14723788706](https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060/artifacts/14723788706) and independently checked against archive SHA-256 `9b85b9b4f233f3f11ea3d076834887b16c6d69df5d929b35319038a86f51395c`. `ci-a5538b8-results.json` stores the structured results. Historical local/import results and the corrected temporary-port collision are recorded in `verification-local-remediation.md` and `verification-import-baseline.md`. Local passes are not represented as remote passes.

Budget: no new recurring infrastructure or model service. The implementation run produced 24,061 compressed artifact bytes with seven-day retention. Actual check durations are recorded below; runner setup/package/browser downloads add time and traffic. Account billing/remaining included minutes and package-download byte totals were not measured, so no zero-metered-cost claim is made. No inference, training, brokerage credentials, broker requests, merge or deployment occurred.

---

# PR #1 exact-commit remote verification

Source commit: `a5538b834c55259c93ff53ab43034db03a9ad513`.
Workflow: [44947038060, attempt 1](https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060/attempts/1).

Result: **PASS**.

This report is generated after the checks by GitHub Actions. It is an artifact named for the exact source SHA; it does not claim that a commit can contain its own resulting hash.

| Check | Tests | Skips | Exit | Seconds | Result |
|---|---:|---:|---:|---:|---|
| browser | 23 | 0 | 0 | 18.873 | PASS |
| build | None | 0 | 0 | 1.528 | PASS |
| core | 393 | 3 | 0 | 94.307 | PASS |
| install | None | 0 | 0 | 1.324 | PASS |
| node | 23 | 0 | 0 | 1.457 | PASS |
| oracle | 11 | 0 | 0 | 0.319 | PASS |
| source | None | 0 | 0 | 0.025 | PASS |

Complete commands, lockfile hashes, stdout/stderr, test JSON and counts accompany this report under `verification/` in the same artifact.

168 imported-source hashes are required. Core tests must run 393 with exactly 3 optional ML skips; Oracle 11, Node 23 and Chromium 23 with no skips or flaky results. Dependencies are installed from the unchanged npm lockfile.

No inference, training, broker credentials, broker requests, paid model services, merge or deployment. CI token permissions are contents:read; checkout credentials are not persisted.

Limits: single-user local development only; no authenticated LAN mode, physical TV/iPhone acceptance, verified live market capture, durable market replay, strategy/cost evaluation, sealed market evaluation or learning claim. NO_TRADE is a scope guard, not a strategy result.

## Complete check output

### browser

Command: `node node_modules/@playwright/test/cli.js test --reporter=json`

```text
{
  "config": {
    "argv": [
      "/opt/hostedtoolcache/node/24.22.3/x64/bin/node",
      "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/node_modules/@playwright/test/cli.js",
      "test",
      "--reporter=json"
    ],
    "configFile": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/playwright.config.js",
    "rootDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/tests/browser",
    "failOnFlakyTests": false,
    "forbidOnly": false,
    "fullyParallel": false,
    "globalSetup": null,
    "globalTeardown": null,
    "globalTimeout": 0,
    "grep": {},
    "grepInvert": null,
    "maxFailures": 0,
    "metadata": {
      "ci": {
        "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/a5538b834c55259c93ff53ab43034db03a9ad513",
        "commitHash": "a5538b834c55259c93ff53ab43034db03a9ad513",
        "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060"
      },
      "gitCommit": {
        "shortHash": "a5538b8",
        "hash": "a5538b834c55259c93ff53ab43034db03a9ad513",
        "subject": "Record completed CI evidence and harden environment and stale-response checks",
        "body": "Record completed CI evidence and harden environment and stale-response checks",
        "author": {
          "name": "kalashgit",
          "email": "142610207+kalashgit@users.noreply.github.com",
          "time": 1795293286000
        },
        "committer": {
          "name": "kalashgit",
          "email": "142610207+kalashgit@users.noreply.github.com",
          "time": 1795293286000
        },
        "branch": "feature/oracle-genesys-extraction"
      },
      "actualWorkers": 2
    },
    "preserveOutput": "always",
    "projects": [
      {
        "outputDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/test-results",
        "repeatEach": 1,
        "retries": 0,
        "metadata": {
          "ci": {
            "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/a5538b834c55259c93ff53ab43034db03a9ad513",
            "commitHash": "a5538b834c55259c93ff53ab43034db03a9ad513",
            "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060"
          },
          "gitCommit": {
            "shortHash": "a5538b8",
            "hash": "a5538b834c55259c93ff53ab43034db03a9ad513",
            "subject": "Record completed CI evidence and harden environment and stale-response checks",
            "body": "Record completed CI evidence and harden environment and stale-response checks",
            "author": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293286000
            },
            "committer": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293286000
            },
            "branch": "feature/oracle-genesys-extraction"
          },
          "actualWorkers": 2
        },
        "id": "",
        "name": "",
        "testDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/tests/browser",
        "testIgnore": [],
        "testMatch": [
          "**/*.@(spec|test).?(c|m)[jt]s?(x)"
        ],
        "timeout": 30000
      }
    ],
    "filteredProjects": [
      {
        "grep": {},
        "grepInvert": null,
        "outputDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/test-results",
        "repeatEach": 1,
        "retries": 0,
        "metadata": {
          "ci": {
            "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/a5538b834c55259c93ff53ab43034db03a9ad513",
            "commitHash": "a5538b834c55259c93ff53ab43034db03a9ad513",
            "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44947038060"
          },
          "gitCommit": {
            "shortHash": "a5538b8",
            "hash": "a5538b834c55259c93ff53ab43034db03a9ad513",
            "subject": "Record completed CI evidence and harden environment and stale-response checks",
            "body": "Record completed CI evidence and harden environment and stale-response checks",
            "author": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293286000
            },
            "committer": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293286000
            },
            "branch": "feature/oracle-genesys-extraction"
          },
          "actualWorkers": 2
        },
        "name": "",
        "testDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/tests/browser",
        "snapshotDir": "/home/runner/work/AION-GENESYS/AION-GENESYS/terminal/tests/browser",
        "testIgnore": [],
        "testMatch": "**/*.@(spec|test).?(c|m)[jt]s?(x)",
        "timeout": 30000,
        "use": {
          "baseURL": "http://127.0.0.1:5173",
          "headless": true,
          "channel": "chromium"
        },
        "dependencies": [],
        "ignoreSnapshots": false,
        "__projectId": ""
      }
    ],
    "quiet": false,
    "reporter": [
      [
        "json"
      ]
    ],
    "reportSlowTests": {
      "max": 5,
      "threshold": 300000
    },
    "shard": null,
    "tags": [],
    "updateSnapshots": "default",
    "updateSourceMethod": "patch",
    "version": "1.65.1",
    "workers": 2,
    "webServer": null
  },
  "suites": [
    {
      "title": "genesys.spec.js",
      "file": "genesys.spec.js",
      "column": 0,
      "line": 0,
      "specs": [
        {
          "title": "browser reaches extracted Python and validates immutable evidence identity",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1608,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:35.380Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-f02fa9d9f21f534345c9",
          "file": "genesys.spec.js",
          "line": 13,
          "column": 1
        },
        {
          "title": "worker offline leaves chart and controls usable",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1048,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:37.724Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-1f06a7b8d9a339ec31ab",
          "file": "genesys.spec.js",
          "line": 29,
          "column": 1
        },
        {
          "title": "rejects a response with invalid request_id",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1138,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:38.839Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-773f06e4c6b43c18dd31",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid snapshot_hash",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1287,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:40.048Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-debdc00b4e19997be3f3",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid evidence_hash",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1217,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:41.376Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-b0b2bb1c9584756f5683",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid research_cutoff_ms",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1210,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:42.646Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-c4a1b7a69df0db82deec",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid snapshot_revision",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1246,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:43.896Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-e96d43d4f2a705cb16d5",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid schema",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 968,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:45.180Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-8d87ee3cbe6a2a6ae366",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid missing",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1726,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:46.196Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-dd578aec6e20a7e6b520",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "rejects a response with invalid extra",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1198,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:48.010Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-0e622660328bdd03f675",
          "file": "genesys.spec.js",
          "line": 38,
          "column": 3
        },
        {
          "title": "changed candle contents supersede in-flight review without changing symbol or timeframe",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1282,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:49.261Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-5a801a347298f06e17fb",
          "file": "genesys.spec.js",
          "line": 54,
          "column": 1
        },
        {
          "title": "older response cannot replace a newer accepted review",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 0,
                  "parallelIndex": 0,
                  "status": "passed",
                  "duration": 1184,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:50.589Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-42e241e06c43bce3ec45",
          "file": "genesys.spec.js",
          "line": 71,
          "column": 1
        }
      ]
    },
    {
      "title": "terminal.spec.js",
      "file": "terminal.spec.js",
      "column": 0,
      "line": 0,
      "specs": [
        {
          "title": "independent interval/range, detail, fit all and no duplicate trade price",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1816,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:35.482Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-0ddcea60e126a89c69ed",
          "file": "terminal.spec.js",
          "line": 14,
          "column": 1
        },
        {
          "title": "focus, pause, crosshair and saved preferences",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1926,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:37.994Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-90775d042d1312724f2a",
          "file": "terminal.spec.js",
          "line": 23,
          "column": 1
        },
        {
          "title": "layout 1920",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1546,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:40.043Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-4418c137d4bc18312826",
          "file": "terminal.spec.js",
          "line": 30,
          "column": 73
        },
        {
          "title": "layout 390",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1109,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:41.645Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-8cde726873a9e0fa8077",
          "file": "terminal.spec.js",
          "line": 30,
          "column": 73
        },
        {
          "title": "KLineChart candidate receives true 15s trade bars",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1091,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:42.832Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-bb4b5e9c968ce57d6c62",
          "file": "terminal.spec.js",
          "line": 37,
          "column": 1
        },
        {
          "title": "stale state and market changes do not retain prior price",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1854,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:43.996Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-83d079c9878e5b3d1d59",
          "file": "terminal.spec.js",
          "line": 38,
          "column": 1
        },
        {
          "title": "remote direction moves focus, preserves range and selected interval",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1088,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:45.909Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-48309d600610a7c0c59e",
          "file": "terminal.spec.js",
          "line": 39,
          "column": 1
        },
        {
          "title": "sub-minute detail does not double-count shared candle volume",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 718,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:47.036Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-737719e84ae68eab144c",
          "file": "terminal.spec.js",
          "line": 40,
          "column": 1
        },
        {
          "title": "week minute detail survives a new live trade",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1381,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:47.791Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-c60668b59a753d064465",
          "file": "terminal.spec.js",
          "line": 56,
          "column": 1
        },
        {
          "title": "delayed and invalid trades cannot report LIVE",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 727,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:49.211Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-c24f4cb551659f8bdb52",
          "file": "terminal.spec.js",
          "line": 73,
          "column": 1
        },
        {
          "title": "default TV fits 1080p without scrolling and keeps chart focus visible",
          "ok": true,
          "tags": [],
          "tests": [
            {
              "timeout": 30000,
              "annotations": [],
              "expectedStatus": "passed",
              "projectId": "",
              "projectName": "",
              "results": [
                {
                  "workerIndex": 1,
                  "parallelIndex": 1,
                  "status": "passed",
                  "duration": 1126,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:35:49.997Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "c79f8252e6c10aecaaca-1e56a13974f01bab66fe",
          "file": "terminal.spec.js",
          "line": 81,
          "column": 1
        }
      ]
    }
  ],
  "errors": [],
  "stats": {
    "startTime": "2026-11-21T20:35:33.798Z",
    "duration": 18091.054,
    "expected": 23,
    "skipped": 0,
    "unexpected": 0,
    "flaky": 0
  }
}

```

### build

Command: `npm run build`

```text

> aion-chart@0.1.0 build
> vite build

[36mvite v7.3.8 [32mbuilding client environment for production...[36m[39m
transforming...
[32m✓[39m 15 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32mprototype.html                  [39m[1m[2m  1.10 kB[22m[1m[22m[2m │ gzip:  0.67 kB[22m
[2mdist/[22m[32mindex.html                      [39m[1m[2m  4.97 kB[22m[1m[22m[2m │ gzip:  1.94 kB[22m
[2mdist/[22m[2massets/[22m[35mterminal-3qu2YFK7.css    [39m[1m[2m 14.84 kB[22m[1m[22m[2m │ gzip:  3.72 kB[22m
[2mdist/[22m[2massets/[22m[36mmarket-data-4P1DF8wA.js  [39m[1m[2m  2.63 kB[22m[1m[22m[2m │ gzip:  1.31 kB[22m
[2mdist/[22m[2massets/[22m[36mterminal-CS84oZOK.js     [39m[1m[2m 28.44 kB[22m[1m[22m[2m │ gzip: 10.12 kB[22m
[2mdist/[22m[2massets/[22m[36mprototype-BdykkiKq.js    [39m[1m[2m242.52 kB[22m[1m[22m[2m │ gzip: 63.98 kB[22m
[32m✓ built in 1.10s[39m

```

### core

Command: `/opt/hostedtoolcache/Python/3.12.16/x64/bin/python -m unittest discover -s tests -q`

```text
----------------------------------------------------------------------
Ran 393 tests in 93.759s

OK (skipped=3)

```

### install

Command: `npm ci`

```text

added 19 packages, and audited 20 packages in 1s

5 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.

```

### node

Command: `npm test`

```text

> aion-chart@0.1.0 test
> node --test tests/*.test.js

✔ HTTP bridge invokes extracted Python Genesys with no model or broker writes (314.015182ms)
✔ malformed and future evidence returns 400 (106.687722ms)
✔ rejects remote origins, DNS rebinding hosts, non-JSON, and broker paths (13.262266ms)
✔ oversized bodies are rejected before invoking Python (5.220281ms)
✔ unavailable worker is explicit and does not return successful research (4.499498ms)
✔ UTC 15s boundaries, late events and no fabricated empty buckets (1.617631ms)
✔ day/week boundary and retention remain sorted (1.115958ms)
✔ aggregation sums verified volume and respects event order (0.271609ms)
✔ unknown volume remains unknown (0.123683ms)
✔ REST parse validates data, sorts and deduplicates (0.345892ms)
✔ paged history covers every bucket with shared boundaries (0.311568ms)
✔ closed exchange history wins over partial local OHLCV and ignores replay (0.248409ms)
✔ REST rejects off-grid timestamps and invalid intervals (0.168489ms)
✔ full-week minute detail retains all bars after a live event (1.938901ms)
✔ development defaults local and rejects forged headers before proxying (97.019731ms)
✔ preview defaults local and rejects forged headers before proxying (30.664291ms)
✔ a real non-loopback client is denied even after an explicit unsafe Vite bind override (10.762161ms)
✔ worker rejects forwarded identities and real LAN peers before invocation (9.667964ms)
✔ legacy broker entrypoint exits disabled without opening a listener (43.822842ms)
✔ JS and extracted Python agree on fractional numeric hashes, cutoff, ID and revision (79.158317ms)
✔ request freezes independent evidence; canonical hash ignores key order and normalizes negative zero (2.236968ms)
✔ rejects every identity mismatch, invalid response types, extra fields and evaluation claims (70.750874ms)
✔ altering submitted evidence or hash is rejected by the actual Python boundary (137.09468ms)
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1320.966105

```

### oracle

Command: `/opt/hostedtoolcache/Python/3.12.16/x64/bin/python -m unittest discover -s tests -v`

```text
test_actual_upstream_baseline_becomes_research_requests_not_labels (test_genesys_review.PortableIntakeTests.test_actual_upstream_baseline_becomes_research_requests_not_labels) ... ok
test_tampered_evaluation_record_rejected (test_genesys_review.PortableIntakeTests.test_tampered_evaluation_record_rejected) ... ok
test_bounds_and_empty_evidence_fail_closed (test_genesys_review.ReviewTests.test_bounds_and_empty_evidence_fail_closed) ... ok
test_broker_inputs_generated_code_and_wrong_sources_rejected (test_genesys_review.ReviewTests.test_broker_inputs_generated_code_and_wrong_sources_rejected) ... ok
test_cross_runtime_numeric_identity_and_negative_zero (test_genesys_review.ReviewTests.test_cross_runtime_numeric_identity_and_negative_zero) ... ok
test_duplicate_and_unordered_bars_rejected (test_genesys_review.ReviewTests.test_duplicate_and_unordered_bars_rejected) ... ok
test_future_or_forming_bars_cannot_enter_evidence (test_genesys_review.ReviewTests.test_future_or_forming_bars_cannot_enter_evidence) ... ok
test_no_mutation_and_hash_changes_with_evidence (test_genesys_review.ReviewTests.test_no_mutation_and_hash_changes_with_evidence) ... ok
test_prices_and_bounds_are_validated (test_genesys_review.ReviewTests.test_prices_and_bounds_are_validated) ... ok
test_real_genesys_gate_and_hash_are_deterministic (test_genesys_review.ReviewTests.test_real_genesys_gate_and_hash_are_deterministic) ... ok
test_request_identity_cutoff_hash_and_revision_must_match (test_genesys_review.ReviewTests.test_request_identity_cutoff_hash_and_revision_must_match) ... ok

----------------------------------------------------------------------
Ran 11 tests in 0.007s

OK

```

### source

Command: `/opt/hostedtoolcache/Python/3.12.16/x64/bin/python scripts/verify-extraction.py`

```text
Verified 168 unchanged Genesys source/test files at 9606d722eeb9dedf042a7751b381896c4091c6dd

```
