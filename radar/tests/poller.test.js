import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDatabase } from '../migrate.js';
import { fetchPublicFeed, pollOnce } from '../poller.js';
import { SOURCES } from '../config.js';

const candles = readFileSync(new URL('./fixtures/coinbase.json', import.meta.url), 'utf8');
const news = readFileSync(new URL('./fixtures/fed.xml', import.meta.url), 'utf8');

test('poller uses only free public allowlisted URLs and enforces persisted polling intervals', async () => {
  const db = openDatabase(':memory:');
  let calls = 0;
  const fetchImpl = async (url, options) => {
    calls++;
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, undefined);
    return new Response(url.includes('coinbase') ? candles : news);
  };
  try {
    const nowMs = Date.now();
    const first = await pollOnce(db, { fetchImpl, nowMs });
    assert.equal(first.length, 2);
    assert.ok(first.every(result => result.status === 'ok'));
    assert.deepEqual(await pollOnce(db, { fetchImpl, nowMs: nowMs + 1000 }), []);
    assert.equal(calls, 2);
    await pollOnce(db, { fetchImpl, nowMs: nowMs + 61_000 });
    assert.equal(calls, 3);
    const repeated = await pollOnce(db, { fetchImpl, force: true });
    assert.ok(repeated.every(result => result.inserted === 0));
    assert.throws(() => db.exec('DELETE FROM source_polls'), /append-only/);
  } finally { db.close(); }
});

test('market failure does not block news and never deletes previously ingested records', async () => {
  const db = openDatabase(':memory:');
  try {
    const results = await pollOnce(db, { fetchImpl: async url => new Response(url.includes('coinbase') ? 'rate limited' : news, { status: url.includes('coinbase') ? 429 : 200 }) });
    assert.deepEqual(results.map(r => r.status), ['error', 'ok']);
    assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 2);
    assert.equal(db.prepare('SELECT count(*) AS n FROM candles').get().n, 0);
    const malformed = await pollOnce(db, { force: true, fetchImpl: async () => new Response('broken') });
    assert.ok(malformed.every(result => result.status === 'error'));
    assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 2);
  } finally { db.close(); }
});

test('transport rejects foreign URLs and oversized responses', async () => {
  await assert.rejects(fetchPublicFeed('https://paid.example/feed'), /not allowlisted/);
  await assert.rejects(fetchPublicFeed(SOURCES[0].url, { fetchImpl: async () => new Response('x'.repeat(2_000_001)) }), /2 MB/);
});

test('market requests cover exactly 300 closed minutes and reject arbitrary query parameters', async () => {
  const { marketFeedUrl } = await import('../poller.js');
  const nowMs = Date.parse('2026-01-02T12:34:45Z');
  const url = new URL(marketFeedUrl(nowMs));
  assert.equal(url.searchParams.get('end'), '2026-01-02T12:33:00.000Z');
  assert.equal(url.searchParams.get('start'), '2026-01-02T07:34:00.000Z');
  assert.equal(await fetchPublicFeed(url.href, { fetchImpl: async () => new Response('[]') }), '[]');
  url.searchParams.set('api_key', 'forbidden');
  await assert.rejects(fetchPublicFeed(url.href), /not allowlisted/);
});

test('Coinbase approval permits bounded observation only and strips transport errors', async () => {
  const { providerRights } = await import('../provider-rights.js');
  const { observeCoinbase } = await import('../poller.js');
  assert.equal(providerRights('coinbase-btc-usd', 'observe', 'BTC-USD').allowed, true);
  for (const purpose of ['retain', 'derive', 'private_display', 'ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write']) {
    assert.equal(providerRights('coinbase-btc-usd', purpose, 'BTC-USD').allowed, false);
  }
  assert.equal(providerRights('coinbase-btc-usd', 'observe', 'ETH-USD').allowed, false);
  assert.equal(providerRights('unknown', 'observe', 'BTC-USD').allowed, false);
  const result = await observeCoinbase({ nowMs: Date.parse('2026-01-03T00:00:00Z'), fetchImpl: async (url, options) => {
    assert.equal(new URL(url).hostname, 'api.exchange.coinbase.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, undefined);
    return new Response(candles);
  } });
  assert.deepEqual(result, { provider: 'coinbase-btc-usd', purpose: 'observe', status: 'OBSERVED', closed_rows: 4, retained: false, displayed: false });
  const error = await observeCoinbase({ fetchImpl: async () => { throw new Error('sensitive proxy configuration'); } });
  assert.deepEqual(error, { provider: 'coinbase-btc-usd', purpose: 'observe', status: 'UNAVAILABLE' });
  const rateLimited = await observeCoinbase({ fetchImpl: async () => new Response('', { status: 429 }) });
  assert.equal(rateLimited.http_status, 429);
});
