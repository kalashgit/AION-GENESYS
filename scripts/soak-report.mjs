#!/usr/bin/env node
// Continuity report for the pinned soak recorded by `genesis.sh soak start`. Read-only on the database and the log.
//   node scripts/soak-report.mjs --db <sqlite> --soak <soak.json> --log <genesis.log> --commit <current commit>
import { existsSync, readFileSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { analyzeSoak } from '../radar/soak.js';

const a = Object.fromEntries(process.argv.slice(2).reduce((p, x, i, all) => (x.startsWith('--') ? [...p, [x.slice(2), all[i + 1]]] : p), []));
if (!a.db || !a.soak) { console.error('usage: soak-report.mjs --db <sqlite> --soak <soak.json> [--log <genesis.log>] [--commit <sha>]'); process.exit(2); }
if (!existsSync(a.soak)) { console.log(JSON.stringify({ verdict: 'NO_SOAK_RECORDED', note: 'Run genesis.sh soak start first.' })); process.exit(0); }
const pinned = JSON.parse(readFileSync(a.soak, 'utf8'));
const db = new DatabaseSync(a.db, { readOnly: true });
const since = new Date(pinned.startedAtMs).toISOString();
const polls = db.prepare(`SELECT source_id, status, recorded_at FROM source_polls WHERE recorded_at>=? AND (source_id LIKE 'coinbase-exchange-private:%-USD' OR source_id='alpaca-iex:stream')`)
  .all(since).filter(r => !r.source_id.includes(':rest:')).map(r => ({ source: r.source_id, status: r.status, atMs: Date.parse(r.recorded_at) }));
const gaps = db.prepare(`SELECT COUNT(*) AS n FROM evidence WHERE kind='COVERAGE_GAP' AND first_known_at>=?`).get(since).n;
db.close();
const log = a.log && existsSync(a.log) ? readFileSync(a.log, 'utf8') : '';
const restartsAtMs = [...log.matchAll(/^(\d{4}-\d\d-\d\dT[\d:.]+Z) start [0-9a-f]+/gm)].map(m => Date.parse(m[1]));
const bytes = ['', '-wal'].reduce((n, s) => n + (existsSync(a.db + s) ? statSync(a.db + s).size : 0), 0);
console.log(JSON.stringify(analyzeSoak({ pinned, nowMs: Date.now(), currentCommit: a.commit ?? pinned.commit, polls, restartsAtMs, coverageGaps: gaps, dbBytesNow: bytes }), null, 1));
