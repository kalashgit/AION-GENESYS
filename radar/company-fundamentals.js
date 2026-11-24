import { appendEvidence } from './evidence.js';
import { hash } from './store.js';
import { providerRights } from './provider-rights.js';
import { secSources } from './official-intelligence.js';

const producerVersion = 'EdgarCompanyFundamentals/1';
const rightsProfile = 'sec-public-companyfacts-us-gaap/1';
const kind = 'FUNDAMENTAL_OBSERVATION';
const allowedForms = new Set(['10-Q', '10-Q/A', '10-K', '10-K/A']);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function observations(facts, names, receiptDay, annual) {
  const rows = [];
  for (const name of names) {
    const factsUsd = facts[name]?.units?.USD;
    if (!Array.isArray(factsUsd)) continue;
    if (factsUsd.length > 20_000) throw new Error('SEC company-fact record bound exceeded');
    for (const row of factsUsd) {
      if (!allowedForms.has(row.form) || !validDate(row.filed) || !validDate(row.end) ||
          row.filed > receiptDay || row.end > row.filed || !/^\d{10}-\d{2}-\d{6}$/.test(row.accn) ||
          !Number.isFinite(row.val)) continue;
      if (!annual && row.start != null) continue;
      if (annual) {
        if (!row.form.startsWith('10-K') || !validDate(row.start)) continue;
        const periodDays = (Date.parse(row.end) - Date.parse(row.start)) / 86_400_000;
        if (periodDays < 350 || periodDays > 380) continue;
      }
      rows.push({ name, value: row.val, periodStart: row.start ?? null, periodEnd: row.end,
        filedDate: row.filed, form: row.form, accession: row.accn });
    }
  }
  return rows;
}

function matchRatio(facts, identity, now, numerators, denominators, annual) {
  const receiptDay = new Date(now).toISOString().slice(0, 10);
  const key = row => [row.accession, row.periodStart, row.periodEnd].join('/');
  const lookup = new Map();
  for (const row of observations(facts, denominators, receiptDay, annual)) {
    const mapKey = key(row);
    if (lookup.has(mapKey)) continue;
    lookup.set(mapKey, row);
  }
  const pairs = observations(facts, numerators, receiptDay, annual).flatMap(numerator => {
    const denominator = lookup.get(key(numerator));
    const ratio = denominator && denominator.value > 0 ? numerator.value / denominator.value : NaN;
    return Number.isFinite(ratio) ? [{ numerator, denominator, ratio }] : [];
  }).sort((left, right) => right.numerator.periodEnd.localeCompare(left.numerator.periodEnd) ||
    right.numerator.filedDate.localeCompare(left.numerator.filedDate));
  const latest = pairs[0];
  return latest ? {
    ...latest, currency: 'USD',
    url: `https://www.sec.gov/Archives/edgar/data/${Number(identity.cik)}/${latest.numerator.accession.replaceAll('-', '')}/${latest.numerator.accession}-index.html`,
  } : null;
}

export function parseCompanyFundamentals(payload, identity, receivedMs) {
  if (String(payload?.cik).padStart(10, '0') !== identity.cik ||
      !payload?.facts?.['us-gaap'] || !Number.isSafeInteger(receivedMs)) throw new Error('SEC company-fact identity or payload invalid');
  const facts = payload.facts['us-gaap'];
  return {
    instrument: identity.instrument,
    currentRatio: matchRatio(facts, identity, receivedMs, ['AssetsCurrent'], ['LiabilitiesCurrent'], false),
    annualNetMargin: matchRatio(facts, identity, receivedMs, ['NetIncomeLoss'],
      ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'], true),
  };
}

export function companyFactSources(contact) {
  return secSources(contact).map(source => {
    const { issuer: identity } = source;
    const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${identity.cik}.json`;
    const id = `sec-facts:${identity.instrument}`;
    return {
      ...source, id, url, kind: 'fundamentals', name: `SEC XBRL company facts · ${identity.instrument}`,
      interval_ms: 14_400_000, maxBytes: 8 * 1024 ** 2,
      parse: (payload, receivedMs) => [parseCompanyFundamentals(JSON.parse(payload), identity, receivedMs)],
      ingest(db, [metrics], receivedAt) {
        if (!providerRights(source.policyId, 'retain').allowed || !providerRights(source.policyId, 'derive').allowed) throw new Error('RIGHTS_BLOCKED');
        const current = db.prepare(`SELECT id,body FROM evidence WHERE kind=? AND source_id=? AND instrument=?
          ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(kind, id, identity.instrument);
        const previous = current && JSON.parse(current.body);
        const contentHash = hash(JSON.stringify(metrics));
        if (previous?.contentHash === contentHash) return { inserted: 0, dataAt: receivedAt };
        const revision = (previous?.revision ?? 0) + 1;
        appendEvidence(db, { kind, source: id, key: revision, instrument: identity.instrument, receivedAt,
          processedAt: receivedAt, producerVersion, rightsProfile, lineage: current ? [current.id] : [],
          body: { ...metrics, revision, contentHash, sourceUrl: url } });
        return { inserted: 1, dataAt: receivedAt };
      },
    };
  });
}

export function projectCompanyFundamentals(db, sourceIds, cutoff) {
  if (!providerRights('sec-edgar', 'private_display').allowed) return [];
  const latest = db.prepare(`SELECT body,first_known_at FROM evidence WHERE source_id=? AND kind=?
    AND first_known_at<=? AND processed_at<=? ORDER BY first_known_at DESC,rowid DESC LIMIT 1`);
  return sourceIds.flatMap(id => {
    const row = latest.get(id, kind, cutoff, cutoff);
    return row ? [{ ...JSON.parse(row.body), receivedAt: row.first_known_at }] : [];
  });
}
