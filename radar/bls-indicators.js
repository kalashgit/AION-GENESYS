const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const definitions = new Map([
  ['Consumer Price Index (CPI)', ['CPI', 'MONTHLY_PERCENT', 'cpi', 'CUSR0000SA0']],
  ['Unemployment Rate', ['UNEMPLOYMENT_RATE', 'PERCENT', 'empsit', 'LNS14000000']],
  ['Payroll Employment', ['PAYROLL_EMPLOYMENT', 'JOBS', 'empsit', 'CES0000000001']],
  ['Average Hourly Earnings', ['HOURLY_EARNINGS_CHANGE', 'USD', 'empsit', 'CES0500000003']],
  ['Producer Price Index - Final Demand', ['PPI_FINAL_DEMAND', 'MONTHLY_PERCENT', 'ppi', 'WPSFD4']],
  ['Employment Cost Index (ECI)', ['EMPLOYMENT_COST_INDEX', 'QUARTERLY_PERCENT', 'eci', 'CIS1010000000000Q']],
  ['Productivity', ['LABOR_PRODUCTIVITY', 'ANNUAL_RATE_PERCENT', 'prod2', 'PRS85006092']],
  ['U.S. Import Price Index', ['IMPORT_PRICE_INDEX', 'MONTHLY_PERCENT', 'ximpim', 'EIUIR']],
  ['U.S. Export Price Index', ['EXPORT_PRICE_INDEX', 'MONTHLY_PERCENT', 'ximpim', 'EIUIQ']],
]);

function referencePeriod(label) {
  const month = /^([A-Z][a-z]{2}) (20\d{2})$/.exec(label);
  if (month && months.includes(month[1])) return `${month[2]}-${String(months.indexOf(month[1]) + 1).padStart(2, '0')}`;
  const quarter = /^([1-4])(?:st|nd|rd|th) Qtr of (20\d{2})$/.exec(label);
  return quarter ? `${quarter[2]}-Q${quarter[1]}` : null;
}

export function extractBlsIndicators(item, title) {
  if (title !== 'Major Economic Indicators Latest Numbers') return [];
  const html = typeof item.description === 'string' ? item.description : '';
  if (html.length > 32_768) throw new Error('BLS digest exceeds the metadata bound');
  const facts = new Map();
  for (const block of html.matchAll(/<p>\s*([^<>]{1,100}):\s*<br\s*\/?>([\s\S]*?)<\/p>/gi)) {
    const def = definitions.get(block[1].trim());
    if (!def) continue;
    const [metric, unit, release, series] = def;
    const match = /<span title="[^"]{1,200}" class="data">([+-]?)(\$?)([0-9.,]{1,14})(%?)(\(p\))?\s+in\s+([^<>]{1,40})<\/span>/i.exec(block[2]);
    const sourceUrl = `https://www.bls.gov/news.release/${release}.toc.htm`;
    if (!match || !block[2].includes(`href="${sourceUrl}"`) ||
      !new RegExp(`(?:[?&]|&amp;)series_id=${series}(?:[&"])`).test(block[2])) continue;
    const period = referencePeriod(match[6].trim());
    const amount = match[3];
    const validUnit = unit === 'JOBS' ? !match[2] && !match[4] && /^\d{1,3}(,\d{3})*$/.test(amount)
      : unit === 'USD' ? match[2] === '$' && !match[4] && /^\d{1,4}\.\d{2}$/.test(amount)
        : !match[2] && match[4] === '%' && /^\d{1,3}(\.\d{1,4})?$/.test(amount);
    if (!period || !validUnit) continue;
    if (facts.has(metric)) throw new Error('Ambiguous BLS indicator in digest');
    facts.set(metric, { id: `${metric}:${period}`, metric, unit, period, role: 'CURRENT',
      value: Number(match[1] + amount.replaceAll(',', '')), preliminary: Boolean(match[5]), sourceUrl, series });
  }
  if (facts.size !== definitions.size) throw new Error('Unrecognized BLS indicator digest schema');
  return [...facts.values()].sort((a, b) => a.metric.localeCompare(b.metric));
}
