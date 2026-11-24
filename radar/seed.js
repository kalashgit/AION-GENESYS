import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase } from './migrate.js';
import { appendRecord, hash, transaction } from './store.js';

export function seedSynthetic(db) {
  const at = '2026-01-01T00:01:00.000Z';
  return transaction(db, () => ({
    episodes: appendRecord(db, 'episodes', {
      row_id: 'synthetic-btc:1', id: 'synthetic-btc', revision: 1,
      recorded_at: at, observed_at: at, start_at: '2026-01-01T00:00:00.000Z', end_at: null,
      status: 'active', source_id: 'synthetic', source_item_id: 'dummy-btc-move',
      instrument: 'BTC-USD', price_change_pct: 3, start_price: 100, end_price: 103,
      threshold_pct: 2, resolve_pct: 1,
    }),
    events: appendRecord(db, 'events', {
      row_id: 'synthetic-event:1', id: 'synthetic-event', revision: 1,
      recorded_at: at, published_at: at, status: 'unverified', source_id: 'synthetic',
      source_item_id: 'dummy-headline', summary: 'SYNTHETIC: dummy regulator headline for testing only',
      url: 'https://example.invalid/dummy', instrument_tags: JSON.stringify(['BTC', 'crypto']),
      content_hash: hash('dummy-headline'),
    }),
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // Keep made-up observations out of the default live database.
  const db = openDatabase(process.env.RADAR_DB || 'data/demo.sqlite');
  console.log(JSON.stringify({ synthetic: true, ...seedSynthetic(db) }));
  db.close();
}
