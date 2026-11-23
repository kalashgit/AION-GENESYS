// Isolated offline fixture server. Never writes to the live database or contacts a feed.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../radar/migrate.js';
import { ingestCandles } from '../radar/market.js';
import { ingestNews } from '../radar/news.js';
import { createApp } from '../radar/server.js';
import { loadConfig, SOURCES } from '../radar/config.js';

const directory = mkdtempSync(join(tmpdir(), 'radar-browser-'));
const db = openDatabase(join(directory, 'fixture.sqlite'));
ingestCandles(db, JSON.parse(readFileSync(new URL('../radar/tests/fixtures/coinbase.json', import.meta.url))));
ingestNews(db, readFileSync(new URL('../radar/tests/fixtures/fed.xml', import.meta.url), 'utf8'));
for (const source of SOURCES) db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, 'ok', ?, 0)")
  .run(source.id, new Date().toISOString(), '2026-01-01T00:04:00.000Z');
const config = loadConfig({ RADAR_PORT: '8788' });
const server = createApp(db, config);
server.listen(config.port, '127.0.0.1');
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  server.close(() => { db.close(); rmSync(directory, { recursive: true }); });
  server.closeIdleConnections();
});
