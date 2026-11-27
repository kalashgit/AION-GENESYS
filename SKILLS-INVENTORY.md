# AION-GENESYS — Codex skills imported from Oracle Lab

Pinned public source: [Oracle Lab PR #18](https://github.com/kalashgit/AION-ORACLE-LAB/pull/18), `85802def4eda4cd531dc8e7721fd37d332aa7ff5`. Sixteen installed engineering methodology skills:

- [`agent-architecture`](.agents/skills/agent-architecture/SKILL.md)
- [`autoresearch`](.agents/skills/autoresearch/SKILL.md)
- [`eval-driven-dev`](.agents/skills/eval-driven-dev/SKILL.md)
- [`harness-engineering`](.agents/skills/harness-engineering/SKILL.md)
- [`ml4t-agent-state-memory`](.agents/skills/ml4t-agent-state-memory/SKILL.md)
- [`ml4t-agent-tool-contracts`](.agents/skills/ml4t-agent-tool-contracts/SKILL.md)
- [`ml4t-backtest-overfitting`](.agents/skills/ml4t-backtest-overfitting/SKILL.md)
- [`ml4t-kill-switch`](.agents/skills/ml4t-kill-switch/SKILL.md)
- [`ml4t-lookahead-bias`](.agents/skills/ml4t-lookahead-bias/SKILL.md)
- [`ml4t-purging-embargo`](.agents/skills/ml4t-purging-embargo/SKILL.md)
- [`ml4t-regime-awareness`](.agents/skills/ml4t-regime-awareness/SKILL.md)
- [`ml4t-registry-system`](.agents/skills/ml4t-registry-system/SKILL.md)
- [`ml4t-research-operator`](.agents/skills/ml4t-research-operator/SKILL.md)
- [`ml4t-risk-metrics`](.agents/skills/ml4t-risk-metrics/SKILL.md)
- [`ml4t-transaction-costs`](.agents/skills/ml4t-transaction-costs/SKILL.md)
- [`ml4t-walk-forward-cv`](.agents/skills/ml4t-walk-forward-cv/SKILL.md)

The copy includes 55 pinned files: 16 `SKILL.md` files, supporting references and resources, license/NOTICE texts, an offline dependency checker and GitHub Actions integrity workflow. Check [source blob manifest](docs/oracle-codex-skills-manifest.json) and [integration ADR](docs/ORACLE-LAB-TO-GENESYS-SKILLS.md). These materials are instructions, **not model/quant runtime**, and do not authorize auto-install scripts or external operations.

## External skills (not part of the 16 Oracle Lab skills)

| Skill | Location | Upstream | Pinned commit | Licence | Local change |
|---|---|---|---|---|---|
| langfuse | `.claude/skills/langfuse/` | https://github.com/langfuse/skills (`skills/langfuse`) | see `UPSTREAM.json` | MIT | `allowed-tools` pre-approvals removed from `SKILL.md` |

Installed 27 November 2026 at the founder's request. Kept outside `.agents/skills` so the 16-skill integrity check stays exact; hashes are verified offline by `radar/tests/external-skills.test.js`. It grants no network or tool authority (AGENTS.md); documentation lookups on langfuse.com need that host allowed in the session; keys are entered only with `genesis.sh langfuse-key`. Never auto-updated.
