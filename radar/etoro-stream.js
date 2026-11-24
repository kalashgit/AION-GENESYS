import { randomUUID } from 'node:crypto';

const endpoint = 'wss://ws.etoro.com/ws';
const timeoutMs = 10_000;
const maxSessionMs = 15 * 60_000;
const quoteTimeoutMs = 65_000;

export function normalizeBrokerQuote(bid, ask, date, now) {
  const time = Date.parse(date);
  if (!Number.isFinite(time) || time > now || typeof date !== 'string' ||
      !/(Z|[+-]\d\d:\d\d)$/i.test(date) || !Number.isFinite(bid) ||
      !Number.isFinite(ask) || bid <= 0 || ask < bid) return null;
  return { bid, ask, spread: ask - bid, sourceAt: new Date(time).toISOString() };
}

function quoteFromMessage(message, identities, receivedMs) {
  const instrumentId = identities.get(message?.topic);
  if (!instrumentId || message.type !== 'Trading.Instrument.Rate' ||
      typeof message.content !== 'string' || message.content.length > 4096) return null;
  let content;
  try { content = JSON.parse(message.content); } catch { return null; }
  if (!content || typeof content !== 'object') return null;
  const price = number => typeof number === 'number' ? number :
    typeof number === 'string' && /^\d{1,18}(\.\d{1,12})?$/.test(number) ? Number(number) : NaN;
  const quote = normalizeBrokerQuote(price(content.Bid), price(content.Ask), content.Date, receivedMs);
  if (!quote || receivedMs - Date.parse(quote.sourceAt) > 60_000) return null;
  const rateId = String(content.PriceRateID ?? '');
  return { instrumentId, ...quote, transport: 'WEBSOCKET',
    providerRateId: /^\d{1,24}$/.test(rateId) ? rateId : null };
}

export function consumeEtoroRates({ instrumentIds, userKey, apiKey, signal, onQuote, onState, clock, Socket = WebSocket }) {
  if (signal.aborted) return Promise.resolve();
  const topics = new Map(instrumentIds.map(id => [`instrument:${id}`, id]));
  const auth = randomUUID(), subscription = randomUUID();
  const socket = new Socket(endpoint);
  return new Promise(resolve => {
    let phase = 'AUTH';
    let finished = false;
    let expiry;
    let watchdog;
    const finish = status => {
      if (finished) return;
      finished = true;
      clearTimeout(expiry);
      clearTimeout(watchdog);
      signal.removeEventListener('abort', stopped);
      onState(status);
      try { socket.close(); } catch { /* closed */ }
      resolve();
    };
    const stopped = () => finish('STOPPED');
    const watch = (ms, status) => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => finish(status), ms);
    };
    const send = frame => {
      try { socket.send(JSON.stringify(frame)); } catch { finish('STREAM_UNAVAILABLE'); }
    };
    const reject = frame => finish(frame.errorCode === 'TooManyRequests' ? 'STREAM_RATE_LIMITED' : 'STREAM_ENTITLEMENT_UNVERIFIED');
    signal.addEventListener('abort', stopped, { once: true });
    onState('CONNECTING');
    watch(timeoutMs, 'STREAM_HANDSHAKE_TIMEOUT');
    socket.addEventListener('open', () => {
      if (!finished) send({ id: auth, operation: 'Authenticate', data: { userKey, apiKey } });
    });
    socket.addEventListener('message', event => {
      if (finished || typeof event.data !== 'string' || event.data.length > 65_536) return;
      let frame;
      try { frame = JSON.parse(event.data); } catch { return; }
      if (!frame || typeof frame !== 'object') return;
      if (phase === 'AUTH' && frame.id === auth && frame.operation === 'Authenticate') {
        if (frame.success !== true) return reject(frame);
        phase = 'SUBSCRIBING';
        watch(timeoutMs, 'STREAM_HANDSHAKE_TIMEOUT');
        send({ id: subscription, operation: 'Subscribe', data: { topics: [...topics.keys()], snapshot: false } });
      } else if (phase === 'SUBSCRIBING' && frame.id === subscription && frame.operation === 'Subscribe') {
        if (frame.success !== true) return reject(frame);
        phase = 'SUBSCRIBED';
        onState('SUBSCRIBED');
        watch(quoteTimeoutMs, 'STREAM_QUIET_OR_STALE');
        expiry = setTimeout(() => finish('SESSION_REFRESH'), maxSessionMs);
      }
      if (phase !== 'SUBSCRIBED' || !Array.isArray(frame.messages) || frame.messages.length > 100) return;
      const receivedMs = clock();
      for (const message of frame.messages) {
        const quote = quoteFromMessage(message, topics, receivedMs);
        if (!quote) continue;
        onQuote(quote, receivedMs);
        watch(quoteTimeoutMs, 'STREAM_QUIET_OR_STALE');
      }
    });
    socket.addEventListener('error', () => finish('STREAM_UNAVAILABLE'));
    socket.addEventListener('close', () => finish('DISCONNECTED'));
  });
}
