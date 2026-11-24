# I02 reproducible environment

Depends on technically verified I01 PR68 head `648c3c8d01d627a2a8606ac89de38b1c32e5a7d1`.
Its exact-head acceptance reference is in `campaign/acceptance/I01.json`.

Python **3.12.14**, Node **24.22.3**, Linux x86_64; actual OS/CPU/accelerator
observations are recorded separately from portable dependency/contract hashes.
`.python-version`, `.node-version`, `.nvmrc`, the existing npm integrity lock and
`campaign/environment.json` are authoritative. Hash/runtimes fail before install.

Core and orchestration currently need **zero third-party Python packages**.
Native Ollama transport also uses stdlib. Four explicit lock groups separate core,
model, orchestration and training. Empty model/training locks mean NOT PROVISIONED,
not an installed checkpoint or passed real-inference test. No optional ML framework,
installer or model download was added merely to fill a dependency list. Existing
vendor optional checks remain separately counted/skipped; no dependency auto-upgrade.

`python scripts/reproduce_environment.py --out verification/environment` creates
two new Python venvs without global site packages/pip, and two independent npm trees
using only the approved existing integrity-checked offline cache. Both normalized
installed package manifests and 13 canonical Python/JS vectors must agree. A missing
cache fails explicitly; CI primes only the existing reviewed npm lock beforehand.
No new production dependency was introduced. The existing esbuild postinstall is
retained as part of that locked dependency tree, not an imported skill installer.

`ResearchCanonical/1` is a narrow transport foundation for I03: UTF-16 key ordering,
raw Unicode preservation, safe integer numbers, decimal-string finance and bounded
body/depth/arrays. Duplicate escaped keys, prototype keys, NaN/Infinity, float or
exponent number literals, unsafe integers, surrogates and oversized inputs reject.
Numeric-looking object keys are serialized explicitly to avoid JS property-order drift.
Legacy numeric snapshot hashes are untouched and must use explicit I03 adapters.

`python scripts/offline_tests.py` activates a guard before importing tests and
proves an external socket attempt is denied before any connection. Research and
new environment tests run inside a clean stdlib-only venv without credentials.
This Python core profile does not masquerade as browser/provider networking tests;
full inherited Node/build/browser regression runs separately in the I01 workflow.
Node/browser runner counts use the preserved minimum baseline and zero skips/flaky
checks so adding tests does not repeat the earlier stale-exact-count failure.

Skills applied: harness-engineering (pre-effect drift/poison checks and fresh profiles),
ml4t-agent-tool-contracts (strict transport and rejection vectors), agent-architecture
(explicit optional runtime/status boundaries). No bundled setup scripts or Pixie server
was started. Model validity, training, economic returns and GPU performance remain
NOT MEASURED/BLOCKED. Network guard is test-process enforcement, not an OS sandbox
for hostile arbitrary code; stronger worker/evaluator isolation is a later gate.

Tests: seven environment/adversarial cases plus a two-language 13-vector matrix,
actual clean-install manifests/offline profile, inherited source/skills/Node/build/
browser/vendor suites. Local precommit execution completed in 11.078 seconds; the two dependency manifests
matched at `0d902e64ebcf61902bb5111e4215057716802bc80f6445ae51e477fb0ad9933a`.
This precommit run is not exact-head proof; the receipt now records dirty state.
Exact head, measured duration, hashes and failures/skips are
recorded in CI artifacts and PR after execution. Rollback: revert this unit's files;
prior source candidate and original npm/vendor locks are preserved.

CI failure retained: initial run45071149533 hid subprocess output; run45071356844
retained it and proved that shallow checkout omitted the frozen replay registration
commit. The fix is full source history plus preflight ancestry, not weakening the
registration or network-denial checks. Regression `HistoryTests` covers the missing
history path. Original failures remain on their run URLs.
