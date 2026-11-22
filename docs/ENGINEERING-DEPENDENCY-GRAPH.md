# Engineering dependency graph

Proposed implementation DAG; task bodies and exact acceptance/rollback requirements live in [backlog](../campaign/engineering-backlog.json). Solid edges are hard prerequisites. Phase labels are review groupings, not promises that all work is serial. No cycles are allowed. Audit refs/PR states are in [source manifest](../campaign/source-audit.json).

## Existing PR integration topology

Private stack, all draft/unmerged: `main → PR1 → PR2 → PR3 → PR4 → PR5 → PR6 → PR7 → PR8 → PR9 → PR10 → PR11 → PR12 → PR13`. Each arrow denotes target/base ancestry, not an approved merge. Main README only. Proposed master planning PR is documentation-only on main and does not move/integrate this stack.

Public lab: PR1 already merged into main; harness `main → PR2 → PR7 → PR10`; PR19 branched from the older PR10 snapshot42588ff, while PR10 now has later handoff documentation1a50447. PR18 skill closure and PR9 directive each target main independently. Review I01 integration candidate must combine approved content in disposable branches, not merge these PRs blindly.

Integration review order: preserve upstream source manifest → private contracts/security PR1 and inherited code → market/research PR2–12 in ancestry order with frozen regression → PR13 read-only adapter → lab PR18 and synthetic harness stack/PR19 with explicit divergence reconciliation. I01 may prepare candidates, but actual merges require later approval.

## Cross-campaign implementation DAG

```mermaid
flowchart TB
  subgraph C4["Campaign 4: Infrastructure"]
    I01["I01 P0 / phase 0"]
    I02["I02 P0 / phase 1"]
    I03["I03 P0 / phase 1"]
    I04["I04 P0 / phase 1"]
    I05["I05 P0 / phase 2"]
    I06["I06 P1 / phase 3"]
    I07["I07 P0 / phase 7"]
    I08["I08 P1 / phase 7"]
    I09["I09 P1 / phase 7"]
    I10["I10 P0 / phase 7"]
    I11["I11 P1 / phase 6"]
    I12["I12 P0 / phase 8"]
  end
  subgraph C1["Campaign 1: Genesis"]
    G01["G01 P0 / phase 2"]
    G02["G02 P0 / phase 2"]
    G03["G03 P1 / phase 2"]
    G04["G04 P1 / phase 2"]
    G05["G05 P1 / phase 2"]
    G06["G06 P1 / phase 3"]
    G07["G07 P1 / phase 3"]
    G08["G08 P1 / phase 5"]
    G09["G09 P2 / phase 5"]
    G10["G10 P0 / phase 2"]
    G11["G11 P1 / phase 5"]
    G12["G12 P1 / phase 7"]
  end
  subgraph C3["Campaign 3: Science"]
    S01["S01 P0 / phase 1"]
    S02["S02 P0 / phase 3"]
    S03["S03 P0 / phase 3"]
    S04["S04 P0 / phase 3"]
    S05["S05 P1 / phase 3"]
    S06["S06 P1 / phase 5"]
    S07["S07 P0 / phase 4"]
    S08["S08 P0 / phase 5"]
    S09["S09 P1 / phase 6"]
    S10["S10 P0 / phase 8"]
    S11["S11 P1 / phase 1"]
    S12["S12 P0 / phase 8"]
  end
  subgraph C2["Campaign 2: Oracle"]
    O01["O01 P0 / phase 1"]
    O02["O02 P0 / phase 4"]
    O03["O03 P1 / phase 4"]
    O04["O04 P1 / phase 4"]
    O05["O05 P1 / phase 4"]
    O06["O06 P2 / phase 4"]
    O07["O07 P0 / phase 4"]
    O08["O08 P0 / phase 4"]
    O09["O09 P1 / phase 4"]
    O10["O10 P1 / phase 4"]
    O11["O11 P1 / phase 5"]
    O12["O12 P1 / phase 6"]
    O13["O13 P1 / phase 6"]
    O14["O14 P0 / phase 8"]
  end
  I01 --> I02
  I01 --> I03
  I02 --> I03
  I02 --> I04
  I03 --> I04
  I03 --> I05
  I04 --> I05
  G01 --> I06
  S01 --> I06
  I05 --> I06
  I02 --> I07
  I03 --> I07
  I04 --> I07
  S02 --> I08
  G02 --> I08
  I05 --> I08
  I07 --> I08
  I04 --> I09
  I06 --> I09
  I08 --> I09
  O08 --> I09
  I04 --> I10
  I05 --> I10
  I07 --> I10
  I09 --> I10
  O12 --> I11
  G10 --> I11
  S09 --> I11
  I06 --> I11
  I10 --> I12
  I11 --> I12
  O14 --> I12
  G12 --> I12
  S12 --> I12
  I02 --> G01
  I03 --> G01
  I05 --> G01
  G01 --> G02
  I04 --> G02
  I04 --> G03
  I05 --> G03
  G01 --> G03
  G03 --> G04
  G02 --> G05
  G03 --> G05
  I05 --> G05
  G03 --> G06
  S03 --> G06
  O07 --> G06
  G01 --> G07
  S04 --> G07
  G10 --> G07
  G04 --> G08
  G06 --> G08
  S06 --> G08
  G01 --> G09
  G08 --> G09
  S04 --> G09
  S08 --> G09
  I07 --> G09
  G01 --> G10
  S01 --> G10
  G05 --> G11
  G07 --> G11
  G10 --> G11
  S08 --> G11
  G02 --> G12
  G04 --> G12
  G08 --> G12
  G11 --> G12
  I09 --> G12
  I03 --> O01
  I05 --> O01
  O01 --> O02
  I04 --> O02
  O01 --> O03
  I05 --> O03
  O02 --> O04
  S04 --> O04
  O04 --> O05
  O07 --> O05
  S01 --> O05
  O04 --> O06
  G07 --> O06
  S04 --> O06
  O01 --> O07
  S03 --> O07
  O02 --> O08
  O07 --> O08
  I05 --> O08
  O05 --> O09
  O07 --> O09
  O08 --> O09
  O07 --> O10
  S04 --> O10
  O08 --> O10
  O09 --> O11
  G06 --> O11
  S06 --> O11
  O02 --> O12
  O08 --> O12
  O09 --> O12
  I03 --> O12
  S09 --> O12
  O12 --> O13
  I10 --> O13
  O02 --> O14
  O09 --> O14
  O10 --> O14
  O11 --> O14
  S08 --> O14
  S10 --> O14
  I08 --> O14
  I03 --> S01
  I04 --> S01
  S01 --> S02
  G02 --> S02
  I05 --> S02
  S01 --> S03
  I04 --> S03
  S01 --> S04
  I05 --> S04
  S03 --> S05
  O07 --> S05
  S03 --> S06
  S04 --> S06
  G06 --> S06
  S04 --> S07
  S03 --> S07
  S03 --> S08
  S04 --> S08
  S07 --> S08
  G10 --> S08
  S03 --> S09
  S07 --> S09
  I03 --> S09
  S04 --> S10
  S07 --> S10
  S08 --> S10
  I01 --> S11
  S02 --> S12
  S05 --> S12
  S06 --> S12
  S08 --> S12
  S09 --> S12
  S10 --> S12
```

## Parallel lanes and shared-file ownership

* I01 is the first source gate; I02 environment, I03 contracts and I04/I05 custody/policy form the initial spine. S11 public skill audit can run after I01. S01 registration and O01 market normalization start after their contract/policy prerequisites.
* After G01, G02 durable execution and G03 retrieval can proceed in parallel; G10 freezes model baselines before reasoning/challenger work. S03 evaluator and S04 split/custody work proceed independently once registry/policy available.
* Quant features O04 and independent ledger O07 can proceed in parallel after their respective data/science gates. O08 risk must be owned independently from strategy authors; O09 lifecycle joins strategy, ledger and risk.
* Terminal work starts with immutable fixture contracts; full O12 acceptance waits for actual signed projections. I07 CI hardening starts once core source/contract/store gates exist, even though grouped in phase7.
* I06 tracing and later I08/I09 scheduling/operations can progress while quantitative research runs. G09 training is optional/blocked and must not delay memory-only model research or deterministic Oracle safety.
* S10 fresh confirmation registers before O14 earliest eligible paper start. I12 waits for forward evidence, independent reproduction, physical-device/restore and real-model cycle receipts.72h forward time adds irreducible wall time.

Shared paths: I03 owns contract schemas/golden vectors; consumers add adapters, not competing schemas. O07 owns new accounting module; frozen portfolio.py/replay.py remain read-only research baselines. G03 owns memory projections, I04 owns persistence migrations and S01 registry; coordinate migration numbers in one review queue. O12 owns paper-panel.js integration; I11 supplies view models via separate module. I07 owns workflow policy. No direct vendor/genesys edits. Public lab S11 touches only public pinned skills/auditor and generic fixtures; private tasks/ledgers stay private.

## Gates, scheduling and estimates

50 tasks total; aggregate effort **184–356 engineer-days**, not elapsed days. This is a planning range, not measured productivity. Four-engineer ideal allocation floor is 46.0–89.0 working days before sequencing/review/rights/observation; realistic calendar must include DAG constraints and unavailable resources. Resource contention/reviewer availability adds uncertainty. Do not promise full delivery in48h.

Conservative longest dependency-chain bound using each task upper estimate is **90 serial engineer-days**; this sums broad acceptance packages and is not a scheduled duration. Re-estimate after I01/I02 benchmarks. Actual earliest paper start depends on O14 prerequisite closure and licensed feed; separate physical devices and optional weights training gates may take longer.

Topological task order (one valid ordering):

`I01 → I02 → S11 → I03 → I04 → I05 → I07 → S01 → G01 → O01 → S03 → S04 → I06 → G02 → G03 → G10 → O02 → O03 → O07 → S07 → G04 → G05 → G06 → G07 → O04 → O08 → S02 → S05 → S08 → S09 → I08 → G11 → O05 → O06 → O10 → S06 → S10 → I09 → G08 → O09 → S12 → I10 → G09 → G12 → O11 → O12 → I11 → O13 → O14 → I12`

## Blocking versus nonblocking unknowns

Blocking dependent effects: approved dataset purposes, actual model/hardware, evaluator custody, physical devices, approved tracing endpoint, final paper risk thresholds. These do not block source/contracts/synthetic engineering. eToro is optional blocked boundary; no requirement to enable broker access to complete the paper scientific loop. Original historical864 dates remain an archival unknown; ASAP prospective registration rule is defined. Paid infrastructure and live trading remain outside authorization.

GitHub delivery index: [50 linked implementation issues and review milestones](../campaign/github-tracker.md).
