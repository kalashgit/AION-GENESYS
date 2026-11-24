import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { coinbaseSourceId } from '../radar/sentinel-live.js';
import { providerRights } from '../radar/provider-rights.js';
import { collectFirstObservations, scanClosedMoves } from '../terminal/opportunity-scanner.js';

const frozenBlob = 'fa7b2834695d0614e316842e5ccbd4af9004d6cb';
const upstream = readFileSync(new URL('../terminal/opportunity-scanner.js', import.meta.url));
const blob = createHash('sha1').update(`blob ${upstream.length}\0`).update(upstream).digest('hex');
if (blob !== frozenBlob) throw new Error('PR 89 detector source changed');

const [path, instrument, start, end] = process.argv.slice(2);
const iso = ms => new Date(ms).toISOString();
const startMs = Date.parse(start), endMs = Date.parse(end);
const minuteMs = 60_000, lookbackBars = 72;
if (!path || !providerRights(coinbaseSourceId, 'derive', instrument).allowed ||
    !Number.isFinite(startMs) || !Number.isFinite(endMs) || iso(startMs) !== start || iso(endMs) !== end ||
    endMs <= startMs || endMs - startMs > 72 * 60 * minuteMs || endMs > Date.now()) {
  throw new Error('Expected private Genesis database, authorized instrument and exact UTC start/end within 72 hours');
}

function measure(delays) {
  const sorted = [...delays].sort((a, b) => a - b);
  return { observations: sorted.length,
    medianBarCloseToFirstSeenMs: sorted.length
      ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2 : null };
}

const db = new DatabaseSync(resolve(path), { readOnly: true });
try {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN;');
  if (db.prepare('PRAGMA application_id').get().application_id !== 0x47454e4c) throw new Error('Expected live Genesis evidence');
  const rows = db.prepare(`SELECT body,processed_at FROM evidence WHERE source_id=? AND instrument=? AND kind='BAR_REVISION'
    AND event_at BETWEEN ? AND ? AND processed_at<=? AND json_extract(body,'$.interval_seconds')=60
    AND json_extract(body,'$.closed')=1 ORDER BY processed_at,rowid`)
    .iterate(coinbaseSourceId, instrument, iso(startMs - (lookbackBars + 1) * minuteMs), end, end);
  const heads = new Map(), baselineDelays = [];
  let latestStart = -Infinity;
  let screenedAtLiveCutoff = 0;
  let previousRegistry = {};
  for (const row of rows) {
    const bar = JSON.parse(row.body), t = bar.start_ts * 1000, asOfMs = Date.parse(row.processed_at);
    const first = heads.get(t)?.first_observed_ms ?? asOfMs;
    heads.set(t, {
      t, o: bar.open, h: bar.high, l: bar.low, c: bar.close, v: bar.volume,
      provider: coinbaseSourceId, instrument, priceBasis: 'TRADE_LAST',
      // The baseline expects a closed input. Venue coverage is still provisional.
      finalized: true, first_observed_ms: first, received_ms: asOfMs,
      eligible: bar.quality === 'PROVISIONAL_CONTIGUOUS_IDS',
    });
    if (t <= latestStart) continue;
    latestStart = t;
    const oldest = t - lookbackBars * minuteMs;
    for (const previous of heads.keys()) if (previous < oldest) heads.delete(previous);
    const candles = [];
    for (let candidate = t; candidate >= oldest && heads.get(candidate)?.eligible; candidate -= minuteMs) {
      candles.push(heads.get(candidate));
    }
    if (candles.length < 2) continue;
    const scan = scanClosedMoves({
      provider: coinbaseSourceId, instrument, assetClass: 'CRYPTO', priceBasis: 'TRADE_LAST',
      timeframeSeconds: 60, asOfMs, candles: candles.reverse(), lookbackBars,
    });
    const result = collectFirstObservations(previousRegistry, [scan]);
    previousRegistry = result.registry;
    if (asOfMs < startMs) continue;
    screenedAtLiveCutoff++;
    for (const alert of result.newObservations) baselineDelays.push(alert.firstEligibleObservationMs - scan.sourceEndMs);
  }
  const revised = db.prepare(`SELECT event_at,first_known_at FROM evidence WHERE source_id=? AND instrument=?
    AND kind='EPISODE_REVISION' AND first_known_at BETWEEN ? AND ? AND processed_at<=?
    AND json_extract(body,'$.revision')=1 AND json_extract(body,'$.state')='DEVELOPING'`)
    .all(coinbaseSourceId, instrument, start, end, end);
  const sentinelDelays = revised.map(row => Date.parse(row.first_known_at) - Date.parse(row.event_at));
  console.log(JSON.stringify({
    instrument, start, end, frozenBlob, screenedAtLiveCutoff,
    baseline: measure(baselineDelays), sentinel: measure(sentinelDelays),
    acceptance: 'DIAGNOSTIC_ONLY_INDEPENDENT_EVENT_LABELS_AND_MATCHED_ALERT_BURDEN_PENDING',
  }, null, 2));
  db.exec('COMMIT');
} finally { db.close(); }
