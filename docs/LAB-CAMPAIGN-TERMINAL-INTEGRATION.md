# Private Oracle terminal — local synthetic lab research import

This extends the **existing** Oracle terminal's local research JSON picker, not the broker path, market-data engine, strategy algorithm or Genesis model.

Only \`CampaignResearchCycle/1\` synthetic reports are accepted. The adapter rejects executable claims, real-market return claims, memory promotion, model calls, unauthorized cost changes and a corrupted self-reported event hash chain. Report file content is untrusted: matching hashes **do not authenticate authorship, the original dataset or independent financial results**.

The terminal displays fictional cost diagnostics in its local research area. Coinbase BTC-USD chart prices, Binance historical BTCUSDT research and eToro broker quotes remain distinct; no live order signals or training authority are granted.

Reproduce contract tests under Node 24:
\`node --test terminal/tests/lab-campaign-feed.test.js\`

Follow-up for high-confidence end-to-end integration: generate a real synthetic lab artifact on an approved runner, import it into the UI, verify source+artifact signatures and compare canonical hashes across Python and JavaScript. No such complete cross-repository test is claimed by this PR.
