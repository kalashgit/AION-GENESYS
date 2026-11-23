import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { openDatabase } from './migrate.js';
import { acknowledge, snapshot } from './api.js';
import { runPoller } from './poller.js';

const root = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const isLocal = hostname => ['127.0.0.1', 'localhost', '[::1]'].includes(hostname);

export function createApp(db, config) {
  return createServer(async (request, response) => {
    const json = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(body));
    };
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      if (!isLocal(url.hostname)) return json(403, { error: 'Local access only' });
      if (request.headers.origin) {
        const origin = new URL(request.headers.origin);
        if (!isLocal(origin.hostname) || !['http:', 'https:'].includes(origin.protocol)) return json(403, { error: 'Foreign origin' });
      }
      if (url.pathname === '/api/radar' && request.method === 'GET') return json(200, snapshot(db, config));
      if (url.pathname === '/api/alerts/receipt' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'alert-receipt' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON alert receipt header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 4096) return json(413, { error: 'Receipt too large' });
        }
        let input;
        try { input = JSON.parse(body); } catch { return json(400, { error: 'Invalid JSON' }); }
        try {
          return acknowledge(db, input) ? json(200, { outbox: false }) : json(404, { error: 'Alert not found' });
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname.startsWith('/api/')) return json(404, { error: 'Unknown read-only radar route' });
      if (!['GET', 'HEAD'].includes(request.method)) return json(405, { error: 'Method not allowed' });
      const path = resolve(root, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
      if (!path.startsWith(root + sep) || !mime[extname(path)]) return json(404, { error: 'Not found' });
      try {
        const content = await readFile(path);
        response.writeHead(200, { 'Content-Type': mime[extname(path)] });
        response.end(request.method === 'HEAD' ? undefined : content);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(404, { error: 'Run npm run build to serve the UI' });
        throw error;
      }
    } catch (error) {
      console.error(JSON.stringify({ error: error.message }));
      if (!response.headersSent) json(500, { error: 'Radar request failed' });
      else response.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = loadConfig();
  const db = openDatabase();
  const server = createApp(db, config);
  const controller = new AbortController();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(config.port, '127.0.0.1', resolve); });
  console.log(JSON.stringify({ url: `http://127.0.0.1:${config.port}`, trading_enabled: false }));
  const polling = process.env.RADAR_POLL === '0' ? Promise.resolve() : runPoller(db, { config, signal: controller.signal });
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    controller.abort();
    await new Promise(resolve => server.close(resolve));
    try { await polling; } catch { /* Fatal polling failure is reported below. */ }
    db.close();
  };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stop().catch(error => { console.error(error); process.exitCode = 1; }); });
  polling.catch(error => { console.error(error); process.exitCode = 1; return stop(); });
}
