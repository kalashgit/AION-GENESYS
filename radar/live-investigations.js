import { appendEvidence } from './evidence.js';
import { providerRights } from './provider-rights.js';
import { transaction } from './store.js';

const marketSource = 'coinbase-exchange-private';
const source = 'oracle-intelligence-bureau';
const version = 'OracleOIB/2.0';
const publicMetadataProfile = 'oib-official-metadata/1';
const privateMarketProfile = 'coinbase-founder-private-deterministic/1';
const responseMs = 5 * 60_000;
const relevanceMs = 30 * 60_000;
const tracked = Object.freeze(['BTC-USD', 'ETH-USD', 'SOL-USD']);
const asISO = ms => new Date(ms).toISOString();

export function eligibleAssets(title) {
  const specific = [
    ['BTC-USD', /\b(bitcoin|btc)\b/i], ['ETH-USD', /\b(ethereum|eth)\b/i], ['SOL-USD', /\b(solana|sol)\b/i],
  ].filter(([, term]) => term.test(title)).map(([instrument]) => instrument);
  if (specific.length) return specific;
  return /\b(fomc|monetary policy|federal funds rate|digital assets?|crypto(?:currenc(?:y|ies))?|stablecoins?)\b/i.test(title) ? tracked : [];
}

export function linkMarketEpisode(db, { revisionId, episodeId, instrument, marketAt, receiptAt, technicalContext = null }) {
  if (!providerRights(marketSource, 'derive', instrument).allowed) return;
  const marketMs = Date.parse(marketAt);
  const claims = db.prepare(`SELECT id, body FROM evidence WHERE kind = 'INTELLIGENCE_CLAIM' AND published_at BETWEEN ? AND ?
    AND first_known_at <= ? AND processed_at <= ? AND rights_profile != 'owned-synthetic/1'
    ORDER BY first_known_at DESC, rowid DESC LIMIT 40`)
    .all(asISO(marketMs - relevanceMs), marketAt, receiptAt, receiptAt)
    .map(row => ({ id: row.id, ...JSON.parse(row.body) }));
  const relevant = new Map();
  for (const claim of claims) {
    if (relevant.has(claim.eventId) || !eligibleAssets(claim.summary).includes(instrument)) continue;
    relevant.set(claim.eventId, claim);
  }
  const context = [...relevant.values()].slice(0, 5);
  appendEvidence(db, {
    kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS', episodeId], instrument, eventAt: marketAt,
    receivedAt: receiptAt, processedAt: receiptAt, producerVersion: version, rightsProfile: privateMarketProfile,
    lineage: [revisionId, ...context.map(claim => claim.id)],
    body: { caseId: context[0]?.eventId ?? episodeId, episodeId, direction: 'MARKET_TO_NEWS',
      state: context.length ? 'CONTEXT_ONLY' : 'NO_MATCH', supporting: context.map(claim => ({ title: claim.summary, url: claim.url })),
      technicalContext,
      competingHypotheses: ['Market-specific order flow', 'Other contemporaneous developments'],
      attribution: 'ABSTAIN' },
  });
}

export function requestMarketObservation(db, { caseId, claimId, title, publishedAt, receiptAt, revision, instrument: issuer }) {
  if (revision !== 1 || Date.parse(receiptAt) - Date.parse(publishedAt) > relevanceMs) return;
  for (const instrument of issuer ? [issuer] : eligibleAssets(title)) {
    const deadline = asISO(Date.parse(receiptAt) + responseMs);
    const key = ['NEWS_TO_MARKET', caseId, instrument, 1];
    appendEvidence(db, {
      kind: 'INVESTIGATION', source, key, instrument, publishedAt,
      receivedAt: receiptAt, processedAt: receiptAt, producerVersion: version, rightsProfile: publicMetadataProfile, lineage: [claimId],
      body: { caseId, direction: 'NEWS_TO_MARKET', state: 'OBSERVATION_WINDOW_OPEN',
        revision: 1, deadline, hypothesis: 'Check for a price move after the release entered the evidence store',
        attribution: 'ABSTAIN' },
    });
  }
}

export function settleMarketObservations(db, cutoffMs, marketEnabled) {
  const cutoff = asISO(cutoffMs);
  return transaction(db, () => {
    const open = db.prepare(`SELECT request.id, request.instrument, request.body, request.first_known_at, request.published_at
      FROM evidence request WHERE request.kind = 'INVESTIGATION' AND request.source_id = ?
        AND json_extract(request.body, '$.state') = 'OBSERVATION_WINDOW_OPEN'
        AND json_extract(request.body, '$.deadline') <= ?
        AND NOT EXISTS (SELECT 1 FROM evidence settled WHERE settled.kind = 'MARKET_RESPONSE'
          AND settled.source_id = ? AND json_extract(settled.body, '$.requestId') = request.id)
      ORDER BY request.first_known_at LIMIT 20`).all(source, cutoff, source);
    for (const row of open) {
      const { caseId, deadline } = JSON.parse(row.body);
      const permitted = marketEnabled && providerRights(marketSource, 'derive', row.instrument).allowed;
      const args = [marketSource, row.instrument, row.first_known_at, deadline, deadline];
      const where = `FROM evidence WHERE source_id = ? AND instrument = ? AND kind = 'MARKET_OBSERVATION'
        AND event_at >= ? AND event_at <= ? AND first_known_at <= ? AND json_extract(body, '$.channel') = 'WS_MATCHES'`;
      const edge = order => db.prepare(`SELECT id, event_at, body ${where} ORDER BY event_at ${order}, id ${order} LIMIT 1`).get(...args);
      const first = permitted ? edge('ASC') : null, last = permitted ? edge('DESC') : null;
      const sample = permitted ? db.prepare(`SELECT COUNT(*) AS count, MIN(json_extract(body,'$.id')) AS lo,
        MAX(json_extract(body,'$.id')) AS hi ${where}`).get(...args) : null;
      const observed = first && last && first.id !== last.id && sample.count === sample.hi - sample.lo + 1 &&
        Date.parse(first.event_at) - Date.parse(row.first_known_at) <= 30_000 && Date.parse(deadline) - Date.parse(last.event_at) <= 30_000;
      const measured = observed ? 100 * (Number(JSON.parse(last.body).price) / Number(JSON.parse(first.body).price) - 1) : null;
      appendEvidence(db, {
        kind: 'MARKET_RESPONSE', source, key: row.id, instrument: row.instrument, publishedAt: row.published_at,
        receivedAt: cutoff, processedAt: cutoff, rightsProfile: permitted ? privateMarketProfile : publicMetadataProfile, producerVersion: version,
        lineage: [row.id, ...(observed ? [first.id, last.id] : [])],
        body: { caseId, requestId: row.id, direction: 'NEWS_TO_MARKET', revision: 2, windowEnd: deadline,
          state: observed ? 'OBSERVED_PROVISIONAL_RESPONSE' : permitted ? 'INSUFFICIENT_COVERAGE' : 'MARKET_UNAVAILABLE',
          observed: measured, count: sample?.count ?? 0, attribution: 'ABSTAIN', basis: observed ? 'COINBASE_TRADE_LAST' : null },
      });
    }
    return open.length;
  });
}

export function liveInvestigations(db, marketEnabled, cutoff) {
  return db.prepare(`SELECT id, body, instrument, first_known_at FROM evidence WHERE source_id = ?
    AND kind IN ('INVESTIGATION', 'MARKET_RESPONSE') AND first_known_at <= ? AND processed_at <= ?
    AND (rights_profile = ? OR ? = 1)
    ORDER BY first_known_at DESC, rowid DESC LIMIT 100`).all(source, cutoff, cutoff, publicMetadataProfile, Number(marketEnabled))
    .map(row => ({ ...row, body: JSON.parse(row.body) }));
}

export function recordMarketEvidenceCorrection(db, episode, revisionEvidenceId, receiptAt) {
  const previous = db.prepare(`SELECT id,body FROM evidence WHERE source_id=? AND kind='INVESTIGATION'
    AND json_extract(body,'$.direction')='MARKET_TO_NEWS' AND json_extract(body,'$.episodeId')=?
    AND first_known_at<=? ORDER BY rowid DESC LIMIT 1`).get(source, episode.id, receiptAt);
  if (!previous) return;
  const original = JSON.parse(previous.body);
  appendEvidence(db, {
    kind: 'INVESTIGATION', source, key: ['MARKET_TO_NEWS_CORRECTION', episode.id, episode.revision],
    instrument: episode.instrument, eventAt: episode.start_at, receivedAt: receiptAt, processedAt: receiptAt,
    producerVersion: version, rightsProfile: privateMarketProfile, lineage: [previous.id, revisionEvidenceId],
    body: { caseId: original.caseId, episodeId: episode.id, direction: 'MARKET_TO_NEWS',
      state: episode.status === 'resolved' ? 'MARKET_EVIDENCE_CORRECTED_CLOSED' : 'MARKET_EVIDENCE_CORRECTED',
      revision: episode.revision, attribution: 'ABSTAIN' },
  });
}
