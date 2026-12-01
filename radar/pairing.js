// U02.01 secure phone pairing: short-lived single-use pairing codes, HttpOnly device sessions, revoke and expiry,
// and a least-privilege guard for every non-loopback request. Tokens are random 256-bit values held only as
// SHA-256 hashes in memory, so a restart revokes every phone. No broker or write capability is ever exposed.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const PAIRING = Object.freeze({ version: 'genesis-pairing/2', codeTtlMs: 120_000, pinDigits: 6, maxPinFailures: 5, sessionTtlMs: 12 * 3_600_000, maxDevices: 4,
  maxQueue: 20, cookie: 'genesis_device', commands: ['SELECT_ASSET', 'SELECT_ROUTE', 'SELECT_FRAME', 'SELECT_WORKSPACE', 'ACK_ALERTS', 'SOUND', 'SNAPSHOT'] });
const ROUTES = new Set(['radar', 'charts', 'intelligence', 'portfolio', 'strategies', 'sources', 'alerts', 'calendar', 'settings']);
const FRAMES = new Set([15, 60, 300, 900, 3600, 14400, 86400, 604800]);
const WORKSPACES = new Set(['execution', 'macro', 'news']);
// View commands only. SNAPSHOT presses the TV's own snapshot key (the TV page performs the local journal write).
export function validCommand(type, value) {
  return (type === 'SELECT_ASSET' && typeof value === 'string' && /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(value)) ||
    (type === 'SELECT_ROUTE' && ROUTES.has(value)) || (type === 'SELECT_FRAME' && FRAMES.has(value)) ||
    (type === 'SELECT_WORKSPACE' && WORKSPACES.has(value)) || (type === 'SOUND' && (value === 'on' || value === 'off')) ||
    ((type === 'ACK_ALERTS' || type === 'SNAPSHOT') && (value === null || value === undefined));
}
// Read routes a paired phone may call; every other /api path stays loopback-only.
const PHONE_READ = new Set(['/api/radar', '/api/opportunities', '/api/market/pressure', '/api/market/analysis', '/api/intelligence/claims', '/api/genesis/investigation', '/api/genesis/history', '/api/genesis/move-frequency', '/api/orderflow',
  '/api/intelligence/brief', '/api/audit/bars', '/api/health', '/api/pairing/session', '/api/alpaca/status', '/api/stream', '/api/stream/latency']);

const digest = token => createHash('sha256').update(token).digest();
const shortId = token => createHash('sha256').update(`device:${token}`).digest('hex').slice(0, 12);
export const isLoopback = address => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);

export function createPairing({ clock = Date.now, random = size => randomBytes(size), pinRandom = () => randomInt(0, 10 ** PAIRING.pinDigits) } = {}) {
  const codes = new Map(); // hex(hash) -> { expiresAt, pin: hex(hash(pin)) }
  let pinFailures = 0;
  const devices = new Map(); // deviceId -> { hash, pairedAt, expiresAt, lastSeen, revokedAt }
  let queue = [];
  let tvSelection = null;
  const sweep = () => {
    const now = clock();
    for (const [key, code] of codes) if (code.expiresAt <= now) codes.delete(key);
    for (const device of devices.values()) if (device.expiresAt <= now && !device.revokedAt) device.revokedAt = 'EXPIRED';
  };
  const session = cookieHeader => {
    sweep();
    const token = /(?:^|;\s*)genesis_device=([A-Za-z0-9_-]{43})(?:;|$)/.exec(cookieHeader ?? '')?.[1];
    if (!token) return null;
    const device = devices.get(shortId(token));
    if (!device || device.revokedAt || !timingSafeEqual(device.hash, digest(token))) return null;
    device.lastSeen = clock();
    return { deviceId: shortId(token), expiresAt: device.expiresAt };
  };
  return {
    // Founder disposition (25 Nov 2026): no QR; the TV shows a six-digit code typed on the phone, plus the link.
    start() {
      sweep();
      const code = random(32).toString('base64url');
      const pin = String(pinRandom()).padStart(PAIRING.pinDigits, '0');
      codes.set(digest(code).toString('hex'), { expiresAt: clock() + PAIRING.codeTtlMs, pin: digest(`pin:${pin}`).toString('hex') });
      pinFailures = 0;
      return { code, pin, expiresAt: new Date(clock() + PAIRING.codeTtlMs).toISOString(), ttlSeconds: PAIRING.codeTtlMs / 1000 };
    },
    claim(code, pin) {
      sweep();
      let key = null;
      if (typeof code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(code)) key = digest(code).toString('hex');
      else if (typeof pin === 'string' && new RegExp(`^\\d{${PAIRING.pinDigits}}$`).test(pin)) {
        const wanted = digest(`pin:${pin}`).toString('hex');
        key = [...codes.entries()].find(([, entry]) => entry.pin === wanted)?.[0] ?? null;
        // Guessing is bounded: after five wrong codes every outstanding code is cancelled; the TV must start again.
        if (!key && ++pinFailures >= PAIRING.maxPinFailures) { codes.clear(); pinFailures = 0; }
      }
      if (!key || !codes.has(key)) return null;
      codes.delete(key); // single use
      const active = [...devices.values()].filter(device => !device.revokedAt);
      if (active.length >= PAIRING.maxDevices) return null;
      const token = random(32).toString('base64url');
      const now = clock();
      devices.set(shortId(token), { hash: digest(token), pairedAt: now, expiresAt: now + PAIRING.sessionTtlMs, lastSeen: now, revokedAt: null });
      return { token, deviceId: shortId(token), expiresAt: new Date(now + PAIRING.sessionTtlMs).toISOString(),
        cookie: `${PAIRING.cookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${PAIRING.sessionTtlMs / 1000}` };
    },
    session,
    devices() {
      sweep();
      return [...devices.entries()].map(([deviceId, d]) => ({ deviceId, pairedAt: new Date(d.pairedAt).toISOString(), expiresAt: new Date(d.expiresAt).toISOString(),
        lastSeen: new Date(d.lastSeen).toISOString(), state: d.revokedAt === 'EXPIRED' ? 'EXPIRED' : d.revokedAt ? 'REVOKED' : 'ACTIVE' }));
    },
    revoke(deviceId) {
      const device = devices.get(deviceId);
      if (!device || device.revokedAt) return false;
      device.revokedAt = new Date(clock()).toISOString();
      queue = queue.filter(command => command.deviceId !== deviceId);
      return true;
    },
    command(cookieHeader, input) {
      const current = session(cookieHeader);
      if (!current) return { status: 401 };
      const { type, value } = input ?? {};
      // A paired phone may change the view; it may not press the snapshot key (a journal write is the TV's or a voice
      // device created with --snapshot).
      if (!validCommand(type, value) || type === 'SNAPSHOT') return { status: 400 };
      queue.push({ type, value, deviceId: current.deviceId, at: clock() });
      queue = queue.slice(-PAIRING.maxQueue);
      return { status: 202 };
    },
    // Voice devices (radar/voice.js) authenticate themselves; their commands share the TV's queue.
    enqueue(type, value, source) {
      if (!validCommand(type, value) || typeof source !== 'string' || !source.startsWith('voice:')) return false;
      queue.push({ type, value, deviceId: source, at: clock() });
      queue = queue.slice(-PAIRING.maxQueue);
      return true;
    },
    // The TV reports what it is showing when it polls, so a voice status names the market on screen.
    noteSelection(instrument) { if (typeof instrument === 'string' && /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(instrument)) tvSelection = instrument; },
    selection: () => tvSelection,
    // The TV (loopback) drains commands; anything from a revoked or expired device is dropped first.
    drain() {
      sweep();
      const live = queue.filter(command => !devices.get(command.deviceId)?.revokedAt);
      queue = [];
      return live.map(({ type, value, deviceId, at }) => ({ type, value, deviceId, at: new Date(at).toISOString() }));
    },
  };
}

// Decides whether a request may proceed. Loopback (the TV host) keeps full local access; a remote client gets
// static assets, the claim endpoint and, with a valid device session, read routes and the command endpoint only.
export function guardRemote(pairing, request, url) {
  if (isLoopback(request.socket.remoteAddress)) return { allowed: true, local: true };
  if (!url.pathname.startsWith('/api/')) return { allowed: request.method === 'GET', local: false };
  if (url.pathname === '/api/pairing/claim' && request.method === 'POST') return { allowed: true, local: false };
  // Voice devices carry their own bearer token, checked by the route (radar/voice.js), not a pairing cookie.
  if ((url.pathname === '/api/voice/command' && request.method === 'POST') || (url.pathname === '/api/voice/status' && request.method === 'GET')) {
    return { allowed: true, local: false, voice: true };
  }
  const current = pairing.session(request.headers.cookie);
  if (!current) return { allowed: false, status: 401, local: false };
  if (url.pathname === '/api/pairing/command' && request.method === 'POST') return { allowed: true, local: false, device: current };
  return { allowed: request.method === 'GET' && PHONE_READ.has(url.pathname), status: 403, local: false, device: current };
}
