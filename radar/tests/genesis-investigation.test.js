import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { coinbaseSourceId, normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

test('the investigation route serves a grounded synthesis in live mode, abstains on thin data and is absent in fixture mode', async () => {
  const db = openDatabase(':memory:');
  const epoch = Date.parse('2026-11-24T12:00:00Z');
  let id = 1;
  for (let minute = 0; minute < 30; minute += 1) {
    const batch = [5_000, 35_000].map(offset => {
      const ms = minute * 60_000 + offset;
      const raw = { trade_id: id, time: new Date(epoch + ms).toISOString(), price: (90_000 * Math.exp(0.0008 * minute)).toFixed(2), size: '0.01', sequence: id + 10, product_id: 'BTC-USD' };
      id += 1;
      return normalizeCoinbaseTrade(raw, 'BTC-USD', epoch + ms + 5, 'WS_MATCHES');
    });
    persistSentinelTrades(db, 'BTC-USD', batch, batch[1].receivedMs + 1);
    db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, 'ok', ?, 2)")
      .run(`${coinbaseSourceId}:BTC-USD`, new Date(epoch + minute * 60_000 + 50_000).toISOString(), new Date(epoch + minute * 60_000).toISOString());
  }
  const live = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, fixtureMode: false, officialSources: [] });
  const synthetic = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  for (const server of [live, synthetic]) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); }
  try {
    const base = `http://127.0.0.1:${live.address().port}/api/genesis/investigation`;
    const response = await fetch(`${base}?instrument=BTC-USD`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.model, 'genesis-synthesis/1');
    assert.equal(body.stance, 'ABSTAIN', 'thirty minutes cannot fill the 5-minute primary frame');
    assert.match(body.stanceReason, /PRIMARY_FRAME_NEEDS_52_BARS/);
    assert.ok(body.freshness.some(f => f.frame === 60 && f.bars > 0));
    assert.equal((await fetch(`${base}?instrument=bad%20name`)).status, 400);
    assert.equal((await fetch(`${base}?instrument=NVDA.IEX`)).status, 400, 'equities are absent without the Alpaca worker');
    assert.equal((await fetch(`http://127.0.0.1:${synthetic.address().port}/api/genesis/investigation?instrument=BTC-USD`)).status, 404);
  } finally { for (const server of [live, synthetic]) server.close(); db.close(); }
});
