import { appendEvidence } from './evidence.js';
import { hash, transaction } from './store.js';
import { readFeed } from './poller.js';
import { parseCandles } from './market.js';
import { providerRights } from './provider-rights.js';
import { coinbaseSourceId } from './sentinel-live.js';
import { marketStorageAvailable } from './coinbase-stream.js';

export const historicalFrames = Object.freeze([60, 300, 900, 3600, 21_600, 86_400]);
const rightsProfile = 'coinbase-founder-private-deterministic/1';
const producerVersion = 'CoinbaseHistoricalCandles/1';
const kind = 'HISTORICAL_CANDLE_WINDOW';
const iso = ms => new Date(ms).toISOString();
const allowedHistory = (instrument, seconds) => historicalFrames.includes(seconds) &&
  ['observe', 'retain', 'derive', 'private_display'].every(purpose => providerRights(coinbaseSourceId, purpose, instrument).allowed);

export function readCoinbaseHistoryWindow(db, instrument, seconds, contentHash) {
  if (!allowedHistory(instrument, seconds) || !/^[a-f0-9]{64}$/.test(contentHash)) throw new TypeError('Invalid historical candle selection');
  const window = db.prepare(`SELECT body FROM evidence WHERE source_id=? AND instrument=? AND kind=?
    AND json_extract(body,'$.interval_seconds')=? AND json_extract(body,'$.contentHash')=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(coinbaseSourceId, instrument, kind, seconds, contentHash);
  if (!window) return null;
  const result = JSON.parse(window.body);
  if (result.basis !== 'EXCHANGE_REST_OHLC' || hash(JSON.stringify(result.candles)) !== contentHash) {
    throw new Error('Historical candle identity unavailable');
  }
  return result;
}

export function createCoinbaseHistory({ db, database, maxMiB, clock = Date.now, fetchImpl = fetch }) {
  const cache = new Map();
  let inFlight = 0;
  let nextAllowed = -Infinity;
  let requestTimes = [];
  const lookup = db.prepare(`SELECT id,body,first_known_at FROM evidence
    WHERE source_id=? AND instrument=? AND kind=? AND json_extract(body,'$.interval_seconds')=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 1`);
  return async (instrument, seconds) => {
    if (!allowedHistory(instrument, seconds)) throw new TypeError('Invalid historical market selection');
    const now = clock();
    const key = `${instrument}/${seconds}`;
    const cached = cache.get(key);
    if (cached && now - cached.cachedAt < 60_000) return cached.result;
    requestTimes = requestTimes.filter(at => now - at < 10_000);
    if (now < nextAllowed || inFlight >= 1 || requestTimes.length >= 6) throw new Error('Market history is busy');
    if (!marketStorageAvailable(db, database, maxMiB)) throw new Error('Market evidence storage pressure');
    const intervalMs = seconds * 1000;
    const end = Math.floor(now / intervalMs) * intervalMs;
    const start = end - 250 * intervalMs;
    const url = new URL(`https://api.exchange.coinbase.com/products/${instrument}/candles`);
    url.search = new URLSearchParams({ start: iso(start), end: iso(end), granularity: String(seconds) });
    inFlight++;
    requestTimes.push(now);
    try {
      const raw = JSON.parse(await readFeed(url.href, fetchImpl));
      if (!Array.isArray(raw) || raw.length > 300) throw new Error('Unexpected historical response');
      const candles = parseCandles(raw, end, seconds).filter(bar => bar.start_ts * 1000 >= start);
      const receivedAt = iso(clock());
      const result = transaction(db, () => {
        const contentHash = hash(JSON.stringify(candles));
        const previous = lookup.get(coinbaseSourceId, instrument, kind, seconds);
        const old = previous && JSON.parse(previous.body);
        if (old?.contentHash === contentHash && old?.through === iso(end)) {
          return { ...old, receivedAt: previous.first_known_at };
        }
        const revision = (old?.revision ?? 0) + 1;
        const body = {
          instrument, interval_seconds: seconds, basis: 'EXCHANGE_REST_OHLC', candles, through: iso(end),
          revision, contentHash,
        };
        appendEvidence(db, { kind, source: coinbaseSourceId, key: [instrument, seconds, revision], instrument,
          eventAt: candles.length ? iso((candles.at(-1).start_ts + seconds) * 1000) : null,
          receivedAt, processedAt: receivedAt, producerVersion, rightsProfile, lineage: previous ? [previous.id] : [], body });
        return { ...body, receivedAt };
      });
      cache.set(key, { cachedAt: now, result });
      return result;
    } catch (error) {
      if (error.status === 429 || error.status === 503) {
        const value = error.retryAfter;
        const now = clock();
        const delaySec = value && /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
        nextAllowed = now + (delaySec > 0 && Number.isFinite(delaySec) ? delaySec : 60) * 1000;
      }
      throw error;
    } finally {
      inFlight--;
    }
  };
}
