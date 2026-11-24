import { statfsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { marketPollFreshnessMs } from '../radar/coinbase-stream.js';
import { coinbaseSourceId } from '../radar/sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';

const [file, startedAt, inspectedAt = new Date().toISOString()] = process.argv.slice(2);
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const durationMs = 72 * 60 * 60 * 1000;
if (!file || !validTime(startedAt) || !validTime(inspectedAt) || inspectedAt <= startedAt || Date.parse(inspectedAt) > Date.now()) {
  throw new Error('Expected private Genesis database, ISO UTC start and optional inspection time after start');
}
const dueMs = Date.parse(startedAt) + durationMs;
const stopMs = Math.min(dueMs, Date.parse(inspectedAt));
const cutoff = new Date(stopMs).toISOString();
const path = resolve(file);
const db = new DatabaseSync(path, { readOnly: true });

function marketResult(instrument) {
  const pollSource = `${coinbaseSourceId}:${instrument}`;
  const polls = db.prepare(`SELECT recorded_at,status FROM source_polls WHERE source_id=? AND recorded_at BETWEEN ? AND ?
    ORDER BY recorded_at,id`).iterate(pollSource, startedAt, cutoff);
  let last = Date.parse(startedAt), maxPollGapMs = 0;
  let lastHealthy = last, ok = 0, errors = 0, firstOkAt = null, lastOkAt = null;
  let longestHealthyGap = { intervalFrom: startedAt, intervalTo: startedAt, durationMs: 0 };
  const checkGap = end => {
    const durationMs = end - lastHealthy;
    if (durationMs > longestHealthyGap.durationMs) {
      longestHealthyGap = { intervalFrom: new Date(lastHealthy).toISOString(), intervalTo: new Date(end).toISOString(), durationMs };
    }
  };
  for (const poll of polls) {
    const at = Date.parse(poll.recorded_at);
    maxPollGapMs = Math.max(maxPollGapMs, at - last);
    last = at;
    if (poll.status === 'ok') {
      ok++;
      firstOkAt ??= poll.recorded_at;
      lastOkAt = poll.recorded_at;
      checkGap(at);
      lastHealthy = at;
    } else errors++;
  }
  checkGap(stopMs);
  const activity = db.prepare(`SELECT COUNT(*) AS receipts, MIN(event_at) AS firstEventAt, MAX(event_at) AS lastEventAt
    FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'
    AND first_known_at>=? AND processed_at<=?`).get(coinbaseSourceId, instrument, startedAt, cutoff);
  const confirmed = db.prepare(`SELECT COUNT(*) n FROM evidence
    WHERE source_id=? AND instrument=? AND kind='EPISODE_REVISION'
    AND first_known_at BETWEEN ? AND ? AND processed_at<=? AND json_extract(body,'$.confirmed')=1`)
    .get(coinbaseSourceId, instrument, startedAt, cutoff, cutoff).n;
  return {
    instrument, ...activity, okPolls: ok, errorPolls: errors, firstOkAt, lastOkAt,
    maxPollGapMs: Math.max(maxPollGapMs, stopMs - last),
    maxHealthyPollGapMs: longestHealthyGap.durationMs, longestHealthyPollGap: longestHealthyGap,
    pollContinuity: longestHealthyGap.durationMs >= marketPollFreshnessMs ? 'HEALTH_GAP_OBSERVED'
      : ok ? 'WITHIN_RUNTIME_HEALTH_LIMIT' : 'AWAITING_HEALTH_SAMPLE',
    confirmedEpisodeRevisions: confirmed,
  };
}

function intelligenceResult() {
  const sources = db.prepare(`WITH claims AS (
    SELECT source_id, published_at, first_known_at, body,
      json_extract(body,'$.revision') AS revision,
      json_extract(body,'$.eventId') AS event_id,
      COALESCE(json_extract(body,'$.verificationScope'), 'UNCLASSIFIED') AS scope
    FROM evidence WHERE kind='INTELLIGENCE_CLAIM' AND published_at BETWEEN ? AND ?
    AND first_known_at>=? AND first_known_at<=? AND processed_at<=? AND rights_profile<>'owned-synthetic/1'
    )
    SELECT claims.source_id AS source, scope,
      SUM(claims.revision=1) AS freshClaims, SUM(claims.revision>1) AS subsequentRevisions,
      ROUND(AVG(CASE WHEN claims.revision=1 THEN
        (unixepoch(first_known_at,'subsec')-unixepoch(claims.published_at,'subsec'))*1000 END)) AS meanPublicationToReceiptMs,
      SUM(CASE WHEN json_type(body,'$.publisher')='text' AND json_type(body,'$.license')='text'
        AND substr(json_extract(body,'$.url'),1,8)='https://' THEN 1 ELSE 0 END) AS completeProvenance,
      SUM(COALESCE(events.outbox,0)) AS queuedAlerts,
      COUNT(deliveries.dispatched_at) AS browserDispatches,
      ROUND(AVG((unixepoch(deliveries.dispatched_at,'subsec')-unixepoch(first_known_at,'subsec'))*1000))
        AS meanReceiptToBrowserDispatchMs
    FROM claims LEFT JOIN events ON events.row_id=claims.event_id || ':' || claims.revision
    LEFT JOIN notification_deliveries deliveries ON deliveries.kind='event' AND deliveries.row_id=events.row_id
      AND deliveries.dispatched_at BETWEEN claims.first_known_at AND ?
    GROUP BY claims.source_id,scope ORDER BY claims.source_id,scope`).all(startedAt, cutoff, startedAt, cutoff, cutoff, cutoff);
  const windows = db.prepare(`WITH requests AS (
    SELECT request.id, request.instrument, json_extract(request.body,'$.deadline') AS deadline
    FROM evidence request WHERE request.source_id='oracle-intelligence-bureau' AND request.kind='INVESTIGATION'
      AND request.published_at BETWEEN ? AND ? AND request.first_known_at BETWEEN ? AND ? AND request.processed_at<=?
      AND json_extract(request.body,'$.state')='OBSERVATION_WINDOW_OPEN'
    )
    SELECT requests.instrument AS instrument, json_extract(response.body,'$.basis') AS basis,
      CASE WHEN response.id IS NOT NULL THEN json_extract(response.body,'$.state')
        WHEN requests.deadline>? THEN 'WINDOW_OPEN' ELSE 'AWAITING_SETTLEMENT' END AS state,
      COUNT(*) AS windows
    FROM requests LEFT JOIN evidence response ON response.source_id='oracle-intelligence-bureau' AND response.kind='MARKET_RESPONSE'
      AND json_extract(response.body,'$.requestId')=requests.id AND response.first_known_at<=? AND response.processed_at<=?
    GROUP BY requests.instrument,basis,state ORDER BY requests.instrument,basis,state`)
    .all(startedAt, cutoff, startedAt, cutoff, cutoff, cutoff, cutoff, cutoff);
  const releases = sources.filter(item => item.scope !== 'OFFICIAL_REPORTED_SNAPSHOT');
  const count = releases.reduce((sum, row) => sum + row.freshClaims, 0);
  const publicationMs = releases.reduce((sum, row) => sum + row.freshClaims * row.meanPublicationToReceiptMs, 0);
  const measured = new Set(['OBSERVED_PROVISIONAL_RESPONSE', 'OBSERVED_SAMPLED_BID_RESPONSE']);
  return {
    freshClaims: count,
    meanPublicationToReceiptMs: count ? Math.round(publicationMs / count) : null,
    measuredResponses: windows.reduce((sum, row) => measured.has(row.state) ? sum + row.windows : sum, 0),
    sources, windows,
  };
}

try {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN;');
  if (db.prepare('PRAGMA application_id').get().application_id !== 0x47454e4c) throw new Error('Expected a live Genesis evidence database');
  const researchInvocations = db.prepare(`SELECT COUNT(*) n FROM evidence WHERE kind='RESEARCH_EVALUATION'
    AND first_known_at BETWEEN ? AND ? AND processed_at<=?`).get(startedAt, cutoff, cutoff).n;
  const storage = statfsSync(dirname(path));
  const databaseBytes = db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size;
  const markets = SENTINEL_PRODUCTS.map(marketResult);
  const coverageGaps = markets.some(market => market.pollContinuity === 'HEALTH_GAP_OBSERVED');
  const durationElapsed = stopMs === dueMs;
  console.log(JSON.stringify({
    state: coverageGaps ? 'WINDOW_HAS_MARKET_HEALTH_GAP'
      : durationElapsed ? 'WINDOW_ELAPSED_REVIEW_COVERAGE' : 'WINDOW_IN_PROGRESS',
    durationElapsed, marketPollFreshnessLimitMs: marketPollFreshnessMs,
    startedAt, cutoff, dueAt: new Date(dueMs).toISOString(), elapsedMs: stopMs - Date.parse(startedAt),
    markets,
    officialIntelligence: intelligenceResult(),
    researchInvocations, databaseBytesAtInspection: databaseBytes, filesystemFreeBytesAtInspection: storage.bavail * storage.bsize,
  }, null, 2));
  db.exec('COMMIT');
} finally { db.close(); }
