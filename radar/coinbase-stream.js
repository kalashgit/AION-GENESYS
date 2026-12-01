import { statfsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { readFeed } from './poller.js';
import { appendEvidence, evidenceId } from './evidence.js';
import { publishTrade } from './market-events.js';
import { orderFlow } from './order-flow.js';
import { COINBASE_FUTURE_TOLERANCE_MS, coinbaseSourceId, normalizeCoinbaseTrade, persistSentinelTrades } from './sentinel-live.js';
import { providerRights } from './provider-rights.js';
import { tradeContinuity } from './trade-continuity.js';
import { transaction } from './store.js';

const restOrigin = 'https://api.exchange.coinbase.com';
const wsUrl = 'wss://ws-feed.exchange.coinbase.com';
const pauseMs = 3000;
// While healthy the socket queue is drained (persisted, then pushed to the Terminal) every second; failures back off from pauseMs.
const healthyDrainMs = 1000;
const maxQueue = 750;
const iso = ms => new Date(ms).toISOString();

export const marketPollFreshnessMs = 60_000;

export function openCoinbaseStream({ Socket = WebSocket, clock = Date.now } = {}) {
  const socket = new Socket(wsUrl);
  const queue = new Map(SENTINEL_PRODUCTS.map(product => [product, []]));
  const heartbeats = new Map();
  const transport = new Map();
  let lastProgress = clock();
  let openedAt = null;
  let closed = false;
  // Diagnostics for the TV log (genesis.log): when the socket opens, errors or closes, and how long that took.
  const connectStarted = clock();
  const note = what => console.log(`${iso(clock())} coinbase stream ${what} after ${clock() - connectStarted} ms`);
  let overflow = false;
  const close = () => {
    closed = true;
    try { socket.close(); } catch { /* no open socket */ }
  };
  socket.addEventListener('open', () => {
    openedAt = clock();
    note('opened');
    try {
      socket.send(JSON.stringify({ type: 'subscribe', product_ids: SENTINEL_PRODUCTS, channels: ['matches', 'heartbeat'] }));
    } catch {
      close();
    }
  });
  socket.addEventListener('close', event => { if (!closed) note(`closed by the server (${event?.code ?? 'no code'})`); closed = true; });
  socket.addEventListener('error', event => { note(`error ${event?.message ?? event?.type ?? 'unknown'}`); close(); });
  socket.addEventListener('message', event => {
    if (closed || typeof event.data !== 'string' || event.data.length > 4096) return;
    let body;
    try { body = JSON.parse(event.data); } catch { return; }
    const product = body?.product_id;
    if (!queue.has(product)) {
      if (body?.type === 'error') close();
      return;
    }
    const now = clock();
    if (body.type === 'heartbeat' && Number.isSafeInteger(body.sequence) && body.sequence > 0 &&
        Number.isSafeInteger(body.last_trade_id) && body.last_trade_id >= 0) {
      const old = heartbeats.get(product);
      const eventAt = typeof body.time === 'string' && /Z$/.test(body.time) ? Date.parse(body.time) : NaN;
      if (!Number.isFinite(eventAt) || eventAt > now + COINBASE_FUTURE_TOLERANCE_MS || now - eventAt > 15_000) return;
      const advances = !old || body.sequence >= old.sequence && body.last_trade_id >= old.highTrade &&
        eventAt > old.eventAt;
      if (advances) {
        heartbeats.set(product, { time: now, eventAt, sequence: body.sequence, highTrade: body.last_trade_id });
        lastProgress = now;
      }
    }
    if (body.type !== 'match' && body.type !== 'heartbeat') return;
    if (Number.isSafeInteger(body.sequence) && body.sequence > 0) {
      const state = transport.get(product) ?? { max: body.sequence, jumps: 0, reordered: 0 };
      if (body.sequence > state.max + 1) state.jumps++;
      if (body.sequence < state.max) state.reordered++;
      state.max = Math.max(state.max, body.sequence);
      transport.set(product, state);
    }
    if (body.type !== 'match') return;
    const trade = normalizeCoinbaseTrade(body, product, now, 'WS_MATCHES');
    if (!trade) return;
    lastProgress = now;
    const buffer = queue.get(product);
    if (buffer.length === maxQueue) { overflow = true; close(); }
    else buffer.push(trade);
  });
  return {
    close,
    drain(product) { return queue.get(product).splice(0); },
    heartbeat(product) { return heartbeats.get(product); },
    transport(product) { return transport.get(product); },
    status() {
      if (overflow) return 'OVERFLOW_RECONNECT';
      if (closed) return 'DISCONNECTED';
      const now = clock();
      if (now - lastProgress > 15_000) return 'STALE';
      if (openedAt === null) return 'CONNECTING';
      if (now - openedAt > 15_000 && SENTINEL_PRODUCTS.some(product =>
        now - (heartbeats.get(product)?.time ?? -Infinity) > 15_000)) return 'PARTIAL_STALE';
      return 'OPEN';
    },
  };
}

export async function coinbaseBackfill(product, { signal, fetchImpl = fetch, clock = Date.now, after } = {}) {
  if (!providerRights(coinbaseSourceId, 'observe', product).allowed) return [];
  const url = new URL(`${restOrigin}/products/${product}/trades?limit=100`);
  if (Number.isSafeInteger(after) && after > 0) url.searchParams.set('after', String(after));
  const data = JSON.parse(await readFeed(url.href, fetchImpl, signal));
  if (!Array.isArray(data) || data.length > 100) throw new Error('COINBASE_REST_SHAPE_INVALID');
  const received = clock();
  return data.map(row => normalizeCoinbaseTrade(row, product, received, 'REST_TRADES')).filter(Boolean);
}

function persistHeartbeat(db, product, heartbeat, transport, processedMs) {
  if (!heartbeat) return;
  const source = coinbaseSourceId;
  const key = [product, heartbeat.sequence, heartbeat.eventAt];
  if (db.prepare('SELECT 1 FROM evidence WHERE id = ?').get(evidenceId('SOURCE_HEARTBEAT', source, key))) return;
  const span = db.prepare(`SELECT count(*) AS count, min(json_extract(body, '$.id')) AS low,
    max(json_extract(body, '$.id')) AS high FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'
    AND event_at >= ?`).get(source, product, iso(processedMs - 60_000));
  const missingTradeIds = span.high == null ? null : Math.max(0, Math.max(span.high, heartbeat.highTrade) - span.low + 1 - span.count);
  appendEvidence(db, {
    kind: 'SOURCE_HEARTBEAT', source, key, instrument: product,
    receivedAt: iso(heartbeat.time), processedAt: iso(processedMs), producerVersion: 'CoinbaseExchangeFeed/1',
    rightsProfile: 'coinbase-founder-private-deterministic/1',
    body: { ...heartbeat, transportFiltered: { ...transport }, tradeCoverage: { ...span, missingTradeIds, windowSeconds: 60 },
      durableTradeSpan: tradeContinuity(db, product),
      confirmedMarketCoverage: false },
  });
}

export function marketStorageAvailable(db, database, maxMiB) {
  const databaseBytes = db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size;
  const filesystem = statfsSync(dirname(database));
  const freeBytes = filesystem.bsize * filesystem.bavail;
  return databaseBytes < maxMiB * 1024 ** 2 && freeBytes >= 128 * 1024 ** 2;
}

export async function runCoinbaseMarket(db, signal, { database, runtime, maxMiB = 2048 }) {
  const owner = randomUUID();
  const acquire = db.prepare(`INSERT INTO worker_leases VALUES (?, ?, ?)
    ON CONFLICT(worker) DO UPDATE SET owner=excluded.owner, expires_at=excluded.expires_at
    WHERE worker_leases.expires_at <= ? OR worker_leases.owner = excluded.owner`);
  const fence = db.prepare('SELECT 1 FROM worker_leases WHERE worker = ? AND owner = ? AND expires_at > ?');
  const ownsLease = () => Boolean(fence.get(coinbaseSourceId, owner, Date.now()));
  let failures = 0;
  let stream;
  const lastBackfill = new Map();
  const lastPoll = new Map();
  let restCooldownUntil = 0;
  try {
    while (!signal.aborted) {
      try {
        const now = Date.now();
        if (!marketStorageAvailable(db, database, maxMiB)) {
          runtime.storagePressure = true;
          stream?.close();
          stream = undefined;
          await delay(15_000, undefined, { signal });
          continue;
        }
        runtime.storagePressure = false;
        if (!acquire.run(coinbaseSourceId, owner, now + 30_000, now).changes) {
          stream?.close();
          stream = undefined;
          await delay(5000, undefined, { signal });
          continue;
        }
        stream ??= openCoinbaseStream();
        const status = stream.status();
        for (const product of SENTINEL_PRODUCTS) {
          const trades = stream.drain(product);
          if (trades.length) {
            persistSentinelTrades(db, product, trades, Date.now(), ownsLease);
            orderFlow.ingestTrades(product, trades); // in-memory tape, delta and CVD from the trades just persisted
            const last = trades.reduce((a, b) => (b.eventMs >= a.eventMs ? b : a));
            publishTrade({ venue: 'COINBASE', instrument: product, price: Number(last.price), eventMs: last.eventMs,
              receivedMs: Math.max(...trades.map(t => t.receivedMs)), count: trades.length });
          }
          const beat = stream.heartbeat(product);
          const current = Date.now();
          if (current - (lastPoll.get(product) ?? 0) >= 15_000) {
            lastPoll.set(product, current);
            const healthy = (status === 'OPEN' || status === 'PARTIAL_STALE') && beat != null && current - beat.time <= 15_000;
            transaction(db, () => {
              if (!ownsLease()) return;
              persistHeartbeat(db, product, beat, stream.transport(product), current);
              db.prepare('INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count, error) VALUES (?,?,?,?,?,?)')
                .run(`${coinbaseSourceId}:${product}`, iso(current), healthy ? 'ok' : 'error',
                  trades.length ? iso(Math.max(...trades.map(t => t.eventMs))) : null, trades.length,
                  healthy ? null : status === 'OPEN' ? 'WAITING_FOR_HEARTBEAT' : status);
            });
            if (healthy) failures = 0;
          }
        }
        if (status === 'OPEN' && Date.now() >= restCooldownUntil) {
          const candidates = SENTINEL_PRODUCTS.filter(product => Date.now() - (lastBackfill.get(product) ?? 0) >= 30_000);
          if (candidates.length) {
            const product = candidates.sort((a, b) => (lastBackfill.get(a) ?? 0) - (lastBackfill.get(b) ?? 0))[0];
            lastBackfill.set(product, Date.now());
            try {
              const observation = db.prepare('SELECT highest_id FROM sentinel_trade_heads WHERE instrument=?').get(product);
              const gap = observation && db.prepare(`SELECT last_id FROM sentinel_trade_gaps WHERE instrument=?
                AND first_id >= ? ORDER BY first_id DESC LIMIT 1`).get(product, observation.highest_id - 15_000);
              const sample = await coinbaseBackfill(product, { signal, after: gap ? gap.last_id + 1 : undefined });
              if (!signal.aborted && ownsLease()) {
                const processed = Date.now();
                const inserted = persistSentinelTrades(db, product, sample, processed, ownsLease);
                orderFlow.ingestTrades(product, sample); // recovered trades: side known, no order id (single fills)
                db.prepare('INSERT INTO source_polls(source_id,recorded_at,status,data_at,inserted_count,error) VALUES (?,?,?,?,?,?)')
                  .run(`${coinbaseSourceId}:rest:${product}`, iso(processed), 'ok',
                    sample.length ? iso(Math.max(...sample.map(item => item.eventMs))) : null, inserted, null);
              }
            } catch (error) {
              if (signal.aborted) break;
              if (error.status === 429 || error.status === 503) {
                const now = Date.now();
                const value = error.retryAfter;
                const delaySec = value && /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
                restCooldownUntil = now + (delaySec > 0 && Number.isFinite(delaySec) ? delaySec : 60) * 1000;
              }
              if (ownsLease()) db.prepare('INSERT INTO source_polls(source_id,recorded_at,status,inserted_count,error) VALUES (?,?,?,?,?)')
                .run(`${coinbaseSourceId}:rest:${product}`, iso(Date.now()), 'error', 0,
                  error.status ? `HTTP_${error.status}` : 'REST_UNAVAILABLE');
            }
          }
        } else if (status !== 'OPEN' && status !== 'CONNECTING') {
          stream.close();
          stream = undefined;
          failures++;
          lastPoll.clear();
        }
      } catch (error) {
        if (error.errcode === 13) runtime.storagePressure = true;
        stream?.close();
        stream = undefined;
        if (signal.aborted) break;
        failures++;
        console.error('Coinbase observation could not be persisted');
      }
      try {
        await delay(failures ? Math.min(60_000, pauseMs * 2 ** Math.min(failures, 5)) : healthyDrainMs, undefined, { signal });
      } catch (error) {
        if (error.name !== 'AbortError') throw error;
      }
    }
  } finally {
    stream?.close();
    db.prepare('DELETE FROM worker_leases WHERE worker = ? AND owner = ?').run(coinbaseSourceId, owner);
  }
}
