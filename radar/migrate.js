import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const defaultDatabasePath = () => resolve(process.env.RADAR_DB || 'data/radar.sqlite');

// schema_migrations is append-only, so rollbacks and re-applications go to a second append-only ledger.
function ensureRollbackLedger(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_rollbacks (seq INTEGER PRIMARY KEY, version INTEGER NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('ROLLBACK','REAPPLY')), recorded_at TEXT NOT NULL) STRICT;
    CREATE TRIGGER IF NOT EXISTS rollbacks_no_update BEFORE UPDATE ON schema_rollbacks BEGIN SELECT RAISE(ABORT, 'append-only'); END;
    CREATE TRIGGER IF NOT EXISTS rollbacks_no_delete BEFORE DELETE ON schema_rollbacks BEGIN SELECT RAISE(ABORT, 'append-only'); END;`);
}

const rolledBack = db => new Set(db.prepare(`SELECT version FROM schema_rollbacks r WHERE action='ROLLBACK'
  AND seq=(SELECT max(seq) FROM schema_rollbacks WHERE version=r.version)`).all().map(row => row.version));

export function migrate(db) {
  const directory = fileURLToPath(new URL('./migrations/', import.meta.url));
  db.exec('BEGIN IMMEDIATE');
  try {
    const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'").get();
    if (exists) ensureRollbackLedger(db);
    const reverted = exists ? rolledBack(db) : new Set();
    const applied = exists ? new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version)) : new Set();
    for (const file of readdirSync(directory).filter(f => /^\d+.*\.sql$/.test(f)).sort()) {
      const version = Number(file.split('-')[0]);
      if (applied.has(version) && !reverted.has(version)) continue;
      db.exec(readFileSync(resolve(directory, file), 'utf8'));
      if (reverted.has(version)) db.prepare("INSERT INTO schema_rollbacks (version,action,recorded_at) VALUES (?,'REAPPLY',?)").run(version, new Date().toISOString());
      else db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(version, new Date().toISOString());
    }
    ensureRollbackLedger(db);
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

// Applies a reviewed rollback script for one migration in a single transaction. The caller must also run code
// that predates that migration (newer code re-applies it on the next open, recorded as REAPPLY).
export function rollbackMigration(db, version) {
  const file = readdirSync(fileURLToPath(new URL('./migrations/rollback/', import.meta.url))).find(name => Number(name.split('-')[0]) === version);
  if (!file) throw new Error(`No rollback script for migration ${version}`);
  ensureRollbackLedger(db);
  const reverted = rolledBack(db);
  const active = db.prepare('SELECT version FROM schema_migrations').all().map(row => row.version).filter(v => !reverted.has(v));
  if (!active.includes(version)) throw new Error(`Migration ${version} is not applied`);
  if (Math.max(...active) > version) throw new Error(`Roll back migration ${Math.max(...active)} first`);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(readFileSync(fileURLToPath(new URL(`./migrations/rollback/${file}`, import.meta.url)), 'utf8'));
    db.prepare("INSERT INTO schema_rollbacks (version,action,recorded_at) VALUES (?,'ROLLBACK',?)").run(version, new Date().toISOString());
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
  const rollback = process.argv.indexOf('--rollback');
  if (rollback > 0) {
    const db = new DatabaseSync(defaultDatabasePath());
    rollbackMigration(db, Number(process.argv[rollback + 1]));
    console.log(JSON.stringify({ database: defaultDatabasePath(), rolledBack: Number(process.argv[rollback + 1]) }));
    db.close();
    process.exit(0);
  }
  const db = openDatabase();
  console.log(JSON.stringify({ database: defaultDatabasePath(), migrations: db.prepare('SELECT * FROM schema_migrations').all() }));
  db.close();
}
