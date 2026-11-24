import { MARKET_SOURCE } from './config.js';
import { appendRecord, hash, nowISO, rights, transaction } from './store.js';

const iso = seconds => new Date(seconds * 1000).toISOString();

export function parseCandles(payload, nowMs, seconds = 60) {
  if (!Array.isArray(payload) || !Number.isFinite(nowMs) || !Number.isSafeInteger(seconds) || seconds < 1) throw new Error('Invalid candle response or clock');
  const candles = new Map();
  for (const bar of payload) {
    if (!Array.isArray(bar) || bar.length !== 6 || !bar.every(Number.isFinite)) throw new Error('Invalid OHLCV bar');
    const [start_ts, low, high, open, close, volume] = bar;
    if (!Number.isInteger(start_ts) || start_ts < 0 || start_ts % seconds !== 0 || low <= 0 || high < low ||
        open < low || open > high || close < low || close > high || volume < 0) throw new Error('Invalid OHLCV values');
    // Coinbase timestamps are candle OPEN times. Never inspect an unfinished candle.
    if ((start_ts + seconds) * 1000 > nowMs) continue;
    const candle = { start_ts, low, high, open, close, volume };
    if (candles.has(start_ts) && JSON.stringify(candles.get(start_ts)) !== JSON.stringify(candle)) {
      throw new Error('Conflicting duplicate candle');
    }
    candles.set(start_ts, candle);
  }
  return [...candles.values()].sort((a, b) => a.start_ts - b.start_ts);
}

export function ingestCandles(db, payload, { nowMs = Date.now(), threshold = 2, resolve = 1, recordedAt = nowISO(), sourceId = MARKET_SOURCE, rightsTag = rights } = {}) {
  if (!(Number.isFinite(threshold) && Number.isFinite(resolve) && threshold > resolve && resolve >= 0)) throw new Error('Invalid detector thresholds');
  const bars = parseCandles(payload, nowMs);
  return transaction(db, () => {
    const latest = db.prepare('SELECT max(start_ts) AS ts FROM candles WHERE source_id = ? AND instrument = ?').get(sourceId, 'BTC-USD').ts;
    let active = db.prepare("SELECT * FROM current_episodes WHERE source_id = ? AND status = 'active' ORDER BY observed_at DESC LIMIT 1").get(sourceId);
    let inserted = 0;
    let alerts = 0;
    for (const bar of bars) {
      // First closed observation wins. Late/corrected bars never rewrite evidence or replay decisions.
      if (latest !== null && bar.start_ts <= latest) continue;
      db.prepare('INSERT INTO candles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(sourceId, 'BTC-USD', bar.start_ts, recordedAt, bar.open, bar.high, bar.low, bar.close, bar.volume, JSON.stringify(rightsTag));
      inserted++;
      const observedAt = iso(bar.start_ts + 60);
      if (active) {
        const change = (bar.close - active.start_price) / active.start_price * 100;
        const direction = Math.sign(active.price_change_pct);
        if (direction * change <= active.resolve_pct) {
          alerts += appendRecord(db, 'episodes', { ...active, row_id: `${active.id}:${active.revision + 1}`,
            revision: active.revision + 1, recorded_at: recordedAt, observed_at: observedAt, end_at: observedAt,
            status: 'resolved', price_change_pct: change, end_price: bar.close, outbox: 1 });
          active = undefined;
        }
        // At most one lifecycle transition per candle; do not overlap a reversal with its resolution.
        continue;
      }
      if (!active) {
        const change = (bar.close - bar.open) / bar.open * 100;
        if (Math.abs(change) > threshold) {
          const sourceItemId = `BTC-USD:${bar.start_ts}`;
          const id = hash(`${sourceId}:${sourceItemId}`);
          active = { row_id: `${id}:1`, id, revision: 1, recorded_at: recordedAt,
            observed_at: observedAt, start_at: iso(bar.start_ts), end_at: null, status: 'active',
            source_id: sourceId, source_item_id: sourceItemId, rights_tag: JSON.stringify(rightsTag),
            instrument: 'BTC-USD', price_change_pct: change, start_price: bar.open, end_price: bar.close,
            threshold_pct: threshold, resolve_pct: resolve, outbox: 1 };
          alerts += appendRecord(db, 'episodes', active);
        }
      }
    }
    const last = db.prepare('SELECT max(start_ts) AS ts FROM candles WHERE source_id = ?').get(sourceId).ts;
    return { inserted, alerts, dataAt: last === null ? null : iso(last + 60) };
  });
}
