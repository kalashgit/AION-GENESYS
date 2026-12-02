// Sweep 8: the Intelligence Bureau coverage map (constitution I01: explicit source coverage, unavailable categories recorded
// rather than silently omitted). Every source and research item named in the founder's "Master Codex Architecture &
// Research Blueprint" (2 Dec 2026), plus the sources already connected, with what the rules allow today and the next action.
// States are decisions, not quality: CONNECTED means wired into the live runtime (health shows whether it is actually
// polling), never "verified" or "complete".
export const CATALOG_VERSION = 'genesis-source-catalog/1';

export const STATES = Object.freeze({
  CONNECTED: 'Wired into the live runtime; health below shows whether it is polling.',
  FOUNDER_ENABLED: 'Built; switched on by your credential or setting on the TV.',
  NEEDS_KEY: 'Free key and its terms needed from you; adapter not built yet.',
  FOUNDER_TERMS: 'You need to read the terms and decide before anything is built or fetched.',
  PARTLY_BUILT: 'Part of it exists as descriptive maths; the rest is held.',
  LATER: 'Rights allow it; lower value now or needs a capacity test on the TV first.',
  HELD: 'Held by the FEAT02 research freeze or a licence review; reference only.',
  EXCLUDED: 'Breaks a standing rule (for example prohibited scraping); not built.',
});

export const LAYERS = Object.freeze([
  ['filings', 'Company filings & earnings'], ['market', 'Market, crypto & FX'], ['macro', 'Macro & central banks'],
  ['geo', 'Geopolitics, geography & weather'], ['social', 'Social & crowd'], ['bridge', 'Local data bridge'],
  ['research', 'GitHub & Hugging Face research'], ['loop', 'Research loop & ledger'],
]);

// sources: runtime source ids (prefix match on "id:") whose polls make up the health line.
// when: decides CONNECTED vs FOUNDER_ENABLED from the runtime configuration.
const E = (layer, id, name, state, access, detail, next = null, extra = {}) => ({ layer, id, name, state, access, detail, next, ...extra });
export const CATALOG = Object.freeze([
  E('filings', 'sec-edgar', 'SEC EDGAR filings (8-K items, Form 4, 10-K/10-Q)', 'CONNECTED', 'none (contact e-mail)', 'NVDA, AAPL, TSLA submissions every 2 min; 8-K Item 2.02 labelled as earnings releases.',
    'Set GENESIS_SEC_CONTACT on the TV if it is not set.', { sources: ['sec-edgar'], when: c => (c.officialSources ?? []).some(s => s.id.startsWith('sec-edgar:')) }),
  E('filings', 'sec-companyfacts', 'SEC XBRL company facts (fundamentals)', 'CONNECTED', 'none (contact e-mail)', 'Reported revenue, income and shares by period with accession numbers.',
    null, { sources: ['sec-facts'], when: c => (c.officialSources ?? []).some(s => s.kind === 'fundamentals') }),
  E('filings', 'sec-press', 'SEC press releases', 'CONNECTED', 'none', 'Regulatory releases; crypto items tagged.', null, { sources: ['sec-press'] }),
  E('filings', 'finnhub', 'Finnhub free tier: company news, earnings calendar, analyst trends', 'NEEDS_KEY', 'free key',
    'Would add earnings dates (the pre-trade gate says "earnings not tracked" today), company news and attributed analyst recommendation trends.',
    'Read Finnhub\'s terms; if acceptable, create a free key and enter it at the TV prompt (never in chat).'),
  E('filings', 'fmp', 'Financial Modeling Prep basic tier: earnings, estimates', 'NEEDS_KEY', 'free key', 'Alternative earnings calendar and estimates; one of Finnhub or FMP is enough to start.'),
  E('filings', 'alpha-vantage', 'Alpha Vantage free tier', 'NEEDS_KEY', 'free key', 'Overlaps Finnhub/FMP; low daily quota on the free tier. Only if Finnhub and FMP are refused.'),

  E('market', 'coinbase', 'Coinbase Exchange WebSocket and REST (BTC, ETH, SOL)', 'CONNECTED', 'none', 'Trades, 1-minute bars, ticker spread, optional level-2 depth; founder-approved private research use.',
    null, { sources: ['coinbase-exchange-private'], when: c => Boolean(c.coinbaseLive) }),
  E('market', 'alpaca-iex', 'Alpaca IEX US equities (single venue)', 'FOUNDER_ENABLED', 'free account key', 'IEX trades and quotes for your symbols; personal non-commercial terms.',
    null, { sources: ['alpaca-iex'], when: c => Boolean(c.equitySymbols?.length) }),
  E('market', 'etoro', 'eToro read-only (quotes, account, positions)', 'FOUNDER_ENABLED', 'your read-only keys', 'Broker quotes, spreads and positions next to the market; no order path.',
    'Create the read-only key pair when ready; entered at the TV prompt only.', { when: c => Boolean(c.broker) }),
  E('market', 'binance', 'Binance public market data', 'FOUNDER_TERMS', 'none', 'Second crypto venue to check single-venue wicks (T06). Availability depends on your jurisdiction.', 'Read Binance\'s or Kraken\'s market data terms and pick one second venue.'),
  E('market', 'kraken', 'Kraken public market data', 'FOUNDER_TERMS', 'none', 'Second crypto venue alternative (T06); see Binance.'),
  E('market', 'finnhub-ws', 'Finnhub WebSocket trades', 'NEEDS_KEY', 'free key', 'US stock and forex trades on the free tier; overlaps IEX. Decided with the Finnhub key.'),
  E('market', 'tiingo', 'Tiingo', 'NEEDS_KEY', 'free key', 'End-of-day and IEX data; overlaps current sources.', null),
  E('market', 'twelve-data', 'Twelve Data', 'NEEDS_KEY', 'free key', 'FX and indices on a free quota; would add forex coverage before eToro keys.', 'Optional: read terms and create a key for FX.'),
  E('market', 'yfinance', 'yfinance (Yahoo Finance)', 'EXCLUDED', 'none', 'An unofficial scraper of Yahoo pages; Yahoo grants no automated data licence. The constitution forbids prohibited scraping (I01).'),

  E('macro', 'federal-reserve', 'Federal Reserve press releases', 'CONNECTED', 'none', 'FOMC statements, minutes and Board releases.', null, { sources: ['federal-reserve'] }),
  E('macro', 'federal-reserve:speeches', 'Federal Reserve Board speeches', 'CONNECTED', 'none', 'New in sweep 8. Policy and outlook speeches can notify; others are quiet context.', null, { sources: ['federal-reserve:speeches'] }),
  E('macro', 'ecb-releases', 'European Central Bank press releases', 'CONNECTED', 'none', 'Monetary policy decisions open observation windows.', null, { sources: ['ecb-releases'] }),
  E('macro', 'boe-news', 'Bank of England news and policy', 'CONNECTED', 'none', 'New in sweep 8. Bank Rate decisions and policy records notify; statistical notices are left out.', null, { sources: ['boe-news'] }),
  E('macro', 'boj-whatsnew', 'Bank of Japan releases', 'CONNECTED', 'none', 'New in sweep 8. Monetary policy items and Governor speeches notify; statistics are quiet context.', null, { sources: ['boj-whatsnew'] }),
  E('macro', 'bls', 'BLS release calendar and major indicators', 'CONNECTED', 'none', 'CPI, payrolls and other release times and values.', null, { sources: ['bls-calendar', 'bls-indicators'] }),
  E('macro', 'bea-releases', 'BEA national releases', 'CONNECTED', 'none', 'GDP, PCE and trade with reported values.', null, { sources: ['bea-releases'] }),
  E('macro', 'fred-alfred', 'FRED and ALFRED (point-in-time vintages)', 'NEEDS_KEY', 'free key',
    'Terms read 2 Dec 2026: a free API key is required, the app must show "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis", and copyrighted third-party series are excluded. Vintages show what was known at each date (no look-ahead from revisions).',
    'Create a free FRED key at fred.stlouisfed.org; Genesis then builds the adapter for public-domain series (yields, curve, Fed funds, CPI, payrolls).'),

  E('geo', 'gdelt-doc', 'GDELT DOC 2.0 news mentions', 'CONNECTED', 'none',
    'New in sweep 8. Worldwide English news headlines naming a tracked market, every 15 minutes, as unverified media reports with outlet and link; a mention pace per market. Never a signal.', null, { sources: ['gdelt-doc'] }),
  E('geo', 'gdelt-events', 'GDELT 2.0 Events and Global Knowledge Graph', 'LATER', 'none', 'Regional shocks, sanctions, conflict themes. Bulk 15-minute files are heavy for the TV (1.7 GB RAM); needs a capacity test first.'),
  E('geo', 'weather', 'NOAA / Open-Meteo weather', 'LATER', 'none', 'Weather to energy and commodity context; no tracked market depends on it yet.'),
  E('geo', 'geodata', 'OpenStreetMap / Natural Earth / GeoLite2', 'LATER', 'none (GeoLite2: account)', 'Map layers for a future regional view; no map view exists yet.'),

  E('social', 'finnhub-social', 'Finnhub social sentiment', 'NEEDS_KEY', 'free key', 'Mention counts as context only, never a trigger. Comes with the Finnhub key.'),
  E('social', 'gdelt-quotes', 'GDELT quotation and front-page graphs', 'LATER', 'none', 'Who said what on front pages; open terms. After the mention feed proves useful.'),
  E('social', 'reddit', 'Reddit', 'FOUNDER_TERMS', 'registration', 'Reddit\'s Data API needs a registered app and its terms limit use; not fetched until you decide.', 'Read Reddit\'s Data API terms and decide.'),
  E('social', 'stocktwits', 'Stocktwits', 'FOUNDER_TERMS', 'unknown', 'API availability and terms not verified.', 'Check whether Stocktwits offers you API access and on what terms.'),
  E('social', 'hacker-news', 'Hacker News', 'LATER', 'none', 'Official free API; little relevance to the tracked markets.'),

  E('bridge', 'openbb', 'OpenBB Platform + openbb-mcp-server', 'HELD', 'none', 'A second local data path that would duplicate the existing adapters; licence must be reviewed for an exact version before any install. Reference only.', 'Revisit if a needed source is only reachable through it.'),

  E('research', 'stock-prediction-models', 'GitHub: huseinzol05/Stock-Prediction-Models', 'HELD', 'none', 'Forecasting and strategy models: testing them against NO_TRADE is a new strategy experiment, frozen under FEAT02.'),
  E('research', 'finvizfinance', 'GitHub: lit26/finvizfinance', 'EXCLUDED', 'none', 'Scrapes finviz.com pages; no data licence for automated use (paid Elite is new spend).'),
  E('research', 'hf-models', 'Hugging Face: FinGPT, LLM Open Finance, FinTwitBERT, time-series models', 'HELD', 'none',
    'Running a model on source text needs AI-inference rights, denied for every connected source; training or fine-tuning is frozen (FEAT02). Reference only.'),

  E('loop', 'pattern-triad', 'Pattern triad: wick-sweep reclaim, compression breakout reclaim, trend pullback reclaim', 'PARTLY_BUILT', 'none',
    'Descriptive maths exists: liquidity sweeps (wick through, close back), Bollinger squeeze expansion and the pullback phase in the attention ranking. The codex\'s exact rule IDs are unverified hypotheses; evaluating them against NO_TRADE is frozen (FEAT02).'),
  E('loop', 'five-stage-loop', '5-stage loop with 2x–5x friction stress against NO_TRADE', 'HELD', 'none', 'A new strategy-research cycle: frozen under FEAT02. The pre-trade gate and journal apply your own rules instead.'),
  E('loop', 'paper-ledger', 'paper_portfolio_ledger (append-only, human approval)', 'HELD', 'none',
    'Paper workflows are superseded in the constitution (§7). Its protections already hold: evidence, events, candles and polls refuse UPDATE and DELETE by database trigger.'),
]);

// The founder's highest-value decisions first: macro vintages, earnings and news, then the broker.
const FIRST = ['fred-alfred', 'finnhub', 'etoro'];
const covered = (sources, id) => sources.some(s => s === id || id.startsWith(`${s}:`));

// health: latest poll per configured runtime source; nothing here is fetched.
export function sourceCoverage(db, config = {}, nowMs = Date.now()) {
  const polls = db.prepare(`SELECT p.source_id, p.recorded_at, p.status, p.error, p.data_at FROM source_polls p
    JOIN (SELECT source_id, MAX(id) AS id FROM source_polls GROUP BY source_id) latest ON latest.id = p.id`).all();
  const entries = CATALOG.map(entry => {
    const state = entry.when ? (entry.when(config) ? 'CONNECTED' : entry.state === 'CONNECTED' ? 'FOUNDER_ENABLED' : entry.state) : entry.state;
    const mine = entry.sources ? polls.filter(p => covered(entry.sources, p.source_id)) : [];
    const last = mine.sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))[0];
    const health = state !== 'CONNECTED' ? null : !last ? 'NOT_POLLED_YET'
      : last.status !== 'ok' ? `LAST_POLL_FAILED (${last.error ?? 'error'})` : `OK ${Math.round((nowMs - Date.parse(last.recorded_at)) / 60_000)} min ago`;
    const { layer, id, name, access, detail, next } = entry;
    return { layer, id, name, access, detail, next, state, health };
  });
  const counts = Object.fromEntries(Object.keys(STATES).map(s => [s, entries.filter(e => e.state === s).length]));
  return { model: CATALOG_VERSION, source: 'Master Codex Architecture & Research Blueprint (2 Dec 2026) + connected sources', states: STATES,
    layers: LAYERS.map(([id, label]) => ({ id, label, connected: entries.filter(e => e.layer === id && e.state === 'CONNECTED').length, total: entries.filter(e => e.layer === id).length })),
    counts, entries, founderActions: entries.filter(e => e.next && ['NEEDS_KEY', 'FOUNDER_TERMS', 'FOUNDER_ENABLED'].includes(e.state))
      .sort((a, b) => (FIRST.indexOf(a.id) + 1 || 99) - (FIRST.indexOf(b.id) + 1 || 99)).map(e => ({ id: e.id, name: e.name, next: e.next })),
    note: 'Connected means wired, not verified. Nothing on this list is fetched before its rights entry allows it; keys are entered only at the TV prompt.' };
}
