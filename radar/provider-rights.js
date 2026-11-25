export const RIGHTS_VERSION = 'GenesisProviderRights/3';

const purposes = [
  'observe', 'retain', 'derive', 'private_display', 'ai_inference', 'external_model_transfer',
  'model_training', 'redistribute', 'broker_write',
];
const restricted = ['ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write'];

const providers = {
  'coinbase-exchange-private': {
    name: 'Coinbase Exchange private research', status: 'AUTHORIZED_PRIVATE_RESEARCH',
    evidence: ['https://github.com/kalashgit/AION-GENESYS/issues/90', 'https://www.coinbase.com/legal/market_data'],
    approval: 'FOUNDER_ASSERTED_PRIVATE_DETERMINISTIC', instruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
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
    evidence: ['https://www.federalreserve.gov/feeds/feeds.htm', 'https://www.federalreserve.gov/disclaimer.htm'],
    approval: 'PUBLIC_DOMAIN_BOARD_METADATA',
    observe: 'ALLOW', retain: 'ALLOW', derive: 'ALLOW', private_display: 'ALLOW',
    reason: 'Board-authored press-release metadata with attribution.',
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

export function providerRights(source, purpose, instrument) {
  const entry = Object.hasOwn(providers, source) ? providers[source] : null;
  const revoked = Boolean(revocations.get(source)?.has(purpose));
  const allowed = !revoked && purposes.includes(purpose) && !restricted.includes(purpose) &&
    entry && (entry.instruments?.includes(instrument) ?? entry.instrument === instrument) && entry[purpose] === 'ALLOW';
  return { policy: RIGHTS_VERSION, source, purpose, instrument, allowed: Boolean(allowed), ...(revoked ? { revoked: true } : {}) };
}

export function providerStatuses() {
  return Object.entries(providers).map(([id, provider]) => ({
    id, name: provider.name, status: provider.status, reason: provider.reason,
    decision: provider.approval ?? 'UNVERIFIED',
    purposes: Object.fromEntries(purposes.map(purpose => [purpose, providerRights(id, purpose, (provider.instrument ?? provider.instruments?.[0])).allowed])),
  }));
}
