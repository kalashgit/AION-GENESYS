# AION Genesys — Project Oracle

## Start the consolidated Genesis Terminal

From the repository root with Node.js 24.5+ and Python 3.12 on PATH:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:8787. The same loopback runtime serves the
phone and TV layouts, the evidence API and one dedicated SQLite store.
`GENESIS_DB` overrides the owned synthetic database path.
`GENESIS_PORT` overrides the loopback port. The Python evidence review
uses the checked-in Genesis source and requires no additional packages.

The application displays owned synthetic observations, Sentinel
episodes, OIB investigation evidence and a deterministic Genesis review.
The terminal does not poll live by default. Founder-authorized
`npm run observe:coinbase` is an isolated observation command with no
durable market data or browser output. eToro quote tests use the
documented response contract with owned fixtures.

See [the campaign checkpoint](docs/omega/CHECKPOINT.md) for exact
lineage, verification, screens, source rights and database recovery.
The sections below describe inherited research setups and historical evidence.


Oracle terminal source and the extracted Genesys research core, imported at the owner's request. Development work is isolated on `feature/oracle-genesys-extraction`; nothing is merged or deployed.

* `terminal/`: supplied AION Terminal M0/M1 source. The existing Canvas chart remains active; KLineChart 10.1.1 remains an experimental separate page.
* `vendor/genesys/`: unchanged Python core and tests from `kalashgit/Tradeflow-Lite-MVP-`, commit `9606d722eeb9dedf042a7751b381896c4091c6dd`.
* `oracle/`: thin adapter using real Genesys evidence validation, canonical hashing and Academy budget contracts.
* `docs/source-manifest.json`: upstream paths and SHA-256 hashes for all 168 imported Genesys files and the terminal archive.

## Run locally

Requires Python 3.10+ and Node 22.12+ (Node 24 used for verification).

```bash
cd terminal
npm ci
npm run genesys  # terminal 1: loopback-only research adapter, port 8788
```

In a second shell:

```bash
cd terminal
npm run dev     # open http://localhost:5173
```

Click **Review candles** to send up to 128 completed bars to Genesys. The result validates request ID, revision, cut-off and immutable evidence hashes. The panel explicitly says UNVERIFIED / RESEARCH ONLY and that no financial strategy was evaluated. NO_TRADE is only a scope guard. Browser-supplied market data remains explicitly unverified; no synthetic-data contract is weakened. This is deterministic evidence review, **not model inference, trading strategy evaluation or learning**. The chart remains usable if Python or the research adapter is offline.

No credentials are needed. The inherited eToro relay and its Vite proxy are disabled; `npm run api` exits without reading credentials or opening a listener. Dev and preview bind to localhost and enforce the local socket/Host/Origin/forwarded-header policy. Authenticated LAN mode is future work. The research worker receives no credential environment and has no broker routes. No model downloads, training jobs, paid services or deployment workflow are enabled.

## Verify

```bash
python3 scripts/verify-extraction.py
python3 -m unittest discover -s tests -v
(cd vendor/genesys && python3 -m unittest discover -s tests -q)
(cd terminal && npm test && npm run build)
(cd terminal && npx playwright install chromium && npm run test:browser)
```

Optional ML tests skip without PyTorch/Transformers/PEFT; their skips must remain visible. The upstream operational intake integration test is preserved under `vendor/genesys/upstream-integration-tests/` because it invokes the complete TradeFlow application. Oracle's portable intake tests use actual baseline failure records captured from that exact upstream commit and do not train on evaluation cases.

See [network security](docs/SECURITY-BOUNDARY.md), [snapshot identity](docs/SNAPSHOT-IDENTITY.md), [next bounded work units](docs/NEXT-WORK-UNITS.md), [integration/provenance](docs/GENESYS-INTEGRATION.md), [current inventory](docs/repo-inventory.md), [verification results](docs/verification.md) and [archive implementation notes](terminal/IMPLEMENTATION.md). Physical TV/iPhone checks, production/deployed commit mapping, market strategy correction, sealed market evaluation and actual Qwen inference remain pending.

Run 3 strategy iteration compares three registered Genesis variants and two independent
4h controls with the frozen wick/SMA/hold/cash rules. Personal non-production historical
Binance Vision research only; no live orders, signals or training.

```sh
python -m genesis_knowledge.strategy_iterations \
  --out .market-replay/pr11-run3-002 --accept-vision-terms
```

Existing PR9/10 captures are reused. Add `--fetch-challenges` only for the bounded initial
May/June download (two official ZIP/checksum pairs). All raw data and outputs remain private.
Load a monthly `GenesisEffectivenessFeed/1` JSON in the terminal's existing local file chooser.
Founder return/trades/LE A/LE B and the separate provisional efficiency score are explained
in [PR11 measured verification](docs/PR11-STRATEGY-ITERATION-VERIFICATION.md).
