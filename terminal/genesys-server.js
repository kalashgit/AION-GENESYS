// Local-only research adapter; does not load .env or start the broker relay.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const worker = fileURLToPath(new URL('../oracle/genesys_review.py', import.meta.url));
const origins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']);
export function invokeGenesys(request) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [worker], {
      env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PYTHONIOENCODING: 'utf-8' },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let output = '', settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (err) reject(err); else resolve(value);
    };
    const timer = setTimeout(() => { child.kill(); finish(new Error('Genesys unavailable')); }, 5000);
    child.on('error', () => finish(new Error('Genesys unavailable')));
    child.stdin.on('error', () => finish(new Error('Genesys unavailable')));
    child.stdout.on('data', chunk => {
      output += chunk;
      if (output.length > 65536) { child.kill(); finish(new Error('Genesys response too large')); }
    });
    child.on('close', code => {
      try {
        const result = JSON.parse(output);
        if (code !== 0) finish(Object.assign(new Error('Invalid research snapshot'), { status: code === 2 ? 400 : 503 }));
        else finish(null, result);
      } catch { finish(new Error('Genesys unavailable')); }
    });
    child.stdin.end(JSON.stringify(request));
  });
}

export function createGenesysServer({ invoke = invokeGenesys } = {}) {
  let active = 0;
  const server = http.createServer(async (req, res) => {
    const send = (status, body) => {
      if (res.writableEnded) return;
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(body));
    };
    const port = server.address().port;
    if (![ `127.0.0.1:${port}`, `localhost:${port}` ].includes(req.headers.host) ||
        (req.headers.origin && !origins.has(req.headers.origin))) return send(403, { error: 'Local research access only' });
    const path = req.url;
    if (!['/api/genesys/health', '/api/genesys/review'].includes(path)) return send(404, { error: 'Not found' });
    const isReview = path.endsWith('/review');
    if (req.method !== (isReview ? 'POST' : 'GET')) return send(405, { error: 'Method not allowed' });
    if (active >= 2) return send(429, { error: 'Research worker busy' });
    if (isReview && req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: 'JSON required' });
    active++;
    try {
      let request = { operation: 'health' };
      if (isReview) {
        const chunks = []; let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 65536) { send(413, { error: 'Snapshot too large' }); req.resume(); return; }
          chunks.push(chunk);
        }
        try { request = { operation: 'review', snapshot: JSON.parse(Buffer.concat(chunks).toString('utf8')) }; }
        catch { return send(400, { error: 'Invalid JSON' }); }
      }
      send(200, await invoke(request));
    } catch (err) { send(err.status || 503, { error: err.status === 400 ? 'Invalid research snapshot' : 'Genesys unavailable' }); }
    finally { active--; }
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createGenesysServer().listen(8788, '127.0.0.1', () => console.log('Genesys research adapter: http://127.0.0.1:8788 (no inference or broker access)'));
}
