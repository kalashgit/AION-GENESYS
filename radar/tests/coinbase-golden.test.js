// Exact Coinbase regression guard (issue #105): a fixed trade script through the real Sentinel path must
// produce byte-identical evidence, bar heads and episodes before and after any provider-neutral refactor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openDatabase } from '../migrate.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const epoch = Date.parse('2026-11-24T12:00:00Z');
// Quiet range, a volume-supported break, a reversal, a fade and a trade-id gap: every detector branch runs.
const script = [];
let id = 0;
for (let minute = 0; minute < 22; minute += 1) script.push([++id, minute, minute % 2 ? '100.20' : '100.00', '0.001']);
script.push([++id, 22, '101.70', '0.004'], [++id, 23, '104.50', '0.004'], [++id, 24, '100.10', '0.002'], [++id, 25, '100.30', '0.001']);
id += 5;
script.push([++id, 27, '100.30', '0.001'], [++id, 28, '103.60', '0.003'], [++id, 29, '103.70', '0.001'], [id + 1, 30, '103.70', '0.001']);

export function coinbaseGoldenDigest() {
  const db = openDatabase(':memory:');
  try {
    for (const [tradeId, minute, price, size] of script) {
      const ms = minute * 60_000 + 5_000;
      const trade = normalizeCoinbaseTrade({ trade_id: tradeId, time: new Date(epoch + ms).toISOString(), price, size, sequence: tradeId + 99, product_id: 'BTC-USD' },
        'BTC-USD', epoch + ms + 1, 'WS_MATCHES');
      persistSentinelTrades(db, 'BTC-USD', [trade], epoch + ms + 2);
    }
    const hash = createHash('sha256');
    for (const row of db.prepare('SELECT id,kind,source_id,instrument,event_at,published_at,received_at,first_known_at,processed_at,rights_profile,producer_version,lineage,body FROM evidence ORDER BY rowid').all()) {
      hash.update(JSON.stringify(Object.values(row)));
    }
    for (const row of db.prepare('SELECT * FROM episodes ORDER BY rowid').all()) hash.update(JSON.stringify(Object.values(row)));
    for (const row of db.prepare('SELECT * FROM sentinel_bar_heads ORDER BY instrument,timeframe,start_ms').all()) hash.update(JSON.stringify(Object.values(row)));
    return { digest: hash.digest('hex'), evidence: db.prepare('SELECT count(*) AS n FROM evidence').get().n, episodes: db.prepare('SELECT count(*) AS n FROM episodes').get().n };
  } finally { db.close(); }
}

// Recorded at e9d47ef (before any #105 change) with this exact script.
const GOLDEN = process.env.GENESIS_PRINT_GOLDEN ? null : '0a5ec846b6706559f2b0c28afa6e7c62a2cb62d874afecccc56f03c9bc906e5b';

test('the Coinbase Sentinel path is byte-identical to the recorded golden run', () => {
  const result = coinbaseGoldenDigest();
  if (GOLDEN === null) { console.log(JSON.stringify(result)); return; }
  assert.ok(result.episodes >= 2, 'the script exercises episodes');
  assert.equal(result.digest, GOLDEN);
});
