import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { loadConfig, MARKET_SOURCE, SOURCES } from './config.js';
import { openDatabase } from './migrate.js';
import { ingestCandles } from './market.js';
import { ingestNews } from './news.js';
import { nowISO } from './store.js';

export function marketFeedUrl(nowMs) {
  const closedMinute = Math.floor(nowMs / 60_000) * 60_000;
  const url = new URL(SOURCES[0].url);
  // A distinct closed-minute window avoids the unbounded endpoint's five-minute cache.
  url.searchParams.set('start', new Date(closedMinute - 300 * 60_000).toISOString());
  url.searchParams.set('end', new Date(closedMinute - 60_000).toISOString());
  return url.href;
}

function allowedFeed(url) {
  if (SOURCES.some(source => source.url === url)) return true;
  try {
    const candidate = new URL(url), market = new URL(SOURCES[0].url);
    const start = Date.parse(candidate.searchParams.get('start'));
    const end = Date.parse(candidate.searchParams.get('end'));
    return candidate.origin === market.origin && candidate.pathname === market.pathname &&
      !candidate.username && !candidate.password && !candidate.hash &&
      candidate.searchParams.size === 3 && candidate.searchParams.get('granularity') === '60' &&
      [...candidate.searchParams.keys()].every(key => ['start', 'end', 'granularity'].includes(key)) &&
      Number.isFinite(start) && Number.isFinite(end) && start % 60_000 === 0 && end - start === 299 * 60_000;
  } catch { return false; }
}

export async function fetchPublicFeed(url, { fetchImpl = fetch, signal } = {}) {
  if (!allowedFeed(url)) throw new Error('Feed not allowlisted');
  const response = await fetchImpl(url, { redirect: 'error',
    headers: { 'User-Agent': 'AION-Market-Intelligence-Radar/0.1', Accept: 'application/json, application/rss+xml, application/xml' },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Feed HTTP ${response.status}`);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_000_000) throw new Error('Feed exceeds 2 MB limit');
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel(); }
  return Buffer.concat(chunks).toString('utf8');
}

export async function pollOnce(db, { config = loadConfig(), nowMs = Date.now(), fetchImpl = fetch, signal, force = false } = {}) {
  const results = [];
  // Sequential requests, no overlapping polls; each source fails independently.
  for (const source of SOURCES) {
    if (signal?.aborted) break;
    const last = db.prepare('SELECT recorded_at FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(source.id);
    if (!force && last && nowMs - Date.parse(last.recorded_at) < source.interval_ms) continue;
    const recordedAt = nowISO();
    try {
      const content = await fetchPublicFeed(source.id === MARKET_SOURCE ? marketFeedUrl(nowMs) : source.url, { fetchImpl, signal });
      const result = source.id === MARKET_SOURCE
        ? ingestCandles(db, JSON.parse(content), { ...config, nowMs, recordedAt })
        : ingestNews(db, content, { nowMs, recordedAt });
      db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, ?, ?, ?)')
        .run(source.id, recordedAt, 'ok', result.dataAt, result.inserted);
      results.push({ source: source.id, status: 'ok', ...result });
    } catch (error) {
      if (signal?.aborted) break;
      db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, inserted_count, error) VALUES (?, ?, ?, ?, ?)')
        .run(source.id, recordedAt, 'error', 0, String(error.message).slice(0, 300));
      results.push({ source: source.id, status: 'error', error: String(error.message) });
    }
  }
  return results;
}

export async function runPoller(db, { signal, ...options } = {}) {
  while (!signal?.aborted) {
    await pollOnce(db, { ...options, signal });
    // Schedule from durable attempt times, avoiding skipped minutes from timer jitter.
    const nextDue = Math.min(...SOURCES.map(source => {
      const last = db.prepare('SELECT recorded_at FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(source.id);
      return last ? Date.parse(last.recorded_at) + source.interval_ms : Date.now();
    }));
    const wait = Math.max(100, Math.min(60_000, nextDue - Date.now()));
    try { await delay(wait, undefined, { signal }); } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const db = openDatabase();
  const controller = new AbortController();
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => controller.abort());
  try {
    if (process.argv.includes('--once')) {
      const results = await pollOnce(db, { signal: controller.signal });
      console.log(JSON.stringify(results));
      if (results.some(result => result.status === 'error')) process.exitCode = 1;
    } else await runPoller(db, { signal: controller.signal });
  } finally { db.close(); }
}
