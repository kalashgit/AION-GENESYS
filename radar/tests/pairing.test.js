import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { PAIRING, createPairing, guardRemote } from '../pairing.js';
import { createApp } from '../server.js';
import { openDatabase } from '../migrate.js';

const cookie = claimed => `${PAIRING.cookie}=${claimed.token}`;

test('codes are single use and expire; sessions expire and can be revoked; no commands survive revocation', () => {
  let now = 0;
  const pairing = createPairing({ clock: () => now });
  const { code } = pairing.start();
  const phone = pairing.claim(code);
  assert.ok(phone && /HttpOnly; SameSite=Strict/.test(phone.cookie));
  assert.equal(pairing.claim(code), null, 'a pairing code works once');
  const late = pairing.start();
  now += PAIRING.codeTtlMs;
  assert.equal(pairing.claim(late.code), null, 'an expired code is refused');
  assert.equal(pairing.command(cookie(phone), { type: 'SELECT_ASSET', value: 'ETH-USD' }).status, 202);
  assert.equal(pairing.command(cookie(phone), { type: 'PLACE_ORDER', value: 'BTC' }).status, 400, 'only view commands exist');
  assert.equal(pairing.command(cookie(phone), { type: 'SELECT_ROUTE', value: 'javascript:' }).status, 400);
  assert.ok(pairing.revoke(phone.deviceId));
  assert.deepEqual(pairing.drain(), [], 'queued commands from a revoked device are dropped');
  assert.equal(pairing.command(cookie(phone), { type: 'SELECT_ASSET', value: 'BTC-USD' }).status, 401);
  const second = pairing.claim(pairing.start().code);
  now += PAIRING.sessionTtlMs;
  assert.equal(pairing.session(cookie(second)), null, 'sessions expire');
  assert.equal(pairing.devices().find(d => d.deviceId === second.deviceId).state, 'EXPIRED');
  assert.equal(pairing.session(`${PAIRING.cookie}=${'A'.repeat(43)}`), null, 'a forged token is refused');
});

test('the six-digit code pairs once; five wrong codes cancel every outstanding code', () => {
  let n = 0;
  const pins = ['000123', '999999'];
  const pairing = createPairing({ pinRandom: () => Number(pins[n++]) });
  const first = pairing.start();
  assert.equal(first.pin, '000123', 'codes keep leading zeros');
  const phone = pairing.claim(undefined, '000123');
  assert.ok(phone);
  assert.equal(pairing.claim(undefined, '000123'), null, 'single use');
  pairing.start();
  for (let i = 0; i < 4; i += 1) assert.equal(pairing.claim(undefined, String(100000 + i)), null);
  assert.equal(pairing.claim(undefined, '555555'), null, 'fifth wrong code');
  assert.equal(pairing.claim(undefined, '999999'), null, 'the right code no longer works after the lockout');
  assert.equal(pairing.claim(undefined, '12345'), null, 'malformed codes are refused');
});

test('sessions are isolated and capped', () => {
  const pairing = createPairing();
  const phones = Array.from({ length: PAIRING.maxDevices }, () => pairing.claim(pairing.start().code));
  assert.equal(new Set(phones.map(p => p.deviceId)).size, PAIRING.maxDevices);
  assert.equal(pairing.claim(pairing.start().code), null, 'device cap');
  pairing.revoke(phones[0].deviceId);
  assert.ok(pairing.session(cookie(phones[1])), 'revoking one phone leaves the others');
});

test('the remote guard allows only static assets, claim, phone read routes and view commands', () => {
  const pairing = createPairing();
  const phone = pairing.claim(pairing.start().code);
  const req = (method, path, auth = true, address = '192.168.1.20') => [{ method, socket: { remoteAddress: address }, headers: auth ? { cookie: cookie(phone) } : {} }, new URL(`http://x${path}`)];
  assert.equal(guardRemote(pairing, ...req('GET', '/api/radar', false)).status, 401);
  assert.equal(guardRemote(pairing, ...req('POST', '/api/pairing/claim', false)).allowed, true);
  assert.equal(guardRemote(pairing, ...req('GET', '/assets/app.js', false)).allowed, true);
  assert.equal(guardRemote(pairing, ...req('GET', '/api/radar')).allowed, true);
  for (const [method, path] of [['POST', '/api/chart/drawings'], ['POST', '/api/intelligence/review'], ['POST', '/api/notifications/claim'],
    ['GET', '/api/pairing/devices'], ['POST', '/api/pairing/start'], ['GET', '/api/trace'], ['GET', '/api/sources/technology']]) {
    assert.equal(guardRemote(pairing, ...req(method, path)).allowed, false, `${method} ${path}`);
  }
  assert.equal(guardRemote(pairing, ...req('POST', '/api/pairing/start', false, '127.0.0.1')).local, true);
});

function call(server, { method = 'GET', path, headers = {}, body, address }) {
  return new Promise(resolve => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { method, url: path, headers: { host: address === '127.0.0.1' ? '127.0.0.1:8814' : '192.168.1.5:8814', ...headers },
      socket: { remoteAddress: address, localPort: 8814 } });
    const out = { headers: {}, status: 0, body: '' };
    const res = { setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, writeHead: (s, h = {}) => { out.status = s; for (const [k, v] of Object.entries(h)) out.headers[k.toLowerCase()] = v; },
      end: chunk => { out.body = chunk ? String(chunk) : ''; resolve(out); } };
    server.emit('request', req, res);
  });
}

test('end to end through the server: LAN access needs explicit config, pairing, and stays read-only', async () => {
  const db = openDatabase(':memory:');
  const json = { 'content-type': 'application/json', 'x-radar-action': 'pairing' };
  try {
    const closed = createApp(db, { fixtureMode: true, mode: 'SYNTHETIC' });
    assert.equal((await call(closed, { path: '/api/pairing/session', address: '192.168.1.20' })).status, 403, 'no LAN origin configured: refused');
    const server = createApp(db, { fixtureMode: true, mode: 'SYNTHETIC', lanOrigin: 'http://192.168.1.5:8814' });
    assert.equal((await call(server, { method: 'POST', path: '/api/pairing/start', headers: json, address: '192.168.1.20' })).status, 401, 'a phone cannot start pairing');
    const started = JSON.parse((await call(server, { method: 'POST', path: '/api/pairing/start', headers: json, address: '127.0.0.1' })).body);
    assert.match(started.url, /^http:\/\/192\.168\.1\.5:8814\/#pair=[A-Za-z0-9_-]{43}$/);
    const claimed = await call(server, { method: 'POST', path: '/api/pairing/claim', headers: json, body: { code: started.code }, address: '192.168.1.20' });
    assert.equal(claimed.status, 200);
    const session = claimed.headers['set-cookie'].split(';')[0];
    const phone = { cookie: session };
    assert.equal((await call(server, { path: '/api/pairing/session', headers: phone, address: '192.168.1.20' })).status, 200);
    assert.equal((await call(server, { method: 'POST', path: '/api/pairing/command', headers: { ...json, ...phone }, body: { type: 'SELECT_ROUTE', value: 'charts' }, address: '192.168.1.20' })).status, 202);
    assert.equal((await call(server, { method: 'POST', path: '/api/chart/drawings', headers: { ...phone, 'content-type': 'application/json', 'x-radar-action': 'chart-drawings' }, body: {}, address: '192.168.1.20' })).status, 403);
    assert.equal((await call(server, { path: '/api/pairing/session', headers: { ...phone, 'x-forwarded-for': '1.2.3.4' }, address: '192.168.1.20' })).status, 403, 'forwarded headers are refused');
    const drained = JSON.parse((await call(server, { path: '/api/pairing/commands', address: '127.0.0.1' })).body).commands;
    assert.deepEqual(drained.map(c => [c.type, c.value]), [['SELECT_ROUTE', 'charts']]);
    const { devices } = JSON.parse((await call(server, { path: '/api/pairing/devices', address: '127.0.0.1' })).body);
    assert.equal((await call(server, { method: 'POST', path: '/api/pairing/revoke', headers: json, body: { deviceId: devices[0].deviceId }, address: '127.0.0.1' })).status, 200);
    assert.equal((await call(server, { method: 'POST', path: '/api/pairing/command', headers: { ...json, ...phone }, body: { type: 'SELECT_ROUTE', value: 'radar' }, address: '192.168.1.20' })).status, 401, 'zero commands after revocation');
  } finally { db.close(); }
});

test('end to end: a phone on the private network pairs by typing the TV code', async () => {
  const db = openDatabase(':memory:');
  const json = { 'content-type': 'application/json', 'x-radar-action': 'pairing' };
  try {
    const server = createApp(db, { fixtureMode: true, mode: 'SYNTHETIC', lanOrigin: 'http://192.168.1.5:8814' });
    const started = JSON.parse((await call(server, { method: 'POST', path: '/api/pairing/start', headers: json, address: '127.0.0.1' })).body);
    assert.match(started.pin, /^\d{6}$/);
    const wrong = await call(server, { method: 'POST', path: '/api/pairing/claim', headers: json, body: { pin: started.pin === '000000' ? '000001' : '000000' }, address: '192.168.1.20' });
    assert.equal(wrong.status, 410);
    const ok = await call(server, { method: 'POST', path: '/api/pairing/claim', headers: json, body: { pin: started.pin }, address: '192.168.1.20' });
    assert.equal(ok.status, 200);
    assert.match(ok.headers['set-cookie'], /HttpOnly; SameSite=Strict/);
  } finally { db.close(); }
});
