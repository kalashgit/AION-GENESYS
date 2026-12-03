// Guardian v2 gap risk (Critical Review of Original Guardian Concept: "avoid narrow stops around known gap times (earnings,
// weekends)"; folded into the one terminal, not a separate project). When is this company's next earnings release likely?
//
// What this is: an ESTIMATE from the company's own SEC record. Each 8-K that lists Item 2.02 (results of operations) is an
// earnings release; the next window is the last release plus the shortest and longest of its recent quarterly intervals.
// What it is not: a calendar. The company sets the date and can move it; a window that has passed with no new filing is
// shown as OVERDUE, never silently extended. A dated calendar needs a keyed source (Finnhub/FMP, catalogue entry), which
// replaces this estimate when it is connected.
import { appendEvidence, evidenceId } from './evidence.js';

export const CADENCE = Object.freeze({
  version: 'genesis-earnings-cadence/1',
  kind: 'EARNINGS_CADENCE',
  sameReleaseDays: 20, // two Item 2.02 filings this close together are one release (an amended or follow-up filing)
  minQuarterDays: 60, maxQuarterDays: 120, // only quarter-like gaps form the window; others are shown but not used
  intervals: 4, // the last four quarter-like gaps
  minIntervals: 2,
  keep: 8,
});
const C = CADENCE;
const DAY = 86_400_000;
const iso = ms => new Date(ms).toISOString();
const base = instrument => String(instrument ?? '').toUpperCase().replace(/(\.IEX|\.SIM)$/, '');

// filings: parseSecSubmissions output for one issuer (every form, before any display limit).
export function earningsCadence(filings, instrument) {
  const releases = filings.filter(f => f.form === '8-K' && Array.isArray(f.items) && f.items.includes('2.02'))
    .sort((a, b) => a.publishedAtMs - b.publishedAtMs);
  const distinct = [];
  for (const r of releases) if (!distinct.length || r.publishedAtMs - distinct.at(-1).publishedAtMs > C.sameReleaseDays * DAY) distinct.push(r);
  const recent = distinct.slice(-C.keep);
  const gaps = recent.slice(1).map((r, i) => (r.publishedAtMs - recent[i].publishedAtMs) / DAY);
  const quarterly = gaps.filter(d => d >= C.minQuarterDays && d <= C.maxQuarterDays).slice(-C.intervals);
  const last = recent.at(-1) ?? null;
  const window = last && quarterly.length >= C.minIntervals
    ? { earliestAt: iso(last.publishedAtMs + Math.min(...quarterly) * DAY), latestAt: iso(last.publishedAtMs + Math.max(...quarterly) * DAY) } : null;
  return {
    model: C.version, instrument,
    state: !last ? 'NO_RELEASE_ON_RECORD' : window ? 'ESTIMATED' : 'IRREGULAR',
    releases: recent.map(r => ({ accession: r.accession, at: iso(r.publishedAtMs) })),
    lastAt: last ? iso(last.publishedAtMs) : null, lastAccession: last?.accession ?? null,
    gapsDays: gaps.map(d => Number(d.toFixed(1))), basisGaps: quarterly.length, window,
  };
}

// One record per latest release: a later poll that sees the same last release adds nothing.
export function recordEarningsCadence(db, source, cadence, recordedAt) {
  if (!cadence?.lastAccession) return 0;
  const key = [cadence.instrument, cadence.lastAccession];
  if (db.prepare('SELECT 1 FROM evidence WHERE id = ?').get(evidenceId(C.kind, source.id, key))) return 0;
  appendEvidence(db, {
    kind: C.kind, source: source.id, key, instrument: cadence.instrument, eventAt: cadence.lastAt < recordedAt ? cadence.lastAt : recordedAt,
    receivedAt: recordedAt, processedAt: recordedAt, producerVersion: C.version, rightsProfile: source.rightsProfile,
    body: { ...cadence, method: 'last Item 2.02 release + min/max of the last four 60–120 day gaps between releases', basis: 'SEC EDGAR submissions (8-K items)',
      semantics: 'ESTIMATE_FROM_FILING_HISTORY_NOT_A_CALENDAR', training_eligible: false },
  });
  return 1;
}

// The gate's view for one market at nowMs: days to the estimated window, or why there is none.
export function earningsOutlook(db, instrument, nowMs = Date.now()) {
  const symbol = base(instrument);
  const row = db.prepare(`SELECT body, first_known_at FROM evidence WHERE kind = ? AND instrument = ? AND first_known_at <= ?
    ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(C.kind, symbol, iso(nowMs));
  if (!row) return { model: C.version, instrument: symbol, state: 'NOT_KNOWN', reason: 'No SEC earnings record for this market (crypto, not polled, or the SEC contact is not set).' };
  const c = JSON.parse(row.body);
  const days = at => Number(((Date.parse(at) - nowMs) / DAY).toFixed(1));
  const view = { model: C.version, instrument: symbol, lastAt: c.lastAt, recordedAt: row.first_known_at, basisGaps: c.basisGaps,
    note: 'Estimated from the company\'s own SEC earnings-release filings; not a calendar. The company sets and can move the date.' };
  if (!c.window) return { ...view, state: c.state === 'NO_RELEASE_ON_RECORD' ? 'NOT_KNOWN' : 'IRREGULAR', reason: 'Too few quarterly releases on record to estimate a window.' };
  const toEarliest = days(c.window.earliestAt), toLatest = days(c.window.latestAt);
  const state = toLatest < 0 ? 'OVERDUE' : toEarliest <= 0 ? 'IN_WINDOW' : 'UPCOMING';
  return { ...view, state, window: c.window, daysToEarliest: toEarliest, daysToLatest: toLatest };
}
