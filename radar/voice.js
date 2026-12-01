// Sweep 5: Siri Shortcuts (or any HTTP client on the home network) controlling the TV view by voice. View commands only:
// select a market, timeframe, page or workspace, clear corner alerts, switch the alert tone, and (only for a device the
// founder created with --snapshot) press the snapshot key. No order path, no journal data, no account data.
//
// Tokens: 32 random bytes shown once at creation; only their SHA-256 hash is stored, compared in constant time; 90-day
// expiry, revocable, at most 4 voice devices, 30 requests a minute each. Plain HTTP on the home network, like phone
// pairing: anyone on the same Wi-Fi who captures the token can switch the view, nothing more.
//
// Understanding is a fixed phrase list (no model), so the same words always do the same thing and an unknown phrase is
// answered "not understood" rather than guessed.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const VOICE = Object.freeze({ version: 'genesis-voice/1', ttlDays: 90, maxDevices: 4, perMinute: 30, scopes: Object.freeze(['control', 'status', 'snapshot']) });
const V = VOICE;
const digest = token => createHash('sha256').update(`voice:${token}`).digest('hex');
const recent = new Map(); // id -> request times in the last minute (rate limit)

export function createVoiceDevice(db, { name, snapshot = false } = {}, nowMs = Date.now()) {
  const label = String(name ?? '').replace(/[^\w .-]/g, '').trim().slice(0, 40);
  if (!label) throw new TypeError('A device name is required');
  const active = db.prepare('SELECT COUNT(*) n FROM voice_devices WHERE revoked_at IS NULL AND expires_at > ?').get(new Date(nowMs).toISOString()).n;
  if (active >= V.maxDevices) throw new RangeError(`At most ${V.maxDevices} voice devices; revoke one first`);
  const token = randomBytes(32).toString('base64url');
  const id = `v-${createHash('sha256').update(`id:${token}`).digest('hex').slice(0, 10)}`;
  const scopes = ['control', 'status', ...(snapshot ? ['snapshot'] : [])];
  const createdAt = new Date(nowMs).toISOString(), expiresAt = new Date(nowMs + V.ttlDays * 86_400_000).toISOString();
  db.prepare('INSERT INTO voice_devices (id, name, token_hash, scopes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, label, digest(token), scopes.join(','), createdAt, expiresAt);
  return { id, name: label, token, scopes, createdAt, expiresAt };
}

export function listVoiceDevices(db, nowMs = Date.now()) {
  const now = new Date(nowMs).toISOString();
  return db.prepare('SELECT id, name, scopes, created_at, expires_at, revoked_at, last_seen_at FROM voice_devices ORDER BY created_at').all().map(row => ({
    id: row.id, name: row.name, scopes: row.scopes.split(','), createdAt: row.created_at, expiresAt: row.expires_at, lastSeenAt: row.last_seen_at,
    state: row.revoked_at ? 'REVOKED' : row.expires_at <= now ? 'EXPIRED' : 'ACTIVE' }));
}

export function revokeVoiceDevice(db, id, nowMs = Date.now()) {
  return db.prepare('UPDATE voice_devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(new Date(nowMs).toISOString(), String(id ?? '')).changes > 0;
}

// Authorization: Bearer <token>. Returns { id, name, scopes } or { error } (401 unknown/expired, 429 rate).
export function authenticateVoice(db, header, nowMs = Date.now()) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(String(header ?? ''))?.[1];
  if (!token) return { error: 401 };
  const wanted = Buffer.from(digest(token), 'hex');
  const now = new Date(nowMs).toISOString();
  const rows = db.prepare('SELECT id, name, token_hash, scopes FROM voice_devices WHERE revoked_at IS NULL AND expires_at > ?').all(now);
  const row = rows.find(r => { const stored = Buffer.from(r.token_hash, 'hex'); return stored.length === wanted.length && timingSafeEqual(stored, wanted); });
  if (!row) return { error: 401 };
  const times = (recent.get(row.id) ?? []).filter(t => t > nowMs - 60_000);
  if (times.length >= V.perMinute) return { error: 429 };
  times.push(nowMs); recent.set(row.id, times);
  db.prepare('UPDATE voice_devices SET last_seen_at = ? WHERE id = ?').run(now, row.id);
  return { id: row.id, name: row.name, scopes: row.scopes.split(',') };
}

const ASSETS = [
  [/\b(bitcoin|btc)\b/, 'BTC'], [/\b(ethereum|ether|eth)\b/, 'ETH'], [/\b(solana|sol)\b/, 'SOL'], [/\b(nvidia|nvda|invidia)\b/, 'NVDA'],
  [/\b(apple|aapl)\b/, 'AAPL'], [/\b(tesla|tsla)\b/, 'TSLA'], [/\b(s ?(&|and) ?p|spy|s and p 500|sp500)\b/, 'SPY'], [/\b(nasdaq|qqq)\b/, 'QQQ'],
  [/\bgold\b/, 'GLD'], [/\bdollar\b/, 'UUP'], [/\b(volatility|vix)\b/, 'VIXY'], [/\b(bonds?|treasur(y|ies)|rates)\b/, 'IEF'],
];
const FRAMES = [[/\b(15|fifteen)[ -]?(second|sec)s?\b/, 15], [/\b(1|one)[ -]?(minute|min)s?\b/, 60], [/\b(5|five)[ -]?(minute|min)s?\b/, 300],
  [/\b(15|fifteen)[ -]?(minute|min)s?\b/, 900], [/\b(4|four)[ -]?(hour|hr)s?\b/, 14_400], [/\b(1 |one |an? )?(hour|hourly)\b/, 3600], [/\b(daily|day|1d)\b/, 86_400]];
// Pages need an explicit phrase: "the five minute chart" is a timeframe, not the Charts page.
const ROUTES = [[/\b(radar|cockpit|home|main)\b/, 'radar'], [/\b(charts? page|open (the )?charts?|go to (the )?charts?)\b/, 'charts'], [/\bintelligence\b/, 'intelligence'], [/\bportfolio\b/, 'portfolio'],
  [/\balerts? page\b/, 'alerts'], [/\bcalendar\b/, 'calendar']];
const SPOKEN = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', NVDA: 'Nvidia', AAPL: 'Apple', TSLA: 'Tesla', SPY: 'the S&P 500 ETF', QQQ: 'the Nasdaq ETF',
  GLD: 'the gold ETF', UUP: 'the dollar ETF', VIXY: 'the volatility ETF', IEF: 'the Treasury ETF' };
const FRAME_WORDS = { 15: '15-second', 60: '1-minute', 300: '5-minute', 900: '15-minute', 3600: '1-hour', 14_400: '4-hour', 86_400: 'daily' };

// instruments: what this runtime serves (e.g. BTC-USD, NVDA.IEX, ETH-USD.SIM). scopes: the device's scopes.
export function parseVoice(text, { instruments = [], scopes = ['control'] } = {}) {
  const t = ` ${String(text ?? '').toLowerCase().replace(/[^\w&.' -]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const commands = [], said = [], refused = [];
  const symbol = ASSETS.find(([re]) => re.test(t))?.[1];
  if (symbol) {
    const instrument = instruments.find(i => i.replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '') === symbol);
    if (instrument) { commands.push({ type: 'SELECT_ASSET', value: instrument }); said.push(`showing ${SPOKEN[symbol]}`); }
    else refused.push(`${SPOKEN[symbol]} is not on this terminal`);
  }
  const frame = FRAMES.find(([re]) => re.test(t))?.[1];
  if (frame) { commands.push({ type: 'SELECT_FRAME', value: frame }); said.push(`${FRAME_WORDS[frame]} chart`); }
  const workspace = /\bmacro\b/.test(t) ? 'macro' : /\bnews\b/.test(t) ? 'news' : /\bexecution\b/.test(t) ? 'execution' : null;
  if (workspace) { commands.push({ type: 'SELECT_WORKSPACE', value: workspace }); said.push(`${workspace} layout`); }
  const route = ROUTES.find(([re]) => re.test(t))?.[1];
  if (route && !workspace) { commands.push({ type: 'SELECT_ROUTE', value: route }); said.push(`${route} page`); }
  if (/\b(clear|acknowledge|dismiss) (the )?alerts?\b/.test(t)) { commands.push({ type: 'ACK_ALERTS', value: null }); said.push('alerts cleared'); }
  const sound = /\bsound (on|off)\b|\b(mute|unmute)\b/.exec(t);
  if (sound) { const on = sound[1] === 'on' || sound[2] === 'unmute'; commands.push({ type: 'SOUND', value: on ? 'on' : 'off' }); said.push(`sound ${on ? 'on' : 'off'}`); }
  if (/\b(snapshot|mark (my )?(entry|exit))\b/.test(t)) {
    if (scopes.includes('snapshot')) { commands.push({ type: 'SNAPSHOT', value: null }); said.push('snapshot taken'); }
    else refused.push('this device may not take snapshots');
  }
  const status = /\b(status|how is|how's|what is|what's|price)\b/.test(t);
  return { commands, status, understood: commands.length > 0 || status, refused,
    said: commands.length ? `${said.join(', ')}.`.replace(/^./, c => c.toUpperCase()) : status ? null : `Not understood.${refused.length ? ` ${refused.join('. ')}.` : ''} Try: show bitcoin on the 5 minute chart.` };
}

// A short sentence for Siri to read: price, hour move, spread state, next release. No account or journal data.
export function voiceStatus({ instrument, ticker, spread, nextRelease, alerts = 0, nowMs = Date.now() }) {
  if (!instrument || !ticker || ticker.last === null || ticker.last === undefined) return 'No live price for the selected market yet.';
  const name = SPOKEN[instrument.replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '')] ?? instrument;
  const price = ticker.last.toLocaleString('en-US', { maximumFractionDigits: ticker.last < 10 ? 4 : 2 });
  const move = ticker.change60m === null || ticker.change60m === undefined ? '' : `, ${ticker.change60m >= 0 ? 'up' : 'down'} ${Math.abs(ticker.change60m * 100).toFixed(1)} percent over the hour`;
  const state = ticker.state && !['LIVE', 'SIMULATED'].includes(ticker.state) ? ` (${ticker.state.toLowerCase().replaceAll('_', ' ')})` : '';
  const parts = [`${name} ${price}${move}${state}.`];
  if (ticker.state === 'SIMULATED') parts.push('This is the synthetic development market.');
  if (spread?.state === 'WIDENING') parts.push('Spread is widening.');
  if (nextRelease) {
    const minutes = Math.round((nextRelease.atMs - nowMs) / 60_000);
    parts.push(`Next release: ${nextRelease.title} in ${minutes >= 2880 ? `${Math.round(minutes / 1440)} days` : minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`}.`);
  }
  if (alerts) parts.push(`${alerts} alert${alerts === 1 ? '' : 's'} on screen.`);
  return parts.join(' ');
}
