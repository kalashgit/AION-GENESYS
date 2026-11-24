import { readFileSync } from 'node:fs';
import { parseNews } from './news.js';
import { parseSecSubmissions } from './sec-submissions.js';
import { appendEvidence, evidenceByKind, evidenceId } from './evidence.js';
import { nowISO, transaction } from './store.js';

const source = 'owned-synthetic-oib';
const version = 'OracleOIBFixture/1';
const windowMs = 5 * 60_000;
const iso = ms => new Date(ms).toISOString();
const time = Date.parse;

function releases() {
  const xml = readFileSync(new URL('./tests/fixtures/oib-fed.xml', import.meta.url), 'utf8');
  const item = parseNews(xml)[0];
  const filingAt = '2026-01-01T00:05:00.000Z';
  const filingReceipt = time(filingAt) + 500;
  const [filing] = parseSecSubmissions({
    cik: '9000000001',
    filings: { recent: { accessionNumber: ['9000000001-26-000001'], form: ['8-K'],
      acceptanceDateTime: [filingAt], reportDate: ['2025-12-31'], primaryDocument: ['owned-fixture.htm'] } },
  }, { cik: '9000000001', instrument: 'NVDA' }, filingReceipt);
  return [
    {
      key: item.sourceItemId, instrument: item.tags.includes('BTC') ? 'BTC-USD' : null,
      publishedAt: item.publishedAt, receivedAt: iso(time(item.publishedAt) + 5_000),
      body: { summary: item.summary, family: 'FED_RSS_FIXTURE', independentOrigin: item.sourceItemId },
    },
    {
      key: filing.accession, instrument: filing.instrument, publishedAt: iso(filing.publishedAtMs),
      receivedAt: iso(filingReceipt),
      body: { summary: 'SYNTHETIC: NVDA current report receipt', family: 'SEC_EDGAR_FIXTURE',
        independentOrigin: filing.accession, fiscalPeriod: filing.reportDate, form: filing.form },
    },
  ];
}

// Receipt time controls visibility. Event time controls the response window.
export function persistFixtureInvestigations(db, cutoffMs, processedAt = nowISO()) {
  const cutoff = iso(cutoffMs);
  const observations = evidenceByKind(db, 'MARKET_OBSERVATION', cutoff);
  const episodes = evidenceByKind(db, 'EPISODE_REVISION', cutoff).filter(row => row.body.revision === 1);
  const advisory = evidenceByKind(db, 'ADVISORY_REVIEW', cutoff)[0];
  return transaction(db, () => {
    const releasesByOrigin = new Map();
    for (const item of releases()) {
      if (item.receivedAt > cutoff || releasesByOrigin.has(item.body.independentOrigin)) continue;
      const id = appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source, key: item.key,
        instrument: item.instrument, publishedAt: item.publishedAt, receivedAt: item.receivedAt,
        processedAt, producerVersion: version,
        body: { ...item.body, authenticity: 'OWNED_FIXTURE', conclusion: 'UNVERIFIED', actionAuthority: 'NONE' } });
      releasesByOrigin.set(item.body.independentOrigin, { ...item, id, caseId: evidenceId('OIB_CASE', source, id) });
    }
    const claims = [...releasesByOrigin.values()];
    for (const episode of episodes) {
      const known = time(episode.first_known_at);
      const relevant = claims.filter(item => item.instrument === episode.instrument &&
        item.receivedAt <= episode.first_known_at && item.publishedAt <= episode.event_at &&
        known - time(item.publishedAt) <= windowMs);
      const caseId = relevant[0]?.caseId ?? evidenceId('OIB_CASE', source, episode.id);
      const marketCase = appendEvidence(db, { kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS', episode.id],
        instrument: episode.instrument, eventAt: episode.event_at, receivedAt: episode.first_known_at,
        processedAt, producerVersion: version, lineage: [episode.id, ...relevant.map(item => item.id)],
        body: { caseId, direction: 'MARKET_TO_NEWS', state: relevant.length ? 'CONTEXT_ONLY' : 'NO_MATCH',
          observed: episode.body.direction, supporting: relevant.map(item => item.id), contradictory: [],
          unknown: ['CAUSATION', 'COMPETING_CATALYSTS'], invalidation: 'RETRACTION_OR_OUT_OF_WINDOW',
          attribution: 'ABSTAIN', recommendation: null } });
      if (advisory?.lineage.includes(episode.id)) {
        appendEvidence(db, { kind: 'INVESTIGATION_REVIEW', source, key: marketCase, instrument: episode.instrument,
          receivedAt: advisory.first_known_at, processedAt, producerVersion: version, lineage: [marketCase, advisory.id],
          body: { caseId, status: 'ADVISORY_ONLY', decision: advisory.body.recommendation, brokerWrites: false,
            marketForecast: null, modelInference: false } });
      }
    }
    for (const claim of claims) {
      const opened = time(claim.receivedAt);
      const windowEnd = opened + windowMs;
      const open = appendEvidence(db, { kind: 'INVESTIGATION', source,
        key: ['NEWS_TO_MARKET', claim.id, 1], instrument: claim.instrument,
        publishedAt: claim.publishedAt, receivedAt: claim.receivedAt, processedAt, producerVersion: version,
        lineage: [claim.id], body: { caseId: claim.caseId, direction: 'NEWS_TO_MARKET', revision: 1,
          state: 'OBSERVATION_WINDOW_OPEN', windowEnd: iso(windowEnd), observed: null, attribution: 'ABSTAIN' } });
      // A settled response is published only after the observation window elapses.
      if (windowEnd > cutoffMs) continue;
      const eligible = observations.filter(row => row.instrument === claim.instrument &&
        time(row.event_at) >= opened && time(row.event_at) <= windowEnd && time(row.first_known_at) <= windowEnd)
        .sort((a, b) => a.event_at.localeCompare(b.event_at) || a.id.localeCompare(b.id));
      const first = eligible[0], last = eligible.at(-1);
      const observed = eligible.length >= 2 ? (last.body.price - first.body.price) / first.body.price * 100 : null;
      appendEvidence(db, { kind: 'INVESTIGATION', source,
        key: ['NEWS_TO_MARKET', claim.id, 2], instrument: claim.instrument,
        publishedAt: claim.publishedAt, receivedAt: iso(windowEnd), processedAt, producerVersion: version,
        lineage: [open, ...eligible.map(row => row.id)], body: { caseId: claim.caseId, direction: 'NEWS_TO_MARKET',
          revision: 2, state: observed === null ? 'INSUFFICIENT_COVERAGE' : 'OBSERVED_PARTIAL_WINDOW',
          observed, count: eligible.length, expected: null, volatility: null, attribution: 'ABSTAIN' } });
    }
  });
}
