import { createHash, randomUUID } from 'node:crypto';
import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { consumeEtoroRates } from './etoro-stream.js';

const origin = 'https://public-api.etoro.com';
export const brokerSymbols = Object.freeze({
  BTC: 'CRYPTO', ETH: 'CRYPTO', SOL: 'CRYPTO', NVDA: 'EQUITY', AAPL: 'EQUITY',
  TSLA: 'EQUITY', SPY: 'ETF', SPX500: 'BROKER_INDEX_PRODUCT',
});
const routes = {
  profile: '/api/v1/me',
  balances: '/api/v1/balances',
  portfolio: '/api/v1/trading/info/portfolio',
  positions: '/api/v2/trading/info/instrument-breakdown',
  aggregates: '/api/v1/trading/info/aggregate-portfolio',
  eligibility: '/api/v2/trading/info/eligibility',
  costs: '/api/v2/trading/info/costs',
  instruments: '/api/v1/market-data/instruments',
  search: '/api/v2/market-data/instruments/search',
  rates: '/api/v1/market-data/instruments/rates',
  candles: id => `/api/v1/data/instruments/${id}/candles`,
};
const validId = id => Number.isSafeInteger(id) && id > 0;

export class BrokerUnavailable extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function authorization(path) {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size > 8192 || info.uid !== process.getuid()) {
      throw new BrokerUnavailable('CREDENTIAL_FILE_ACCESS');
    }
    const { accessToken, userKey, apiKey } = JSON.parse(await file.readFile('utf8'));
    const token = value => typeof value === 'string' && /^[!-~]{1,4096}$/.test(value);
    if (token(accessToken) && userKey === undefined && apiKey === undefined) {
      return { Authorization: `Bearer ${accessToken}` };
    }
    if (accessToken === undefined && token(userKey) && token(apiKey)) return { 'x-user-key': userKey, 'x-api-key': apiKey };
    throw new BrokerUnavailable('CREDENTIAL_FILE_FORMAT');
  } catch (error) {
    if (error instanceof BrokerUnavailable) throw error;
    throw new BrokerUnavailable('CREDENTIAL_FILE_UNAVAILABLE');
  } finally {
    await file?.close();
  }
}

// B01/B06 entitlement matrix: each read operation, the scope it needs and the constitution gates it serves.
export const ETORO_CAPABILITIES = Object.freeze([
  { operation: 'rates (REST + WebSocket stream)', scopes: ['etoro-public:market-data:read'], gates: ['B02.01', 'B02.02'], needsKeyPair: true },
  { operation: 'instruments / search / candles', scopes: ['etoro-public:market-data:read'], gates: ['B02.03', 'S01.02'] },
  { operation: 'balances', scopes: ['etoro-public:money.balance:read'], gates: ['B03.01'] },
  { operation: 'portfolio / positions / aggregates', scopes: ['etoro-public:trade.real:read', 'etoro-public:real:read'], gates: ['B03.01'] },
  { operation: 'eligibility / costs (documented read-only POST)', scopes: ['etoro-public:trade.real:read', 'etoro-public:real:read'], gates: ['B04.01', 'B04.02', 'U04.03'] },
]);

// Checks the credential file exactly as the runtime does, without returning or printing any secret.
export async function inspectCredentialFile(path) {
  try {
    const auth = await authorization(path);
    return { ok: true, form: auth.Authorization ? 'BEARER_TOKEN' : 'KEY_PAIR', streamCapable: !auth.Authorization };
  } catch (error) {
    return { ok: false, code: error.code ?? 'CREDENTIAL_FILE_UNAVAILABLE' };
  }
}

export function entitlementMatrix(scopes, form) {
  const granted = new Set(scopes);
  const writes = scopes.filter(scope => !scope.endsWith(':read'));
  return { readOnly: writes.length === 0, nonReadScopes: writes.length, capabilities: ETORO_CAPABILITIES.map(item => ({ ...item,
    status: !item.scopes.some(scope => granted.has(scope)) ? 'NOT_ENTITLED' : item.needsKeyPair && form !== 'KEY_PAIR' ? 'NEEDS_KEY_PAIR' : 'ENTITLED' })) };
}

export function createEtoroClient(credentialFile, { fetchImpl = fetch, clock = Date.now, Socket } = {}) {
  let backoffUntil = 0;
  let session;

  async function read(operation, auth, { signal, params, id, readBody } = {}) {
    if (clock() < backoffUntil) throw new BrokerUnavailable('RATE_LIMITED');
    const route = routes[operation];
    const url = new URL(typeof route === 'function' ? route(id) : route, origin);
    if (params) url.search = new URLSearchParams(params);
    try {
      const response = await fetchImpl(url, {
        method: readBody ? 'POST' : 'GET', redirect: 'error',
        ...(readBody ? { body: JSON.stringify(readBody) } : {}),
        headers: { ...auth, Accept: 'application/json', 'Content-Type': 'application/json', 'x-request-id': randomUUID() },
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
      });
      if (response.status === 429) {
        const retry = response.headers.get('Retry-After');
        const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : (Date.parse(retry) - clock()) / 1000;
        backoffUntil = clock() + Math.max(1000, (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000);
      }
      if (response.status === 401 || response.status === 403) session = undefined;
      if (!response.ok) {
        await response.body?.cancel();
        throw new BrokerUnavailable(`HTTP_${response.status}`);
      }
      const chunks = [];
      let length = 0;
      for await (const chunk of response.body) {
        length += chunk.length;
        if (length > 2_000_000) throw new BrokerUnavailable('RESPONSE_LIMIT');
        chunks.push(chunk);
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch (error) {
      if (error instanceof BrokerUnavailable) throw error;
      throw new BrokerUnavailable('PROVIDER_UNAVAILABLE');
    }
  }

  async function validateAuthorization(options) {
    // credentialFile may be a function: OAuth token while valid, else the key pair (the stream always uses the key pair).
    const auth = await authorization(typeof credentialFile === 'function' ? credentialFile(options.stream ? 'stream' : 'rest') : credentialFile);
    const authSignature = createHash('sha256').update(JSON.stringify(auth)).digest('hex');
    let identity = session;
    if (authSignature !== identity?.authSignature || clock() - identity.validatedAt >= 15 * 60_000) {
      const user = await read('profile', auth, options.signal ? { signal: options.signal } : {});
      if (!validId(user.realCid) || !Array.isArray(user.scopes) || user.scopes.some(scope => typeof scope !== 'string' || !scope.endsWith(':read'))) {
        throw new BrokerUnavailable('READ_ONLY_SCOPE_REQUIRED');
      }
      identity = { account: user.realCid, authSignature, validatedAt: clock(), scopes: new Set(user.scopes) };
      session = identity;
    }
    return { auth, identity };
  }

  const client = async (operation, options = {}) => {
    if (!Object.hasOwn(routes, operation) || operation === 'profile' ||
        (operation === 'candles' && !validId(options.id))) throw new BrokerUnavailable('OPERATION_NOT_ALLOWED');
    if (operation === 'eligibility') {
      const list = options.instrumentIds;
      if (!Array.isArray(list) || !list.length || list.length > 20 || !list.every(validId) ||
        new Set(list).size !== list.length || options.params !== undefined) throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
      options = { readBody: { instrumentIds: [...list] }, signal: options.signal };
    } else if (operation === 'costs') {
      const { id, amount, leverage, direction, currency, signal } = options;
      if (!validId(id) || !Number.isFinite(amount) || amount < 0.01 || amount > 10_000_000 ||
        !Number.isSafeInteger(leverage) || leverage < 1 || leverage > 100 ||
        !['buy', 'sell'].includes(direction) || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
        throw new TypeError('Invalid cost estimate');
      }
      options = { signal, readBody: {
        action: 'open', transaction: direction, instrumentId: id, orderType: 'mkt', leverage, amount, orderCurrency: currency.toLowerCase(),
      } };
    } else {
      // Other operations use only their documented GET request.
      const { signal, params, id } = options;
      options = { signal, params, id };
    }
    const { auth, identity } = await validateAuthorization(options);
    const permitted = operation === 'balances' ? ['etoro-public:money.balance:read']
      : ['portfolio', 'positions', 'aggregates', 'eligibility', 'costs'].includes(operation) ? ['etoro-public:trade.real:read', 'etoro-public:real:read']
      : ['etoro-public:market-data:read'];
    if (!permitted.some(scope => identity.scopes.has(scope))) throw new BrokerUnavailable('READ_ENTITLEMENT_MISSING');
    const data = await read(operation, auth, options);
    if (operation === 'aggregates' && data.cid !== identity.account) throw new BrokerUnavailable('ACCOUNT_IDENTITY_MISMATCH');
    return data;
  };
  // Founder preflight: validates the read-only identity once and reports the entitlement matrix.
  // The account id is returned only as a short hash.
  client.preflight = async () => {
    const file = await inspectCredentialFile(typeof credentialFile === 'function' ? credentialFile('rest') : credentialFile);
    if (!file.ok) return { file };
    const { identity } = await validateAuthorization({});
    return { file, account: createHash('sha256').update(String(identity.account)).digest('hex').slice(0, 12), scopes: [...identity.scopes].sort(),
      ...entitlementMatrix([...identity.scopes], file.form) };
  };
  client.streamRates = async (instrumentIds, signal, onQuote, onState) => {
    if (!instrumentIds.length || instrumentIds.length > 20 || !instrumentIds.every(validId)) {
      throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
    }
    const { auth, identity } = await validateAuthorization({ signal, stream: true });
    if (!identity.scopes.has('etoro-public:market-data:read')) throw new BrokerUnavailable('READ_ENTITLEMENT_MISSING');
    if (!auth['x-user-key'] || !auth['x-api-key']) throw new BrokerUnavailable('STREAM_KEY_PAIR_REQUIRED');
    return consumeEtoroRates({ instrumentIds, signal, onQuote, onState, clock, Socket,
      userKey: auth['x-user-key'], apiKey: auth['x-api-key'] });
  };
  return client;
}
