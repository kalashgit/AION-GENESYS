import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createServer, preview, mergeConfig } from 'vite';
import config from '../vite.config.js';
import { createGenesysServer } from '../genesys-server.js';

function request(url, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { headers, method, timeout: 3000 }, res => {
      let body = ''; res.on('data', chunk => body += chunk); res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Timed out'))); req.end();
  });
}
async function mockBackend(t) {
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.setHeader('Content-Type', 'application/json'); res.end('{"local":true}'); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  return { url: `http://127.0.0.1:${server.address().port}`, hits: () => hits };
}
const forwarded = [{ Forwarded: 'for=127.0.0.1;host=localhost' }, { 'X-Forwarded-Host': 'localhost' },
  { 'X-Forwarded-For': '127.0.0.1' }, { 'X-Forwarded-Proto': 'http' }, { 'X-Real-IP': '127.0.0.1' }];
async function freePort() {
  const server = http.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

for (const mode of ['development', 'preview']) test(`${mode} defaults local and rejects forged headers before proxying`, async t => {
  assert.equal(config.envDir, false);
  assert.deepEqual(config.envPrefix, []);
  const backend = await mockBackend(t);
  const proxy = { '^/api/genesys/(health|review)$': { target: backend.url, changeOrigin: true, xfwd: false } };
  const port = await freePort();
  const options = mergeConfig(config, { configFile: false, optimizeDeps: { noDiscovery: true, include: [], entries: [] }, server: { port, proxy }, preview: { port, proxy } });
  const app = mode === 'development' ? await createServer(options) : await preview(options);
  assert.equal(app.config.env.VITE_ORACLE_TEST_SENTINEL, undefined);
  t.after(() => mode === 'development' ? app.close() : new Promise(resolve => { app.httpServer.closeAllConnections(); app.httpServer.close(resolve); }));
  if (mode === 'development') await app.listen();
  const address = app.httpServer.address(); assert.equal(address.address, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;
  assert.equal((await request(base + '/api/genesys/health')).status, 200);
  const initial = backend.hits();
  for (const headers of [{ Host: 'attacker.example' }, { Origin: 'https://attacker.example' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }, ...forwarded]) {
    assert.equal((await request(base + '/api/genesys/review', headers, 'POST')).status, 403, JSON.stringify(headers));
  }
  for (const path of ['/api/stream', '/api/health', '/api/orders/real', '/api/genesys/review/extra', '/api/genesys/review?bypass=1']) {
    assert.equal((await request(base + path)).status, 404, path);
  }
  assert.equal(backend.hits(), initial, 'Rejected requests must never reach a proxied backend');
});

test('a real non-loopback client is denied even after an explicit unsafe Vite bind override', async t => {
  const address = Object.values(os.networkInterfaces()).flat().find(x => !x.internal && x.family === 'IPv4')?.address;
  assert.ok(address, 'CI must supply a non-loopback interface for the LAN boundary test');
  const backend = await mockBackend(t);
  const app = await createServer(mergeConfig(config, { configFile: false, optimizeDeps: { noDiscovery: true, include: [], entries: [] }, server: { host: '0.0.0.0', port: await freePort(),
    proxy: { '^/api/genesys/(health|review)$': { target: backend.url, changeOrigin: true, xfwd: false } } } }));
  t.after(() => app.close()); await app.listen();
  const port = app.httpServer.address().port;
  const result = await request(`http://${address}:${port}/api/genesys/review`, { Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}` }, 'POST');
  assert.equal(result.status, 403); assert.equal(backend.hits(), 0);
});

test('worker rejects forwarded identities and real LAN peers before invocation', async t => {
  const address = Object.values(os.networkInterfaces()).flat().find(x => !x.internal && x.family === 'IPv4')?.address;
  assert.ok(address);
  let hits = 0;
  const app = createGenesysServer({ invoke: async () => { hits++; return {}; } });
  await new Promise(resolve => app.listen(0, '0.0.0.0', resolve));
  t.after(() => new Promise(resolve => { app.closeAllConnections(); app.close(resolve); }));
  const port = app.address().port;
  for (const headers of forwarded) assert.equal((await request(`http://127.0.0.1:${port}/api/genesys/health`, headers)).status, 403);
  assert.equal((await request(`http://${address}:${port}/api/genesys/health`, { Host: `127.0.0.1:${port}` })).status, 403);
  assert.equal(hits, 0);
});

test('legacy broker entrypoint exits disabled without opening a listener', () => {
  const result = spawnSync(process.execPath, ['server.js'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(result.status, 1); assert.match(result.stderr, /Broker relay disabled/);
  assert.equal(result.stdout, '');
});
