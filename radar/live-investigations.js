import { appendEvidence } from './evidence.js';
import { providerRights } from './provider-rights.js';
import { transaction } from './store.js';
import { sessionAt } from './equity-session.js';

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

// I05 on equities (issue #105): with IEX streaming, a macro release opens observation windows for the index ETFs and an issuer
// release for that stock, among the configured symbols only. Added to the observation request, never to the claim's content.
export function equityObservationTargets(title, instruments, equity) {
  if (!equity?.symbols?.length) return [];
  const symbols = new Set(equity.symbols), out = new Set();
  for (const instrument of instruments ?? []) if (symbols.has(instrument)) out.add(`${instrument}.IEX`);
  if (MACRO.test(title ?? '')) for (const symbol of ['SPY', 'QQQ']) if (symbols.has(symbol)) out.add(`${symbol}.IEX`);
  return [...out];
}

const SPECIFIC_ASSETS = [
  ['BTC-USD', /\b(bitcoin|btc)\b/i], ['ETH-USD', /\b(ethereum|eth)\b/i], ['SOL-USD', /\b(solana|sol)\b/i],
  ['NVDA', /\b(nvidia|nvda)\b/i], ['AAPL', /\b(apple inc|aapl)\b/i], ['TSLA', /\b(tesla|tsla)\b/i],
];
// Only the instruments a text names (no macro fallback); shared with media mentions (sweep 8).
export const specificAssets = title => SPECIFIC_ASSETS.filter(([, term]) => term.test(title)).map(([instrument]) => instrument);

export function eligibleAssets(title) {
  const specific = specificAssets(title);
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

// Response on stored 15-second IEX bars, causally: only bar revisions known by the deadline; the baseline is the last priced bar
// that closed before the release entered the store; the end is the last priced bar closed by the deadline. A measurement needs
// regular-session, connected, correction-free bars with no hole over 90 s; otherwise the coverage state is reported instead.
const equityBarsKnown = db => db.prepare(`SELECT id, event_at, body FROM evidence WHERE source_id=? AND kind='BAR_REVISION' AND instrument=?
  AND json_extract(body,'$.interval_seconds')=15 AND event_at>=? AND event_at<? AND first_known_at<=? AND processed_at<=?
  ORDER BY event_at, json_extract(body,'$.revision')`);
function measureEquityResponse(db, row, deadline) {
  const startMs = Date.parse(row.first_known_at), endMs = Date.parse(deadline);
  if (sessionAt(startMs).state !== 'REGULAR' || sessionAt(endMs).state !== 'REGULAR') return { state: 'SESSION_CLOSED', observed: null, count: 0, lineage: [] };
  const latest = new Map();
  for (const bar of equityBarsKnown(db).all(equitySource, row.instrument, asISO(startMs - 120_000), deadline, deadline, deadline)) {
    latest.set(bar.event_at, { id: bar.id, startMs: Date.parse(bar.event_at), body: JSON.parse(bar.body) }); // later revision wins
  }
  const priced = [...latest.values()].filter(bar => bar.body.close !== null && !bar.body.voided).sort((a, b) => a.startMs - b.startMs);
  const baseline = priced.filter(bar => bar.startMs + 15_000 <= startMs).at(-1);
  const last = priced.filter(bar => bar.startMs + 15_000 <= endMs).at(-1);
  const used = baseline && last ? priced.filter(bar => bar.startMs >= baseline.startMs && bar.startMs <= last.startMs) : [];
  const coverage = { count: used.length - 1 < 0 ? 0 : used.length - 1, firstSampleAt: baseline ? asISO(baseline.startMs) : null, lastSampleAt: last ? asISO(last.startMs) : null };
  const clean = used.every(bar => bar.body.session === 'REGULAR' && bar.body.coverage === 'CONNECTED' && !bar.body.unresolvedCorrections);
  const holes = used.slice(1).some((bar, i) => bar.startMs - used[i].startMs > 90_000);
  if (!baseline || !last || last === baseline || startMs - (baseline.startMs + 15_000) > 90_000 || endMs - (last.startMs + 15_000) > 90_000 || holes || !clean) {
    return { state: 'INSUFFICIENT_COVERAGE', observed: null, ...coverage, lineage: [] };
  }
  return { state: 'OBSERVED_PROVISIONAL_RESPONSE', observed: 100 * (last.body.close / baseline.body.close - 1), ...coverage, lineage: [baseline.id, last.id] };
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

export function settleMarketObservations(db, cutoffMs, marketEnabled, brokerEnabled = false, equity = null) {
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
      if (row.instrument?.endsWith('.IEX')) {
        if (equity && providerRights(equitySource, 'derive', row.instrument).allowed) bases.push(['ALPACA_IEX_TRADE_LAST', equityMarketProfile]);
      } else {
        if (marketEnabled && providerRights(marketSource, 'derive', row.instrument).allowed) bases.push(['COINBASE_TRADE_LAST', privateMarketProfile]);
        if (brokerEnabled) bases.push(['ETORO_BID', brokerMarketProfile]);
      }
      if (!bases.length) bases.push([null, publicMetadataProfile]);
      for (const [basis, rightsProfile] of bases) {
        const match = basis === 'ALPACA_IEX_TRADE_LAST' ? measureEquityResponse(db, row, deadline) : basis ? measureMarketResponse(db, row, basis, deadline)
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
