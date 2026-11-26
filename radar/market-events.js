// Live push for the Terminal (scorecard B1: usable source event-to-chart p95 <= 2 s). The evidence store stays the only
// authority: intake publishes a trade here only after it was persisted, and the Terminal still reads every candle from the
// store. This bus only says "a newer stored trade exists", so the screen can update now instead of at its next 15 s poll.
//
// Latency is measured in two parts on two clocks and never summed across them: receipt-to-send on the server clock (receipt
// as recorded by intake, send when the stream writes it) and arrival-to-paint on the browser clock (event arrival to the next
// animation frame). Network transit between them is not measured; on the TV it is loopback.
export const MARKET_EVENTS = Object.freeze({ version: 'genesis-market-events/1', maxListeners: 16, flushMs: 250, keepAliveMs: 15_000,
  samples: 2000, maxClientBatch: 200, maxLatencyMs: 600_000 });
const M = MARKET_EVENTS;
const listeners = new Set();

export function publishTrade(event) {
  const { venue, instrument, price, eventMs, receivedMs, count = 1 } = event ?? {};
  if (typeof instrument !== 'string' || !Number.isFinite(price) || !Number.isSafeInteger(eventMs) || !Number.isSafeInteger(receivedMs)) return false;
  const message = Object.freeze({ venue, instrument, price, eventMs, receivedMs, persistedMs: Date.now(), count });
  for (const listener of listeners) {
    try { listener(message); } catch { /* one broken stream never stops intake */ }
  }
  return true;
}

// Returns an unsubscribe function, or null when the listener bound is reached (the caller answers 503 and the Terminal keeps polling).
export function subscribeTrades(listener) {
  if (listeners.size >= M.maxListeners) return null;
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const listenerCount = () => listeners.size;

const percentile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
function summarize(values) {
  if (!values.length) return { samples: 0, p50: null, p95: null, p99: null, max: null };
  const sorted = [...values].sort((a, b) => a - b);
  return { samples: sorted.length, p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), p99: percentile(sorted, 0.99), max: sorted.at(-1) };
}

export function createLatencyRecorder() {
  const server = [], client = [];
  const push = (list, value) => { list.push(value); if (list.length > M.samples) list.shift(); };
  return {
    sent(receivedMs, sentMs) { if (Number.isFinite(receivedMs) && Number.isFinite(sentMs) && sentMs >= receivedMs) push(server, sentMs - receivedMs); },
    // Browser samples: numbers only, bounded batch, each within [0, 10 min]; anything else is refused whole.
    painted(samples) {
      if (!Array.isArray(samples) || !samples.length || samples.length > M.maxClientBatch ||
          !samples.every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= M.maxLatencyMs)) return false;
      for (const value of samples) push(client, Math.round(value * 10) / 10);
      return true;
    },
    summary() {
      return { model: M.version, receiptToSendMs: summarize(server), arrivalToPaintMs: summarize(client),
        note: 'Two clocks, two parts: receipt-to-send on the Genesis host, arrival-to-paint in the browser. Network transit between them is not measured (loopback on the TV).' };
    },
  };
}
export const displayLatency = createLatencyRecorder();
