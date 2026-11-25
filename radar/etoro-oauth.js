// eToro OAuth 2.0 Authorization Code + PKCE (S256), read-only. Confidential client: the client secret and the
// tokens live only in owner-only (0600) files on the Terminal's host and are never returned by any route, logged
// or stored in the browser. Pending sign-ins (state, nonce, verifier) are kept in memory and are single use.
//
// VERIFIED from eToro's published pages via search (endpoints, S256 only, per-attempt state/nonce/verifier):
//   authorize https://www.etoro.com/sso, token https://www.etoro.com/api/sso/v1/token,
//   revoke .../api/sso/v1/token/revoke.
// NOT VERIFIED (the documentation host was unreachable from the build environment) and therefore configurable and
// reported by status(): client authentication at the token endpoint (default client_secret_post), the scope
// parameter format (default "openid"), ID-token signature verification (JWKS location unknown, so only claims are
// checked and the status says so), and whether the access token is accepted as a Bearer token by the REST API.
import { createHash, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, mkdir, open, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const OAUTH = Object.freeze({ version: 'etoro-oauth/1', authorize: 'https://www.etoro.com/sso', token: 'https://www.etoro.com/api/sso/v1/token',
  revoke: 'https://www.etoro.com/api/sso/v1/token/revoke', pendingTtlMs: 10 * 60_000, maxPending: 3, refreshSkewMs: 120_000, refreshCheckMs: 60_000 });
const b64u = bytes => Buffer.from(bytes).toString('base64url');
const sha256 = value => createHash('sha256').update(value).digest();
const SAFE = /^[A-Za-z0-9._~+/=-]{1,4096}$/;

async function readOwnerOnly(path, limit = 16_384) {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size > limit || info.uid !== process.getuid()) return { error: 'FILE_ACCESS' };
    return { value: JSON.parse(await file.readFile('utf8')) };
  } catch (error) {
    return { error: error.code === 'ENOENT' ? 'FILE_MISSING' : 'FILE_UNREADABLE' };
  } finally { await file?.close(); }
}

async function writeOwnerOnly(path, value) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temp = join(dirname(path), `.${process.pid}-${randomBytes(6).toString('hex')}.tmp`);
  const file = await open(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600);
  try { await file.writeFile(JSON.stringify(value)); await file.sync(); } finally { await file.close(); }
  await chmod(temp, 0o600);
  await rename(temp, path);
}

function jwtClaims(token) {
  try {
    const part = String(token).split('.')[1];
    return part ? JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) : null;
  } catch { return null; }
}

export function createEtoroOAuth({ clientFile, tokenFile, keyPairFile = null, redirectUris, fetchImpl = fetch, clock = Date.now,
  scope = 'openid', clientAuth = 'post', random = size => randomBytes(size) }) {
  const pending = new Map();
  let state = { phase: tokenFile ? 'DISCONNECTED' : 'NOT_CONFIGURED', lastError: null, lastRefreshAt: null, signature: 'NOT_VERIFIED' };
  let refreshing = null;

  const client = async () => {
    if (!clientFile) return null;
    const { value } = await readOwnerOnly(clientFile, 4096);
    return value && SAFE.test(value.clientId ?? '') && SAFE.test(value.clientSecret ?? '') ? value : null;
  };
  const load = async () => (tokenFile ? (await readOwnerOnly(tokenFile)).value ?? null : null);

  async function post(url, form, credentials) {
    const body = new URLSearchParams(form);
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
    if (clientAuth === 'basic') headers.Authorization = `Basic ${Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64')}`;
    else { body.set('client_id', credentials.clientId); body.set('client_secret', credentials.clientSecret); }
    if (clientAuth === 'basic') body.set('client_id', credentials.clientId);
    const response = await fetchImpl(url, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(10_000) });
    const json = await response.text().then(text => JSON.parse(text), () => null).catch(() => null);
    return { ok: response.ok, status: response.status, json };
  }

  async function store(tokens, previous, expectedNonce) {
    if (typeof tokens?.access_token !== 'string' || !SAFE.test(tokens.access_token) || String(tokens.token_type ?? 'Bearer').toLowerCase() !== 'bearer') return { error: 'TOKEN_RESPONSE_INVALID' };
    const now = clock();
    const claims = tokens.id_token ? jwtClaims(tokens.id_token) : null;
    if (tokens.id_token) {
      const credentials = await client();
      const audience = [].concat(claims?.aud ?? []);
      if (!claims || (expectedNonce && claims.nonce !== expectedNonce) || !audience.includes(credentials?.clientId) ||
          !(claims.exp * 1000 > now) || (claims.iat && claims.iat * 1000 > now + 300_000)) return { error: 'ID_TOKEN_CLAIMS_INVALID' };
    } else if (expectedNonce) return { error: 'ID_TOKEN_MISSING' };
    const expiresIn = Number(tokens.expires_in);
    const record = { accessToken: tokens.access_token, refreshToken: typeof tokens.refresh_token === 'string' && SAFE.test(tokens.refresh_token) ? tokens.refresh_token : previous?.refreshToken ?? null,
      expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? now + expiresIn * 1000 : now + 3_600_000, grantedScope: typeof tokens.scope === 'string' ? tokens.scope.slice(0, 500) : null,
      obtainedAt: now, expiryAssumed: !(Number.isFinite(expiresIn) && expiresIn > 0) };
    await writeOwnerOnly(tokenFile, record);
    state = { ...state, phase: 'CONNECTED', lastError: null, signature: tokens.id_token ? 'CLAIMS_ONLY_JWKS_UNKNOWN' : 'NO_ID_TOKEN' };
    return { record };
  }

  const api = {
    // Starts a sign-in for one of the registered redirect URIs and returns the authorization URL.
    async start(redirectKey = 'local') {
      const credentials = await client();
      const redirectUri = redirectUris?.[redirectKey];
      if (!credentials || !redirectUri || !tokenFile) { state.lastError = 'OAUTH_NOT_CONFIGURED'; return { error: 'OAUTH_NOT_CONFIGURED' }; }
      const now = clock();
      for (const [key, value] of pending) if (value.expiresAt <= now) pending.delete(key);
      if (pending.size >= OAUTH.maxPending) pending.delete(pending.keys().next().value);
      const verifier = b64u(random(48)), stateValue = b64u(random(24)), nonce = b64u(random(24));
      pending.set(stateValue, { verifier, nonce, redirectUri, expiresAt: now + OAUTH.pendingTtlMs });
      const url = new URL(OAUTH.authorize);
      for (const [key, value] of Object.entries({ response_type: 'code', client_id: credentials.clientId, redirect_uri: redirectUri, scope, state: stateValue,
        nonce, code_challenge: b64u(sha256(verifier)), code_challenge_method: 'S256' })) url.searchParams.set(key, value);
      return { url: url.toString(), expiresInSeconds: OAUTH.pendingTtlMs / 1000 };
    },

    // Accepts the code and state from the localhost callback, a pasted redirect URL, or the relay page's JSON.
    async complete(input) {
      let code, returned;
      try {
        if (typeof input === 'string' && input.trim().startsWith('{')) ({ code, state: returned } = JSON.parse(input));
        else if (typeof input === 'string') { const params = new URL(input.trim()).searchParams; code = params.get('code'); returned = params.get('state'); if (params.get('error')) return { error: 'AUTHORIZATION_DENIED' }; }
        else ({ code, state: returned } = input ?? {});
      } catch { return { error: 'RESPONSE_UNREADABLE' }; }
      if (!SAFE.test(code ?? '') || !SAFE.test(returned ?? '')) return { error: 'RESPONSE_INVALID' };
      const flow = pending.get(returned);
      pending.delete(returned); // single use, even on failure
      if (!flow || flow.expiresAt <= clock()) return { error: 'STATE_UNKNOWN_OR_EXPIRED' };
      const credentials = await client();
      if (!credentials) return { error: 'OAUTH_NOT_CONFIGURED' };
      try {
        const result = await post(OAUTH.token, { grant_type: 'authorization_code', code, redirect_uri: flow.redirectUri, code_verifier: flow.verifier }, credentials);
        if (!result.ok) { state.lastError = `TOKEN_HTTP_${result.status}${result.json?.error ? `_${String(result.json.error).replace(/[^a-z_]/gi, '').slice(0, 40)}` : ''}`; return { error: state.lastError }; }
        const saved = await store(result.json, null, flow.nonce);
        if (saved.error) { state.lastError = saved.error; return { error: saved.error }; }
        return { connected: true };
      } catch { state.lastError = 'TOKEN_ENDPOINT_UNAVAILABLE'; return { error: state.lastError }; }
    },

    // Refreshes before expiry. A rejected refresh token ends the connection and asks for a new sign-in.
    async refresh() {
      if (refreshing) return refreshing;
      refreshing = (async () => {
        const current = await load();
        const credentials = await client();
        if (!current?.refreshToken || !credentials) { state.phase = current ? 'EXPIRED_NO_REFRESH' : state.phase; return { error: 'NO_REFRESH_TOKEN' }; }
        try {
          const result = await post(OAUTH.token, { grant_type: 'refresh_token', refresh_token: current.refreshToken }, credentials);
          if (!result.ok) {
            if ([400, 401].includes(result.status)) { await rm(tokenFile, { force: true }); state.phase = 'NEEDS_RECONNECT'; }
            state.lastError = `REFRESH_HTTP_${result.status}`;
            return { error: state.lastError };
          }
          const saved = await store(result.json, current, null);
          if (saved.error) { state.lastError = saved.error; return { error: saved.error }; }
          state.lastRefreshAt = clock();
          return { refreshed: true };
        } catch { state.lastError = 'TOKEN_ENDPOINT_UNAVAILABLE'; return { error: state.lastError }; }
      })().finally(() => { refreshing = null; });
      return refreshing;
    },

    async disconnect() {
      const current = await load();
      const credentials = await client();
      let revoked = 'NOT_ATTEMPTED';
      if (current && credentials) {
        try {
          const token = current.refreshToken ?? current.accessToken;
          revoked = (await post(OAUTH.revoke, { token, token_type_hint: current.refreshToken ? 'refresh_token' : 'access_token' }, credentials)).ok ? 'REVOKED' : 'REVOKE_REJECTED';
        } catch { revoked = 'REVOKE_UNREACHABLE'; }
      }
      if (tokenFile) await rm(tokenFile, { force: true });
      state = { ...state, phase: tokenFile ? 'DISCONNECTED' : 'NOT_CONFIGURED', lastError: null };
      return { disconnected: true, revoked };
    },

    // Which credential file the eToro client should read right now: OAuth token while valid, else the key pair.
    // The WebSocket stream always needs the key pair.
    activeFile(purpose = 'rest') {
      if (purpose === 'stream') return keyPairFile ?? tokenFile;
      return api.cached && api.cached.expiresAt > clock() ? tokenFile : (keyPairFile ?? tokenFile);
    },

    async status() {
      const credentials = await client();
      const current = await load();
      api.cached = current;
      const left = current ? current.expiresAt - clock() : null;
      const phase = !tokenFile || !clientFile ? 'NOT_CONFIGURED' : !credentials ? 'CLIENT_FILE_INVALID'
        : !current ? (state.phase === 'NEEDS_RECONNECT' ? 'NEEDS_RECONNECT' : 'DISCONNECTED') : left > 0 ? 'CONNECTED' : current.refreshToken ? 'REFRESH_DUE' : 'EXPIRED';
      return { model: OAUTH.version, phase, configured: Boolean(credentials && tokenFile), redirectChoices: Object.keys(redirectUris ?? {}),
        expiresAt: current ? new Date(current.expiresAt).toISOString() : null, expiresInSeconds: left === null ? null : Math.max(0, Math.round(left / 1000)),
        expiryAssumed: Boolean(current?.expiryAssumed), canRefresh: Boolean(current?.refreshToken), grantedScope: current?.grantedScope ?? null,
        lastRefreshAt: state.lastRefreshAt ? new Date(state.lastRefreshAt).toISOString() : null, lastError: state.lastError,
        idTokenSignature: state.signature, fallbackKeyPair: Boolean(keyPairFile), streaming: keyPairFile ? 'KEY_PAIR_ONLY (OAuth stream support not established)' : 'UNAVAILABLE',
        unverified: ['client authentication method', 'scope format', 'ID token signature (JWKS)', 'Bearer use on the REST API'], readOnly: true };
    },

    async run(signal) {
      while (!signal.aborted) {
        try {
          const current = await load();
          api.cached = current;
          if (current?.refreshToken && current.expiresAt - clock() <= OAUTH.refreshSkewMs) await api.refresh();
        } catch { /* the next pass retries */ }
        await new Promise(resolve => { const timer = setTimeout(resolve, OAUTH.refreshCheckMs); signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true }); });
      }
    },
    cached: null,
  };
  return api;
}
