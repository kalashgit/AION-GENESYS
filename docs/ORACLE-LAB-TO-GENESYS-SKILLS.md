# ADR: Oracle Lab engineering skills → Genesis application Codex

**Created:** 2026-11-22 · **State:** staged skill integration branch, not merged to main and no external effect enabled.

**Source**: \`kalashgit/AION-ORACLE-LAB\` skill-complete PR #18 commit \`85802def4eda4cd531dc8e7721fd37d332aa7ff5\`, 55 copied Git blobs; MIT github/awesome-copilot pinned \`f10fdb8b2660ce85c98f220b2f1ca24653768a5c\`, Apache-2.0 ML4T pinned \`691857537a0c8befc11dc2f2ad7a458b7c7e801c\`. Source's MIT/Apache license and NOTICE texts preserved.

**Target**: AION-GENESYS existing application staged PR13 base \`20b37fc73d315659b56a0f281bdc8e7dd752e564\`, preserving all original files and the 168-file imported Genesis vendor tree. Not the README-only default main. This PR is additive except for a confined root AGENTS.md section. Verify source lineage under campaign I01 before merge.

**What Codex gains**: 16 locally discoverable agent architecture, eval-driven development, harness, bounded research, data chronology, transaction cost, overfitting, purging, source registry, tool contracts, memory and risk/kill-switch skills. They are prompts/instructions/references, not automatically provisioned models or running workers.

**What stays in Oracle Lab**: independent synthetic experiment controller, signed/journaled research evidence, source/data fixtures, evaluator rights/custody and separate services. Do not bulk-copy the lab runtime into the terminal or let an agent certify its own profit. Future integration is through versioned, independently verified read-only receipt contracts as specified in private master campaign PR #63.

**Security and configuration**: root AGENTS.md overrides imported third-party examples. Do not run imported \`eval-driven-dev/resources/setup.sh\` or network updater; local static checks only. Import does not grant broker API keys, unlicensed market training, paid services, direct live orders or automatic merges. Original setup script is archived for provenance, NOT executed, and no developer dependency is installed.

**Integrity checks**:
- \`python scripts/check_skill_dependencies.py\`: source-repo plain frontmatter skill/dependency count check.
- \`python scripts/verify_codex_skills.py\`: offline 55-file byte-for-byte Git blob SHA-1 against manifest; 16 frontmatter names and dependency names.
- CI \`.github/workflows/skills-integrity.yml\` runs the source frontmatter checker on changes. Verify both checks on target head, and separately run any inherited app tests required by I01. Skill-install verification is not market-return proof.

**Upgrade**: upstream commit/license/manual review, explicit manifest regeneration and CI; no automatic updates. All application changes require original issue, one worktree, negative tests, exact SHA and independent risk/science evidence.
