const months = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];

function normalizePeriod(label, quarterly) {
  const text = String(label ?? '');
  if (quarterly) {
    const match = /^Q([1-4]) (20\d{2})$/.exec(text);
    return match ? `${match[2]}-Q${match[1]}` : null;
  }
  const match = /^([A-Za-z]+) (20\d{2})$/.exec(text);
  const month = match ? months.indexOf(match[1]) + 1 : 0;
  return month ? `${match[2]}-${String(month).padStart(2, '0')}` : null;
}

function reportedPercent(value, periodLabel) {
  const text = String(value ?? '');
  const candidate = text.startsWith(periodLabel + ' ') ? text.slice(periodLabel.length + 1) : text;
  return /^[+-]?\d{1,3}(\.\d{1,4})?%?$/.test(candidate) ? Number(candidate.replace(/%$/, '')) : null;
}

function tradeBalance(value) {
  const match = /^([+-]?)\$(\d{1,5}(\.\d{1,3})?) billion$/.exec(String(value ?? ''));
  return match ? Number(match[1] + match[2]) : null;
}

// These are the national aggregates and units verified against the official BEA release pages.
export function extractBeaFacts(item, title) {
  const gdp = /^GDP \((Advance Estimate|Second Estimate|Third Estimate)\)/i.exec(title);
  const income = /^Personal Income and Outlays,/i.test(title);
  const trade = /^U\.S\. International Trade in Goods and Services,/i.test(title);
  if (!gdp && !income && !trade) return [];
  const facts = [];
  const add = (metric, unit, value, period, role) => {
    if (period && value !== null) facts.push({
      id: [metric, period].join(':'), metric, unit, period, role, value,
      estimate: gdp && role === 'CURRENT' ? gdp[1].toLowerCase().replaceAll(' ', '_') : null,
    });
  };
  for (const role of ['CURRENT', 'PREVIOUS']) {
    const node = item.data?.main?.[role.toLowerCase()];
    const periodLabel = typeof node?.infoDate === 'string' ? node.infoDate : '';
    const period = normalizePeriod(periodLabel, Boolean(gdp));
    if (!period) continue;
    if (gdp) add('REAL_GDP', 'ANNUAL_RATE_PERCENT', reportedPercent(node.percentChange, periodLabel), period, role);
    if (trade) add('GOODS_SERVICES_BALANCE', 'BILLION_USD', tradeBalance(node.percentChange), period, role);
    if (income) {
      add('PERSONAL_INCOME', 'MONTHLY_PERCENT', reportedPercent(node.percentChange, periodLabel), period, role);
      if (role === 'CURRENT') add('NOMINAL_CONSUMPTION', 'MONTHLY_PERCENT',
        reportedPercent(item.data?.supplemental?.current?.percentChange, periodLabel), period, role);
    }
  }
  return facts;
}
