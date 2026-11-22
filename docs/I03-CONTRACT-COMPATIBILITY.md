# I03 versioned research contracts and read-only inspection

Prerequisites verified: I01 PR68 `648c3c8d01d627a2a8606ac89de38b1c32e5a7d1`,
I02 PR69 `5ddb3c647ffb597ef779dcfab1c0a7373d83e58c` with successful reproducibility
run45071535031 and full inherited run45071535184. No source/main merges.

## Contract ownership

`contracts/v1/contracts.schema.json` defines strict JSON Schema2020-12 objects:
ResearchEnvelope/1, EvidenceRecord/1, Hypothesis/1, ExperimentSpec/1,
EvaluationReceipt/1, EvidenceLearningRecord/1, ModelCall/1, ModelManifest/1,
LegacyProjection/1 and OracleResearchInspection/1. All object fields are required
and additional properties rejected; strings/arrays/integers bounded. Local `$ref`
resolution only; no network schema lookup. Stdlib validators implement exactly the
owned schema subset in Python and JS. No new framework/dependency.

ResearchCanonical/1 remains integer-only for new JSON number values, UTF-16 ordered
keys, no Unicode normalization and finance represented as decimal strings.
UTC timestamps are safe integer milliseconds. Shape and payload hash validation
are distinct from source authenticity, source rights, capability and signature
verification. Signature bytes alone are excluded from content hashes; signer/anchor
metadata, costs, metrics, scope and all other fields remain bound. No same-account
hash is represented as an independent signature.

Hypotheses contain claim/null/mechanism, competing explanation/falsifier, endpoint,
scope, evidence timestamps, explicit unknowns/contradictions, an allowlisted template
and versioned bounded parameters. They have no tool or weight-change authority.
ExperimentSpec binds baseline/candidate, artifacts and all code/model/prompt/memory/
environment/simulator/cost/risk/data/split hashes, endpoint denominator/direction,
chronological intervals, seeds, budgets and stop rules. This is contract implementation,
not S01 registration or G01 actual inference. Model manifests are control-plane
objects, not model-proposed research payloads or self-approval.

## Legacy compatibility

| Existing format | Adapter behavior | Trust / restrictions |
| --- | --- | --- |
| OracleGenesysRequest/2 | Original serialized bytes, IEEE754 values and original identity fields preserved | UNVERIFIED_SOURCE_REPORTED; existing review validator remains authoritative |
| FounderMetricSummary/1 | Original decimals/formulas/aggregate bytes preserved | No provider or training rights granted |
| OracleEvidenceIntake/1 | Exact intake bytes and existing hash preserved | Source assertions remain unverified; no promotion |
| CampaignResearchCycle/1 | Actual pinned Lab report can be wrapped without replacing its journal/hash | Synthetic only; owning Campaign validator remains required |

`adapt_legacy` is an **opaque preservation/quarantine adapter**, not a replacement for
four existing semantic validators. It checks recognized major version, duplicate/
prototype keys, nonfinite data and denied authority hints, preserves bytes and binds
a separate legacy SHA256. `unwrap_legacy` returns the same bytes. Known version alone
does not imply a valid old report or independent evaluation. IEEE754 legacy parsing
is a separate API; it cannot weaken the new integer-only research codec. Existing
legacy source files/codecs remain unchanged. Data over the new256KiB envelope budget
is rejected, not truncated or rehashed; later CAS references handle larger artifacts.

## Read-only Oracle adapter

`oracle/contracts.py` binds tenant and produces a typed inspection projection.
`terminal/research-contract.js` validates schema/kind/ID/tenant/cutoff and content hash;
the existing local JSON picker renders the experimental view via research-view.js.
It displays observations, unapproved hypothesis/competing explanation/falsifier,
unknowns and receipt state. Memory NOT APPROVED, reasoning/model-weight change
NOT MEASURED and forbidden evaluator/training/trading actions remain explicit.
It introduces no server, shell/model dispatch, broker route or registry write.
A local file cannot establish genuine inference; examples are owned synthetic
contract fixtures, never actual Genesis-proposed hypotheses.

## Executed checks and limits

The schema and negative acceptance cases were committed before implementation in
`1235b75`. Twenty-two Python cases cover malformed versions/fields, duplicate keys,
future evidence, arbitrary templates, bool-for-int, hash/kind/tenant substitution,
immutable bytes, legacy version/authority changes, signature exclusions and read-only
projection. Nineteen shared Python/JS envelope vectors agree; current normalized hash
`85e44b31683fd67e62f0debaa2a5ddef45dc431a2c16eb2c70436e2af29a31d7`.

A260,731-byte valid opaque transport (limit262,144),30 repetitions, measured local
p50≈5.38ms/p95≈6.56ms. This measures parsing/validation and self-hashes, not owning
legacy semantics, model performance, source rights or independent custody. CI records
its own timing; no deterministic timing assertion. Actual pinned Lab Python output
is wrapped and checked through Python Oracle projection and JS validation in CI.
Two additional browser viewports390/1920 verify inspection and unchanged chart/paper
state, and reject forged tool authority. Full inherited suites remain mandatory.

Reproduce:

```sh
python -m unittest discover -s tests/contracts -v
python scripts/check_research_contracts.py
python scripts/benchmark_research_contracts.py
python scripts/import_legacy_contract.py --input artifacts/i01-lab-report.json --output artifacts/new-unverified-envelope.json
cd terminal && npm test && npm run build && npm run test:browser
```

Skills actually read/applied: ml4t-agent-tool-contracts (strict schemas, external
policy/authority), ml4t-registry-system (content identity and preserved history),
harness-engineering (negative source/codec/legacy regression), lookahead-bias and
purging-embargo (event-time/reference cutoffs and explicit split intervals).
The campaign/root charter overrides skill examples allowing shell or INSERT OR REPLACE;
no imported install/upgrade/server scripts ran. Read-only local owner is an inspection
scope, not a deployed authenticated multi-tenant service; I05 remains responsible for
real principal/capability enforcement. Rollback: revert I03 adapters/UI/schema files;
original legacy contracts, vendor sources and independent Lab remain untouched.
