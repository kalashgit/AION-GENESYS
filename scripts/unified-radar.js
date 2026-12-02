import { accessSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { persistGenesisFixtureReview } from '../radar/genesis-review.js';
import { createApp } from '../radar/server.js';
import { fixtureConfig, loadOwnedFixtures, openGenesisDatabase } from '../radar/fixture.js';
import { companyFactSources } from '../radar/company-fundamentals.js';
import { blsCalendarSource } from '../radar/economic-calendar.js';
import { beaSource, blsIndicatorSource, boeSource, bojSource, ecbSource, fedSource, fedSpeechSource, secPressSource, secSources } from '../radar/official-intelligence.js';
import { gdeltSource } from '../radar/media-mentions.js';
import { createTechnicalAnalysis, runTechnicalObservations } from '../radar/technical-analysis.js';
import { persistBrokerQuotes } from '../radar/broker-evidence.js';
import { createBrokerRuntime } from '../radar/etoro-runtime.js';
import { createEtoroOAuth } from '../radar/etoro-oauth.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { createCoinbaseHistory } from '../radar/coinbase-history.js';
import { marketStorageAvailable, runCoinbaseMarket } from '../radar/coinbase-stream.js';
import { runCoinbaseQuotes } from '../radar/coinbase-quotes.js';
import { coinbaseSourceId } from '../radar/sentinel-live.js';
import { runIntelligence } from '../radar/live-intelligence.js';
import { brokerWatchlist, setBrokerWatch } from '../radar/watchlist.js';
import { runAttentionRecorder } from '../radar/attention-history.js';
import { runBarAudits } from '../radar/bar-audit.js';
import { opportunityBoard } from '../radar/opportunities.js';
import { ALPACA } from '../radar/alpaca-client.js';
import { ALPACA_MARKET, createAlpacaWorker, parseSymbols } from '../radar/alpaca-worker.js';
import { createClockMonitor } from '../radar/clock-monitor.js';
import { createLangfuseExporter } from '../radar/langfuse-export.js';
import { correctMarketEpisodes, evaluateMarketMinute } from '../radar/sentinel-live.js';
import { DEVELOPMENT_MARKET, createDevelopmentMarket } from '../radar/development-market.js';
import { runGenesisMemory } from '../radar/genesis-memory.js';
import { fixtureRights } from '../radar/fixture.js';
import { ingestNews } from '../radar/news.js';
import { readFileSync } from 'node:fs';

const staticRoot = fileURLToPath(new URL('../terminal/dist/genesis', import.meta.url));
accessSync(fileURLToPath(new URL('../terminal/dist/genesis/radar.html', import.meta.url)));
const mode = process.env.GENESIS_MODE ?? 'SYNTHETIC';
if (!['SYNTHETIC', 'DEVELOPMENT', 'LIVE_INTELLIGENCE'].includes(mode)) throw new Error('Unsupported GENESIS_MODE');
const config = { ...fixtureConfig(), staticRoot, mode };
// DEVELOPMENT: deterministic synthetic market through the same engines, in its own database type; no network sources.
if (mode === 'DEVELOPMENT') {
  process.umask(0o077);
  Object.assign(config, { fixtureMode: false, database: resolve(process.env.GENESIS_DB ?? 'data/genesis-development.sqlite'),
    marketSource: DEVELOPMENT_MARKET.source, development: createDevelopmentMarket({ seed: Number(process.env.GENESIS_DEVELOPMENT_SEED ?? 1) || 1 }),
    sources: [{ id: DEVELOPMENT_MARKET.source, kind: 'market', name: 'Genesis development market · deterministic synthetic', interval_ms: 60_000 },
      { id: 'owned-synthetic-release', kind: 'news', name: 'Owned release fixtures (synthetic)', interval_ms: 3_600_000 }] });
}
if (mode === 'LIVE_INTELLIGENCE') {
  process.umask(0o077);
  // Sweep 8 adds the Fed speeches, Bank of England, Bank of Japan and GDELT news mentions (GDELT: one request per 15 min).
  const officialSources = [fedSource, fedSpeechSource, secPressSource, ecbSource, boeSource, bojSource, beaSource, blsCalendarSource, blsIndicatorSource,
    ...secSources(process.env.GENESIS_SEC_CONTACT), ...companyFactSources(process.env.GENESIS_SEC_CONTACT), gdeltSource];
  Object.assign(config, {
    officialSources,
    fixtureMode: false,
    database: resolve(process.env.GENESIS_DB ?? 'data/genesis-live.sqlite'),
    sources: [{ id: 'market-not-configured', kind: 'market', name: 'Market data · continuous feed disabled', interval_ms: 60_000 }, ...officialSources],
    newsSource: fedSource.id,
    brokerCredentialFile: process.env.GENESIS_ETORO_CREDENTIAL_FILE,
  });
  if (process.env.GENESIS_COINBASE_LIVE === '1') {
    config.coinbaseLive = true;
    config.marketRuntime = { storagePressure: false };
    config.maxEvidenceMiB = Number(process.env.GENESIS_EVIDENCE_MAX_MIB ?? '2048');
    if (!Number.isSafeInteger(config.maxEvidenceMiB) || config.maxEvidenceMiB < 1) throw new Error('GENESIS_EVIDENCE_MAX_MIB_INVALID');
    config.marketSource = coinbaseSourceId;
    config.sources = [...SENTINEL_PRODUCTS.map(product => ({
      id: `${coinbaseSourceId}:${product}`, kind: 'market', name: `Coinbase Exchange · ${product}`,
      interval_ms: 15_000,
    })), ...officialSources];
  }
  // Issue #105: Alpaca IEX US equities (read-only market data). Rights decide what is retained or derived.
  if (process.env.GENESIS_ALPACA_LIVE === '1') {
    config.equitySymbols = parseSymbols(process.env.GENESIS_ALPACA_SYMBOLS);
    config.alpacaCredentialFile = resolve(process.env.GENESIS_ALPACA_CREDENTIAL_FILE ?? ALPACA.defaultCredentialFile);
    config.maxEvidenceMiB ??= Number(process.env.GENESIS_EVIDENCE_MAX_MIB ?? '2048');
    if (!Number.isSafeInteger(config.maxEvidenceMiB) || config.maxEvidenceMiB < 1) throw new Error('GENESIS_EVIDENCE_MAX_MIB_INVALID');
    config.sources = [...config.sources.filter(source => source.id !== 'market-not-configured'),
      { id: 'alpaca-iex:stream', kind: 'market', name: `Alpaca · IEX US equities (single venue, ${config.equitySymbols.length} symbols)`, interval_ms: 15_000 }];
  }
}
// TA-Lib/talipp through the pinned Python worker when configured; otherwise the labelled Genesis JS engine (live and DEVELOPMENT).
if (!config.fixtureMode) {
  config.technicalEngine = process.env.GENESIS_ANALYSIS_PYTHON ? 'TALIB' : 'GENESIS_JS';
  config.technicalAnalysis = createTechnicalAnalysis(process.env.GENESIS_ANALYSIS_PYTHON ? resolve(process.env.GENESIS_ANALYSIS_PYTHON) : null);
}
const db = openGenesisDatabase(config.database, config.fixtureMode ? 'SYNTHETIC' : mode === 'DEVELOPMENT' ? 'DEVELOPMENT' : 'LIVE');
try {
  if (config.development) {
    // Owned release fixtures give the news desk labelled synthetic content; idempotent by content hash.
    ingestNews(db, readFileSync(new URL('../radar/tests/fixtures/fed.xml', import.meta.url), 'utf8'),
      { sourceId: 'owned-synthetic-release', nowMs: Date.now(), recordedAt: new Date().toISOString(), rightsTag: fixtureRights });
  }
  if (config.fixtureMode) {
    loadOwnedFixtures(db, config);
    config.genesisReviewStatus = await persistGenesisFixtureReview(db, config);
  }
  // eToro OAuth (read-only): needs GENESIS_ETORO_OAUTH_CLIENT_FILE (0600 JSON {clientId, clientSecret}) and a token file path.
  // Broker access exists only in live mode: DEVELOPMENT and fixture runtimes never read broker credentials.
  if (mode === 'LIVE_INTELLIGENCE' && process.env.GENESIS_ETORO_OAUTH_CLIENT_FILE && process.env.GENESIS_ETORO_OAUTH_TOKEN_FILE) {
    config.etoroOAuth = createEtoroOAuth({ clientFile: resolve(process.env.GENESIS_ETORO_OAUTH_CLIENT_FILE), tokenFile: resolve(process.env.GENESIS_ETORO_OAUTH_TOKEN_FILE),
      keyPairFile: config.brokerCredentialFile ? resolve(config.brokerCredentialFile) : null,
      redirectUris: { local: `http://localhost:${config.port}/auth/etoro/callback`, ...(process.env.GENESIS_ETORO_OAUTH_RELAY_URI ? { relay: process.env.GENESIS_ETORO_OAUTH_RELAY_URI } : {}) },
      scope: process.env.GENESIS_ETORO_OAUTH_SCOPE ?? 'openid', clientAuth: process.env.GENESIS_ETORO_OAUTH_CLIENT_AUTH === 'basic' ? 'basic' : 'post' });
    config.brokerCredentialFile = purpose => config.etoroOAuth.activeFile(purpose);
    await config.etoroOAuth.status();
  }
  if (mode === 'LIVE_INTELLIGENCE' && config.brokerCredentialFile) {
    config.brokerQuoteCustody = process.env.GENESIS_ETORO_QUOTE_CUSTODY === 'ALLOW';
    config.broker = createBrokerRuntime(config.brokerCredentialFile, {
      watchlist: { read: () => brokerWatchlist(db), set: (id, symbol, enabled) => setBrokerWatch(db, id, symbol, enabled) },
      persistQuotes: config.brokerQuoteCustody
        ? (quotes, receivedAt) => {
          if (!marketStorageAvailable(db, config.database, config.maxEvidenceMiB ?? 2048)) throw new Error('Market evidence storage pressure');
          return persistBrokerQuotes(db, quotes, { enabled: true, receivedAt });
        } : undefined,
    });
  }
  if (config.coinbaseLive) config.marketHistory = createCoinbaseHistory({ db, database: config.database, maxMiB: config.maxEvidenceMiB });
  if (config.equitySymbols) {
    // Shared Sentinel detectors and OIB links run on each live closed regular-session minute; revisions re-check episodes.
    const guarded = (label, fn) => (...args) => { try { fn(...args); } catch (error) { console.error(`${label} failed:`, error.message); } };
    config.equityQuotes = process.env.GENESIS_ALPACA_QUOTES === '1';
    config.equity = createAlpacaWorker({ db, database: config.database, symbols: config.equitySymbols, credentialFile: config.alpacaCredentialFile,
      maxMiB: config.maxEvidenceMiB,
      onMinuteClosed: guarded('Equity Sentinel evaluation', (instrument, startMs, id, at) => evaluateMarketMinute(db, ALPACA_MARKET, instrument, startMs, id, at)),
      onMinuteRevised: guarded('Equity Sentinel correction', (instrument, startMs, at) => correctMarketEpisodes(db, ALPACA_MARKET, instrument, new Set([startMs]), at)),
      quotes: config.equityQuotes }); // GENESIS_ALPACA_QUOTES=1 (genesis.sh stock-flow on): IEX bid/ask for stock order flow
  }
  const server = createApp(db, config);
  const controller = new AbortController();
  const workers = [];
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      if (controller.signal.aborted) return;
      controller.abort();
      server.close(async () => {
        await Promise.allSettled(workers);
        db.close();
      });
    });
  }
  server.once('error', () => {
    console.error('Genesis could not bind its local HTTP port');
    db.close();
    process.exitCode = 1;
  });
  // Optional phone access: bind one additional private (RFC 1918) address only when explicitly configured.
  const lanHost = process.env.GENESIS_LAN_HOST;
  if (lanHost) {
    if (!/^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/.test(lanHost)) {
      throw new Error('GENESIS_LAN_HOST must be a private RFC 1918 address');
    }
    config.lanOrigin = `http://${lanHost}:${config.port}`;
    const lanServer = createApp(db, config);
    lanServer.listen(config.port, lanHost, () => console.log(`Genesis paired-device access: ${config.lanOrigin} (pairing required)`));
    controller.signal.addEventListener('abort', () => lanServer.close(), { once: true });
  }
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`Genesis Terminal (${mode}): http://127.0.0.1:${config.port}`);
    if (!config.fixtureMode) workers.push(runIntelligence(db, controller.signal, config.coinbaseLive, config.officialSources, config.brokerQuoteCustody,
      config.equity ? { symbols: config.equitySymbols } : null));
    if (config.broker) workers.push(config.broker.run(controller.signal));
    if (config.etoroOAuth) workers.push(config.etoroOAuth.run(controller.signal));
    if (config.coinbaseLive && config.technicalEngine === 'TALIB') workers.push(runTechnicalObservations(db, config.technicalAnalysis, controller.signal, config.marketRuntime));
    // Investigation memory: one synthesis per instrument every five minutes, recorded only on change (bounded CPU on the TV).
    if (config.coinbaseLive || config.equity || config.development) workers.push(runGenesisMemory(db, config, controller.signal));
    if (config.coinbaseLive || config.equity || config.development) workers.push(runAttentionRecorder(db, now => opportunityBoard(db, config, now), controller.signal));
    if (config.coinbaseLive && process.env.GENESIS_AUDIT_PYTHON) workers.push(runBarAudits(db, { python: resolve(process.env.GENESIS_AUDIT_PYTHON), database: config.database }, controller.signal, config.marketRuntime));
    if (config.coinbaseLive) { config.clockMonitor = createClockMonitor({ db }); workers.push(config.clockMonitor.run(controller.signal)); }
    // Sweep 2: best bid/ask (and depth when GENESIS_COINBASE_DEPTH=1) on separate sockets; trade intake never depends on them.
    if (config.coinbaseLive) workers.push(runCoinbaseQuotes(controller.signal, { depth: process.env.GENESIS_COINBASE_DEPTH === '1' }));
    // T03: structural investigation traces to the founder's own Langfuse Cloud project; needs the key file and the 'export' attestation.
    if (process.env.GENESIS_LANGFUSE_KEY_FILE && (config.coinbaseLive || config.equity)) {
      config.langfuse = createLangfuseExporter({ db, keyFile: resolve(process.env.GENESIS_LANGFUSE_KEY_FILE), host: process.env.GENESIS_LANGFUSE_HOST,
        environment: process.env.GENESIS_LANGFUSE_ENVIRONMENT || 'production', release: process.env.GENESIS_RELEASE });
      workers.push(config.langfuse.run(controller.signal));
    }
    if (config.coinbaseLive) workers.push(runCoinbaseMarket(db, controller.signal, { database: config.database, runtime: config.marketRuntime, maxMiB: config.maxEvidenceMiB }));
    if (config.equity) workers.push(config.equity.run(controller.signal));
  });
} catch (error) {
  db.close();
  console.error(error.message === 'GENESIS_SYNTHETIC_DATABASE_REQUIRED' ? error.message : 'Genesis initialization failed');
  process.exitCode = 1;
}
