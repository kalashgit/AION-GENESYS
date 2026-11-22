# I04 — durable evidence software, external custody blocked

This draft implements the private synthetic development store on I03, not an
independently controlled evaluator deployment. The I04 campaign gate remains
**BLOCKED_EXTERNAL_CUSTODY**; `deployment_readiness().may_advance_I05` is false.
No model inference, scientific registration authority, model learning, broker
operation or production merge is implied.

## Implemented behavior

`research_store/store.py` owns one private SQLite WAL writer and CAS directory.
`BEGIN IMMEDIATE`, expected sequence, tenant/event ID uniqueness and foreign keys
atomically persist event + optional outbox + immutable manifest/checkpoint.
Duplicate delivery returns the original acknowledgment; conflicting reuse fails.
Experiment, hypothesis, evaluation and memory projections reference existing
immutable content. Prior-evidence/input references cannot dangle. These are
storage projections: experiments are `LOCAL_UNANCHORED_NOT_RUNNABLE`, evaluator
receipts remain `SAME_HOST`, and memory is `NOT_APPROVED`. S01/I05 own later
registration/permission authority; rights/risk service tables are not duplicated.

Identifiers never supply filesystem paths. Directories are owner-only0700,
SQLite/lock files0600, and published CAS blobs0400 (stricter than0600). CAS uses
exclusive no-follow staging, hash verification, file/parent fsync and exclusive
hard-link publication before metadata reference. Reads reject symlink shards,
nonregular files (nonblocking open also rejects FIFO attacks), additional hard
links, wrong owner/mode/size and digest mismatch. Artifacts are capped at100MiB;
contract/state requests at256KiB, outbox at1000 queued effects and read pages128.
One tenant is bound to one store directory. SQL triggers reject history mutation;
they do not protect against the same-account host administrator.

Write failure stops admission; interrupted staging survives restart and requires
operator reconciliation. No evidence is silently deleted to repair corruption.
Opening unknown schemas, changed migration bytes, corrupt SQLite, competing
writers or an incorrect tenant fails. Legacy imports preserve exact original
bytes and retain `UNVERIFIED_SOURCE_REPORTED`; the public Lab journal is not edited.

`custody.py` verifies a domain-separated `StoreAnchor/1` with the optional pinned
`cryptography` Ed25519 provider. The trust registry is an operator-supplied pinned
public-key map, never a model-supplied key. Unknown key/version, malformed fields,
forged signature, wrong store or replaced complete chain fail. Test keys are
created only inside synthetic tests. Valid signatures under those keys do **not**
establish independent ownership, origin, licensing or evaluation approval.

`recovery.py` locks the stopped writer, verifies all CAS/SQL/event data and copies
a consistent SQLite snapshot and verified artifacts into a **new** private
directory. Existing destinations and in-place truncation are rejected; the source
and acknowledged event/outbox identities survive. This is a tested same-host
recovery primitive, not an attested encrypted disaster-backup service. Orphan
staging remains in the source for operator review.

## Reproduction and observed tests

Pinned Python3.12.14/Node24.22.3 remain unchanged. Core is still stdlib-only.
The explicitly optional `requirements/custody.lock` pins reviewed Linux x86_64
wheels for cryptography50.0.0 (Apache-2.0 OR BSD-3-Clause), cffi2.1.1 (MIT-0) and
pycparser3.0 (BSD-3-Clause), including all applicable dependencies and SHA256.
Wheel metadata is in `campaign/custody-dependencies.json`. No skill setup script,
ML dependency, checkpoint download, paid endpoint or training install was run.
Two fresh local custody environments matched exactly (including bundled pip25.0.1):
manifest SHA256 `e22685d045b92d6541a35a07a35629e4b69cf4f977a05e52493d8fc21a6e935c`.

```sh
python scripts/check_environment.py
python -m venv /tmp/aion-custody
/tmp/aion-custody/bin/python -m pip install --index-url https://pypi.org/simple --only-binary=:all: --require-hashes -r requirements/custody.lock
PYTHONPATH=scripts/offline /tmp/aion-custody/bin/python scripts/verify_evidence_store.py --out /tmp/aion-store-acceptance
python -m unittest discover -s tests/environment -v
python scripts/check_research_contracts.py
```

The store suite runs **100 actual SIGKILL/restart/redelivery trials**:50 before
commit and50 after commit before caller acknowledgment. The receipt derives
lost-acknowledged-event and duplicate logical-outbox counts from recovered IDs.
A separate100-event benchmark measures append/commit p95 at10 events/s, including
history verification; acceptance requires p95<=100ms. This small-run SLO does not
establish performance for arbitrarily long journals: full history is checked on
append/read and rotation requires a future independently signed checkpoint.

Other adversaries cover transaction rollback, sequence/conflicting idempotency,
immutable lineage, corrupt CAS/database, symlink/path/FIFO/hard-link attacks,
foreign/missing references, disk-full admission stop, receipt forgery, complete
chain replacement and recovery into a new directory. The separate-UID fixture
first proves its public control is readable, then requires OS denial of owned
label/key canaries. It is skipped locally because sudo is absent; CI requires it
without skips. A CI fixture does not attest production proposer/evaluator isolation.

`campaign/receipts/I04-preimplementation-failures.log` retains the failing lineage
and unimplemented recovery tests. The initial unsafe-directory fixture inherited
umask0077, so it was corrected to explicitly chmod0755. Adding a campaign-local
lock review also exposed the old environment fixture's mkdir assumption; that
failure is preserved separately and its setup now permits an existing directory.
An intermediate SIGKILL worker indentation error was corrected before acceptance.
A final wrong-path adversary reproduced empty-source initialization during snapshot;
that failure is retained in `I04-recovery-path-failure.log` and recovery now requires
an existing regular database without creating the wrong source. Benchmark receipts
retain every measured latency and are written before an SLO-failure exit.
Exact-head Actions and measured final receipts are linked from the draft PR and
issue17; CI uploads only synthetic test logs/metadata, never database/CAS/key files.

## Remaining gate and why dependent work is held

I04's exact backlog acceptance says: **“Receipt signature verifies under
independently held public key.”** Its implementation instructions also require
separate proposer/runner/evaluator OS users, an evaluator-owned label/key mount,
an existing encrypted volume and a reviewer-owned receipt anchor. None is
configured or independently attested in this workspace. A public-key/anchor
reference and reviewer identity were requested; no private key is requested or
invented. The user instruction says to continue only when the earlier gate is
verified. Therefore I05, G01, S01 and G10 remain dependency-blocked; same-account
hashes or temporary test signatures cannot close this gate.

The previous runtime probe also found no Ollama executable/service or approved
checkpoint manifest. Actual Genesis inference remains **BLOCKED**, with zero
inferences and no authentic model-call receipt. A synthetic I03 `ModelCall/1`
BLOCKED fixture is not a model execution. The experimental Oracle inspection
adapter displays available versioned evidence as unverified; it does not display
a genuine Genesis hypothesis or financial performance.

## Skills, costs and rollback

Actual session reads and applied decisions are recorded in
`campaign/receipts/I04-skill-use.json`: agent-state-memory for versioned checkpoints,
registry-system for immutable lineage, harness-engineering for crash/adversarial
measurement, tool-contracts for strict scope and key boundaries. Root AGENTS and
campaign semantics override imported overwrite/install examples. No third-party
skill installer was executed.

No new paid service was provisioned; paid endpoints/model calls/training calls=0.
Receipts report actual wall time, CPU count, platform, latency and skips. CPU billing,
energy and whole-session monetary cost are NOT MEASURED, not asserted zero.

Rollback: stop writers; preserve the failed directory/logs; verify an existing
consistent snapshot; restore into a new private directory, e.g.:

```sh
python -m research_store.recovery snapshot --source /private/source --destination /private/new-snapshot
python -m research_store.recovery restore --source /private/new-snapshot --destination /private/new-restored
```

Both destinations must be absent. Reconcile retained staging/unknown effects and
revalidate contracts/custody before operator resume. Do not downgrade the new SQL
schema in place. Revert the isolated branch to I03 for source rollback, retain all
new evidence directories, and keep old Oracle behavior available. No merge or
production deployment is authorized.
