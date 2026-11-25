import { appendEvidence } from './evidence.js';
import { providerRights } from './provider-rights.js';
import { transaction } from './store.js';

const marketSource = 'coinbase-exchange-private';
const source = 'oracle-intelligence-bureau';
const version = 'OracleOIB/2.1';
const publicMetadataProfile = 'oib-official-metadata/1';
const privateMarketProfile = 'coinbase-founder-private-deterministic/1';
const brokerMarketProfile = 'etoro-private-deterministic-quotes/1';
const brokerSource = 'etoro-private-quotes';
const equitySource = 'alpaca-iex';
const MACRO = /\b(fomc|monetary policy|federal funds rate|inflation|consumer price|employment|payroll|gdp|gross domestic)\b/i;
const equityMarketProfile = 'alpaca-iex-personal/1';
const responseMs = 5 * 60_000;
const relevanceMs = 30 * 60_000;
const tracked = Object.freeze(['BTC-USD', 'ETH-USD', 'SOL-USD']);
const asISO = ms => new Date(ms).toISOString();

export function linkLateOfficialEvidence(db, { caseId, claimId, instruments, title, url, publishedAt, receiptAt, revision, brokerEnabled }) {
  if (Date.parse(receiptAt) - Date.parse(publishedAt) > relevanceMs) return;
  const end = asISO(Date.parse(publishedAt) + relevanceMs);
  const findCases = db.prepare(`SELECT id, body, event_at, rights_profile FROM evidence WHERE source_id=? AND instrument=?
    AND rights_profile IN (?,?) AND kind='INVESTIGATION' AND event_at BETWEEN ? AND ? AND first_known_at<=? AND processed_at<=?
    AND json_extract(body,'$.direction')='MARKET_TO_NEWS'
    AND json_extract(body,'$.state') IN ('CONTEXT_ONLY','NO_MATCH')
    ORDER BY event_at DESC, id LIMIT 20`);
  // Issue #105: equity market-to-news cases (SYMBOL.IEX) receive late evidence about their issuer, and SPY/QQQ cases
  // receive late macro releases, under the Alpaca rights profile.
  const targets = instruments.map(instrument => [instrument, providerRights(marketSource, 'derive', instrument).allowed ? privateMarketProfile : null,
    brokerEnabled ? brokerMarketProfile : null]);
  const equityIssuers = [...instruments.filter(instrument => /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z])?$/.test(instrument)), ...(MACRO.test(title ?? '') ? ['SPY', 'QQQ'] : [])];
  for (const issuer of new Set(equityIssuers)) {
    if (providerRights(equitySource, 'derive', `${issuer}.IEX`).allowed) targets.push([`${issuer}.IEX`, equityMarketProfile, null]);
  }
  for (const [instrument, exchangeProfile, brokerProfile] of targets) {
    if (!exchangeProfile && !brokerProfile) continue;
    for (const row of findCases.all(source, instrument, exchangeProfile, brokerProfile, publishedAt, end, receiptAt, receiptAt)) {
      const known = JSON.parse(row.body);
      appendEvidence(db, {
        kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS_SOURCE', known.episodeId, claimId],
        instrument, eventAt: row.event_at, receivedAt: receiptAt, processedAt: receiptAt,
        producerVersion: version, rightsProfile: row.rights_profile, lineage: [row.id, claimId],
        body: {
          caseId: known.caseId, episodeId: known.episodeId, direction: 'MARKET_TO_NEWS',
          state: revision > 1 ? 'SOURCE_METADATA_UPDATED' : 'SOURCE_ADDED',
          relatedEventId: caseId, supporting: [{ title, url }],
          basis: known.basis ?? 'COINBASE_TRADE_LAST', attribution: 'ABSTAIN',
        },
      });
    }
  }
}

export function eligibleAssets(title) {
  const specific = [
    ['BTC-USD', /\b(bitcoin|btc)\b/i], ['ETH-USD', /\b(ethereum|eth)\b/i], ['SOL-USD', /\b(solana|sol)\b/i],
    ['NVDA', /\b(nvidia|nvda)\b/i], ['AAPL', /\b(apple inc|aapl)\b/i], ['TSLA', /\b(tesla|tsla)\b/i],
  ].filter(([, term]) => term.test(title)).map(([instrument]) => instrument);
  if (specific.length) return specific;
  return /\b(fomc|monetary policy|federal funds rate|digital assets?|crypto(?:currenc(?:y|ies))?|stablecoins?)\b/i.test(title) ? tracked : [];
}

// `marketSource`/`marketProfile`/`basis`/`issuer` let other venues (issue #105: Alpaca IEX equities) reuse the link:
// an equity instrument such as NVDA.IEX matches claims about its issuer symbol NVDA and macro releases.
export function linkMarketEpisode(db, { revisionId, episodeId, instrument, marketAt, receiptAt, technicalContext = null, brokerProfile = null,
  marketSource: venueSource = marketSource, marketProfile = privateMarketProfile, basis = null, issuer = null }) {
  if (!brokerProfile && !providerRights(venueSource, 'derive', instrument).allowed) return;
  if (brokerProfile && brokerProfile !== brokerMarketProfile) return;
  const marketMs = Date.parse(marketAt);
  const claims = db.prepare(`SELECT id, body, instrument FROM evidence WHERE kind = 'INTELLIGENCE_CLAIM' AND published_at BETWEEN ? AND ?
    AND first_known_at <= ? AND processed_at <= ? AND rights_profile != 'owned-synthetic/1'
    ORDER BY first_known_at DESC, rowid DESC LIMIT 40`)
    .all(asISO(marketMs - relevanceMs), marketAt, receiptAt, receiptAt)
    .map(row => ({ id: row.id, instrument: row.instrument, ...JSON.parse(row.body) }));
  const relevant = new Map();
  for (const claim of claims) {
    const instruments = claim.instruments ?? eligibleAssets(claim.summary);
    const macro = issuer && MACRO.test(claim.summary ?? '');
    const matches = claim.instrument === instrument || instruments.includes(instrument) || (issuer && (claim.instrument === issuer || instruments.includes(issuer))) || macro;
    if (relevant.has(claim.eventId) || !matches) continue;
    relevant.set(claim.eventId, claim);
  }
  const context = [...relevant.values()].slice(0, 5);
  appendEvidence(db, {
    kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS', episodeId], instrument, eventAt: marketAt,
    receivedAt: receiptAt, processedAt: receiptAt, producerVersion: version, rightsProfile: brokerProfile ?? marketProfile,
    lineage: [revisionId, ...context.map(claim => claim.id)],
    body: { caseId: context[0]?.eventId ?? episodeId, episodeId, direction: 'MARKET_TO_NEWS',
      state: context.length ? 'CONTEXT_ONLY' : 'NO_MATCH', supporting: context.map(claim => ({ title: claim.summary, url: claim.url })),
      technicalContext, basis: brokerProfile ? 'ETORO_BID' : basis ?? 'COINBASE_TRADE_LAST',
      competingHypotheses: ['Market-specific order flow', 'Other contemporaneous developments'],
      attribution: 'ABSTAIN' },
  });
}

export function requestMarketObservation(db, { caseId, claimId, instruments, publishedAt, receiptAt, revision }) {
  if (revision !== 1 || Date.parse(receiptAt) - Date.parse(publishedAt) > relevanceMs) return;
  for (const instrument of instruments) {
    const deadline = asISO(Date.parse(receiptAt) + responseMs);
    const key = ['NEWS_TO_MARKET', caseId, instrument, 1];
    appendEvidence(db, {
      kind: 'INVESTIGATION', source, key, instrument, publishedAt,
      receivedAt: receiptAt, processedAt: receiptAt, producerVersion: version, rightsProfile: publicMetadataProfile, lineage: [claimId],
      body: { caseId, direction: 'NEWS_TO_MARKET', state: 'OBSERVATION_WINDOW_OPEN',
        revision: 1, windowStart: receiptAt, deadline, hypothesis: 'Check for a price move after the release entered the evidence store',
        attribution: 'ABSTAIN' },
    });
  }
}

function measureMarketResponse(db, row, basis, deadline) {
  const coinbase = basis === 'COINBASE_TRADE_LAST';
  const args = [coinbase ? marketSource : brokerSource, row.instrument, coinbase ? 'MARKET_OBSERVATION' : 'BROKER_QUOTE',
    row.first_known_at, deadline, deadline, deadline];
  const where = `FROM evidence WHERE source_id=? AND instrument=? AND kind=?
    AND event_at>=? AND event_at<=? AND first_known_at<=? AND processed_at<=?
    ${coinbase ? " AND json_extract(body,'$.channel')='WS_MATCHES'" : ''}`;
  const fraction = "substr(replace(substr(json_extract(body,'$.sourceTime'),21),'Z','') || '000000000',1,9)";
  const edge = order => {
    const precision = coinbase ? `${fraction} ${order}, json_extract(body,'$.id') ${order},` : '';
    return db.prepare(`SELECT id,event_at,body ${where}
      ORDER BY event_at ${order},${precision}first_known_at DESC,rowid DESC LIMIT 1`).get(...args);
  };
  const first = edge('ASC'), last = edge('DESC');
  const sample = db.prepare(`SELECT COUNT(DISTINCT ${coinbase ? 'id' : 'event_at'}) AS count,
    MIN(json_extract(body,'$.id')) AS lo, MAX(json_extract(body,'$.id')) AS hi ${where}`).get(...args);
  const spanValid = first && last && first.event_at !== last.event_at &&
    Date.parse(first.event_at) - Date.parse(row.first_known_at) <= 30_000 && Date.parse(deadline) - Date.parse(last.event_at) <= 30_000;
  const largestSampleGap = !coinbase && sample.count >= 4 ? db.prepare(`SELECT MAX(gap) AS max_gap FROM (
    SELECT unixepoch(event_at,'subsec') - unixepoch(LAG(event_at) OVER (ORDER BY event_at),'subsec') AS gap
    FROM (SELECT DISTINCT event_at ${where})
  )`).get(...args).max_gap : null;
  const enough = coinbase ? sample.count === sample.hi - sample.lo + 1 : largestSampleGap !== null && largestSampleGap <= 90;
  const coverage = { count: sample.count, firstSampleAt: first?.event_at ?? null, lastSampleAt: last?.event_at ?? null };
  if (!spanValid || !enough) return { state: 'INSUFFICIENT_COVERAGE', observed: null, ...coverage, lineage: [] };
  const field = coinbase ? 'price' : 'bid';
  const measured = 100 * (Number(JSON.parse(last.body)[field]) / Number(JSON.parse(first.body)[field]) - 1);
  return {
    state: coinbase ? 'OBSERVED_PROVISIONAL_RESPONSE' : 'OBSERVED_SAMPLED_BID_RESPONSE',
    observed: measured, ...coverage, lineage: [first.id, last.id],
  };
}

export function settleMarketObservations(db, cutoffMs, marketEnabled, brokerEnabled = false) {
  const cutoff = asISO(cutoffMs);
  return transaction(db, () => {
    const open = db.prepare(`SELECT request.id,request.instrument,request.body,request.first_known_at,request.published_at
      FROM evidence request WHERE request.kind='INVESTIGATION' AND request.source_id=?
        AND json_extract(request.body,'$.state')='OBSERVATION_WINDOW_OPEN'
        AND json_extract(request.body,'$.deadline')<=?
        AND NOT EXISTS (SELECT 1 FROM evidence settled WHERE settled.kind='MARKET_RESPONSE'
          AND settled.source_id=? AND json_extract(settled.body,'$.requestId')=request.id)
      ORDER BY request.first_known_at LIMIT 20`).all(source, cutoff, source);
    for (const row of open) {
      const { caseId, deadline } = JSON.parse(row.body);
      const bases = [];
      if (marketEnabled && providerRights(marketSource, 'derive', row.instrument).allowed) bases.push(['COINBASE_TRADE_LAST', privateMarketProfile]);
      if (brokerEnabled) bases.push(['ETORO_BID', brokerMarketProfile]);
      if (!bases.length) bases.push([null, publicMetadataProfile]);
      for (const [basis, rightsProfile] of bases) {
        const match = basis ? measureMarketResponse(db, row, basis, deadline)
          : { state: 'MARKET_UNAVAILABLE', observed: null, count: 0, lineage: [] };
        appendEvidence(db, {
          kind: 'MARKET_RESPONSE', source, key: [row.id, basis], instrument: row.instrument, publishedAt: row.published_at,
          receivedAt: cutoff, processedAt: cutoff, rightsProfile, producerVersion: version,
          lineage: [row.id, ...match.lineage],
          body: { caseId, requestId: row.id, direction: 'NEWS_TO_MARKET', revision: 2,
            windowStart: row.first_known_at, windowEnd: deadline, state: match.state, observed: match.observed,
            count: match.count, firstSampleAt: match.firstSampleAt ?? null, lastSampleAt: match.lastSampleAt ?? null,
            attribution: 'ABSTAIN', basis },
        });
      }
    }
    return open.length;
  });
}

export function liveInvestigations(db, marketEnabled, cutoff, brokerEnabled = false, caseId = null, equityEnabled = false) {
  const equity = equityEnabled && providerRights(equitySource, 'private_display', 'SPY.IEX').allowed;
  return db.prepare(`SELECT id, body, instrument, first_known_at FROM evidence WHERE source_id = ?
    AND kind IN ('INVESTIGATION', 'MARKET_RESPONSE') AND first_known_at <= ? AND processed_at <= ?
    AND (rights_profile = ? OR (rights_profile = ? AND ? = 1) OR (rights_profile = ? AND ? = 1) OR (rights_profile = ? AND ? = 1))
    AND (? IS NULL OR json_extract(body,'$.caseId')=? OR json_extract(body,'$.relatedEventId')=?)
    ORDER BY first_known_at DESC, rowid DESC LIMIT 100`).all(source, cutoff, cutoff, publicMetadataProfile, privateMarketProfile, Number(marketEnabled),
      brokerMarketProfile, Number(brokerEnabled), equityMarketProfile, Number(equity), caseId, caseId, caseId)
    .map(row => ({ ...row, body: JSON.parse(row.body) }));
}

export function recordMarketEvidenceCorrection(db, episode, revisionEvidenceId, receiptAt, link = {}) {
  const query = order => db.prepare(`SELECT id,body,event_at FROM evidence WHERE source_id=? AND kind='INVESTIGATION'
    AND json_extract(body,'$.direction')='MARKET_TO_NEWS' AND json_extract(body,'$.episodeId')=?
    AND first_known_at<=? ORDER BY rowid ${order} LIMIT 1`).get(source, episode.id, receiptAt);
  const initial = query('ASC'), previous = query('DESC');
  if (!initial || !previous) return;
  const original = JSON.parse(initial.body);
  appendEvidence(db, {
    kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS_CORRECTION', episode.id, episode.revision],
    instrument: episode.instrument, eventAt: initial.event_at, receivedAt: receiptAt, processedAt: receiptAt,
    producerVersion: version, rightsProfile: link.marketProfile ?? privateMarketProfile, lineage: [previous.id, revisionEvidenceId],
    body: { caseId: original.caseId, episodeId: episode.id, direction: 'MARKET_TO_NEWS',
      state: episode.status === 'resolved' ? 'MARKET_EVIDENCE_CORRECTED_CLOSED' : 'MARKET_EVIDENCE_CORRECTED',
      revision: episode.revision, basis: original.basis ?? 'COINBASE_TRADE_LAST', attribution: 'ABSTAIN' },
  });
}
