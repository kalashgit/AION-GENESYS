// Personal read-only eToro quotes relay. For local use; do not expose publicly
// without authentication, per-user authorization, and production security review.
import http from 'node:http';
import WebSocket from 'ws';

const PORT = 8787;
const keysPresent = Boolean(process.env.ETORO_API_KEY && process.env.ETORO_USER_KEY);
const symbols = new Set(['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'ADA']);
let active = 0;
const respond = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/health') return respond(res, 200, { ready: keysPresent, source: 'eToro' });
  if (url.pathname !== '/api/stream') return respond(res, 404, { error: 'Not found' });
  const symbol = url.searchParams.get('symbol');
  if (!symbols.has(symbol)) return respond(res, 400, { error: 'Unsupported symbol' });
  if (!keysPresent) return respond(res, 503, { error: 'eToro API credentials not configured' });
  if (active >= 5) return respond(res, 429, { error: 'Too many feeds' });
  active++;
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  let ws;
  let timer;
  let closed = false;
  let attempts = 0;
  const send = obj => { if (!closed) res.write(`data: ${JSON.stringify(obj)}\n\n`); };
  const reconnect = () => {
    if (closed) return;
    clearTimeout(timer);
    const delay = Math.min(30000, 1000 * 2 ** Math.min(attempts++, 5));
    send({ type: 'status', message: 'Reconnecting to eToro…' });
    timer = setTimeout(openFeed, delay);
  };
  function openFeed() {
    if (closed) return;
    ws = new WebSocket('wss://ws.etoro.com/ws', { headers: { 'x-api-key': process.env.ETORO_API_KEY, 'x-user-key': process.env.ETORO_USER_KEY } });
    ws.on('open', () => {
      attempts = 0;
      ws.send(JSON.stringify({ action: 'subscribe', channels: ['quotes'], instruments: [symbol] }));
      send({ type: 'status', message: 'eToro feed connected' });
    });
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.type !== 'quote' || m.instrument !== symbol) return;
      // A quote midpoint is NOT a trade fill, last traded price, or executable bid/ask.
      const bid = Number(m.bid), ask = Number(m.ask);
      if (!(bid > 0 && ask > 0)) return;
      const parsedTime = m.timestamp ? Date.parse(m.timestamp) : NaN;
      send({ type: 'tick', price: (bid + ask) / 2, bid, ask, timestamp: Number.isFinite(parsedTime) ? parsedTime : Date.now() });
    });
    ws.on('error', () => send({ type: 'status', message: 'eToro feed error' }));
    ws.on('close', reconnect);
  }
  const heartbeat = setInterval(() => { if (!closed) res.write(': keepalive\n\n'); }, 15000);
  res.on('close', () => {
    closed = true;
    active--;
    clearInterval(heartbeat);
    clearTimeout(timer);
    ws?.removeAllListeners();
    if (ws?.readyState === WebSocket.CONNECTING) ws.terminate();
    else ws?.close();
  });
  openFeed();
}).listen(PORT, '127.0.0.1', () => console.log(`AION eToro read-only relay on http://127.0.0.1:${PORT} (${keysPresent ? 'configured' : 'missing API keys'})`));
