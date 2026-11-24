import { appendEvidence } from './evidence.js';
import { nowISO, transaction } from './store.js';

const source = 'founder-local-terminal';
const kind = 'WATCHLIST_PREFERENCE';
const assets = new Set(['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'TSLA', 'SPY', 'SPX500', 'MACRO', 'CRYPTO']);

export function watchlistAt(db, cutoff = nowISO()) {
  return db.prepare(`WITH latest AS (
    SELECT instrument,body,row_number() OVER(PARTITION BY instrument ORDER BY first_known_at DESC,rowid DESC) AS rank
    FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? AND processed_at<=?
  ) SELECT instrument FROM latest WHERE rank=1 AND json_extract(body,'$.enabled')=1 ORDER BY instrument`)
    .all(kind, source, cutoff, cutoff).map(row => row.instrument);
}

export function watchlistTags(watchlist) {
  const tags = new Set(watchlist);
  for (const symbol of watchlist) if (symbol.endsWith('-USD')) tags.add(symbol.slice(0, -4));
  return [...tags];
}

export function setWatchlist(db, input, recordedAt = nowISO()) {
  let asset = typeof input?.asset === 'string' ? input.asset.trim().toUpperCase() : '';
  if (['BTC', 'ETH', 'SOL'].includes(asset)) asset += '-USD';
  if (!assets.has(asset) || !['FOLLOW', 'UNFOLLOW'].includes(input?.action)) throw new TypeError('Unknown watchlist asset or action');
  const enabled = input.action === 'FOLLOW';
  return transaction(db, () => {
    const previous = db.prepare(`SELECT id,body FROM evidence WHERE kind=? AND source_id=? AND instrument=?
      ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(kind, source, asset);
    const current = previous && JSON.parse(previous.body);
    if ((current?.enabled ?? false) === enabled) return watchlistAt(db, recordedAt);
    const revision = (current?.revision ?? 0) + 1;
    appendEvidence(db, { kind, source, key: [asset, revision], instrument: asset, receivedAt: recordedAt,
      processedAt: recordedAt, producerVersion: 'GenesisWatchlist/1', rightsProfile: 'founder-private-preference/1',
      lineage: previous ? [previous.id] : [], body: { asset, enabled, revision } });
    return watchlistAt(db, recordedAt);
  });
}
