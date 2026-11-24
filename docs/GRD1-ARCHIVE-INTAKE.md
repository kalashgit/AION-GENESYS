# Original GRD-1 research archive intake

The user supplied the original ZIP after the synthetic GRD-1 implementation at
`4502e37e334fafc8404b5df8c55bebd27cb06971`. The new extractor runs only offline,
with standard-library Python. DOCX code examples remain text and are never executed.
This adds research-document intake, not a market-data or training dataset.

Actual received archive SHA-256:
`619869e5d0d68cb445892aba2cfc8b455761671f21e21ae917086376de9991cd`

The 6,468,782-byte ZIP contains **29 DOCX files, 28 JSON research bundles,
39 claims and 50 bibliography entries**. All 29 filename/bundle-ID/created-time/
claim-count entries match the separately supplied audit JSON. No raw market-data
or executable Python files were present in the outer archive. Inline illustrative
code and prices are specifications, not verified implementations or observations.

Original first-receipt cutoff: **2026-11-22T01:21:36Z**. At that cutoff:

- **26 bundles / 34 claims** declare creation after receipt, up to 02:32Z.
- **Six original claims in six bundles** cite unregistered `trader-casebook-20`.
  These overlap the timestamp failures; counts must not be added together.
- The two bundles created before receipt contain five claims, including two
  unregistered citations. Existing `prepare_bundle` rejects a whole bundle when
  any claim fails; three otherwise source-eligible sibling claims remain withheld.
- Result: **28 bundles / 39 claims quarantined, zero admitted, zero ledger notes,
  zero new source approvals, zero training or financial actions**.

The filename suggests 00:41:13Z, earlier than every declared bundle creation time.
ZIP entry modification times also differ from bundle times; ZIP timestamps have
no reliable timezone here. These are unresolved provenance discrepancies, not
grounds to infer an offset, backdate content or accuse the author of fabrication.
Original JSON strings, publication times, declared creation times, ZIP times and
available DOCX core dates are retained separately from actual receipt time.
Clock passage does not automatically release these quarantined records.

Preserved artifacts:

- `genesis_knowledge/seeds/grd1-archive-001/extraction.json`: original JSON text,
  document/XML hashes, timestamps, and bibliography text with REFERENCE_ONLY /
  UNVERIFIED / training_eligible=false. No book full texts or source approvals.
- `genesis_knowledge/seeds/grd1-archive-001/review.json`: per-bundle and per-claim
  dispositions, all original claims, existing-intake denial reasons and receipt hash.
- The uploaded binary ZIP remains the source artifact; it is not copied into Git.
  Snapshot hashes bind extracted content but are not independent custody or proof
  of source authenticity. The committed snapshot supports exact offline review replay.

Snapshot hash:
`2622f8a24b8d9ae354ea740aa7d724b37dec03570077a04a825809367c52613d`

Review hash:
`505da124ce310fdcdcbf8832b3be8cd316d9dab6a7515f6d3a05f09f1523dd6d`

Re-extract the supplied ZIP (set GRD1_ARCHIVE to its actual local path):

```sh
python -m genesis_knowledge.archive_intake "$GRD1_ARCHIVE" \
  --received-at 2026-11-22T01:21:36Z --out /tmp/grd1-new-archive-review
python -m unittest discover -s genesis_knowledge/tests -v
python scripts/verify-extraction.py
```

Local verification: **97 passed, zero failures/errors/skips**, including 13 new
archive tests for extraction, unregistered sources, atomic rejection, future and
publication timestamps, duplicate bundle/member IDs, traversal, XML entities,
duplicate JSON keys, malformed JSON, tampering, no execution/network, and exact
replay of this actual receipt. All **168 imported files unchanged**. Synthetic
GRD-1 replay remains 20/20 with its previous normalized output hash unchanged.
Remote CI is tracked on the final exact SHA in PR #5; local success alone is not
remote verification. All work remains unmerged and undeployed.

Next admission gates: obtain evidence reconciling original declared timestamps;
review the casebook source identity and rights independently; preserve this
quarantine record and any subsequent corrections as separate versions. Do not
delete the six claims, silently rename their source, partially rewrite blocked
bundles, or use them as verified model-training labels. No Qwen experiment begins
from this archive intake.
