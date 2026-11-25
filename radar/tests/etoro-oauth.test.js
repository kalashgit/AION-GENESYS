import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OAUTH, createEtoroOAuth } from '../etoro-oauth.js';
import { createEtoroClient } from '../etoro-client.js';

const dir = mkdtempSync(join(tmpdir(), 'etoro-oauth-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const secretFile = join(dir, 'client.json');
writeFileSync(secretFile, JSON.stringify({ clientId: 'test-client-id', clientSecret: 'test-secret-value' })); chmodSync(secretFile, 0o600);
const redirectUris = { local: 'http://localhost:8814/auth/etoro/callback', relay: 'https://example.invalid/etoro-callback/' };
const jwt = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
let now = 1_800_000_000_000;
const make = (fetchImpl, extra = {}) => { const tokenFile = join(dir, `token-${Math.random().toString(36).slice(2)}.json`);
  return { tokenFile, oauth: createEtoroOAuth({ clientFile: secretFile, tokenFile, redirectUris, fetchImpl, clock: () => now, ...extra }) }; };
const reply = (status, body) => new Response(JSON.stringify(body), { status });
const params = url => new URL(url).searchParams;
// Mocks answer with an ID token carrying the nonce of the most recent start() URL, as a real provider would.
const idFor = holder => jwt({ aud: 'test-client-id', nonce: holder.nonce, exp: now / 1000 + 3600, iat: now / 1000 });
const begin = async (oauth, holder, key = 'local') => { const p = params((await oauth.start(key)).url); holder.nonce = p.get('nonce'); return p.get('state'); };

test('the authorization URL carries S256 PKCE, per-attempt state and nonce, and never the client secret', async () => {
  const { oauth } = make(async () => reply(200, {}));
  const a = await oauth.start('local'), b = await oauth.start('local');
  const p = params(a.url);
  assert.equal(new URL(a.url).origin + new URL(a.url).pathname, OAUTH.authorize);
  assert.equal(p.get('response_type'), 'code'); assert.equal(p.get('code_challenge_method'), 'S256');
  assert.equal(p.get('redirect_uri'), redirectUris.local); assert.equal(p.get('client_id'), 'test-client-id');
  assert.match(p.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(p.get('state'), params(b.url).get('state')); assert.notEqual(p.get('nonce'), params(b.url).get('nonce'));
  assert.doesNotMatch(a.url, /test-secret-value/);
  assert.equal((await make(async () => reply(200, {}), { redirectUris: {} }).oauth.start('relay')).error, 'OAUTH_NOT_CONFIGURED');
});

test('the code exchange sends the verifier, stores tokens owner-only, hides them from status, and the state is single use', async () => {
  let sent;
  const { oauth, tokenFile } = make(async (url, init) => {
    sent = { url, body: new URLSearchParams(init.body) };
    return reply(200, { access_token: 'AT1', refresh_token: 'RT1', token_type: 'Bearer', expires_in: 3600, scope: 'x', id_token: jwt({ aud: 'test-client-id', nonce: nonceHolder.n, exp: now / 1000 + 600, iat: now / 1000 }) });
  });
  const nonceHolder = {};
  const start = await oauth.start('local'); const p = params(start.url); nonceHolder.n = p.get('nonce');
  const result = await oauth.complete(`http://localhost:8814/auth/etoro/callback?code=CODE123&state=${p.get('state')}`);
  assert.deepEqual(result, { connected: true });
  assert.equal(sent.url, OAUTH.token);
  assert.equal(sent.body.get('grant_type'), 'authorization_code'); assert.equal(sent.body.get('code'), 'CODE123');
  assert.equal(sent.body.get('redirect_uri'), redirectUris.local);
  assert.equal(createHash('sha256').update(sent.body.get('code_verifier')).digest('base64url'), p.get('code_challenge'), 'the verifier matches the challenge');
  assert.equal(sent.body.get('client_secret'), 'test-secret-value');
  assert.equal(statSync(tokenFile).mode & 0o777, 0o600);
  const status = await oauth.status();
  assert.equal(status.phase, 'CONNECTED'); assert.equal(status.canRefresh, true); assert.equal(status.readOnly, true);
  assert.doesNotMatch(JSON.stringify(status), /AT1|RT1|test-secret-value/);
  assert.equal((await oauth.complete(`http://x/?code=CODE123&state=${p.get('state')}`)).error, 'STATE_UNKNOWN_OR_EXPIRED', 'replay refused');
  const client = createEtoroClient(tokenFile, { fetchImpl: async (u, i) => { assert.equal(i.headers.Authorization, 'Bearer AT1'); return reply(200, { realCid: 7, scopes: ['etoro-public:market-data:read'] }); } });
  assert.equal((await client.preflight()).readOnly, true, 'the existing read-only client accepts the stored token');
});

test('the relay JSON is accepted; wrong state, expired state, tampered nonce and denials are refused', async () => {
  const { oauth, tokenFile } = make(async () => reply(200, { access_token: 'AT', token_type: 'Bearer', expires_in: 60, id_token: jwt({ aud: 'test-client-id', nonce: 'forged', exp: now / 1000 + 60 }) }));
  assert.equal((await oauth.complete({ code: 'C', state: 'unknown' })).error, 'STATE_UNKNOWN_OR_EXPIRED');
  const s1 = params((await oauth.start('relay')).url).get('state');
  assert.equal((await oauth.complete(JSON.stringify({ v: 1, code: 'C', state: s1 }))).error, 'ID_TOKEN_CLAIMS_INVALID', 'a nonce that is not ours is refused');
  assert.equal(existsSync(tokenFile), false, 'nothing is stored after a failed exchange');
  const s2 = params((await oauth.start('local')).url).get('state');
  now += OAUTH.pendingTtlMs + 1;
  assert.equal((await oauth.complete({ code: 'C', state: s2 })).error, 'STATE_UNKNOWN_OR_EXPIRED');
  assert.equal((await oauth.complete('https://x/?error=access_denied&state=s')).error, 'AUTHORIZATION_DENIED');
  assert.equal((await oauth.complete('not json or url')).error, 'RESPONSE_UNREADABLE');
});

test('refresh runs before expiry, keeps the old refresh token when none is rotated, and a rejected refresh needs a new sign-in', async () => {
  let call = 0;
  const holder = {};
  const { oauth, tokenFile } = make(async (url, init) => {
    const body = new URLSearchParams(init.body); call += 1;
    if (body.get('grant_type') === 'authorization_code') return reply(200, { access_token: 'AT1', refresh_token: 'RT1', token_type: 'Bearer', expires_in: 300, id_token: idFor(holder) });
    if (call === 2) { assert.equal(body.get('refresh_token'), 'RT1'); return reply(200, { access_token: 'AT2', token_type: 'Bearer', expires_in: 300 }); }
    return reply(400, { error: 'invalid_grant' });
  });
  await oauth.complete({ code: 'C', state: await begin(oauth, holder) });
  now += 200_000;
  assert.equal((await oauth.status()).phase, 'CONNECTED');
  assert.equal((await oauth.refresh()).refreshed, true);
  assert.equal(JSON.parse(readFileSync(tokenFile, 'utf8')).accessToken, 'AT2');
  assert.equal(JSON.parse(readFileSync(tokenFile, 'utf8')).refreshToken, 'RT1', 'no rotation: the old refresh token is kept');
  now += 400_000;
  assert.equal((await oauth.status()).phase, 'REFRESH_DUE');
  assert.equal((await oauth.refresh()).error, 'REFRESH_HTTP_400');
  assert.equal(existsSync(tokenFile), false);
  assert.equal((await oauth.status()).phase, 'NEEDS_RECONNECT');
});

test('disconnect revokes and deletes; the key pair stays the fallback and the only stream credential', async () => {
  const keyPair = join(dir, 'pair.json'); writeFileSync(keyPair, JSON.stringify({ userKey: 'u', apiKey: 'a' })); chmodSync(keyPair, 0o600);
  const urls = [], holder = {};
  const { oauth, tokenFile } = make(async url => { urls.push(url); return url === OAUTH.token ? reply(200, { access_token: 'AT', refresh_token: 'RT', token_type: 'Bearer', expires_in: 900, id_token: idFor(holder) }) : reply(200, {}); }, { keyPairFile: keyPair });
  assert.equal(oauth.activeFile('rest'), keyPair, 'before connecting, REST uses the key pair');
  await oauth.complete({ code: 'C', state: await begin(oauth, holder) });
  await oauth.status();
  assert.equal(oauth.activeFile('rest'), tokenFile);
  assert.equal(oauth.activeFile('stream'), keyPair, 'the stream always uses the key pair');
  assert.equal((await oauth.disconnect()).revoked, 'REVOKED');
  assert.ok(urls.includes(OAUTH.revoke)); assert.equal(existsSync(tokenFile), false);
  await oauth.status(); assert.equal(oauth.activeFile('rest'), keyPair, 'back to the fallback');
});

test('a client file with loose permissions or bad content leaves OAuth unusable', async () => {
  const loose = join(dir, 'loose.json'); writeFileSync(loose, JSON.stringify({ clientId: 'a', clientSecret: 'b' })); chmodSync(loose, 0o644);
  const oauth = createEtoroOAuth({ clientFile: loose, tokenFile: join(dir, 't.json'), redirectUris, fetchImpl: async () => reply(200, {}) });
  assert.equal((await oauth.start('local')).error, 'OAUTH_NOT_CONFIGURED');
  assert.equal((await oauth.status()).phase, 'CLIENT_FILE_INVALID');
});

test('through the server: localhost callback completes the sign-in; remote and header-less callers cannot touch OAuth', async () => {
  const { Readable } = await import('node:stream');
  const { createApp } = await import('../server.js');
  const { openDatabase } = await import('../migrate.js');
  const holder = {};
  const { oauth, tokenFile } = make(async () => reply(200, { access_token: 'AT', refresh_token: 'RT', token_type: 'Bearer', expires_in: 600, id_token: idFor(holder) }));
  const db = openDatabase(':memory:');
  const call = ({ method = 'GET', path, headers = {}, body, address = '127.0.0.1' }) => new Promise(resolve => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { method, url: path, headers: { host: address === '127.0.0.1' ? 'localhost:8814' : '192.168.1.5:8814', ...headers }, socket: { remoteAddress: address, localPort: 8814 } });
    const out = { headers: {}, status: 0, body: '' };
    server.emit('request', req, { setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, writeHead: (s, h = {}) => { out.status = s; for (const [k, v] of Object.entries(h)) out.headers[k.toLowerCase()] = v; }, end: c => { out.body = c ? String(c) : ''; resolve(out); } });
  });
  const server = createApp(db, { fixtureMode: true, mode: 'SYNTHETIC', etoroOAuth: oauth, lanOrigin: 'http://192.168.1.5:8814' });
  const json = { 'content-type': 'application/json', 'x-radar-action': 'etoro-oauth' };
  try {
    assert.equal((await call({ method: 'POST', path: '/api/etoro/oauth/start', body: {}, address: '192.168.1.20' })).status, 401, 'a LAN client cannot start OAuth');
    assert.equal((await call({ method: 'POST', path: '/api/etoro/oauth/start', body: {} })).status, 403, 'the action header is required');
    const started = JSON.parse((await call({ method: 'POST', path: '/api/etoro/oauth/start', headers: json, body: { redirect: 'local' } })).body);
    const p = params(started.url); holder.nonce = p.get('nonce');
    const back = await call({ path: `/auth/etoro/callback?code=CODE&state=${p.get('state')}` });
    assert.equal(back.status, 303); assert.equal(back.headers.location, '/#sources');
    const status = JSON.parse((await call({ path: '/api/etoro/oauth/status' })).body);
    assert.equal(status.phase, 'CONNECTED');
    assert.doesNotMatch(JSON.stringify(status), /"AT"|RT|test-secret/);
    assert.equal(statSync(tokenFile).mode & 0o777, 0o600);
    assert.equal(JSON.parse((await call({ method: 'POST', path: '/api/etoro/oauth/disconnect', headers: json, body: {} })).body).disconnected, true);
    assert.equal(existsSync(tokenFile), false);
  } finally { db.close(); }
});
