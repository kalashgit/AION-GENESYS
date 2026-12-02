const forms = new Set(['8-K', '10-Q', '10-K', '8-K/A', '10-Q/A', '10-K/A']);
// Sweep 7: insiders' Form 4 reports filed against the issuer, opt-in (they are frequent). Their primary document is an XML
// rendering under a stylesheet folder, so the document check differs; no "..", no absolute path.
const insiderForms = new Set(['4', '4/A']);
const insiderDocument = /^(?!.*\.\.)[\w.-]+(\/[\w.-]+)?\.(xml|html?)$/;

// SEC publishes filing observations as parallel arrays in filings.recent.
// The caller supplies a separately obtained CIK-to-instrument mapping.
export function parseSecSubmissions(payload, identity, receivedAtMs, { insider = false } = {}) {
  if (!identity || !/^\d{10}$/.test(identity.cik) || String(payload?.cik).padStart(10, '0') !== identity.cik ||
      !/^[A-Z]{1,10}$/.test(identity.instrument) || !Number.isSafeInteger(receivedAtMs)) {
    throw new Error('SEC_IDENTITY_OR_RECEIPT_INVALID');
  }
  const recent = payload.filings?.recent;
  const keys = ['accessionNumber', 'form', 'acceptanceDateTime', 'reportDate', 'primaryDocument'];
  if (!keys.every(key => Array.isArray(recent?.[key])) ||
      !keys.every(key => recent[key].length === recent.form.length) || recent.form.length > 10_000) {
    throw new Error('SEC_RECENT_ARRAYS_INVALID');
  }
  const filings = [];
  const seen = new Set();
  const items = Array.isArray(recent.items) && recent.items.length === recent.form.length ? recent.items : null;
  for (const [index, form] of recent.form.entries()) {
    const isInsider = insider && insiderForms.has(form);
    if (!forms.has(form) && !isInsider) continue;
    const accession = recent.accessionNumber[index];
    const primary = recent.primaryDocument[index];
    const accepted = recent.acceptanceDateTime[index];
    // An insider row we cannot address safely is skipped on its own: it never takes the issuer's 8-Ks down with it.
    if (isInsider && !(typeof primary === 'string' && insiderDocument.test(primary))) continue;
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accession) || !(isInsider ? insiderDocument : /^[\w.-]+\.html?$/).test(primary) ||
        typeof accepted !== 'string' || !/Z$/.test(accepted) || seen.has(accession)) {
      throw new Error('SEC_FILING_IDENTITY_INVALID');
    }
    const publishedAtMs = Date.parse(accepted);
    if (!Number.isSafeInteger(publishedAtMs) || publishedAtMs > receivedAtMs) throw new Error('SEC_FILING_TIME_INVALID');
    seen.add(accession);
    // 8-K item numbers as SEC lists them (e.g. "2.02,9.01"); kept only when well formed.
    const itemList = form.startsWith('8-K') && typeof items?.[index] === 'string' && /^(\d\.\d{2})(,\d\.\d{2})*$/.test(items[index]) ? items[index].split(',') : [];
    filings.push({ accession, instrument: identity.instrument, form, publishedAtMs,
      reportDate: recent.reportDate[index], documentName: primary, items: itemList });
  }
  return filings;
}
