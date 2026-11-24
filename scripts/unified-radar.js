import { accessSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { persistGenesisFixtureReview } from '../radar/genesis-review.js';
import { createApp } from '../radar/server.js';
import { fixtureConfig, loadOwnedFixtures, openGenesisDatabase } from '../radar/fixture.js';
import { fedSource } from '../radar/official-intelligence.js';
import { createBrokerRuntime } from '../radar/etoro-runtime.js';
import { runIntelligence } from '../radar/live-intelligence.js';

const staticRoot = fileURLToPath(new URL('../terminal/dist/genesis', import.meta.url));
accessSync(fileURLToPath(new URL('../terminal/dist/genesis/radar.html', import.meta.url)));
const mode = process.env.GENESIS_MODE ?? 'SYNTHETIC';
if (!['SYNTHETIC', 'LIVE_INTELLIGENCE'].includes(mode)) throw new Error('Unsupported GENESIS_MODE');
const config = { ...fixtureConfig(), staticRoot, mode };
if (mode === 'LIVE_INTELLIGENCE') {
  Object.assign(config, {
    fixtureMode: false,
    database: resolve(process.env.GENESIS_DB ?? 'data/genesis-live.sqlite'),
    sources: [{ ...config.sources[0], name: 'Market data · no authorized continuous feed' }, fedSource],
    newsSource: fedSource.id,
    broker: process.env.GENESIS_ETORO_CREDENTIAL_FILE
      ? createBrokerRuntime(process.env.GENESIS_ETORO_CREDENTIAL_FILE) : null,
  });
}
const db = openGenesisDatabase(config.database, config.fixtureMode);
try {
  if (config.fixtureMode) {
    loadOwnedFixtures(db, config);
    config.genesisReviewStatus = await persistGenesisFixtureReview(db, config);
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
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`Genesis Terminal (${mode}): http://127.0.0.1:${config.port}`);
    if (!config.fixtureMode) workers.push(runIntelligence(db, controller.signal));
    if (config.broker) workers.push(config.broker.run(controller.signal));
  });
} catch (error) {
  db.close();
  console.error(error.message === 'GENESIS_SYNTHETIC_DATABASE_REQUIRED' ? error.message : 'Genesis initialization failed');
  process.exitCode = 1;
}
