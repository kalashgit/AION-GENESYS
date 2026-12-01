// Alpaca market data, read-only (issue #105). Fixed hosts only: data.alpaca.markets (REST) and
// stream.data.alpaca.markets (WebSocket, IEX feed). No trading API, no order endpoint, no arbitrary URL.
// Credentials come from an owner-only (0600) JSON file { apiKey, secretKey } outside the checkout and are never
// logged, returned by a route or sent anywhere but these two hosts.
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ALPACA = Object.freeze({
  version: 'alpaca-iex-client/1', stream: 'wss://stream.data.alpaca.markets/v2/iex', rest: 'https://data.alpaca.markets',
  maxSymbols: 30, // Basic plan WebSocket symbol limit
  defaultCredentialFile: join(homedir(), '.config', 'genesis', 'alpaca.json'),
  restPerMinute: 150, // below the Basic plan's 200 requests/minute
  heartbeatMs: 60_000, heartbeatTimeoutMs: 15_000,
  errors: { 402: 'AUTH_FAILED', 405: 'SYMBOL_LIMIT_EXCEEDED', 406: 'CONNECTION_LIMIT_EXCEEDED', 409: 'INSUFFICIENT_SUBSCRIPTION' },
});
const FATAL = new Set([402, 405, 409]);
const TOKEN = /^[!-~]{8,256}$/;
export const SYMBOL = /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z])?$/;

export async function readAlpacaCredentials(path = ALPACA.defaultCredentialFile) {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size > 4096 || info.uid !== process.getuid()) return { ok: false, code: 'CREDENTIAL_FILE_ACCESS' };
    const { apiKey, secretKey } = JSON.parse(await file.readFile('utf8'));
    if (!TOKEN.test(apiKey ?? '') || !TOKEN.test(secretKey ?? '')) return { ok: false, code: 'CREDENTIAL_FILE_FORMAT' };
    return { ok: true, apiKey, secretKey };
  } catch (error) {
    return { ok: false, code: error.code === 'ENOENT' ? 'CREDENTIAL_FILE_MISSING' : 'CREDENTIAL_FILE_UNREADABLE' };
  } finally { await file?.close(); }
}

const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value);
const TIMEFRAMES = new Set(['1Min', '5Min', '15Min', '1Hour', '1Day']);

export function createAlpacaRest({ credentials, fetchImpl = fetch, clock = Date.now, maxBytes = 5_000_000 }) {
  const stamps = [];
  let blockedUntil = 0;
  async function get(path, params) {
    const now = clock();
    while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
    if (now < blockedUntil) return { error: 'RATE_LIMITED', retryAt: blockedUntil };
    if (stamps.length >= ALPACA.restPerMinute) return { error: 'CLIENT_RATE_BUDGET', retryAt: stamps[0] + 60_000 };
    stamps.push(now);
    const url = new URL(path, ALPACA.rest);
    for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    let response;
    try {
      response = await fetchImpl(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { 'APCA-API-KEY-ID': credentials.apiKey, 'APCA-API-SECRET-KEY': credentials.secretKey, Accept: 'application/json' } });
    } catch { return { error: 'PROVIDER_UNAVAILABLE' }; }
    if (response.status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      blockedUntil = Number.isFinite(reset) && reset > 0 ? reset * 1000 : clock() + 60_000;
      await response.body?.cancel();
      return { error: 'RATE_LIMITED', retryAt: blockedUntil };
    }
    if (!response.ok) { await response.body?.cancel(); return { error: `HTTP_${response.status}` }; }
    const text = await response.text();
    if (text.length > maxBytes) return { error: 'RESPONSE_LIMIT' };
    try { return { json: JSON.parse(text) }; } catch { return { error: 'RESPONSE_INVALID' }; }
  }
  const symbolsParam = symbols => {
    if (!Array.isArray(symbols) || !symbols.length || symbols.length > ALPACA.maxSymbols || !symbols.every(s => SYMBOL.test(s))) throw new TypeError('Invalid symbols');
    return symbols.join(',');
  };
  return {
    // Historical IEX trades, one bounded page.
    trades({ symbols, start, end, pageToken = null, limit = 10_000 }) {
      if (!iso(start) || !iso(end) || !(Date.parse(end) > Date.parse(start)) || !Number.isSafeInteger(limit) || limit < 1 || limit > 10_000) throw new TypeError('Invalid trade window');
      return get('/v2/stocks/trades', { symbols: symbolsParam(symbols), start, end, limit, feed: 'iex', sort: 'asc', page_token: pageToken });
    },
    // Provider-aggregated historical IEX bars (labelled as provider aggregation, never mixed with trade-derived bars).
    bars({ symbols, timeframe, start, end, pageToken = null, limit = 10_000 }) {
      if (!TIMEFRAMES.has(timeframe) || !iso(start) || !iso(end) || !(Date.parse(end) > Date.parse(start))) throw new TypeError('Invalid bar window');
      return get('/v2/stocks/bars', { symbols: symbolsParam(symbols), timeframe, start, end, limit, feed: 'iex', adjustment: 'raw', sort: 'asc', page_token: pageToken });
    },
  };
}

// One bounded WebSocket session. Emits trade/correction/cancel messages and state changes. Reconnection is the
// caller's job, so a fatal code (bad key, symbol or subscription limit) is never retried in a loop.
export function openAlpacaStream({ credentials, symbols, Socket = globalThis.WebSocket, onMessage, onQuote = null, quotes = false, onState, clock = Date.now, timers = globalThis }) {
  if (!Array.isArray(symbols) || !symbols.length || symbols.length > ALPACA.maxSymbols || !symbols.every(s => SYMBOL.test(s))) throw new TypeError('Invalid symbols');
  const socket = new Socket(ALPACA.stream);
  let phase = 'CONNECTING', heartbeat = null, awaiting = null, closed = false;
  // Quotes (IEX best bid/ask) only when switched on: they are the heaviest part of this feed.
  const subscribe = () => socket.send(JSON.stringify({ action: 'subscribe', trades: symbols, ...(quotes ? { quotes: symbols } : {}) }));
  const state = (next, detail = {}) => { phase = next; onState?.({ phase: next, at: clock(), ...detail }); };
  const stop = (next, detail) => {
    if (closed) return;
    closed = true;
    timers.clearInterval(heartbeat); timers.clearTimeout(awaiting);
    state(next, detail);
    try { socket.close(); } catch { /* already closed */ }
  };
  const handle = item => {
    if (item?.T === 'success' && item.msg === 'connected') { state('AUTHENTICATING'); socket.send(JSON.stringify({ action: 'auth', key: credentials.apiKey, secret: credentials.secretKey })); return; }
    if (item?.T === 'success' && item.msg === 'authenticated') { state('SUBSCRIBING'); subscribe(); return; }
    if (item?.T === 'subscription') {
      timers.clearTimeout(awaiting); awaiting = null;
      const acked = Array.isArray(item.trades) ? item.trades.filter(s => typeof s === 'string').slice(0, 64) : [];
      if (phase !== 'SUBSCRIBED') state('SUBSCRIBED', { acknowledged: acked, missing: symbols.filter(s => !acked.includes(s)) });
      else onState?.({ phase: 'HEARTBEAT', at: clock(), acknowledged: acked.length });
      if (!heartbeat) {
        // Alpaca sends nothing while a market is quiet, so liveness is checked by re-sending the same subscription.
        heartbeat = timers.setInterval(() => {
          if (closed) return;
          subscribe();
          awaiting = timers.setTimeout(() => stop('STALLED', { code: 'NO_SUBSCRIPTION_REPLY' }), ALPACA.heartbeatTimeoutMs);
        }, ALPACA.heartbeatMs);
      }
      return;
    }
    if (item?.T === 'error') {
      const code = Number(item.code);
      stop(FATAL.has(code) ? 'FAILED' : 'DISCONNECTED', { code: ALPACA.errors[code] ?? `ERROR_${Number.isFinite(code) ? code : 'UNKNOWN'}`, fatal: FATAL.has(code), connectionLimit: code === 406 });
      return;
    }
    if (item && ['t', 'c', 'x'].includes(item.T)) onMessage?.(item, clock());
    else if (item?.T === 'q' && quotes) onQuote?.(item, clock());
  };
  socket.addEventListener('open', () => state('CONNECTED'));
  socket.addEventListener('message', event => {
    if (closed) return;
    let batch;
    try { batch = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8')); } catch { return; }
    for (const item of Array.isArray(batch) ? batch : [batch]) handle(item);
  });
  socket.addEventListener('close', () => stop('DISCONNECTED', { code: 'SOCKET_CLOSED' }));
  socket.addEventListener('error', () => stop('DISCONNECTED', { code: 'SOCKET_ERROR' }));
  return { close: () => stop('CLOSED', { code: 'CLOSED_BY_TERMINAL' }), phase: () => phase };
}
