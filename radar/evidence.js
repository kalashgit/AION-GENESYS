import { hash } from './store.js';
import { HOST_CLOCK_TOLERANCE_MS } from './clock-tolerance.js';

export const ownedRightsProfile = 'owned-synthetic/1';

export function evidenceId(kind, source, key) {
  return hash(JSON.stringify([kind, source, key]));
}

// Callers persist a whole batch in one transaction, including notification intents.
// A provider clock may run up to this far ahead of the local receipt clock (the shared bound in clock-tolerance.js, the
// same as the Coinbase and equity intake). Such an event is stored as observed, with its receipt times unchanged;
// anything further ahead is refused.
export const EVENT_CLOCK_TOLERANCE_MS = HOST_CLOCK_TOLERANCE_MS;
export function appendEvidence(db, record) {
  const {
    kind, source, key, instrument = null, eventAt = null, publishedAt = null,
    receivedAt, firstKnownAt = receivedAt, processedAt, producerVersion,
    lineage = [], rightsProfile = ownedRightsProfile, body,
  } = record;
  const times = [eventAt, publishedAt, receivedAt, firstKnownAt, processedAt];
  if (times.some(time => time !== null && (!time || new Date(time).toISOString() !== time)) ||
      !receivedAt || !firstKnownAt || !processedAt || receivedAt > firstKnownAt || firstKnownAt > processedAt ||
      (eventAt && Date.parse(eventAt) > Date.parse(firstKnownAt) + EVENT_CLOCK_TOLERANCE_MS) || (publishedAt && publishedAt > firstKnownAt)) {
    throw new Error('EVIDENCE_TIME_ORDER');
  }
  for (const id of lineage) {
    if (!db.prepare('SELECT 1 FROM evidence WHERE id = ? AND first_known_at <= ? AND processed_at <= ?').get(id, firstKnownAt, processedAt)) {
      throw new Error('EVIDENCE_LINEAGE_UNAVAILABLE');
    }
  }
  const id = evidenceId(kind, source, key);
  const payload = JSON.stringify(body);
  const existing = db.prepare('SELECT * FROM evidence WHERE id = ?').get(id);
  if (existing) {
    if (existing.body !== payload || existing.lineage !== JSON.stringify(lineage) ||
        existing.received_at !== receivedAt || existing.first_known_at !== firstKnownAt ||
        existing.event_at !== eventAt || existing.published_at !== publishedAt ||
        existing.instrument !== instrument || existing.producer_version !== producerVersion || existing.rights_profile !== rightsProfile) {
      throw new Error('EVIDENCE_IDENTITY_CONFLICT');
    }
    return id;
  }
  db.prepare('INSERT INTO evidence VALUES (?,1,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, kind, source, instrument, eventAt, publishedAt, receivedAt, firstKnownAt, processedAt,
      rightsProfile, producerVersion, JSON.stringify(lineage), payload);
  return id;
}

export function evidenceByKind(db, kind, asOf) {
  return db.prepare('SELECT * FROM evidence WHERE kind = ? AND first_known_at <= ? ORDER BY first_known_at, id LIMIT 100')
    .all(kind, asOf).map(row => ({ ...row, lineage: JSON.parse(row.lineage), body: JSON.parse(row.body) }));
}
