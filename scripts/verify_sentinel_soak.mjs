import { statfsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  let last = Date.parse(startedAt), maxPollGapMs = 0, maxHealthyGapMs = 0;
  let lastHealthy = last, ok = 0, errors = 0, firstOkAt = null, lastOkAt = null;
  for (const poll of polls) {
    const at = Date.parse(poll.recorded_at);
    maxPollGapMs = Math.max(maxPollGapMs, at - last);
    last = at;
    if (poll.status === 'ok') {
      ok++;
      firstOkAt ??= poll.recorded_at;
      lastOkAt = poll.recorded_at;
      maxHealthyGapMs = Math.max(maxHealthyGapMs, at - lastHealthy);
      lastHealthy = at;
    } else errors++;
  }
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
    maxHealthyPollGapMs: Math.max(maxHealthyGapMs, stopMs - lastHealthy),
    confirmedEpisodeRevisions: confirmed,
  };
}

try {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN;');
  if (db.prepare('PRAGMA application_id').get().application_id !== 0x47454e4c) throw new Error('Expected a live Genesis evidence database');
  const published = db.prepare(`SELECT COUNT(*) AS freshClaims, ROUND(AVG(
      (unixepoch(first_known_at,'subsec')-unixepoch(published_at,'subsec'))*1000)) AS meanPublicationToReceiptMs
    FROM evidence WHERE kind='INTELLIGENCE_CLAIM' AND published_at BETWEEN ? AND ?
    AND first_known_at<=? AND processed_at<=?`).get(startedAt, cutoff, cutoff, cutoff);
  const responses = db.prepare(`SELECT COUNT(*) n FROM evidence WHERE source_id='oracle-intelligence-bureau'
    AND kind='MARKET_RESPONSE' AND first_known_at BETWEEN ? AND ? AND processed_at<=?
    AND json_extract(body,'$.state') IN ('OBSERVED_PROVISIONAL_RESPONSE','OBSERVED_SAMPLED_BID_RESPONSE')`)
    .get(startedAt, cutoff, cutoff).n;
  const researchInvocations = db.prepare(`SELECT COUNT(*) n FROM evidence WHERE kind='RESEARCH_EVALUATION'
    AND first_known_at BETWEEN ? AND ? AND processed_at<=?`).get(startedAt, cutoff, cutoff).n;
  const storage = statfsSync(dirname(path));
  const databaseBytes = db.prepare('PRAGMA page_count').get().page_count * db.prepare('PRAGMA page_size').get().page_size;
  console.log(JSON.stringify({
    state: stopMs === dueMs ? 'WINDOW_ELAPSED_REVIEW_COVERAGE' : 'WINDOW_IN_PROGRESS',
    startedAt, cutoff, dueAt: new Date(dueMs).toISOString(), elapsedMs: stopMs - Date.parse(startedAt),
    markets: SENTINEL_PRODUCTS.map(marketResult),
    officialIntelligence: { ...published, measuredResponses: responses },
    researchInvocations, databaseBytesAtInspection: databaseBytes, filesystemFreeBytesAtInspection: storage.bavail * storage.bsize,
  }, null, 2));
  db.exec('COMMIT');
} finally { db.close(); }
