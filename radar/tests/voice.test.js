import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { VOICE, authenticateVoice, createVoiceDevice, listVoiceDevices, parseVoice, revokeVoiceDevice, voiceStatus } from '../voice.js';
import { createPairing, guardRemote, validCommand } from '../pairing.js';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const bearer = token => `Bearer ${token}`;

test('voice tokens: shown once, stored hashed, revocable, expiring, rate limited, at most four devices', () => {
  const db = openDatabase(':memory:');
  const device = createVoiceDevice(db, { name: 'iPhone' }, NOW);
  assert.match(device.token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(device.scopes, ['control', 'status']);
  const stored = db.prepare('SELECT token_hash FROM voice_devices').get().token_hash;
  assert.notEqual(stored, device.token); assert.equal(stored.includes(device.token), false, 'only the hash is stored');
  assert.equal(authenticateVoice(db, bearer(device.token), NOW).id, device.id);
  assert.equal(authenticateVoice(db, bearer('x'.repeat(43)), NOW).error, 401);
  assert.equal(authenticateVoice(db, device.token, NOW).error, 401, 'the Bearer scheme is required');
  assert.equal(authenticateVoice(db, bearer(device.token), NOW + (VOICE.ttlDays + 1) * 86_400_000).error, 401, 'expired');
  for (let i = 1; i < VOICE.perMinute; i += 1) authenticateVoice(db, bearer(device.token), NOW + i);
  assert.equal(authenticateVoice(db, bearer(device.token), NOW + 100).error, 429);
  assert.equal(revokeVoiceDevice(db, device.id, NOW), true);
  assert.equal(authenticateVoice(db, bearer(device.token), NOW + 120_000).error, 401, 'revoked');
  for (let i = 0; i < VOICE.maxDevices; i += 1) createVoiceDevice(db, { name: `d${i}` }, NOW);
  assert.throws(() => createVoiceDevice(db, { name: 'one too many' }, NOW), /At most 4/);
  assert.equal(listVoiceDevices(db, NOW).filter(d => d.state === 'REVOKED').length, 1);
  assert.equal(createVoiceDevice(openDatabase(':memory:'), { name: 'watch', snapshot: true }, NOW).scopes.includes('snapshot'), true);
});

test('phrases map to fixed view commands; unknown is answered, never guessed; snapshot needs its own permission', () => {
  const instruments = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA.IEX', 'SPY.IEX'];
  const a = parseVoice('Show bitcoin on the five minute chart', { instruments });
  assert.deepEqual(a.commands, [{ type: 'SELECT_ASSET', value: 'BTC-USD' }, { type: 'SELECT_FRAME', value: 300 }]);
  assert.equal(a.said, 'Showing Bitcoin, 5-minute chart.');
  assert.deepEqual(parseVoice('nvidia macro layout', { instruments }).commands, [{ type: 'SELECT_ASSET', value: 'NVDA.IEX' }, { type: 'SELECT_WORKSPACE', value: 'macro' }]);
  assert.deepEqual(parseVoice('S&P 500 on the 15 minute', { instruments }).commands, [{ type: 'SELECT_ASSET', value: 'SPY.IEX' }, { type: 'SELECT_FRAME', value: 900 }]);
  assert.deepEqual(parseVoice('clear alerts and sound off', { instruments }).commands, [{ type: 'ACK_ALERTS', value: null }, { type: 'SOUND', value: 'off' }]);
  const tesla = parseVoice('show tesla', { instruments });
  assert.equal(tesla.understood, false); assert.match(tesla.said, /Tesla is not on this terminal/);
  const snap = parseVoice('mark my entry', { instruments });
  assert.deepEqual(snap.commands, []); assert.match(snap.said, /may not take snapshots/);
  assert.deepEqual(parseVoice('mark my entry', { instruments, scopes: ['control', 'snapshot'] }).commands, [{ type: 'SNAPSHOT', value: null }]);
  assert.equal(parseVoice('what is the status', { instruments }).status, true);
  assert.match(parseVoice('banana', { instruments }).said, /^Not understood/);
  assert.equal(parseVoice('show me today', { instruments }).commands.length, 0, '"today" is not "day"');
});

test('the status sentence reads price, hour move and next release, and says when the market is synthetic', () => {
  const said = voiceStatus({ instrument: 'BTC-USD', ticker: { last: 90123.45, change60m: 0.0042, state: 'LIVE' }, spread: { state: 'WIDENING' },
    nextRelease: { title: 'FOMC statement', atMs: NOW + 8 * 86_400_000 }, nowMs: NOW });
  assert.equal(said, 'Bitcoin 90,123.45, up 0.4 percent over the hour. Spread is widening. Next release: FOMC statement in 8 days.');
  assert.match(voiceStatus({ instrument: 'ETH-USD.SIM', ticker: { last: 4000, change60m: -0.01, state: 'SIMULATED' }, nowMs: NOW }), /synthetic development market/);
  assert.equal(voiceStatus({ instrument: 'X', ticker: null }), 'No live price for the selected market yet.');
});

test('pairing: voice may reach only its two routes from the home network; phones may not press snapshot', () => {
  const pairing = createPairing();
  const remote = (method, path) => guardRemote(pairing, { method, socket: { remoteAddress: '192.168.1.30' }, headers: {} }, new URL(`http://tv${path}`));
  assert.equal(remote('POST', '/api/voice/command').allowed, true);
  assert.equal(remote('GET', '/api/voice/status').allowed, true);
  assert.equal(remote('GET', '/api/voice/devices').allowed, false, 'managing voice devices is TV-only');
  assert.equal(remote('POST', '/api/journal/snapshot').allowed, false);
  assert.equal(validCommand('SELECT_WORKSPACE', 'macro'), true);
  assert.equal(validCommand('SELECT_WORKSPACE', 'casino'), false);
  assert.equal(pairing.enqueue('SNAPSHOT', null, 'voice:v-1'), true);
  assert.equal(pairing.enqueue('SNAPSHOT', null, 'phone'), false, 'only voice sources enqueue directly');
  assert.deepEqual(pairing.drain().map(c => c.type), ['SNAPSHOT']);
});

test('voice routes: device created on the TV, command queued for the TV page, status read; tokens required', async () => {
  const { createDevelopmentMarket } = await import('../development-market.js');
  const db = openDatabase(':memory:');
  const server = createApp(db, { mode: 'DEVELOPMENT', development: createDevelopmentMarket({ clock: () => Date.now() }), fixtureMode: false, officialSources: [] });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const device = await (await fetch(`${base}/api/voice/devices`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'voice-device' }, body: JSON.stringify({ name: 'iPhone' }) })).json();
    assert.match(device.token, /^[A-Za-z0-9_-]{43}$/);
    const say = text => fetch(`${base}/api/voice/command`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: bearer(device.token) }, body: JSON.stringify({ text }) });
    assert.equal((await fetch(`${base}/api/voice/command`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"text":"show bitcoin"}' })).status, 401);
    const response = await say('show ethereum on the one hour chart, macro');
    assert.equal(response.status, 202);
    const body = await response.json();
    assert.equal(body.said, 'Showing Ethereum, 1-hour chart, macro layout.');
    const queued = await (await fetch(`${base}/api/pairing/commands?selected=ETH-USD.SIM`)).json();
    assert.deepEqual(queued.commands.map(c => [c.type, c.value]), [['SELECT_ASSET', 'ETH-USD.SIM'], ['SELECT_FRAME', 3600], ['SELECT_WORKSPACE', 'macro']]);
    const status = await (await fetch(`${base}/api/voice/status`, { headers: { authorization: bearer(device.token) } })).json();
    assert.match(status.said, /^Ethereum [\d,.]+.*synthetic development market/);
    assert.equal(status.instrument, 'ETH-USD.SIM'); assert.ok(status.last > 0); assert.equal(status.state, 'SIMULATED');
    assert.ok(status.nextRelease === null || Number.isInteger(status.nextRelease.inMinutes), 'short fields for a watch screen');
    assert.equal((await (await say('mark my entry')).json()).refused[0], 'this device may not take snapshots');
  } finally { server.close(); db.close(); }
});

test('a timeframe phrase never moves the page; an explicit page phrase does', () => {
  assert.deepEqual(parseVoice('open the charts page', { instruments: [] }).commands, [{ type: 'SELECT_ROUTE', value: 'charts' }]);
  assert.equal(parseVoice('bitcoin daily chart', { instruments: ['BTC-USD'] }).commands.some(c => c.type === 'SELECT_ROUTE'), false);
});
