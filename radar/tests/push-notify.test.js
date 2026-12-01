import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PUSH, createNotifier, pushText, readNotifyConfig } from '../push-notify.js';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';

const TOPIC = 'genesis-abcdefghijklmnopqrstuvwx';
const config = (detail = 'minimal') => readNotifyConfig({ GENESIS_NOTIFY_TOPIC: TOPIC, GENESIS_NOTIFY_DETAIL: detail });

test('notification text comes from the alert key only: minimal by default, named without numbers', () => {
  assert.equal(pushText({ zone: 'market', key: 'spread:BTC-USD' }), 'Market alert on the TV');
  assert.equal(pushText({ zone: 'market', key: 'spread:BTC-USD' }, 'named'), 'Market · BTC-USD · spread widening');
  assert.equal(pushText({ zone: 'market', key: 'macro:UUP' }, 'named'), 'Market · UUP · unusual macro move');
  assert.equal(pushText({ zone: 'catalyst', key: 'release:Employment Situation:1764851400000' }, 'named'), 'Catalyst · release soon: Employment Situation');
  assert.equal(pushText({ zone: 'risk', key: 'tilt' }, 'named'), 'Risk · your tilt limit');
  assert.equal(pushText({ zone: 'catalyst', key: 'news:abc123' }, 'named'), 'Catalyst · Tier-1 official release');
  assert.equal(pushText({ zone: 'market', key: 'spread:<script>' }, 'named'), 'Market · spread widening', 'an odd symbol is dropped, not sent');
  assert.equal(pushText({ zone: 'nowhere', key: 'tilt' }, 'named'), null);
  for (const key of ['spread:BTC-USD', 'macro:UUP', 'tilt', 'feed']) assert.doesNotMatch(pushText({ zone: 'market', key }, 'named'), /\d/, 'no numbers ever');
});

test('configuration: a random topic and an https origin are required', () => {
  assert.equal(readNotifyConfig({}).problem, 'NOT_CONFIGURED');
  assert.equal(readNotifyConfig({ GENESIS_NOTIFY_TOPIC: 'short' }).problem, 'TOPIC_INVALID');
  assert.equal(readNotifyConfig({ GENESIS_NOTIFY_TOPIC: TOPIC, GENESIS_NOTIFY_URL: 'http://ntfy.sh' }).problem, 'SERVER_NOT_HTTPS_ORIGIN');
  assert.equal(readNotifyConfig({ GENESIS_NOTIFY_TOPIC: TOPIC }).server, 'https://ntfy.sh');
});

test('only warnings and critical alerts are pushed, once per 30 minutes per alert, at most 6 an hour, with receipts', async () => {
  const db = openDatabase(':memory:');
  const calls = [];
  let now = Date.parse('2026-12-01T15:00:00Z');
  const n = createNotifier({ db, config: config('named'), clock: () => now, fetchImpl: async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200 }; } });
  assert.equal((await n.notify({ zone: 'market', key: 'spread:BTC-USD', level: 'info' })).outcome, 'NOT_PUSHED_LEVEL');
  assert.equal((await n.notify({ zone: 'market', key: 'spread:BTC-USD', level: 'warn' })).outcome, 'SENT');
  assert.equal(calls[0].url, `https://ntfy.sh/${TOPIC}`);
  assert.equal(calls[0].init.body, 'Market · BTC-USD · spread widening');
  assert.deepEqual(calls[0].init.headers, { Title: 'Genesis', Priority: '4', Tags: 'bell' });
  assert.equal((await n.notify({ zone: 'market', key: 'spread:BTC-USD', level: 'warn' })).outcome, 'REPEAT_SUPPRESSED');
  for (let i = 0; i < 5; i += 1) await n.notify({ zone: 'market', key: `macro:X${i}`, level: 'critical' });
  assert.equal((await n.notify({ zone: 'risk', key: 'tilt', level: 'critical' })).outcome, 'HOURLY_CAP');
  assert.equal(n.status().sentLastHour, PUSH.perHour);
  now += 3_600_001;
  assert.equal((await n.notify({ zone: 'risk', key: 'tilt', level: 'critical' })).outcome, 'SENT');
  assert.equal(calls.at(-1).init.headers.Priority, '5');
  const receipts = db.prepare("SELECT body FROM evidence WHERE kind='PUSH_DELIVERY'").all().map(r => JSON.parse(r.body));
  assert.ok(receipts.length >= 8);
  assert.ok(receipts.every(r => !('text' in r)), 'receipts never store the text');
  const failing = createNotifier({ config: config(), fetchImpl: async () => ({ ok: false, status: 429 }) });
  assert.equal((await failing.notify({ zone: 'system', key: 'feed', level: 'warn' })).outcome, 'FAILED');
  assert.equal(failing.status().lastError, 'HTTP_429');
  assert.equal((await createNotifier({ config: readNotifyConfig({}) }).notify({ zone: 'system', key: 'feed', level: 'warn' })).outcome, 'NOT_CONFIGURED');
});

test('the notify routes are TV-only and need their header; without a topic nothing is sent', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [], notifier: createNotifier({ config: readNotifyConfig({}) }) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(`${base}/api/notify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403);
    const r = await (await fetch(`${base}/api/notify`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'notify' },
      body: JSON.stringify({ zone: 'market', key: 'spread:BTC-USD', level: 'warn' }) })).json();
    assert.equal(r.outcome, 'NOT_CONFIGURED');
    assert.equal((await (await fetch(`${base}/api/health`)).json()).notify.enabled, false);
  } finally { server.close(); db.close(); }
  const { createPairing, guardRemote } = await import('../pairing.js');
  const remote = guardRemote(createPairing(), { method: 'POST', socket: { remoteAddress: '192.168.1.40' }, headers: {} }, new URL('http://tv/api/notify'));
  assert.equal(remote.allowed, false, 'a phone or watch cannot trigger notifications');
});
