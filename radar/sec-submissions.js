const forms = new Set(['8-K', '10-Q', '10-K', '8-K/A', '10-Q/A', '10-K/A']);

// SEC publishes filing observations as parallel arrays in filings.recent.
// The caller supplies a separately obtained CIK-to-instrument mapping.
export function parseSecSubmissions(payload, identity, receivedAtMs) {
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
  for (const [index, form] of recent.form.entries()) {
    if (!forms.has(form)) continue;
    const accession = recent.accessionNumber[index];
    const primary = recent.primaryDocument[index];
    const accepted = recent.acceptanceDateTime[index];
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accession) || !/^[\w.-]+\.html?$/.test(primary) ||
        typeof accepted !== 'string' || !/Z$/.test(accepted) || seen.has(accession)) {
      throw new Error('SEC_FILING_IDENTITY_INVALID');
    }
    const publishedAtMs = Date.parse(accepted);
    if (!Number.isSafeInteger(publishedAtMs) || publishedAtMs > receivedAtMs) throw new Error('SEC_FILING_TIME_INVALID');
    seen.add(accession);
    filings.push({ accession, instrument: identity.instrument, form, publishedAtMs,
      reportDate: recent.reportDate[index], documentName: primary });
  }
  return filings;
}
