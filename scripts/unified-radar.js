import { accessSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { persistGenesisFixtureReview } from '../radar/genesis-review.js';
import { createApp } from '../radar/server.js';
import { fixtureConfig, loadOwnedFixtures, openFixtureDatabase } from '../radar/fixture.js';

const staticRoot = fileURLToPath(new URL('../terminal/dist/genesis', import.meta.url));
accessSync(fileURLToPath(new URL('../terminal/dist/genesis/radar.html', import.meta.url)));
const config = { ...fixtureConfig(), staticRoot };
const db = openFixtureDatabase(config.database);
try {
  loadOwnedFixtures(db, config);
  const genesisReviewStatus = await persistGenesisFixtureReview(db, config);
  const server = createApp(db, { ...config, genesisReviewStatus });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => db.close()));
  }
  server.once('error', () => {
    console.error('Genesis could not bind its local HTTP port');
    db.close();
    process.exitCode = 1;
  });
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`Genesis Terminal (SYNTHETIC): http://127.0.0.1:${config.port}`);
  });
} catch (error) {
  db.close();
  console.error(error.message === 'GENESIS_SYNTHETIC_DATABASE_REQUIRED' ? error.message : 'Genesis fixture initialization failed');
  process.exitCode = 1;
}
