import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { loadConfig, MARKET_SOURCE, SOURCES } from './config.js';
import { ingestCandles, parseCandles } from './market.js';
import { ingestNews } from './news.js';
import { providerRights } from './provider-rights.js';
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

export async function fetchPublicFeed(url, { fetchImpl = null, signal } = {}) {
  if (!allowedFeed(url)) throw new Error('Feed not allowlisted');
  if (typeof fetchImpl !== 'function' || fetchImpl === globalThis.fetch) throw new Error('LIVE_FETCH_DISABLED_IN_UNIFIED_FIXTURE');
  return readFeed(url, fetchImpl, signal);
}

export async function readFeed(url, fetchImpl, signal, headers = {}, maxBytes = 2_000_000) {
  const response = await fetchImpl(url, { redirect: 'error',
    headers: { 'User-Agent': 'AION-Market-Intelligence-Radar/0.1', Accept: 'application/json, application/rss+xml, application/xml', ...headers },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error(`Feed HTTP ${response.status}`), {
      status: response.status, retryAfter: response.headers.get('Retry-After'),
    });
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error(`Feed exceeds ${maxBytes === 2_000_000 ? '2 MB' : maxBytes + ' bytes'} limit`);
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel(); }
  return Buffer.concat(chunks).toString('utf8');
}

// One explicit observation, with no database, cache, price output or retry loop.
export async function observeCoinbase({ nowMs = Date.now(), fetchImpl = fetch } = {}) {
  const decision = providerRights(MARKET_SOURCE, 'observe', 'BTC-USD');
  if (!decision.allowed) throw new Error('RIGHTS_BLOCKED');
  try {
    const url = marketFeedUrl(nowMs);
    const rows = parseCandles(JSON.parse(await readFeed(url, fetchImpl)), nowMs);
    return { provider: MARKET_SOURCE, purpose: 'observe', status: rows.length ? 'OBSERVED' : 'EMPTY',
      closed_rows: rows.length, retained: false, displayed: false };
  } catch (error) {
    // Do not propagate provider payloads, proxy credentials or transport strings.
    const match = /^Feed HTTP (\d{3})$/.exec(error.message);
    return { provider: MARKET_SOURCE, purpose: 'observe', status: 'UNAVAILABLE',
      ...(match ? { http_status: Number(match[1]) } : {}) };
  }
}

export async function pollOnce(db, { config = loadConfig(), nowMs = Date.now(), fetchImpl = null, signal, force = false } = {}) {
  if (typeof fetchImpl !== 'function' || fetchImpl === globalThis.fetch) throw new Error('LIVE_FETCH_DISABLED_IN_UNIFIED_FIXTURE');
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
  if (process.argv[2] !== '--observe-coinbase') throw new Error('Continuous live polling is disabled.');
  const result = await observeCoinbase();
  console.log(JSON.stringify(result));
  if (result.status !== 'OBSERVED') process.exitCode = 1;
}
