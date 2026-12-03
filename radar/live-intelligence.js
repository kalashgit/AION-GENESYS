import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fedSource, ingestOfficialItems } from './official-intelligence.js';
import { settleMarketObservations } from './live-investigations.js';
import { providerRights } from './provider-rights.js';
import { readFeed } from './poller.js';
import { transaction } from './store.js';

const leaseMs = 30_000;
const clockISO = clock => new Date(clock()).toISOString();

export async function pollIntelligence(db, source, { clock = Date.now, fetchImpl = fetch, signal, brokerEnabled = false, equity = null } = {}) {
  const started = clock();
  if (signal?.aborted || !providerRights(source.policyId ?? source.id, 'observe').allowed) return;
  const owner = randomUUID();
  const acquired = transaction(db, () => {
    const recent = db.prepare('SELECT recorded_at FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(source.id);
    if (recent && started - Date.parse(recent.recorded_at) < source.interval_ms) return false;
    return Boolean(db.prepare(`INSERT INTO worker_leases VALUES (?, ?, ?)
      ON CONFLICT(worker) DO UPDATE SET owner = excluded.owner, expires_at = excluded.expires_at
      WHERE worker_leases.expires_at <= ?`).run(source.id, owner, started + leaseMs, started).changes);
  });
  if (!acquired) return;
  try {
    let items;
    let recordedAt;
    let failure = null;
    try {
      const headers = { 'User-Agent': source.userAgent };
      if (source.accept) headers.Accept = source.accept;
      const content = await readFeed(source.url, fetchImpl, signal, headers, source.maxBytes);
      recordedAt = clockISO(clock);
      items = source.parse(content, Date.parse(recordedAt));
      if (items.length > 1000) throw new Error('Source record bound exceeded');
    } catch (error) {
      const status = /^Feed HTTP (\d{3})$/.exec(error.message);
      failure = status ? `HTTP ${status[1]}` : 'Feed unavailable or invalid';
      recordedAt = clockISO(clock);
    }
    if (signal?.aborted) return;
    return transaction(db, () => {
      if (!db.prepare('SELECT 1 FROM worker_leases WHERE worker = ? AND owner = ? AND expires_at > ?')
        .get(source.id, owner, clock())) return;
      const result = failure ? { dataAt: null, inserted: 0 }
        : source.ingest ? source.ingest(db, items, recordedAt) : ingestOfficialItems(db, source, items, recordedAt, { brokerEnabled, equity });
      if (!failure) source.afterIngest?.(db, items, recordedAt);
      db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count, error) VALUES (?, ?, ?, ?, ?, ?)')
        .run(source.id, recordedAt, failure ? 'error' : 'ok', result.dataAt, result.inserted, failure);
      return result;
    });
  } finally {
    db.prepare('DELETE FROM worker_leases WHERE worker = ? AND owner = ?').run(source.id, owner);
  }
}

export async function runIntelligence(db, signal, marketEnabled = false, sources = [fedSource], brokerEnabled = false, equity = null) {
  while (!signal.aborted) {
    try {
      for (const source of sources) {
        try {
          await pollIntelligence(db, source, { signal, brokerEnabled, equity });
        } catch {
          console.error('Official intelligence could not persist a source poll');
        }
        if (signal.aborted) break;
      }
      if (!signal.aborted) settleMarketObservations(db, Date.now(), marketEnabled, brokerEnabled, equity);
    } catch {
      console.error('Official intelligence could not persist its latest poll');
    }
    try {
      await delay(15_000, undefined, { signal });
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
  }
}
