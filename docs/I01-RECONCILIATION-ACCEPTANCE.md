# I01 reconciled source candidate

Canonical input: PR67 `91245e53e5221d63f3a0d85468bf076b2fe90019`, including the
verified cross-repository Lab Python → existing Oracle JS/browser vertical slice.
Sibling PR66 `7d35245b40ec402d469ae50a003035751eaffb32` is preserved unchanged.
Its alternate `IntegrationLock/1` is not installed beside the canonical implementation.

Ported controls: complete local ancestry traversal, unchanged vendor enforcement,
explicit checked-out head SHA, and runner count gates updated to the actual
43 Node / 38 Chromium PR67 suite. The PR66 whole-runtime equality check would
reject PR67's intentional read-only UI, so it is not applied to new adapters.
Existing source/skills/rights remain unchanged. Campaign docs are copied byte-for-byte
from PR64's pinned tree without replacing PR67's implementation files.

A concrete review gap was reproduced: declaring a source check PASS with no artifact
hash was accepted. `TestReconciledControls.test_pass_cannot_be_declared_without_artifact_hash`
failed before the minimal guard and passes afterward. Logs are retained in the
session and CI will archive current receipts. The guard validates evidence shape,
not independent authenticity of a supplied hash.

Lab PR10/19 divergence is documentation versus executable persistent journal.
The candidate retains exact PR19 executable source and records PR10's newer handoff
as a separate source; neither original branch is merged or changed. The public
laboratory remains a separate checkout and no private application source is copied
there. PR18's pinned 16-skill import remains byte-identical.

`campaign/receipts/I01-skill-use.json` records actual current-session reads and their
concrete applied decisions. It is agent self-report supported by this tool session,
not an independent attestation. The existing static skill probe stays labeled static.
Root/user instructions override imported design-only/PDF and Pixie setup defaults;
no imported installation/upgrade scripts were executed.

Reproduce: `python -m unittest discover -s campaign/tests -v`,
`python -m campaign.verify_integration_lock --check-checkout`,
`python scripts/check_skill_dependencies.py`, `python scripts/verify_codex_skills.py`,
`python scripts/verify-extraction.py`. The inherited I01 workflow runs the full
246 research / 393 vendor (3 optional skips) / 11 Oracle / 43 Lab Python suites,
43 Node tests, build, 38 browser tests, live source checks and technical receipts.
It now checks out and reports the actual PR head rather than a synthetic merge SHA.
Exact-head results are recorded in the draft PR and existing I01 issue after observation.

The software/source gate and founder's merge/reviewer approval are separate.
No merge or economic/security independence approval is claimed. Later development
branches may stack on the technically verified review candidate; production/main
and original branches remain untouched. Real inference is currently blocked:
no Ollama binary, no responding loopback tags endpoint, no provisioned approved
checkpoint and no installed torch/transformers. No model download is authorized
or attempted. I04 independently held signing key/anchor and custody provisioning
remain external gates; same-account hashes are never signatures.

Rollback: revert only this candidate's reconciliation changes, or remove its
isolated worktree after preserving receipts. Original PR66/67 and source pins remain.
