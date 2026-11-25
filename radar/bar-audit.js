// T05 bounded runtime role: an independent Polars rebuild of recent closed 1m bars, run as a low-priority child
// process outside the market hot path. Records counts only (BAR_AUDIT evidence), never provider prices.
import { spawn } from 'node:child_process';
import { setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { appendEvidence } from './evidence.js';

export const BAR_AUDIT = Object.freeze({ version: 'polars-bar-audit/1', source: 'genesis-bar-audit', kind: 'BAR_AUDIT',
  windowMs: 2 * 3_600_000, intervalMs: 15 * 60_000, timeoutMs: 60_000, maxOutput: 64_000, rightsProfile: 'coinbase-founder-private-deterministic/1' });
const script = fileURLToPath(new URL('../scripts/audit_bars_polars.py', import.meta.url));
const FIELDS = ['polars', 'tradesRead', 'uniqueTrades', 'storedClosedBars', 'matched', 'missingRebuild', 'mismatched', 'mismatchFields', 'sinceMs', 'elapsedSeconds'];

export function parseAuditOutput(output) {
  const first = String(output).split('\n')[0];
  const summary = JSON.parse(first);
  for (const key of ['tradesRead', 'storedClosedBars', 'matched', 'missingRebuild', 'mismatched']) {
    if (!Number.isSafeInteger(summary[key]) || summary[key] < 0) throw new TypeError(`Invalid audit field ${key}`);
  }
  return Object.fromEntries(FIELDS.map(key => [key, summary[key] ?? null]));
}

export function runAuditOnce({ python, database, now = Date.now(), spawnImpl = spawn }) {
  return new Promise(resolve => {
    const since = now - BAR_AUDIT.windowMs;
    const child = spawnImpl(python, ['-I', script, database, '--since-ms', String(since)], { stdio: ['ignore', 'pipe', 'ignore'],
      timeout: BAR_AUDIT.timeoutMs, killSignal: 'SIGKILL', env: { LC_ALL: 'C.UTF-8', POLARS_MAX_THREADS: '1' } });
    try { if (child.pid) setPriority(child.pid, 15); } catch { /* best effort */ }
    let output = '';
    child.stdout?.setEncoding('utf8').on('data', chunk => { output += chunk; if (output.length > BAR_AUDIT.maxOutput) child.kill('SIGKILL'); });
    child.once('error', error => resolve({ status: 'UNAVAILABLE', reason: error.code ?? 'SPAWN_FAILED' }));
    child.once('close', code => {
      try {
        const summary = parseAuditOutput(output);
        resolve({ status: summary.mismatched === 0 && summary.missingRebuild === 0 ? 'MATCHED' : 'MISMATCH', exitCode: code, ...summary });
      } catch { resolve({ status: 'UNAVAILABLE', reason: code === null ? 'TIMEOUT_OR_KILLED' : 'INVALID_OUTPUT', exitCode: code }); }
    });
  });
}

export function recordAudit(db, result, at) {
  return appendEvidence(db, { kind: BAR_AUDIT.kind, source: BAR_AUDIT.source, key: [at], receivedAt: at, processedAt: at,
    producerVersion: BAR_AUDIT.version, rightsProfile: BAR_AUDIT.rightsProfile, body: { ...result, windowMs: BAR_AUDIT.windowMs, auditedAt: at } });
}

export function latestAudits(db, limit = 5) {
  return db.prepare(`SELECT body FROM evidence WHERE kind=? AND source_id=? ORDER BY first_known_at DESC, rowid DESC LIMIT ?`)
    .all(BAR_AUDIT.kind, BAR_AUDIT.source, limit).map(row => JSON.parse(row.body));
}

export async function runBarAudits(db, { python, database }, signal, runtime = {}) {
  try { await delay(60_000, undefined, { signal }); } catch { return; }
  while (!signal.aborted) {
    if (!runtime.storagePressure) {
      const now = Date.now();
      const result = await runAuditOnce({ python, database, now });
      if (signal.aborted) return;
      try { recordAudit(db, result, new Date(now).toISOString()); } catch (error) { console.error('Bar audit record failed:', error.message); }
    }
    try { await delay(BAR_AUDIT.intervalMs, undefined, { signal }); } catch { return; }
  }
}
