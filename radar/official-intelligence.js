import { parseSecSubmissions } from './sec-submissions.js';
import { earningsCadence, recordEarningsCadence } from './earnings-cadence.js';
import { extractBeaFacts } from './bea-facts.js';
import { extractBlsIndicators } from './bls-indicators.js';
import { parseNews } from './news.js';
import { appendEvidence, evidenceId } from './evidence.js';
import { appendRecord, hash } from './store.js';
import { NEWS_SOURCE, SOURCES } from './config.js';
import { eligibleAssets, equityObservationTargets, linkLateOfficialEvidence, requestMarketObservation } from './live-investigations.js';
import { providerRights, RIGHTS_VERSION } from './provider-rights.js';

const version = 'OfficialIntelligence/3';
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

export const secPressSource = {
  id: 'sec-press',
  kind: 'news',
  name: 'U.S. Securities and Exchange Commission · press releases',
  url: 'https://www.sec.gov/news/pressreleases.rss',
  interval_ms: 180_000,
  userAgent: 'Genesis Terminal public RSS reader https://github.com/kalashgit/AION-ORACLE-LAB',
  publisher: 'U.S. Securities and Exchange Commission',
  license: 'https://www.sec.gov/about/developer-resources',
  rightsProfile: 'sec-public-press-metadata/1',
  parse: xml => parseNews(xml, 'www.sec.gov').flatMap(item => {
    const url = new URL(item.url);
    if (!/^\/newsroom\/press-releases\/[a-z0-9-]+$/i.test(url.pathname)) return [];
    const tags = ['regulatory'];
    if (/\b(crypto(?:currenc(?:y|ies))?|digital assets?|stablecoins?|bitcoin|ethereum|solana)\b/i.test(item.title)) tags.push('crypto');
    return [{
      key: url.origin + url.pathname, url: url.origin + url.pathname,
      title: item.title.slice(0, 400), publishedAt: item.publishedAt, tags,
    }];
  }),
};

const ecbPressLink = /^https:\/\/www\.ecb\.europa\.eu\/{1,2}(press\/pr\/date\/\d{4}\/html\/ecb\.(pr|mp)\d{6}~[0-9a-f]+\.en\.html)$/;
const eurUsdBrokerInstrument = 'ETORO-1';

export const ecbSource = {
  id: 'ecb-releases',
  kind: 'news',
  name: 'European Central Bank · press releases',
  url: 'https://www.ecb.europa.eu/rss/press.html',
  interval_ms: 180_000,
  maxBytes: 128_000,
  userAgent: 'Genesis Terminal institutional release metadata reader',
  publisher: 'European Central Bank',
  license: 'https://www.ecb.europa.eu/services/disclaimer/html/index.en.html',
  rightsProfile: 'ecb-institutional-release-metadata/1',
  parse: xml => parseNews(xml, 'www.ecb.europa.eu', link => {
    const match = ecbPressLink.exec(link);
    return match ? `https://www.ecb.europa.eu/${match[1]}` : null;
  }).map(item => {
    const monetaryDecision = ecbPressLink.exec(item.url)[2] === 'mp';
    const tags = ['macro', 'euro area'];
    if (/\b(DLT|distributed ledger|tokenis(?:ed|ation)|tokeniz(?:ed|ation)|digital euro)\b/i.test(item.title)) tags.push('digital finance');
    if (monetaryDecision) tags.push('monetary policy', 'EURUSD');
    return {
      key: item.url, url: item.url, title: item.title.slice(0, 400), publishedAt: item.publishedAt, tags,
      instruments: monetaryDecision ? [eurUsdBrokerInstrument, ...eligibleAssets('monetary policy')] : [],
    };
  }),
};

// Sweep 8 (Master Codex: central bank feeds). A rule decides which items may open a market observation window and a
// notification ("market-relevant"); everything else is recorded as quiet context (no notification, no observation).
// Fixed, versioned keyword rules on the official title, never a model.
export const CENTRAL_BANK_RULES = Object.freeze({ version: 'genesis-central-bank-relevance/1' });
const policyWords = /\b(monetary policy|bank rate|policy rate|interest rates?|inflation|economic outlook|the economy|outlook for economic activity|financial stability|fomc)\b/i;

// Federal Reserve Board speeches: Board-hosted speech titles, times and links (same Board terms as press releases).
export const fedSpeechSource = {
  id: 'federal-reserve:speeches', // under the Fed's id, so a revocation of the Fed's rights purges speeches too
  policyId: 'federal-reserve',
  kind: 'news',
  name: 'Federal Reserve Board · speeches',
  url: 'https://www.federalreserve.gov/feeds/speeches.xml',
  interval_ms: 10 * 60_000,
  maxBytes: 128_000,
  userAgent: 'Genesis-Terminal/1 (Board speech metadata reader)',
  publisher: 'Board of Governors of the Federal Reserve System',
  license: fedPolicy,
  rightsProfile: 'fed-board-speech-metadata/1',
  parse: xml => parseNews(xml).flatMap(item => {
    const url = new URL(item.url);
    if (url.port || !/^\/newsevents\/speech\/[a-z]+\d{8}[a-z]\.htm$/i.test(url.pathname)) return [];
    const relevant = policyWords.test(item.title);
    return [{ key: url.origin + url.pathname, url: url.origin + url.pathname, title: `Fed speech: ${item.title}`.slice(0, 400),
      publishedAt: item.publishedAt, tags: ['macro', 'speech', 'central bank'], ...(relevant ? {} : { quiet: true, instruments: [] }) }];
  }),
};

// Bank of England news feed. Terms (bankofengland.co.uk/legal, read 2 Dec 2026): download and display for personal,
// non-commercial use; titles, times and links only, with Bank of England credit. Statistical notices are left out.
export const boeSource = {
  id: 'boe-news',
  kind: 'news',
  name: 'Bank of England · news and policy',
  url: 'https://www.bankofengland.co.uk/rss/news',
  interval_ms: 10 * 60_000,
  maxBytes: 256_000,
  userAgent: 'Genesis Terminal institutional release metadata reader',
  publisher: 'Bank of England',
  license: 'https://www.bankofengland.co.uk/legal',
  rightsProfile: 'boe-personal-release-metadata/1',
  parse: xml => parseNews(xml, 'www.bankofengland.co.uk').flatMap(item => {
    const url = new URL(item.url);
    if (url.search || /^\/statistics\//.test(url.pathname)) return [];
    const policy = /^\/monetary-policy-(summary-and-minutes|report)\//.test(url.pathname) || /\b(bank rate|monetary policy summary)\b/i.test(item.title);
    // A page first published in an earlier year and re-dated in the feed is an update, not a new release.
    const pathYear = Number(/\/(20\d\d)\//.exec(url.pathname)?.[1]);
    const updated = Number.isFinite(pathYear) && pathYear < new Date(item.publishedAt).getUTCFullYear();
    const tags = ['macro', 'central bank', 'United Kingdom', ...(policy ? ['monetary policy', 'GBPUSD'] : []), ...(updated ? ['updated page'] : [])];
    const relevant = !updated && (policy || policyWords.test(item.title) || /^\/financial-policy-committee-record\//.test(url.pathname));
    return [{ key: url.origin + url.pathname, url: url.origin + url.pathname, title: item.title.slice(0, 400), publishedAt: item.publishedAt, tags,
      ...(relevant ? (policy ? { instruments: eligibleAssets('monetary policy') } : {}) : { quiet: true, instruments: [] }) }];
  }),
};

// Bank of Japan "what's new" feed. Terms (boj.or.jp/en/about/copyright.htm, read 2 Dec 2026): copying permitted with the
// Bank of Japan credited, except for commercial purposes; titles, times and links only.
export const bojSource = {
  id: 'boj-whatsnew',
  kind: 'news',
  name: 'Bank of Japan · releases',
  url: 'https://www.boj.or.jp/en/rss/whatsnew.xml',
  interval_ms: 10 * 60_000,
  maxBytes: 256_000,
  userAgent: 'Genesis Terminal institutional release metadata reader',
  publisher: 'Bank of Japan',
  license: 'https://www.boj.or.jp/en/about/copyright.htm',
  rightsProfile: 'boj-noncommercial-release-metadata/1',
  // The feed's links use http; the same paths are served over https, which is the only scheme Genesis accepts.
  parse: xml => parseNews(xml, 'www.boj.or.jp', link => {
    const match = /^https?:\/\/www\.boj\.or\.jp(\/en\/[A-Za-z0-9_./-]+)$/.exec(link);
    return match ? `https://www.boj.or.jp${match[1]}` : null;
  }).map(item => {
    const url = new URL(item.url);
    const policy = /^\/en\/mopo\//.test(url.pathname) || /\b(statement on monetary policy|monetary policy meeting)\b/i.test(item.title);
    const governor = /\bspeech by governor\b/i.test(item.title);
    const tags = ['macro', 'central bank', 'Japan', ...(policy ? ['monetary policy', 'USDJPY'] : []), ...(governor ? ['speech'] : [])];
    return { key: url.origin + url.pathname, url: url.origin + url.pathname, title: item.title.slice(0, 400), publishedAt: item.publishedAt, tags,
      ...(policy || governor ? (policy ? { instruments: eligibleAssets('monetary policy') } : {}) : { quiet: true, instruments: [] }) };
  }),
};

const beaRights = 'https://www.copyright.gov/title17/92chap1.html#105';
const beaRelease = /^(?:https:\/\/)?(?:www\.)?bea\.gov(\/news\/\d{4}\/[a-z0-9-]+)$/;
const nationalBeaRelease = /^(?:GDP \(|Gross Domestic Product,|Personal Income and Outlays,|U\.S\. International Trade in Goods and Services,)/i;

export const beaSource = {
  id: 'bea-releases',
  kind: 'news',
  name: 'Bureau of Economic Analysis · national releases',
  url: 'https://apps.bea.gov/rss/rss.xml',
  // The official feed declares a 17-minute RSS TTL.
  interval_ms: 17 * 60_000,
  userAgent: 'Genesis Terminal public economic release reader',
  accept: 'text/xml',
  publisher: 'U.S. Bureau of Economic Analysis',
  license: beaRights,
  rightsProfile: 'bea-public-release-facts/2',
  parse: xml => {
    const items = parseNews(xml, 'www.bea.gov', link => {
      const match = beaRelease.exec(link);
      return match ? `https://www.bea.gov${match[1]}` : null;
    }, extractBeaFacts);
    if (!items.length) throw new Error('No recognized BEA release metadata');
    return items.filter(item => nationalBeaRelease.test(item.title)).map(item => ({
      key: item.url, url: item.url, title: item.title.slice(0, 400), publishedAt: item.publishedAt, facts: item.facts,
      // National aggregates warrant observing the monitored crypto markets as
      // broad macro context. This mapping makes no claim about expected direction.
      instruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
      tags: ['macro', 'national release'],
    }));
  },
};

export const blsIndicatorSource = {
  id: 'bls-indicators',
  kind: 'news',
  contextOnly: true,
  name: 'Bureau of Labor Statistics · major indicators',
  url: 'https://www.bls.gov/feed/bls_latest.rss',
  interval_ms: 10 * 60_000,
  maxBytes: 64_000,
  userAgent: 'Genesis Terminal public economic release reader',
  publisher: 'U.S. Bureau of Labor Statistics',
  license: 'https://www.bls.gov/bls/linksite.htm',
  rightsProfile: 'bls-public-major-indicator-snapshot/1',
  parse: xml => {
    const items = parseNews(xml, 'www.bls.gov', null, extractBlsIndicators);
    if (items.length !== 1 || items[0].url !== 'https://www.bls.gov/bls/' || !items[0].facts.length) {
      throw new Error('Expected the official BLS major indicators digest');
    }
    const { facts, publishedAt } = items[0];
    return [{ key: 'bls-major-indicator-snapshot', url: 'https://www.bls.gov/bls/',
      title: 'BLS major economic indicators snapshot', facts, publishedAt, instruments: [], tags: ['macro', 'official snapshot'] }];
  },
};

const issuers = [
  { instrument: 'NVDA', cik: '0001045810' },
  { instrument: 'AAPL', cik: '0000320193' },
  { instrument: 'TSLA', cik: '0001318605' },
];

// Sweep 7 titles: Form 4 insider reports, and 8-K item labels (Item 2.02 = results of operations, i.e. an earnings release).
// Item labels apply to filings accepted from 2 Dec 2026: an earlier stored filing keeps its original title and tags, so no
// past record is revised just because Genesis learned to label it.
export const SEC_LABELS_FROM_MS = Date.parse('2026-12-02T00:00:00Z');
export function secItem(identity, filing) {
  const insider = filing.form === '4' || filing.form === '4/A';
  const earnings = filing.publishedAtMs >= SEC_LABELS_FROM_MS && filing.items?.includes('2.02');
  return {
    key: filing.accession,
    url: `https://www.sec.gov/Archives/edgar/data/${Number(identity.cik)}/${filing.accession.replaceAll('-', '')}/${filing.documentName}`,
    title: insider ? `${identity.instrument} insider transaction report (Form ${filing.form}); details in the filing`
      : earnings ? `${identity.instrument} filed Form ${filing.form}: results of operations (Item 2.02, earnings release)` : `${identity.instrument} filed Form ${filing.form}`,
    publishedAt: new Date(filing.publishedAtMs).toISOString(),
    instrument: identity.instrument,
    tags: ['filing', identity.instrument, ...(filing.form.endsWith('/A') ? ['amendment'] : []), ...(insider ? ['insider'] : []), ...(earnings ? ['earnings'] : [])],
  };
}

export function secSources(contact) {
  if (contact === undefined || contact === '') return [];
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact) || contact.length > 160) {
    throw new Error('GENESIS_SEC_CONTACT_INVALID');
  }
  return issuers.map(identity => ({
    id: `sec-edgar:${identity.instrument}`,
    policyId: 'sec-edgar',
    issuer: identity,
    kind: 'news',
    name: `SEC EDGAR · ${identity.instrument}`,
    url: `https://data.sec.gov/submissions/CIK${identity.cik}.json`,
    interval_ms: 120_000,
    userAgent: `Genesis Terminal filing metadata reader ${contact}`,
    publisher: 'SEC EDGAR',
    license: 'https://www.sec.gov/about/developer-resources',
    rightsProfile: 'sec-public-submissions-metadata/1',
    parse: (content, receivedMs) => {
      const filings = parseSecSubmissions(JSON.parse(content), identity, receivedMs, { insider: true });
      const items = [...filings].sort((a, b) => b.publishedAtMs - a.publishedAtMs).slice(0, 60).map(filing => secItem(identity, filing));
      // Guardian gap risk: the earnings-release cadence from the whole filing list (not only the 60 shown).
      items.earnings = earningsCadence(filings, identity.instrument);
      return items;
    },
    afterIngest(db, items, recordedAt) {
      if (providerRights('sec-edgar', 'derive').allowed) recordEarningsCadence(db, this, items.earnings, recordedAt);
    },
  }));
}

// The caller owns the transaction so registry, evidence and poll success commit together.
export function ingestOfficialItems(db, source, items, recordedAt, { brokerEnabled = false, equity = null } = {}) {
  for (const purpose of ['observe', 'retain', 'derive', 'private_display']) {
    if (!providerRights(source.policyId ?? source.id, purpose).allowed) throw new Error('RIGHTS_BLOCKED');
  }
  const latestById = db.prepare('SELECT revision,summary,published_at FROM current_events WHERE id = ?');
  const seenContent = db.prepare('SELECT 1 FROM events WHERE id = ? AND content_hash = ?');
  const priorClaim = db.prepare('SELECT body FROM evidence WHERE id=?');
  let inserted = 0;
  let dataAt = null;
  for (const item of items) {
    if (item.publishedAt > recordedAt) continue;
    if (!dataAt || item.publishedAt > dataAt) dataAt = item.publishedAt;
    const id = hash(JSON.stringify([source.id, item.key]));
    // Keep content identity independent of the derived asset classification.
    const content = [item.title, item.publishedAt, item.tags];
    const facts = item.facts ?? [];
    if (facts.length) content.push(facts);
    const contentHash = hash(JSON.stringify(content));
    const instruments = item.instruments ?? (item.instrument ? [item.instrument] : eligibleAssets(item.title));
    // Quiet context (sweep 8) is tagged so the catalyst wire never treats it as a Tier-1 market mover.
    const tags = [...new Set([...item.tags, ...(item.quiet ? ['quiet context'] : []), ...instruments])];
    if (seenContent.get(id, contentHash)) continue;
    const latest = latestById.get(id);
    if (source.contextOnly && latest && item.publishedAt < latest.published_at) continue;
    const revision = (latest?.revision ?? 0) + 1;
    const key = [id, revision];
    const previous = revision > 1 ? [evidenceId('INTELLIGENCE_CLAIM', source.id, [id, revision - 1])] : [];
    const previousFacts = previous.length ? JSON.parse(priorClaim.get(previous[0])?.body ?? '{}').facts ?? [] : [];
    const sameMetadata = latest?.summary === item.title && latest?.published_at === item.publishedAt;
    if (sameMetadata && !facts.length && previousFacts.length) continue;
    const enriched = sameMetadata && facts.length && !previousFacts.length;
    const factsChanged = sameMetadata && previousFacts.length && JSON.stringify(facts) !== JSON.stringify(previousFacts);
    let change = 'FIRST_OBSERVATION';
    if (revision > 1) {
      change = source.contextOnly && !sameMetadata ? 'OFFICIAL_SNAPSHOT_UPDATE'
        : enriched ? 'OFFICIAL_FACTS_ADDED' : factsChanged ? 'OFFICIAL_FACT_CORRECTION' : 'METADATA_CORRECTION';
    }
    const outbox = !source.contextOnly && !item.quiet &&
      ((revision > 1 && !enriched) || Date.parse(recordedAt) - Date.parse(item.publishedAt) <= notifyWindowMs);
    const claimId = appendEvidence(db, {
      kind: 'INTELLIGENCE_CLAIM', source: source.id, key, instrument: item.instrument,
      publishedAt: item.publishedAt, eventAt: item.publishedAt, receivedAt: recordedAt,
      processedAt: recordedAt, producerVersion: version, rightsProfile: source.rightsProfile,
      lineage: previous,
      body: {
        eventId: id, revision, state: 'VERIFIED',
        verificationScope: source.contextOnly ? 'OFFICIAL_REPORTED_SNAPSHOT'
          : facts.length ? 'OFFICIAL_REPORTED_VALUES' : 'OFFICIAL_PUBLICATION_METADATA',
        change, summary: item.title,
        url: item.url, publisher: source.publisher, license: source.license,
        instruments, ...(facts.length ? { facts } : {}), ...(item.quiet ? { relevance: 'QUIET_CONTEXT' } : {}),
        rightsPolicyVersion: RIGHTS_VERSION, attribution: 'ABSTAIN',
      },
    });
    if (!source.contextOnly && !item.quiet) {
      requestMarketObservation(db, { caseId: id, claimId, instruments: [...instruments, ...equityObservationTargets(item.title, instruments, equity)],
        publishedAt: item.publishedAt, receiptAt: recordedAt, revision });
      linkLateOfficialEvidence(db, { caseId: id, claimId, instruments, title: item.title, url: item.url,
        publishedAt: item.publishedAt, receiptAt: recordedAt, revision, brokerEnabled });
    }
    inserted += appendRecord(db, 'events', {
      row_id: `${id}:${revision}`, id, revision, recorded_at: recordedAt,
      published_at: item.publishedAt, status: 'verified', source_id: source.id,
      source_item_id: item.key, rights_tag: JSON.stringify({ display: true, ai: false, profile: source.rightsProfile }),
      summary: item.title, url: item.url, instrument_tags: JSON.stringify(tags), content_hash: contentHash,
      outbox: Number(outbox),
    });
  }
  return { dataAt, inserted };
}

export function officialTimeline(db, source, { eventId, cutoff }) {
  if (!/^[a-f0-9]{64}$/.test(eventId) || !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString() !== cutoff) {
    throw new TypeError('Invalid event identity or as-of time');
  }
  const policyId = /^sec-edgar:(NVDA|AAPL|TSLA)$/.test(source) ? 'sec-edgar' : source === 'federal-reserve:speeches' ? 'federal-reserve' : source;
  if (!providerRights(policyId, 'private_display').allowed) return [];
  return db.prepare(`SELECT id, published_at, first_known_at, lineage, body FROM evidence
    WHERE kind = 'INTELLIGENCE_CLAIM' AND source_id = ? AND first_known_at <= ?
      AND processed_at <= ? AND json_extract(body, '$.eventId') = ?
    ORDER BY first_known_at DESC, json_extract(body, '$.revision') DESC LIMIT 100`)
    .all(source, cutoff, cutoff, eventId).map(row => ({
      ...row, lineage: JSON.parse(row.lineage), body: JSON.parse(row.body),
    }));
}
