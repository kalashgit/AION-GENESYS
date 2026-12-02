export const RIGHTS_VERSION = 'GenesisProviderRights/3';

// 'export' (S02): sending structural trace metadata (identifiers, kinds, times, versions: no prices, sizes, text or directions) to the
// founder's own observability project. Separate from every other purpose, denied unless the founder attests; it never covers
// derived values or content, model inference, training or redistribution.
const purposes = [
  'observe', 'retain', 'derive', 'private_display', 'export', 'ai_inference', 'external_model_transfer',
  'model_training', 'redistribute', 'broker_write',
];
const restricted = ['ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write'];

const providers = {
  'coinbase-exchange-private': {
    name: 'Coinbase Exchange private research', status: 'AUTHORIZED_PRIVATE_RESEARCH',
    evidence: ['https://github.com/kalashgit/AION-GENESYS/issues/90', 'https://www.coinbase.com/legal/market_data'],
    approval: 'FOUNDER_ASSERTED_PRIVATE_DETERMINISTIC', instruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW', export: 'FOUNDER_ATTESTATION',
    reason: 'Private deterministic observation for the founder in the local Terminal.',
  },
  'coinbase-btc-usd': {
    name: 'Coinbase Exchange BTC-USD',
    evidence: ['https://github.com/kalashgit/AION-GENESYS/issues/90', 'https://www.coinbase.com/legal/market_data'],
    approval: 'FOUNDER_ASSERTED',
    instrument: 'BTC-USD',
    observe: 'ALLOW',
    status: 'RIGHTS_BLOCKED',
    reason: 'Private display, durable retention and derived-feature scope require review.',
  },
  'federal-reserve': {
    name: 'Federal Reserve RSS', status: 'METADATA_RIGHTS_VERIFIED',
    evidence: ['https://www.federalreserve.gov/feeds/feeds.htm', 'https://www.federalreserve.gov/disclaimer.htm',
      'https://www.federalreserve.gov/feeds/speeches.xml'],
    approval: 'PUBLIC_DOMAIN_BOARD_METADATA',
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Board-authored press-release and speech metadata (titles, times, links) with attribution.',
  },
  'bls-calendar': {
    name: 'U.S. Bureau of Labor Statistics release calendar', status: 'PUBLIC_METADATA_RIGHTS_VERIFIED',
    approval: 'US_GOVERNMENT_PUBLIC_DOMAIN',
    evidence: ['https://www.bls.gov/schedule/news_release/bls.ics', 'https://www.bls.gov/bls/linksite.htm'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Machine-readable Bureau release schedule with public-domain attribution.',
  },
  'bls-indicators': {
    name: 'U.S. Bureau of Labor Statistics latest indicators', status: 'PUBLIC_AGENCY_FACTS_RIGHTS_VERIFIED',
    approval: 'US_GOVERNMENT_PUBLIC_DOMAIN',
    evidence: ['https://www.bls.gov/feed/bls_latest.rss', 'https://www.bls.gov/bls/linksite.htm'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Agency-published aggregate indicator values, series and periods with attribution.',
  },
  'sec-press': {
    name: 'SEC press releases', status: 'PUBLIC_METADATA_RIGHTS_VERIFIED',
    approval: 'US_GOVERNMENT_PUBLIC_DOMAIN',
    evidence: ['https://www.sec.gov/news/pressreleases.rss', 'https://www.sec.gov/about/developer-resources'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Official SEC publication title, time and canonical link only.',
  },
  'ecb-releases': {
    name: 'European Central Bank institutional press releases', status: 'ATTRIBUTED_METADATA_RIGHTS_VERIFIED',
    approval: 'ECB_ATTRIBUTED_INSTITUTIONAL_METADATA',
    evidence: ['https://www.ecb.europa.eu/home/html/rss.en.html',
      'https://www.ecb.europa.eu/services/disclaimer/html/index.en.html'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Direct institutional release titles, times and links with ECB credit. Named-author documents are outside this use.',
  },
  // Sweep 8 (Master Codex sources). Terms read 2 Dec 2026; titles, times and links only, with credit.
  'boe-news': {
    name: 'Bank of England news feed', status: 'PERSONAL_USE_TERMS_VERIFIED',
    approval: 'BOE_PERSONAL_NONCOMMERCIAL_METADATA',
    evidence: ['https://www.bankofengland.co.uk/rss/news', 'https://www.bankofengland.co.uk/legal'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Download and display for personal, non-commercial use (Bank of England terms). Release titles, times and links with credit; no reuse beyond the founder\'s private screen.',
  },
  'boj-whatsnew': {
    name: 'Bank of Japan releases feed', status: 'NONCOMMERCIAL_TERMS_VERIFIED',
    approval: 'BOJ_NONCOMMERCIAL_CREDITED_METADATA',
    evidence: ['https://www.boj.or.jp/en/rss/whatsnew.xml', 'https://www.boj.or.jp/en/about/copyright.htm'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Copying permitted with the Bank of Japan credited, except for commercial purposes. Release titles, times and links only.',
  },
  'gdelt-doc': {
    name: 'GDELT DOC 2.0 news mentions', status: 'OPEN_TERMS_VERIFIED',
    approval: 'GDELT_OPEN_USE_WITH_CITATION',
    evidence: ['https://www.gdeltproject.org/about.html#termsofuse', 'https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'GDELT datasets: unlimited use without fee, citing the GDELT Project with a link. Headlines remain the outlets\' own: shown as unverified media reports with outlet and link; never sent to a model.',
  },
  'bea-releases': {
    name: 'Bureau of Economic Analysis national releases', status: 'PUBLIC_AGENCY_FACTS_RIGHTS_VERIFIED',
    approval: 'US_GOVERNMENT_PUBLIC_DOMAIN',
    evidence: ['https://apps.bea.gov/rss/rss.xml', 'https://www.copyright.gov/title17/92chap1.html#105'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Agency-authored national release metadata and reported aggregate values with source attribution.',
  },
  'sec-edgar': {
    name: 'SEC EDGAR', status: 'CONTACT_REQUIRED',
    approval: 'SEC_PUBLIC_SUBMISSIONS_METADATA',
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    evidence: ['https://www.sec.gov/search-filings/edgar-application-programming-interfaces'],
    reason: 'Set the SEC fair-access contact to poll public filing identifiers and timestamps.',
  },
  // Issue #105. Published Alpaca terms: services and content for personal, non-commercial use; no reproduction,
  // redistribution or sharing of data or derivatives with third parties; access tied to non-professional status.
  // Local retention and deterministic derivation are not addressed explicitly, so they stay closed until the founder
  // records an account-specific attestation (append-only, replayed at start). AI, model transfer, training,
  // redistribution and broker writes are never allowed here.
  'alpaca-iex': {
    name: 'Alpaca IEX real-time equities (Basic plan)', status: 'PERSONAL_USE_TERMS_PUBLISHED',
    approval: 'PUBLISHED_PERSONAL_NONCOMMERCIAL_TERMS',
    evidence: ['https://docs.alpaca.markets/us/docs/about-market-data-api', 'https://alpaca.markets/disclosures',
      'https://files.alpaca.markets/disclosures/alpaca_terms_and_conditions.pdf'],
    instrumentPattern: /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z])?\.IEX$/, sampleInstrument: 'SPY.IEX',
    observe: 'ALLOW', private_display: 'ALLOW', retain: 'FOUNDER_ATTESTATION', derive: 'FOUNDER_ATTESTATION', export: 'FOUNDER_ATTESTATION',
    reason: 'Personal, non-commercial use under the published terms; single venue (IEX), not the consolidated market. Local retention and derived bars need the founder\'s attestation.',
  },
  etoro: {
    name: 'eToro read-only quotes', status: 'SERVER_BINDING_REQUIRED', evidence: ['https://api-portal.etoro.com/'],
    reason: 'Read entitlement and target instruments verified on the connector. The Terminal uses a separate server-side read-only credential.',
  },
};

// S02.05: founder revocations replayed from the append-only register override every ALLOW, fail closed.
const revocations = new Map(); // provider -> Set(purpose)
export const RIGHTS_PURPOSES = Object.freeze([...purposes]);
export const providerIds = () => Object.keys(providers);
export const providerInstruments = id => (Object.hasOwn(providers, id) ? providers[id].instruments ?? (providers[id].instrument ? [providers[id].instrument] : []) : []);
export function applyRevocations(active) {
  revocations.clear();
  for (const [provider, set] of active) if (set.size) revocations.set(provider, new Set(set));
}
export const revokedPurposes = provider => [...(revocations.get(provider) ?? [])];

// Founder attestations (append-only register, replayed at start) open purposes marked FOUNDER_ATTESTATION only.
const attestations = new Map(); // provider -> Set(purpose)
export const attestablePurposes = provider => (Object.hasOwn(providers, provider)
  ? purposes.filter(purpose => providers[provider][purpose] === 'FOUNDER_ATTESTATION') : []);
export function applyAttestations(active) {
  attestations.clear();
  for (const [provider, set] of active) if (set.size) attestations.set(provider, new Set(set));
}
export const attestedPurposes = provider => [...(attestations.get(provider) ?? [])];

export function providerRights(source, purpose, instrument) {
  const entry = Object.hasOwn(providers, source) ? providers[source] : null;
  const revoked = Boolean(revocations.get(source)?.has(purpose));
  const instrumentOk = entry && (entry.instrumentPattern ? entry.instrumentPattern.test(String(instrument ?? ''))
    : (entry.instruments?.includes(instrument) ?? entry.instrument === instrument));
  const granted = entry && (entry[purpose] === 'ALLOW' || (entry[purpose] === 'FOUNDER_ATTESTATION' && Boolean(attestations.get(source)?.has(purpose))));
  const allowed = !revoked && purposes.includes(purpose) && !restricted.includes(purpose) && instrumentOk && granted;
  return { policy: RIGHTS_VERSION, source, purpose, instrument, allowed: Boolean(allowed), ...(revoked ? { revoked: true } : {}) };
}

export function providerStatuses() {
  return Object.entries(providers).map(([id, provider]) => ({
    id, name: provider.name, status: provider.status, reason: provider.reason,
    decision: provider.approval ?? 'UNVERIFIED',
    purposes: Object.fromEntries(purposes.map(purpose => [purpose, providerRights(id, purpose, (provider.instrument ?? provider.instruments?.[0] ?? provider.sampleInstrument)).allowed])),
    attestable: attestablePurposes(id).filter(purpose => !attestations.get(id)?.has(purpose)),
  }));
}
