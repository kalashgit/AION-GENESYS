import { backup, DatabaseSync } from 'node:sqlite';
import { closeSync, fsyncSync, openSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fixtureApplicationId } from './fixture.js';

function requireHealthyFixture(db) {
  if (db.prepare('PRAGMA application_id').get().application_id !== fixtureApplicationId ||
      db.prepare('PRAGMA quick_check').get().quick_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get()) {
    throw new Error('HEALTHY_SYNTHETIC_SOURCE_REQUIRED');
  }
}

export async function copyFixtureDatabase(source, destination) {
  // The SQLite backup API includes committed WAL content. The source remains read-only.
  const original = new DatabaseSync(source, { readOnly: true });
  let destinationOwned = false;
  try {
    requireHealthyFixture(original);
    closeSync(openSync(destination, 'wx', 0o600));
    destinationOwned = true;
    await backup(original, destination);
    const copied = new DatabaseSync(destination, { readOnly: true });
    try { requireHealthyFixture(copied); } finally { copied.close(); }
    const fd = openSync(destination, 'r');
    try { fsyncSync(fd); } finally { closeSync(fd); }
  } catch (error) {
    if (destinationOwned) rmSync(destination, { force: true });
    throw error;
  } finally {
    original.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [operation, source, destination] = process.argv.slice(2);
  if (!['backup', 'restore'].includes(operation) || !source || !destination) {
    console.error('Usage: node radar/recovery.js backup|restore SOURCE NEW_DESTINATION');
    process.exitCode = 1;
  } else {
    try {
      await copyFixtureDatabase(source, destination);
      console.log(JSON.stringify({ operation, status: 'VERIFIED_SAME_HOST_COPY', mode: 'SYNTHETIC' }));
    } catch {
      console.error('Recovery failed. Require a healthy synthetic source and a new destination.');
      process.exitCode = 1;
    }
  }
}
