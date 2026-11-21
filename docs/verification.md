# PR #1 verification evidence and completion gate

Latest completed remote execution recorded in this commit: **PASS**, run [44946607333](https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333), exact source `780df15bd74a38ed33c0389d3113050a1a0a1fd1`. All three jobs completed successfully; no remote failed run was concealed.

This follow-up adds explicit Vite dotenv/environment-exposure suppression, waits for the delayed response attempt in race assertions, and records the completed evidence. Those final changes passed local build, 23 Node and 23 Chromium checks. **They require their own exact-head remote run before PR completion.** The final run generates a SHA-named complete artifact containing its own `docs/verification.md`, per-check JSON and full logs. Do not substitute the earlier green SHA for that final result.

The complete remote report below was downloaded from artifact [14724072209](https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333/artifacts/14724072209) and independently checked against its archive SHA-256 `385c443d22a34a4177b1acf7b96d9df5421e8067b6b390e6d99d0c0c03a64318` before importing. It records every command, actual SHA, test/skip count, exit code, duration, lockfile hash and full output. The historical import-only report is `verification-import-baseline.md`; local remediation/fixed port-collision history is `verification-local-remediation.md`. All 168 upstream files remain unchanged.

Budget: no new recurring service, model/API inference or training was introduced. This first remote run's three compressed artifacts totaled 24,076 bytes, retained seven days. Test-step CPU/wall durations appear below; GitHub runner setup/download time is additional. Account billing/remaining included minutes and outbound package-download bytes were not queried or measured; no assertion of zero metered runner cost is made. No paid model or broker API was called.

---

# PR #1 exact-commit remote verification

Source commit: `780df15bd74a38ed33c0389d3113050a1a0a1fd1`.
Workflow: [44946607333, attempt 1](https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333/attempts/1).

Result: **PASS**.

This report is generated after the checks by GitHub Actions. It is an artifact named for the exact source SHA; it does not claim that a commit can contain its own resulting hash.

| Check | Tests | Skips | Exit | Seconds | Result |
|---|---:|---:|---:|---:|---|
| browser | 23 | 0 | 0 | 19.028 | PASS |
| build | None | 0 | 0 | 1.631 | PASS |
| core | 393 | 3 | 0 | 149.702 | PASS |
| install | None | 0 | 0 | 1.744 | PASS |
| node | 23 | 0 | 0 | 1.593 | PASS |
| oracle | 11 | 0 | 0 | 0.264 | PASS |
| source | None | 0 | 0 | 0.039 | PASS |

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
        "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/780df15bd74a38ed33c0389d3113050a1a0a1fd1",
        "commitHash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
        "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333"
      },
      "gitCommit": {
        "shortHash": "780df15",
        "hash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
        "subject": "Secure Oracle local boundary and bind research responses to immutable snapshots",
        "body": "Secure Oracle local boundary and bind research responses to immutable snapshots",
        "author": {
          "name": "kalashgit",
          "email": "142610207+kalashgit@users.noreply.github.com",
          "time": 1795293001000
        },
        "committer": {
          "name": "kalashgit",
          "email": "142610207+kalashgit@users.noreply.github.com",
          "time": 1795293001000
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
            "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "commitHash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333"
          },
          "gitCommit": {
            "shortHash": "780df15",
            "hash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "subject": "Secure Oracle local boundary and bind research responses to immutable snapshots",
            "body": "Secure Oracle local boundary and bind research responses to immutable snapshots",
            "author": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293001000
            },
            "committer": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293001000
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
            "commitHref": "https://github.com/kalashgit/AION-GENESYS/commit/780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "commitHash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "buildHref": "https://github.com/kalashgit/AION-GENESYS/actions/runs/44946607333"
          },
          "gitCommit": {
            "shortHash": "780df15",
            "hash": "780df15bd74a38ed33c0389d3113050a1a0a1fd1",
            "subject": "Secure Oracle local boundary and bind research responses to immutable snapshots",
            "body": "Secure Oracle local boundary and bind research responses to immutable snapshots",
            "author": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293001000
            },
            "committer": {
              "name": "kalashgit",
              "email": "142610207+kalashgit@users.noreply.github.com",
              "time": 1795293001000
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
                  "duration": 1325,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:10.836Z",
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
                  "duration": 998,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:15.856Z",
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
                  "duration": 962,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:16.905Z",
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
                  "duration": 1092,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:17.909Z",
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
                  "duration": 1047,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:19.022Z",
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
                  "duration": 1098,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:20.109Z",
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
                  "duration": 1102,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:21.249Z",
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
                  "duration": 705,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:22.401Z",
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
                  "duration": 1039,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:23.134Z",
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
                  "duration": 882,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:24.210Z",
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
                  "duration": 1000,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:25.118Z",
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
                  "duration": 1219,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:26.155Z",
                  "annotations": [],
                  "attachments": []
                }
              ],
              "status": "expected"
            }
          ],
          "id": "3f24d6111a62ad2e2b7b-42e241e06c43bce3ec45",
          "file": "genesys.spec.js",
          "line": 69,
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
                  "duration": 1692,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:10.846Z",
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
                  "duration": 1775,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:16.211Z",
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
                  "duration": 1292,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:18.065Z",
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
                  "duration": 1011,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:19.419Z",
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
                  "duration": 901,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:20.501Z",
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
                  "duration": 1702,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:21.464Z",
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
                  "duration": 937,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:23.202Z",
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
                  "duration": 1016,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:24.165Z",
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
                  "duration": 1246,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:25.206Z",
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
                  "duration": 657,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:26.503Z",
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
                  "duration": 713,
                  "errors": [],
                  "stdout": [],
                  "stderr": [],
                  "retry": 0,
                  "startTime": "2026-11-21T20:31:27.201Z",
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
    "startTime": "2026-11-21T20:31:09.450Z",
    "duration": 18595.173,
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
[32m✓ built in 968ms[39m

```

### core

Command: `/opt/hostedtoolcache/Python/3.12.16/x64/bin/python -m unittest discover -s tests -q`

```text
----------------------------------------------------------------------
Ran 393 tests in 148.902s

OK (skipped=3)

```

### install

Command: `npm ci`

```text

added 19 packages, and audited 20 packages in 2s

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

✔ HTTP bridge invokes extracted Python Genesys with no model or broker writes (699.085462ms)
✔ malformed and future evidence returns 400 (86.945008ms)
✔ rejects remote origins, DNS rebinding hosts, non-JSON, and broker paths (10.349319ms)
✔ oversized bodies are rejected before invoking Python (4.092899ms)
✔ unavailable worker is explicit and does not return successful research (3.437169ms)
✔ UTC 15s boundaries, late events and no fabricated empty buckets (1.221142ms)
✔ day/week boundary and retention remain sorted (0.890312ms)
✔ aggregation sums verified volume and respects event order (0.242535ms)
✔ unknown volume remains unknown (0.10493ms)
✔ REST parse validates data, sorts and deduplicates (0.241322ms)
✔ paged history covers every bucket with shared boundaries (0.204554ms)
✔ closed exchange history wins over partial local OHLCV and ignores replay (0.209253ms)
✔ REST rejects off-grid timestamps and invalid intervals (0.122414ms)
✔ full-week minute detail retains all bars after a live event (1.418479ms)
✔ development defaults local and rejects forged headers before proxying (67.271998ms)
✔ preview defaults local and rejects forged headers before proxying (19.206866ms)
✔ a real non-loopback client is denied even after an explicit unsafe Vite bind override (6.741025ms)
✔ worker rejects forwarded identities and real LAN peers before invocation (6.941629ms)
✔ legacy broker entrypoint exits disabled without opening a listener (37.094818ms)
✔ JS and extracted Python agree on fractional numeric hashes, cutoff, ID and revision (63.20957ms)
✔ request freezes independent evidence; canonical hash ignores key order and normalizes negative zero (2.042944ms)
✔ rejects every identity mismatch, invalid response types, extra fields and evaluation claims (58.029658ms)
✔ altering submitted evidence or hash is rejected by the actual Python boundary (113.754765ms)
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1479.732954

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
Ran 11 tests in 0.020s

OK

```

### source

Command: `/opt/hostedtoolcache/Python/3.12.16/x64/bin/python scripts/verify-extraction.py`

```text
Verified 168 unchanged Genesys source/test files at 9606d722eeb9dedf042a7751b381896c4091c6dd

```
