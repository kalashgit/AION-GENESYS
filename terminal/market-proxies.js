// Sweep 3: ETFs on IEX that stand in for macro indices and sectors. A proxy is labelled as one everywhere: an ETF on a
// single venue is not the index (DXY, VIX, the 10-year yield and futures are licensed data Genesis does not have).
// Tiers follow the resource probe's predeclared growth steps (5 -> 10 -> 20 symbols); see genesis.sh internals.
export const PROXIES = Object.freeze({
  UUP: Object.freeze({ role: 'MACRO', label: 'Dollar', proxyFor: 'US Dollar Index (DXY)', note: 'Invesco DB US Dollar Index Bullish Fund: follows DXY futures, not the index itself.' }),
  IEF: Object.freeze({ role: 'MACRO', label: 'Rates 7-10y', proxyFor: 'US 10-year Treasury yield', note: 'iShares 7-10 Year Treasury Bond ETF: a price, so it rises when yields fall.', inverse: true }),
  VIXY: Object.freeze({ role: 'MACRO', label: 'Volatility', proxyFor: 'VIX', note: 'ProShares VIX Short-Term Futures ETF: follows VIX futures, not spot VIX, and decays over time.' }),
  GLD: Object.freeze({ role: 'MACRO', label: 'Gold', proxyFor: 'spot gold', note: 'SPDR Gold Shares: gold bullion held in trust, priced in dollars.' }),
  XLK: Object.freeze({ role: 'SECTOR', label: 'Technology' }),
  XLF: Object.freeze({ role: 'SECTOR', label: 'Financials' }),
  XLE: Object.freeze({ role: 'SECTOR', label: 'Energy' }),
  XLV: Object.freeze({ role: 'SECTOR', label: 'Health care' }),
  XLY: Object.freeze({ role: 'SECTOR', label: 'Consumer discr.' }),
  XLP: Object.freeze({ role: 'SECTOR', label: 'Consumer staples' }),
  XLI: Object.freeze({ role: 'SECTOR', label: 'Industrials' }),
  XLU: Object.freeze({ role: 'SECTOR', label: 'Utilities' }),
  XLB: Object.freeze({ role: 'SECTOR', label: 'Materials' }),
  XLRE: Object.freeze({ role: 'SECTOR', label: 'Real estate' }),
  XLC: Object.freeze({ role: 'SECTOR', label: 'Communication' }),
});
export const INTERNALS_TIERS = Object.freeze({
  macro: Object.freeze(['UUP', 'IEF', 'VIXY', 'GLD', 'XLK']),
  sectors: Object.freeze(['UUP', 'IEF', 'VIXY', 'GLD', 'XLK', 'XLF', 'XLE', 'XLV', 'XLY', 'XLP', 'XLI', 'XLU', 'XLB', 'XLRE', 'XLC']),
});
export const BENCHMARK = 'SPY';
export const symbolOf = instrument => String(instrument ?? '').replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '');
export const proxyOf = instrument => (/(\.IEX|\.SIM)$/.test(String(instrument ?? '')) ? PROXIES[symbolOf(instrument)] ?? null : null);
