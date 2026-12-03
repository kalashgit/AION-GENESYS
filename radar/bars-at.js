// Sweep 9 (REPLAY): the closed bars Genesis knew at a past moment, from the append-only evidence store.
//
// sentinel_bar_heads holds the newest revision of every bar. At a cutoff T a bar is shown only if a closed revision of it
// was first known at or before T; when the newest revision arrived after T (a correction, or a late backfill), the walk
// goes back through the deterministic revision ids (BAR_REVISION, source, [instrument, frame, start, revision]) to the
// revision that was current at T. A bar first stored after T is left out, so history backfilled later never appears in a
// replay of an earlier moment. Same row shape as the live chart views.
import { evidenceId } from './evidence.js';

const MAX_LIMIT = 5000;
const iso = ms => new Date(ms).toISOString();

export function barsAt(db, instrument, seconds, asOfMs, { limit = 350, includeLineage = false } = {}) {
  if (!Number.isSafeInteger(asOfMs)) throw new TypeError('asOfMs must be an integer time');
  const cutoff = iso(asOfMs);
  const count = Math.max(1, Math.min(MAX_LIMIT, Math.trunc(limit) || 350));
  const revisionOf = db.prepare('SELECT id, body, first_known_at FROM evidence WHERE id = ?');
  // Slack for bars skipped because they were not yet known (corrections are rare; late backfills come in runs).
  const heads = db.prepare(`SELECT b.start_ms, b.revision, e.id, e.source_id, e.body, e.first_known_at FROM sentinel_bar_heads b
    JOIN evidence e ON e.id = b.evidence_id WHERE b.instrument = ? AND b.timeframe = ? AND b.start_ms + ? <= ?
    ORDER BY b.start_ms DESC LIMIT ?`).all(instrument, seconds, seconds * 1000, asOfMs, count * 2 + 50);
  const out = [];
  for (const head of heads) {
    let row = head, revision = head.revision;
    while (row && row.first_known_at > cutoff && revision > 1) {
      revision -= 1;
      row = revisionOf.get(evidenceId('BAR_REVISION', head.source_id, [instrument, seconds, head.start_ms, revision]));
    }
    if (!row || row.first_known_at > cutoff) continue; // not known yet at the cutoff
    const body = JSON.parse(row.body);
    if (body.closed !== true && body.closed !== 1) continue;
    if (body.open === null || body.open === undefined) continue; // a voided equity bar has no prices
    const { start_ts, interval_seconds, open, high, low, close, volume, quality } = body;
    out.push({ ...body, start_ts, interval_seconds, open, high, low, close, volume, quality, revision: body.revision ?? revision,
      knownAt: row.first_known_at, ...(includeLineage ? { evidenceId: row.id } : {}) });
    if (out.length >= count) break;
  }
  return out.reverse();
}

// What a replay can cover: the span of stored closed bars and the markets that have them.
export function replaySpan(db) {
  const span = db.prepare(`SELECT min(first_known_at) AS first, max(first_known_at) AS last FROM evidence WHERE kind = 'BAR_REVISION'`).get();
  const markets = db.prepare('SELECT DISTINCT instrument FROM sentinel_bar_heads ORDER BY instrument').all().map(row => row.instrument);
  return { first: span?.first ?? null, last: span?.last ?? null, markets };
}
