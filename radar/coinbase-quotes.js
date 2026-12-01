// Sweep 2: Coinbase best bid/ask (ticker channel) and, when switched on, level-2 depth (level2_batch), each on its OWN
// socket. A rejection, error or overload here never touches trade intake (coinbase-stream.js): the worst case is that the
// cockpit shows the spread or depth as unavailable with the reason. Nothing is persisted; the data feed the in-memory
// order-flow engine only, labelled live and not stored.
//
// Whether a channel needs an authenticated feed is detected at run time from Coinbase's own answer (an 'error' message),
// and reported as REJECTED with Coinbase's text, then retried after 10 minutes. Depth is off unless GENESIS_COINBASE_DEPTH=1,
// because a full order book is the heaviest feed and must pass the TV resource probe first.
import { setTimeout as delay } from 'node:timers/promises';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { coinbaseSourceId } from './sentinel-live.js';
import { providerRights } from './provider-rights.js';
import { orderFlow } from './order-flow.js';

const wsUrl = 'wss://ws-feed.exchange.coinbase.com';
export const COINBASE_QUOTES = Object.freeze({ version: 'genesis-coinbase-quotes/1', staleMs: 60_000, rejectedRetryMs: 10 * 60_000,
  maxTickerBytes: 4096, maxDepthBytes: 16 * 1024 * 1024, maxUpdateBytes: 256 * 1024 });
const Q = COINBASE_QUOTES;
const status = { ticker: { state: 'OFF', since: null, error: null, messages: 0 }, depth: { state: 'OFF', since: null, error: null, messages: 0 } };
export const coinbaseQuoteStatus = () => JSON.parse(JSON.stringify(status));
const clean = text => String(text ?? '').replace(/[^\x20-\x7e]/g, ' ').slice(0, 200);

// One socket for one channel. Resolves when the socket ends; the caller decides when to reconnect.
export function openChannel(channel, products, { Socket = WebSocket, clock = Date.now, flow = orderFlow, onState = () => {} } = {}) {
  const socket = new Socket(wsUrl);
  let last = clock(), closed = false, rejected = null;
  const close = () => { if (!closed) { closed = true; try { socket.close(); } catch { /* already closed */ } } };
  const done = new Promise(resolve => {
    socket.addEventListener('open', () => {
      onState('SUBSCRIBING');
      try { socket.send(JSON.stringify({ type: 'subscribe', product_ids: products, channels: [channel] })); } catch { close(); resolve({ rejected }); }
    });
    socket.addEventListener('close', () => { closed = true; resolve({ rejected }); });
    socket.addEventListener('error', () => { close(); resolve({ rejected }); });
    socket.addEventListener('message', event => {
      if (closed || typeof event.data !== 'string') return;
      const limit = channel === 'ticker' ? Q.maxTickerBytes : Q.maxDepthBytes;
      if (event.data.length > limit) return;
      let body;
      try { body = JSON.parse(event.data); } catch { return; }
      const now = clock();
      last = now;
      if (body?.type === 'error') { rejected = clean(`${body.message ?? 'error'}${body.reason ? `: ${body.reason}` : ''}`); onState('REJECTED', rejected); close(); return; }
      if (body?.type === 'subscriptions') { onState('LIVE'); return; }
      const product = body?.product_id;
      if (!products.includes(product)) return;
      status[channel === 'ticker' ? 'ticker' : 'depth'].messages += 1;
      if (body.type === 'ticker') {
        flow.ingestQuote(product, { bid: body.best_bid, ask: body.best_ask, bidSize: body.best_bid_size, askSize: body.best_ask_size, sourceTime: body.time, receivedMs: now,
          basis: 'COINBASE_BEST_BID_ASK_LIVE_NOT_STORED' });
      } else if (body.type === 'snapshot' && Array.isArray(body.bids) && Array.isArray(body.asks)) {
        flow.bookSnapshot(product, { bids: body.bids, asks: body.asks, receivedMs: now });
      } else if (body.type === 'l2update' && Array.isArray(body.changes) && event.data.length <= Q.maxUpdateBytes) {
        flow.bookUpdate(product, { changes: body.changes, receivedMs: now });
      }
    });
  });
  return { close, done, idleMs: () => clock() - last };
}

async function keep(kind, channel, signal, options) {
  const products = SENTINEL_PRODUCTS.filter(product => providerRights(coinbaseSourceId, 'observe', product).allowed);
  const s = status[kind];
  if (!products.length) { Object.assign(s, { state: 'RIGHTS_NOT_ALLOWED', since: new Date().toISOString() }); return; }
  let failures = 0;
  while (!signal.aborted) {
    const set = (state, error = null) => Object.assign(s, { state, since: new Date().toISOString(), ...(error ? { error } : {}) });
    set('CONNECTING');
    const conn = openChannel(channel, products, { ...options, onState: set });
    const watchdog = setInterval(() => { if (conn.idleMs() > Q.staleMs) { set('STALE'); conn.close(); } }, 5000);
    const abort = () => conn.close();
    signal.addEventListener('abort', abort, { once: true });
    const { rejected } = await conn.done;
    clearInterval(watchdog);
    signal.removeEventListener('abort', abort);
    if (kind === 'depth') for (const product of products) (options.flow ?? orderFlow).dropBook(product); // a stale book is never shown as live
    if (signal.aborted) break;
    if (rejected) { set('REJECTED', rejected); failures = 0; }
    else { failures += 1; set('RECONNECTING'); }
    try { await delay(rejected ? Q.rejectedRetryMs : Math.min(60_000, 3000 * 2 ** Math.min(failures, 5)), undefined, { signal }); } catch { break; }
  }
  Object.assign(s, { state: 'OFF', since: new Date().toISOString() });
}

export function runCoinbaseQuotes(signal, { depth = false, ...options } = {}) {
  const jobs = [keep('ticker', 'ticker', signal, options)];
  if (depth) jobs.push(keep('depth', 'level2_batch', signal, options));
  else Object.assign(status.depth, { state: 'OFF', error: 'Depth is off: run genesis.sh depth on after the resource probe.' });
  return Promise.all(jobs);
}
