// Sweep 8 (Master Codex, Intelligence Bureau): news mentions of the tracked markets from the GDELT DOC 2.0 API.
// What this is: which outlets published an article whose title names a tracked market, and when GDELT first saw it.
// What it is not: a verified fact, a sentiment score or a signal. Every mention is UNVERIFIED media metadata (title, outlet,
// link, GDELT first-seen time); the article text is never fetched. Never a trade trigger, never sent to a model, never
// training data (training_eligible: false), no notification.
// Terms (read 2 Dec 2026, https://www.gdeltproject.org/about.html#termsofuse): unlimited use without fee, with a citation
// of the GDELT Project and a link to https://www.gdeltproject.org/. Rate: at most one request every 5 seconds (API reply);
// Genesis sends one request every 15 minutes.
import { appendEvidence, evidenceId } from './evidence.js';
import { hash } from './store.js';
import { specificAssets } from './live-investigations.js';
import { providerRights, RIGHTS_VERSION } from './provider-rights.js';

export const MENTIONS = Object.freeze({
  version: 'genesis-media-mentions/1',
  source: 'gdelt-doc',
  rightsProfile: 'gdelt-doc-mention-metadata/1',
  citation: 'GDELT Project, https://www.gdeltproject.org/',
  // One query for every tracked market (the same names the official-claim matcher uses), English sources only.
  query: '("bitcoin" OR "ethereum" OR "solana" OR "nvidia" OR "tesla" OR "apple inc") sourcelang:english',
  intervalMs: 15 * 60_000,
  timespan: '1h', // overlaps the 15-minute polls so GDELT's indexing lag does not drop articles; URLs deduplicate
  maxRecords: 250,
  maxFutureMs: 5 * 60_000, // a first-seen time further ahead of our receipt is quarantined, never stored
  windowMs: 24 * 3_600_000,
  baselineHours: 6, // velocity needs this many hours of successful polling before it is shown
});

export const gdeltUrl = () => 'https://api.gdeltproject.org/api/v2/doc/doc?' + new URLSearchParams({
  query: MENTIONS.query, mode: 'artlist', format: 'json', maxrecords: String(MENTIONS.maxRecords), sort: 'datedesc', timespan: MENTIONS.timespan,
}).toString();

const SEEN = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

// Syndication family: the same headline carried by several outlets (outlet suffixes such as " - Reuters" removed).
export function titleFamily(title) {
  const core = clean(title).replace(/\s+[|\-–—]\s+[^|\-–—]{2,40}$/, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return hash(core.split(' ').slice(0, 12).join(' ')).slice(0, 16);
}

// GDELT artlist JSON: { articles: [{ url, title, seendate: 'YYYYMMDDTHHMMSSZ', domain, language, sourcecountry, ... }] }.
// No match returns an empty object. Any other reply (the rate-limit text, HTML) is an error, recorded as a failed poll.
export function parseGdeltArtList(content, receivedMs) {
  const text = String(content ?? '').trim();
  if (text === '' || text === '{}') return [];
  let payload;
  try { payload = JSON.parse(text); } catch { throw new Error('GDELT_REPLY_NOT_JSON'); }
  if (!payload || typeof payload !== 'object' || (payload.articles !== undefined && !Array.isArray(payload.articles))) throw new Error('GDELT_REPLY_SHAPE');
  const items = [];
  let quarantined = 0;
  for (const article of payload.articles ?? []) {
    const title = clean(article?.title).slice(0, 300);
    const seen = SEEN.exec(String(article?.seendate ?? ''));
    let url;
    try { url = new URL(String(article?.url ?? '')); } catch { url = null; }
    if (!title || !seen || !url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
    const seenAt = `${seen[1]}-${seen[2]}-${seen[3]}T${seen[4]}:${seen[5]}:${seen[6]}.000Z`;
    if (!Number.isFinite(Date.parse(seenAt))) continue;
    if (Date.parse(seenAt) > receivedMs + MENTIONS.maxFutureMs) { quarantined += 1; continue; }
    const instruments = specificAssets(title);
    if (!instruments.length) continue; // the query matched the article body, not its title: not shown as a mention
    url.hash = '';
    items.push({ url: url.href, title, seenAt, outlet: clean(article.domain).toLowerCase().slice(0, 120) || url.hostname,
      language: clean(article.language).slice(0, 40) || null, sourceCountry: clean(article.sourcecountry).slice(0, 60) || null,
      family: titleFamily(title), instruments });
  }
  items.quarantined = quarantined;
  return items;
}

// Append-only: each article URL is recorded once (first observation); later polls that return it again add nothing.
export function ingestMediaMentions(db, items, recordedAt) {
  for (const purpose of ['observe', 'retain', 'derive', 'private_display']) {
    if (!providerRights(MENTIONS.source, purpose).allowed) throw new Error('RIGHTS_BLOCKED');
  }
  const exists = db.prepare('SELECT 1 FROM evidence WHERE id = ?');
  let inserted = 0, dataAt = null;
  for (const item of items) {
    if (!dataAt || item.seenAt > dataAt) dataAt = item.seenAt;
    const key = [item.url];
    if (exists.get(evidenceId('MEDIA_MENTION', MENTIONS.source, key))) continue;
    appendEvidence(db, {
      kind: 'MEDIA_MENTION', source: MENTIONS.source, key, instrument: item.instruments.length === 1 ? item.instruments[0] : null,
      eventAt: item.seenAt < recordedAt ? item.seenAt : recordedAt, publishedAt: null,
      receivedAt: recordedAt, processedAt: recordedAt, producerVersion: MENTIONS.version, rightsProfile: MENTIONS.rightsProfile,
      body: {
        state: 'UNVERIFIED', verificationScope: 'MEDIA_REPORT_METADATA', attribution: 'REPORTED_BY_OUTLET',
        title: item.title, url: item.url, outlet: item.outlet, language: item.language, sourceCountry: item.sourceCountry,
        seenAt: item.seenAt, timeBasis: 'GDELT first-seen time (not the publisher\'s own time)', family: item.family,
        instruments: item.instruments, quality_flags: item.seenAt > recordedAt ? ['SEEN_TIME_AHEAD_OF_RECEIPT'] : [],
        training_eligible: false, citation: MENTIONS.citation, rightsPolicyVersion: RIGHTS_VERSION,
      },
    });
    inserted += 1;
  }
  return { dataAt, inserted };
}

const base = instrument => String(instrument ?? '').replace(/\.(IEX|SIM)$/, '');

// The Intelligence panel's view for one market: headline families of the last 24 h, and the last hour's count against the
// hourly average since the first successful poll of the window (shown only after 6 h of polling and while the feed is
// current; a gap in polling inside that span would read as quiet hours, so the basis is shown with the number).
export function mediaMentions(db, { instrument, nowMs = Date.now(), limit = 8 } = {}) {
  const target = base(instrument);
  const view = { model: MENTIONS.version, instrument: target, source: 'GDELT DOC 2.0', citation: MENTIONS.citation,
    note: 'Media reports, unverified: outlet, headline and GDELT first-seen time only. Not a fact check, not sentiment, not a signal.' };
  if (!providerRights(MENTIONS.source, 'private_display').allowed) return { ...view, state: 'RIGHTS_BLOCKED', families: [], velocity: null };
  const since = new Date(nowMs - MENTIONS.windowMs).toISOString(), now = new Date(nowMs).toISOString();
  const polls = db.prepare(`SELECT recorded_at, status FROM source_polls WHERE source_id = ? AND recorded_at >= ? AND recorded_at <= ? ORDER BY id`)
    .all(MENTIONS.source, since, now);
  const ok = polls.filter(p => p.status === 'ok');
  const last = polls.at(-1);
  const state = !polls.length ? 'NOT_POLLED' : last.status !== 'ok' ? 'LAST_POLL_FAILED'
    : nowMs - Date.parse(last.recorded_at) > 2 * MENTIONS.intervalMs + 60_000 ? 'STALE' : 'CURRENT';
  const rows = db.prepare(`SELECT body FROM evidence WHERE kind = 'MEDIA_MENTION' AND source_id = ? AND first_known_at >= ? AND first_known_at <= ?
    ORDER BY first_known_at DESC LIMIT 5000`).all(MENTIONS.source, since, now)
    .map(row => JSON.parse(row.body)).filter(body => body.instruments?.includes(target) && Date.parse(body.seenAt) <= nowMs);
  const families = new Map();
  for (const m of rows) {
    const f = families.get(m.family) ?? { family: m.family, title: m.title, url: m.url, outlets: new Set(), count: 0, firstSeenAt: m.seenAt, latestSeenAt: m.seenAt };
    f.outlets.add(m.outlet); f.count += 1;
    if (m.seenAt < f.firstSeenAt) { f.firstSeenAt = m.seenAt; f.title = m.title; f.url = m.url; }
    if (m.seenAt > f.latestSeenAt) f.latestSeenAt = m.seenAt;
    families.set(m.family, f);
  }
  const ranked = [...families.values()].map(f => ({ ...f, outlets: [...f.outlets].sort(), outletCount: f.outlets.size }))
    .sort((a, b) => b.latestSeenAt.localeCompare(a.latestSeenAt) || b.outletCount - a.outletCount).slice(0, limit);
  let velocity = null;
  const coverageMs = ok.length ? nowMs - Date.parse(ok[0].recorded_at) : 0;
  const lastHour = rows.filter(m => nowMs - Date.parse(m.seenAt) <= 3_600_000).length;
  if (coverageMs >= MENTIONS.baselineHours * 3_600_000 && state === 'CURRENT') {
    const start = Date.parse(ok[0].recorded_at), hourAgo = nowMs - 3_600_000;
    const earlier = rows.filter(m => Date.parse(m.seenAt) >= start && Date.parse(m.seenAt) < hourAgo).length, hours = (hourAgo - start) / 3_600_000;
    const perHour = earlier / hours;
    velocity = { lastHour, perHourBefore: Number(perHour.toFixed(1)), ratio: perHour > 0 ? Number((lastHour / perHour).toFixed(1)) : null, hours: Math.round(hours) };
  }
  return { ...view, state, mentions24h: rows.length, lastHour, families: ranked, velocity,
    velocityReason: velocity ? null : state !== 'CURRENT' ? 'FEED_NOT_CURRENT' : 'BASELINE_TOO_SHORT',
    lastPollAt: last?.recorded_at ?? null };
}

export const gdeltSource = {
  id: MENTIONS.source,
  kind: 'media',
  name: 'GDELT DOC 2.0 · news mentions of tracked markets (English)',
  url: gdeltUrl(),
  interval_ms: MENTIONS.intervalMs,
  maxBytes: 1_500_000,
  userAgent: 'Genesis Terminal news mention reader (GDELT DOC 2.0, one request per 15 minutes)',
  accept: 'application/json',
  publisher: 'The GDELT Project',
  license: 'https://www.gdeltproject.org/about.html#termsofuse',
  rightsProfile: MENTIONS.rightsProfile,
  parse: (content, receivedMs) => parseGdeltArtList(content, receivedMs),
  ingest: (db, items, recordedAt) => ingestMediaMentions(db, items, recordedAt),
};
