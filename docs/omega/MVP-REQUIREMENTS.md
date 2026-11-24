# Genesis Terminal MVP requirements

Foundation reviewed at `1167c1fc45efe9b72831e8506ca4fcb2f22ca367` on PR #103.
Main is `849b80191d747607ac26490161e9c0328dca4daf`. The integration branch is
`integration/genesis-terminal-omega5`. Oracle Lab's pinned lookahead-bias
skill informs the publication, receipt and as-of boundaries.

| Requirement | Existing implementation | Remaining work and verification |
| --- | --- | --- |
| Sentinel feed, clocks, rights, continuity and recovery | Inherited Coinbase-adapter contract, separate trade-gap and transport diagnostics, immutable fixture receipts and isolated one-shot Coinbase observation | Connect rights-cleared WebSocket and REST adapters per product. Test reconnect, independent gap backfill, heartbeat-only markets, clock skew, stale and out-of-order inputs. Report bounded reconciliation per source. |
| Sentinel causality, aggregation, event and correction handling | Frozen detector and fixture runner, event-time bar corrections, episode identities and revisions, provisional timeframe projection | Complete full bar/watermark and revision policy, trend, reversals, displacement, momentum, volatility, patterns and bounded recomputation. Replay ordered receipts twice. Fail on unsupported confirmation, silent corrections or unauthorized Genesis calls. |
| Sentinel durability, workers and attention | WAL backup/restore, restart receipt and transactional local notification intent, no production delivery worker | Test writer contention, crash during commit, disk pressure, lease fencing, delivery retry and idempotency. SQLite is the current single-host evidence store. PostgreSQL equivalence or migration requires verification of the production concurrency and durability envelope, with one active authoritative store. |
| Sentinel prospective acceptance | Owned fixtures, original detector at [PR #89](https://github.com/kalashgit/AION-GENESYS/pull/89) | Use identical time-visible authorized inputs and independently labeled events at matched alert burden. Measure delay, recall, false attention, duplicates, CPU/memory, outages and recovery in a 72-hour observation soak. |
| OIB sources and claim evidence | Fed and EDGAR parsers, fixture cases | Official corporate, macro, financial, crypto, cross-asset and permitted sentiment sources. Verify endpoint, quota, delays, metadata rights and provenance. Maintain claim-level provenance, syndication families, conflicting claims, corrections and retractions. |
| OIB registry, orchestration and bidirectional investigation | Immutable evidence and two fixture directions with causal abstention | Stable event, asset and claim IDs, as-of reconstruction, lifecycle and deduplicated market-to-news and news-to-market tasks. Test late information, correction, reopening, circular triggers, competing hypotheses and insufficient coverage. |
| OIB verification, alerts and controls | Fixture alert receipts and no executable authority | Triangulation and independent-source checks, disputed and stale state, human review/mute, watchlist rules, search and digest, adversarial source content cases. Keep calibrated confidence unavailable until measured. |
| OIB operational evaluation | No measured acceptance result | Compare held-out coverage and alert precision with keyword baseline, measure both latency intervals, verify claim accuracy and provenance (target near 100%), deduplication (target under 5% duplicates), filing latency (example under 5 minutes) and permitted social latency (example under 1 minute). Assess founder usefulness. |
| Genesis Terminal | One loopback UI/API and SQLite file per run, chart interaction and fixture iPhone/TV viewports | Project live episodes, charts, technical overlays, dashboards and intelligence dossiers through the existing UI. Verify both real operational pathways and shared state, physical iPhone and TV interaction, alert acknowledgement and restart. |
| eToro read-only | Strict owned-rate adapter. Existing OAuth connector confirms `market-data:read`, `money.balance:read`, `trade.real:read` and `user-info:read`; profile, balance, portfolio and position reads returned HTTP 200 | Verify official routes and instrument metadata, provider session and quote coverage, per-operation entitlement and use rights. Bind a server-side read-only credential to the application, project permitted account data and broker quotes, and test rate limiting, freshness and reconnect. Keep spread separate from account-specific costs. |
| Technology fusion | Inherited talipp research integration, native features, canonical Canvas, a staged Backtrader MCP bootstrap | Apply the recovered authoritative register and verify per-technology licences and pins. Verify actual end-to-end outputs, comparison/fallback choices, and research isolation. Connect the guide's mathematical patterns to the analytical path and track aliases and undefined variants. |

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
