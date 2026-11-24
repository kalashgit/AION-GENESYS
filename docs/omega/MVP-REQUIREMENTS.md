# Genesis Terminal MVP requirements

Foundation reviewed at `1167c1fc45efe9b72831e8506ca4fcb2f22ca367` on PR #103.
Main is `849b80191d747607ac26490161e9c0328dca4daf`. The integration branch is
`integration/genesis-terminal-omega5`. Oracle Lab's pinned lookahead-bias
skill informs the publication, receipt and as-of boundaries.

| Requirement | Current implementation and strongest evidence | Remaining work and verification |
| --- | --- | --- |
| Sentinel feed, clocks, rights, continuity and recovery | Authorized Coinbase BTC, ETH and SOL WebSocket and REST ingestion. Separate durable trade-ID gaps and filtered transport diagnostics. Right, clock, freshness and backoff enforcement. | Expand rights-cleared product coverage. Verify provider-specific prolonged outage recovery, quiet markets and usable historical depth. |
| Sentinel causality, aggregation, event and correction handling | One event-time bar engine for eight frames. Immutable correction, displacement and range-break evidence. Bounded live replay matched recorded output across three assets, including an ETH episode correction. | Finish the detector and confirmation taxonomy and broader failure injection. Verify the full accepted receipt, correction, technical-context and OIB lineage horizon. |
| Sentinel durability, workers and attention | One SQLite WAL authority with full synchronous writes, leases, atomic alert intents and browser dispatch receipts. Developing projections and compact immutable closed revisions used 56.2% fewer SQLite bytes in the C37 replay. The private live backup and migration passed integrity checks. | Validate the sustained capacity and failure envelope against the PostgreSQL production requirement. Verify production restore, failover and required notification channels. |
| Sentinel prospective acceptance | Two naturally occurring provisional cases reached the Terminal. Their bar-close detection delay was measured. The original detector stays frozen at [PR #89](https://github.com/kalashgit/AION-GENESYS/pull/89). | Use identical time-visible authorized inputs and independent labels at matched alert burden. Measure recall, false attention, duplicate alerts, resources, outages and recovery in a 72-hour observation soak. |
| OIB sources and claim evidence | Federal Reserve, SEC and ECB releases, the BLS schedule and nine typed indicators, and a connected BEA adapter with typed and source-linked official GDP, income and trade data. An identity-gated EDGAR adapter and issuer fundamentals have owned-path evidence. | Verify actual issuer access and broader authorized financial, crypto, cross-asset and sentiment inputs. Resolve source restrictions, quotas, latency and provenance. |
| OIB registry, orchestration and bidirectional investigation | Shared immutable case and source identifiers, as-of reconstruction, market-to-news cases from real trades and both directions on owned receipts. Late official evidence appends to existing market cases without rewriting the original decision. The release dossier links directly to its entitled broker or exchange episode evidence. | Observe a qualifying release through the live news-to-market path. Broaden related-asset coverage, reconciliation, alternative hypotheses and evaluation of incomplete coverage. |
| OIB verification, alerts and controls | Timeline and source links, review and mute, saved watchlist, search, digest, priority by recency, rights and bounded metadata parsing. The live case retains explicit attribution abstention. | Verify independent-source triangulation, syndication families, disputed claims, corrections and retractions beyond agency metadata. Measure false corroboration and adversarial content resistance. |
| OIB operational evaluation | Read-only prospective reporting measures first receipt, provenance fields, queueing, browser delivery and responses by source and price basis. No qualifying fresh release in the reported pinned window. | Compare held-out coverage and alert precision with keyword baseline, measure both latency intervals, verify claim accuracy and provenance (target near 100%), deduplication (target under 5% duplicates), filing latency (example under 5 minutes) and permitted social latency (example under 1 minute). Assess founder usefulness. |
| Genesis Terminal | Existing loopback UI shows live trades, historical charts, TA-Lib and talipp overlays, market episodes, official intelligence, watchlists and source health. Chromium verified phone and TV widths. | Verify physical devices, both complete live pathways, fuller dossiers and linked cases, plus real authorized broker/account views. |
| eToro read-only | Real connector scopes and read responses verified for profile, balance, instrument search and metadata, market rates, history, positions and portfolio. The Terminal runs the owned REST and WebSocket upstreams end to end with separate broker bid evidence and fallback. Additional search results can be watched locally and feed verified broker quotes, history and the chart. | Bind the host’s dedicated read-only key pair to verify streaming and the eligible account, instrument and fee fields. Public session schedules are unavailable in the reviewed API. Authorize quote custody for permitted uses and verify real runtime recovery. |
| Technology fusion | All 20 roles are tracked. TA-Lib and talipp run within the canonical chart and analysis worker. The 85-entry registry feeds real charts. Isolated Backtrader MCP and comparative Polars and Lightweight Charts tests ran. | Complete the remaining compatible production technology roles, verified substitutes and full pattern guide mapping. Preserve the roles and licenses of research and reference technologies. |

## Specification custody

The supplied source files were read from the founder's attachments. SHA-256
values identify the reviewed variants.

| Specification | SHA-256 |
| --- | --- |
| Free Market & Social Data Sources | `dcb7dc2adecfeea6386d1e5447e28c43a9efa7ef4cb281f207504c05acde431d` |
| Sentinel V4 Independent Adversarial Review and Upgrade | `5fc75a8631f5b303bea712a29fbbd1472d7c60bb39f7952817f078ab30487874` |
| Unified Trading MCP Blueprint (two identical attachments) | `8ae9dbfee3ee8df17068c86a17108b11c75d7807f6faec0a73af2bb291590a3b` |
| OIB V2 Enhanced Event-Driven Market Intelligence | `04a2558f56df6590925b254879c550066befe43512b72425212ae2b5ce83a7a2` |
| Comprehensive Guide to 100+ Bullish & Bearish Candlestick Patterns | `ad6ec6e48e0cc9c251337c4ae17cab63fdaf5083b4d5aabdbb8fc56495ca274c` |

| Genesis Technology & Capability Register | `569852664ccc048b1e6b7e302b39b0e573f947e3a87d1f4783d64cb65f0b7f36` |

The register mandates TA-Lib implementation and talipp recovery. It gives the
other entries distinct evaluation, research, reference or hold roles.
