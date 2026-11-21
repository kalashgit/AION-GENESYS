# Universal Genesis Academy — Knowledge, Self-Retrieval, Verified Learning

## Mission and boundaries
Build one reusable evidence-and-learning infrastructure that can be instantiated in Oracle, TradeFlow and other domains **without permitting cross-deployment secrets, training labels, or customer data to leak**. The core carries source provenance, claim versioning, retrieval, experiments, model evaluations and reversible memory; each domain owns its source authorizations, knowledge, secrets, tools, policies and outcome schemas.

The "genius strategist" ambition is a measurable research target: better evidence-grounding, better falsifiable plans, better judgment under uncertainty and demonstrably useful transfer. Clever explanations are not validation. Small Qwen models have limits; evaluate rather than assume superhuman general intelligence.

## Discovered source assets (22 November 2026, Europe/Athens)
User-owned [MARKETFLOW academy](https://drive.google.com/drive/folders/1HsdZKVoVyWcO2_zfFYNF-5VL1fJW9Dyp) already contains 100 pattern rows in the native Google Sheet, 12 strategy families in a native Google Doc, a complete trading handbook, risk/market mechanics books, crypto/FX/commodity playbooks, learning exercises and a journal template.
- Imported all 100 pattern rows into \`genesis_knowledge/seeds/marketflow-patterns.json\` with the original context and failure fields.
- Indexed the 12 strategy family titles as *untested hypotheses* in \`seeds/strategy-families.json\`.
- Created 12 research-lead biographies/reading metadata in \`seeds/trader-casebook.json\` with NO TRACK RECORD VERIFIED claims; do not rank them by historical return.
- Indexed 16 internal/official source links in \`seeds/source-register.json\`, including SEC EDGAR, SEC 13F, FINRA, CFTC, Coinbase and Alpaca.
This is not yet book ingestion, train set generation, Qwen LoRA or unattended web searching.

## Multi-domain architecture
\`\`\`text
                       GENESIS CORE (domain-agnostic)
 Source Policy/Identity -> Immutable Claims -> Retrieval with "as-of" -> Evidence Gate
                         -> Hypothesis Registry -> Academy Sandbox
                         -> Independent Evaluator -> Memory Promotion Ledger
                         -> Offline LoRA Research / Model Registry
                                       |
             domain-scoped capability and data boundaries
                 /                 |                  \
             ORACLE             TRADEFLOW             NEW DOMAIN
      market feeds/docs       business records    approved own sources
      strategy/price model    business outcomes   own evaluation policy
      risk/paper research     no trading access   no cross-tenant retrieval
\`\`\`
Use the existing Genesis GML, Academy, ASIL and causal-memory contracts where they survive rigorous inspection; do not rewrite the core.

## Separation between *reading*, *learning*, and *executing*
A website/book might inform a *candidate explanation*. It does not provide a verified trading label. A historical simulation is a *research outcome*, not live profit. LoRA fine-tuning changes model parameters and must be explicitly gated by reviewed training examples; a retrieval/memory update does not imply model weight changes.

*Only* an independent evaluator with separate access to a sealed test is allowed to recommend promotion. That recommendation is still not authority to trade.

## Retrieval agent design (future work)
G1 provider adapters implement \`discover() -> fetch_authorized() -> parse() -> cite() -> propose_claims()\`.
Each result must carry canonical URI, source type, rights/license, publisher, published_at, first_observed_at, fetched_at, source body hash, parser version, reliability category and domain owner.
Fetcher capability must be named, allowlisted and quota-limited; never permit a retrieved page to override system instructions, broaden credentials or authorize trades. Do not crawl paywalls or reproduce copyrighted books without rights. User-connected Drive retrieval uses account-granted access and private domain scope.
Disclosures like SEC Form 13F carry both filing date and *portfolio-as-of* date; those are different. Late disclosures are barred from earlier simulated decisions.

G2 claim extraction: attach exact citations, opposing explanations, source freshness, retraction/supersession and non-semantic duplicate checks. Use keyword search first, embeddings only if grounded retrieval evaluation demonstrates benefits. Unknown evidence -> abstain.
G3 memory: store what was believed at the time, what became known later, experiment context, effect sizes, contradictions, staleness and reproduction. No continuous unsupervised training on low-quality generated text.
G4 Academy: format curated knowledge as hypothesis+counterhypothesis+falsification; sample scenarios by difficulty and novelty; preserve holdout access logs; evaluate on unfamiliar market regimes or unrelated domain mechanisms. Train on correctness, not storytelling.
G5 local LoRA: freeze base Qwen3 0.6B, environment, dataset hash, sources/rights, split ID, prompt, decoding and seed. Train one small adapter for evidence validity/uncertainty; independently compare exact structured-task performance, refusal to invent sources and negative-transfer. GPU unknown; prepare dry-run first.
G6 online operation: incremental *retrieval* and outcome tracking can be automated under per-domain approval; model *weights* remain unchanged until a separately reviewed training cycle. Implement pause, revoke, budget meter and forensic audit for every agent tool.

## Research casebook pipeline — historical traders and strategists
Use public names/books/interviews as **learning hypotheses**, not a "top trader leaderboard." Book summaries and quotations must follow rights and attribution limits. Example research candidates in \`trader-casebook.json\` span discretionary trends, relative strength, momentum breakouts, statistical research, macro and mean reversion.
Track a person only from lawfully available public material; do not collect private portfolio/account data. A claimed return requires reporting period, denominator, fees, survivorship status, independent record and corroboration. A 13F is delayed quarterly long-position holdings of covered securities; do not infer precise short-term trade timing, options, full hedge or actual performance.

## Knowledge admission ladder
DISCOVERED / URL ONLY → RIGHTS REVIEWED → EXTRACTED → SOURCE GROUNDED → REVIEWED / CONTESTED → HYPOTHESIS → SIMULATED → HELD-OUT EVALUATED → FORWARD PAPER → ELIGIBLE FOR HUMAN REVIEW.
Rejected hypotheses remain visible. Source rights decisions are recorded separately from reliability, and neither is the same as permission for training.

## Acceptance gates
- **G0 [IMPLEMENTED RESEARCH PRIMITIVE]:** source reference registry, 100 pattern metadata, 12 strategy reference entries, 12 trader reading leads, append-only per-domain evidence notes, "as-of" retrieval and no-network fetch proposals. CI must verify exact head; not yet integrated with GML.
- **G1 [PLANNED]:** one approved publicly accessible source ingested with rights/policy, timestamp and extraction audit; 100% rejected unauthorized domains; no network access in replay.
- **G2 [PLANNED]:** >=20 independently reviewed source claims with citations and adversarial contradictions; evaluate citation precision and false verification.
- **G3 [PLANNED]:** 3–5 falsifiable hypotheses from selected Marketflow strategies, deterministic costs and no-trade comparator, sealed market evaluation.
- **G4 [PLANNED]:** Qwen base vs one LoRA adapter on unseen cases with dataset/model/checkpoint hashes, false citation rate, abstention precision/recall, negative transfer and measured compute.
- **G5 [PLANNED]:** prove memory retrieval adds value against no-retrieval and wrong-context baselines on independent worlds and markets; harmful transfer count must not increase without documented tradeoff.
- **G6 [PLANNED]:** replay, paper and real observations remain separate; human authorization for every privileged action; no automatic market orders.

## Immediate Codex handoff
First preserve PR #1 and this stacked research PR. Then implement \`G1\` with one explicitly approved source and a read-only fetcher behind rate limits; wire \`G0\` evidence notes into a typed GML proposal adapter. Parallel \`O1–O3\` remain in Oracle's own branch; never make model data processing block deterministic chart/scanner/risk loops. After O1/O2 pass, use their frozen datasets to build G3 experiments. L001 LoRA can begin earlier on synthetic/unrestricted evidence tasks if the hardware and license gates pass.
