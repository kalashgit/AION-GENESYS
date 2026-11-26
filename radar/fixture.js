import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, resolve } from 'node:path';
import { loadConfig } from './config.js';
import { ingestCandles } from './market.js';
import { ingestNews } from './news.js';
import { migrate } from './migrate.js';
import { persistFixtureInvestigations } from './investigation.js';
import { persistFixtureAdvisory } from './advisory.js';
import { persistSentinelFixture } from './sentinel-fixture.js';

export const fixtureApplicationId = 0x47454e53;
const liveApplicationId = 0x47454e4c;
export const developmentApplicationId = 0x47454e44; // 'GEND': DEVELOPMENT synthetic market; never a live database
const fixtureCutoff = '2026-01-03T00:00:00.000Z';
export const fixtureRights = Object.freeze({
  profile: 'owned-synthetic/1', observe: true, retain: true, derive: true,
  display: true, ai: false, train: false, redistribute: false, export: false,
});

export function fixtureConfig(env = process.env) {
  const config = loadConfig({ RADAR_PORT: env.GENESIS_PORT });
  return {
    ...config,
    database: resolve(env.GENESIS_DB ?? 'data/genesis-synthetic.sqlite'),
    fixtureMode: true,
    fixtureCutoffMs: Date.parse(fixtureCutoff),
    marketSource: 'owned-synthetic-btc-usd',
    newsSource: 'owned-synthetic-release',
    sources: [
      { id: 'owned-synthetic-btc-usd', kind: 'market', name: 'Owned BTC-USD candles', interval_ms: 60_000 },
      { id: 'owned-synthetic-release', kind: 'news', name: 'Owned release fixtures', interval_ms: 3_600_000 },
    ],
  };
}

// Reject a pre-existing Radar, research, or mixed-provenance database before migration.
export function openFixtureDatabase(path) {
  return openGenesisDatabase(path, true);
}

// kind: true/'SYNTHETIC' (owned fixtures), 'DEVELOPMENT' (synthetic market) or false/'LIVE'. Each refuses the others' databases.
export function openGenesisDatabase(path, kind) {
  const fixtureMode = kind === true || kind === 'SYNTHETIC';
  const development = kind === 'DEVELOPMENT';
  const applicationId = fixtureMode ? fixtureApplicationId : development ? developmentApplicationId : liveApplicationId;
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE;');
    const id = db.prepare('PRAGMA application_id').get().application_id;
    const occupied = db.prepare("SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' LIMIT 1").get();
    if (id !== applicationId && (id !== 0 || occupied)) {
      throw new Error(fixtureMode ? 'GENESIS_SYNTHETIC_DATABASE_REQUIRED' : development ? 'GENESIS_DEVELOPMENT_DATABASE_REQUIRED' : 'GENESIS_LIVE_DATABASE_REQUIRED');
    }
    db.exec(`PRAGMA application_id = ${applicationId}; COMMIT;`);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
    migrate(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function loadOwnedFixtures(db, config) {
  const candles = JSON.parse(readFileSync(new URL('./tests/fixtures/coinbase.json', import.meta.url), 'utf8'));
  const news = readFileSync(new URL('./tests/fixtures/fed.xml', import.meta.url), 'utf8');
  const opts = { nowMs: config.fixtureCutoffMs, recordedAt: fixtureCutoff, rightsTag: fixtureRights };
  ingestCandles(db, candles, { ...opts, sourceId: config.marketSource });
  ingestNews(db, news, { ...opts, sourceId: config.newsSource });
  persistSentinelFixture(db, config.fixtureCutoffMs);
  persistFixtureAdvisory(db, config.fixtureCutoffMs);
  persistFixtureInvestigations(db, config.fixtureCutoffMs);
}
