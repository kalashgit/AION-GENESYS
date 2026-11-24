import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const defaultDatabasePath = () => resolve(process.env.RADAR_DB || 'data/radar.sqlite');

export function migrate(db) {
  const directory = fileURLToPath(new URL('./migrations/', import.meta.url));
  db.exec('BEGIN IMMEDIATE');
  try {
    const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'").get();
    const applied = exists ? new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version)) : new Set();
    for (const file of readdirSync(directory).filter(f => /^\d+.*\.sql$/.test(f)).sort()) {
      const version = Number(file.split('-')[0]);
      if (applied.has(version)) continue;
      db.exec(readFileSync(resolve(directory, file), 'utf8'));
      db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(version, new Date().toISOString());
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(path = defaultDatabasePath()) {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const db = openDatabase();
  console.log(JSON.stringify({ database: defaultDatabasePath(), migrations: db.prepare('SELECT * FROM schema_migrations').all() }));
  db.close();
}
