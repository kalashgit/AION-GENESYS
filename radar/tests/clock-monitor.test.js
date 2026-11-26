// S02 clock uncertainty: the host clock is measured against a provider's time by round trip, recorded and reported; the
// intake tolerance is a fixed versioned constant that measurement never changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { openDatabase } from '../migrate.js';
import { loadConfig } from '../config.js';
import { createApp } from '../server.js';
import { HOST_CLOCK_TOLERANCE_MS } from '../clock-tolerance.js';
import { CLOCK_MONITOR, clockState, createClockMonitor, estimateOffset } from '../clock-monitor.js';

test('the offset comes from the shortest round trip; positive means the host is behind the provider', () => {
  const estimate = estimateOffset([
    { t0: 1000, t1: 1400, providerMs: 3700 },   // 400 ms round trip
    { t0: 2000, t1: 2060, providerMs: 4454 },   // 60 ms: best; midpoint 2030, provider 2424 ahead
    { t0: 3000, t1: 2990, providerMs: 9999 },   // impossible order: ignored
  ]);
  assert.deepEqual(estimate, { behindMs: 2424, uncertaintyMs: 30, samples: 2 });
  assert.equal(estimateOffset([]), null);
});

test('states: within, near and beyond the fixed tolerance, a host far ahead, unmeasured', () => {
  assert.equal(HOST_CLOCK_TOLERANCE_MS, 8000);
  assert.equal(clockState({ behindMs: 2424, uncertaintyMs: 30 }), 'OK');
  assert.equal(clockState({ behindMs: 5200, uncertaintyMs: 40 }), 'NEAR_TOLERANCE');
  assert.equal(clockState({ behindMs: 7990, uncertaintyMs: 40 }), 'EXCEEDS_TOLERANCE', 'uncertainty counts against the bound');
  assert.equal(clockState({ behindMs: -12_000, uncertaintyMs: 50 }), 'HOST_AHEAD');
  assert.equal(clockState(null), 'UNMEASURED');
});

test('a measurement is recorded as evidence with the reference and the unchanged tolerance; failures record nothing', async () => {
  const db = openDatabase(':memory:');
  let now = Date.parse('2026-11-26T20:00:00.000Z');
  const clock = () => { now += 30; return now; };
  const provider = () => now + 15 + 2424; // provider stamps mid-flight, 2.424 s ahead of the host
  const ok = async url => {
    assert.equal(url, CLOCK_MONITOR.url, 'only the fixed reference URL is ever requested');
    const stamp = provider();
    return { ok: true, json: async () => ({ iso: new Date(stamp).toISOString(), epoch: stamp / 1000 }) };
  };
  const monitor = createClockMonitor({ db, fetchImpl: ok, clock });
  const result = await monitor.measure();
  assert.equal(result.state, 'OK');
  assert.equal(result.behindMs, 2424);
  assert.equal(result.uncertaintyMs, 15);
  assert.equal(result.toleranceMs, HOST_CLOCK_TOLERANCE_MS);
  const rows = db.prepare("SELECT body FROM evidence WHERE kind='HOST_CLOCK_OBSERVATION'").all();
  assert.equal(rows.length, 1);
  assert.equal(JSON.parse(rows[0].body).reference, CLOCK_MONITOR.url);

  const failing = createClockMonitor({ db, fetchImpl: async () => ({ ok: false, status: 503 }), clock });
  const failed = await failing.measure();
  assert.equal(failed.state, 'UNMEASURED');
  assert.equal(failed.lastError, 'HTTP_503');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM evidence WHERE kind='HOST_CLOCK_OBSERVATION'").get().n, 1);
  db.close();
});

test('/api/health reports the clock when the monitor runs', async () => {
  const db = openDatabase(':memory:');
  const config = { ...loadConfig({}), fixtureMode: true, clockMonitor: { status: () => ({ state: 'OK', behindMs: 2424, uncertaintyMs: 30, toleranceMs: 8000 }) } };
  const server = createApp(db, config);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { port } = server.address();
    const body = await new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/api/health', headers: { Host: `127.0.0.1:${port}` } }, res => {
        let text = ''; res.on('data', c => { text += c; }); res.on('end', () => resolve(JSON.parse(text)));
      }).on('error', reject).end();
    });
    assert.deepEqual(body.clock, { state: 'OK', behindMs: 2424, uncertaintyMs: 30, toleranceMs: 8000 });
  } finally { server.close(); db.close(); }
});
