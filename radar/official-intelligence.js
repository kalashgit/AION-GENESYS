import { parseNews } from './news.js';
import { appendEvidence, evidenceId } from './evidence.js';
import { appendRecord, hash } from './store.js';
import { NEWS_SOURCE, SOURCES } from './config.js';
import { requestMarketObservation } from './live-investigations.js';
import { providerRights, RIGHTS_VERSION } from './provider-rights.js';

const version = 'OfficialIntelligence/1';
const fedProfile = 'fed-board-release-metadata/1';
const fedPolicy = 'https://www.federalreserve.gov/disclaimer.htm';
const notifyWindowMs = 24 * 60 * 60_000;

export const fedSource = {
  ...SOURCES.find(source => source.id === NEWS_SOURCE),
  kind: 'news',
  interval_ms: 120_000,
  userAgent: 'Genesis-Terminal/1 (Board release metadata reader)',
  parse: xml => parseNews(xml).flatMap(item => {
    const url = new URL(item.url);
    // Keep only Board-hosted press-release metadata. Exclude descriptions and linked content.
    if (url.port || !/^\/newsevents\/pressreleases\/[a-z0-9-]+\.htm$/i.test(url.pathname)) return [];
    return [{
      key: url.origin + url.pathname,
      url: url.origin + url.pathname,
      title: item.title.slice(0, 400),
      publishedAt: item.publishedAt,
      tags: /\b(bitcoin|btc|cryptocurrency|crypto|digital assets?|stablecoins?)\b/i.test(item.title)
        ? ['macro', 'crypto'] : ['macro'],
    }];
  }),
  publisher: 'Board of Governors of the Federal Reserve System',
  license: fedPolicy,
  rightsProfile: fedProfile,
};

// The caller owns the transaction so registry, evidence and poll success commit together.
export function ingestOfficialItems(db, source, items, recordedAt) {
  for (const purpose of ['observe', 'retain', 'derive', 'private_display']) {
    if (!providerRights(source.id, purpose).allowed) throw new Error('RIGHTS_BLOCKED');
  }
  const latestById = db.prepare('SELECT revision FROM current_events WHERE id = ?');
  const seenContent = db.prepare('SELECT 1 FROM events WHERE id = ? AND content_hash = ?');
  let inserted = 0;
  let dataAt = null;
  for (const item of items) {
    if (item.publishedAt > recordedAt) continue;
    if (!dataAt || item.publishedAt > dataAt) dataAt = item.publishedAt;
    const id = hash(JSON.stringify([source.id, item.key]));
    const contentHash = hash(JSON.stringify([item.title, item.publishedAt, item.tags]));
    if (seenContent.get(id, contentHash)) continue;
    const revision = (latestById.get(id)?.revision ?? 0) + 1;
    const key = [id, revision];
    const previous = revision > 1 ? [evidenceId('INTELLIGENCE_CLAIM', source.id, [id, revision - 1])] : [];
    const outbox = revision > 1 || Date.parse(recordedAt) - Date.parse(item.publishedAt) <= notifyWindowMs;
    const claimId = appendEvidence(db, {
      kind: 'INTELLIGENCE_CLAIM', source: source.id, key, instrument: item.instrument,
      publishedAt: item.publishedAt, eventAt: item.publishedAt, receivedAt: recordedAt,
      processedAt: recordedAt, producerVersion: version, rightsProfile: source.rightsProfile,
      lineage: previous,
      body: {
        eventId: id, revision, state: 'VERIFIED', verificationScope: 'OFFICIAL_PUBLICATION_METADATA',
        change: revision === 1 ? 'FIRST_OBSERVATION' : 'METADATA_CORRECTION', summary: item.title,
        url: item.url, publisher: source.publisher, license: source.license,
        rightsPolicyVersion: RIGHTS_VERSION, attribution: 'ABSTAIN',
      },
    });
    requestMarketObservation(db, { caseId: id, claimId, title: item.title,
      publishedAt: item.publishedAt, receiptAt: recordedAt, revision });
    inserted += appendRecord(db, 'events', {
      row_id: `${id}:${revision}`, id, revision, recorded_at: recordedAt,
      published_at: item.publishedAt, status: 'verified', source_id: source.id,
      source_item_id: item.key, rights_tag: JSON.stringify({ display: true, ai: false, profile: source.rightsProfile }),
      summary: item.title, url: item.url, instrument_tags: JSON.stringify(item.tags), content_hash: contentHash,
      outbox: Number(outbox),
    });
  }
  return { dataAt, inserted };
}

export function officialTimeline(db, source, { eventId, cutoff }) {
  if (!/^[a-f0-9]{64}$/.test(eventId) || !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString() !== cutoff) {
    throw new TypeError('Invalid event identity or as-of time');
  }
  if (!providerRights(source, 'private_display').allowed) return [];
  return db.prepare(`SELECT id, published_at, first_known_at, lineage, body FROM evidence
    WHERE kind = 'INTELLIGENCE_CLAIM' AND source_id = ? AND first_known_at <= ?
      AND processed_at <= ? AND json_extract(body, '$.eventId') = ?
    ORDER BY first_known_at DESC, json_extract(body, '$.revision') DESC LIMIT 100`)
    .all(source, cutoff, cutoff, eventId).map(row => ({
      ...row, lineage: JSON.parse(row.lineage), body: JSON.parse(row.body),
    }));
}
