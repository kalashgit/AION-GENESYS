// Live S07 leaderboard and U04 hurdle projection over the canonical evidence store (read-only).
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { ATTENTION_MODEL, rankAttention } from './opportunity-attention.js';
import { solveNetHurdle } from './net-hurdle.js';
import { PRESSURE_MODEL, buildPressureMatrix } from './pressure-matrix.js';
import { attentionHistory } from './attention-history.js';
import { coinbaseSourceId, sentinelMarketView } from './sentinel-live.js';
import { liveInvestigations } from './live-investigations.js';
import { providerRights } from './provider-rights.js';
import { marketPollFreshnessMs } from './coinbase-stream.js';

function brokerQuoteFor(config, product) {
  const instrument = config.broker?.snapshot().instruments?.find(item => item.marketInstrument === product);
  const quote = instrument?.quote;
  return quote ? { id: instrument.id, symbol: instrument.symbol, bid: quote.bid, ask: quote.ask, stale: quote.stale, sourceAt: quote.sourceAt } : null;
}

export function opportunityInputs(db, config, nowMs, model = ATTENTION_MODEL) {
  const asOf = new Date(nowMs).toISOString();
  const lastPoll = db.prepare(`SELECT recorded_at FROM source_polls WHERE source_id=? AND status='ok' AND recorded_at<=?
    ORDER BY id DESC LIMIT 1`);
  const episodes = db.prepare(`SELECT e.id,e.revision,e.status,e.observed_at,e.recorded_at FROM episodes e
    WHERE e.source_id=? AND e.instrument=? AND e.recorded_at<=? AND NOT EXISTS (SELECT 1 FROM episodes n
      WHERE n.id=e.id AND n.revision>e.revision AND n.recorded_at<=?)
    ORDER BY e.observed_at DESC LIMIT 20`);
  const investigations = liveInvestigations(db, true, asOf, Boolean(config.brokerQuoteCustody));
  return SENTINEL_PRODUCTS.map(product => {
    const poll = lastPoll.get(`${coinbaseSourceId}:${product}`, asOf);
    const catalysts = investigations.filter(item => item.instrument === product && item.body.supporting?.length)
      .map(item => ({ id: item.id, at: item.first_known_at, title: String(item.body.supporting[0].title ?? '').slice(0, 160),
        url: item.body.supporting[0].url ?? null, attribution: item.body.attribution ?? 'ABSTAIN' }));
    return {
      instrument: product, basis: 'COINBASE_TRADE_LAST',
      bars: sentinelMarketView(db, product, model.timeframeSeconds),
      sourceStale: !poll || nowMs - Date.parse(poll.recorded_at) > marketPollFreshnessMs,
      rightsAllowed: providerRights(coinbaseSourceId, 'derive', product).allowed && providerRights(coinbaseSourceId, 'private_display', product).allowed,
      episodes: episodes.all(coinbaseSourceId, product, asOf, asOf),
      catalysts, brokerQuote: brokerQuoteFor(config, product),
    };
  });
}

export function opportunityBoard(db, config, nowMs = Date.now(), model = ATTENTION_MODEL) {
  const started = process.hrtime.bigint();
  const ranked = rankAttention(opportunityInputs(db, config, nowMs, model), nowMs, model);
  const asOf = new Date(nowMs).toISOString();
  const withHistory = item => ({ ...item, history: attentionHistory(db, item.instrument, asOf, 6) });
  const board = { ...ranked, ranked: ranked.ranked.map(withHistory), ineligible: ranked.ineligible.map(withHistory) };
  return { ...board, modelDefinition: model, computeMs: Number(process.hrtime.bigint() - started) / 1e6,
    universe: { scope: 'COINBASE_SENTINEL_PRODUCTS', instruments: SENTINEL_PRODUCTS, brokerUniverse: config.broker ? 'QUOTES_ONLY' : 'UNAVAILABLE' } };
}

const hurdleFields = ['capital', 'entryAsk', 'exitBid', 'entryFeeRate', 'exitFeeRate', 'entryFeeFixed', 'exitFeeFixed',
  'otherCosts', 'priceTick', 'invalidationBid', 'targetNet'];

// The founder supplies the scenario (capital and fee model); an executable broker quote is used when one exists.
export function hurdleFromRequest(params, config) {
  const input = { convention: params.get('convention') ?? 'ALL_IN_BUDGET' };
  for (const field of hurdleFields) {
    const value = params.get(field);
    if (value !== null && value !== '') input[field] = value;
  }
  const product = params.get('instrument');
  let quoteBasis = 'FOUNDER_SCENARIO_INPUT';
  if (product && !input.entryAsk && !input.exitBid) {
    const quote = brokerQuoteFor(config, product);
    if (quote && !quote.stale) {
      input.entryAsk = String(quote.ask);
      input.exitBid = String(quote.bid);
      quoteBasis = `ETORO_BROKER_BID_ASK@${quote.sourceAt}`;
    } else quoteBasis = quote ? 'ETORO_QUOTE_STALE' : 'NO_EXECUTABLE_BROKER_QUOTE';
  }
  const unknown = params.get('unknownCosts');
  if (unknown) input.unknownCosts = unknown.split(',').map(item => item.trim()).filter(Boolean);
  return solveNetHurdle({ ...input, quoteBasis });
}

const brokerTargets = Object.freeze([['NVDA', 'NVIDIA'], ['AAPL', 'Apple'], ['TSLA', 'Tesla'], ['SPX500', 'S&P 500']]);

// Multi-timeframe pressure plus the selected-asset context column. Sources that are not connected stay explicit.
export function pressureBoard(db, config, nowMs = Date.now(), model = PRESSURE_MODEL) {
  const asOf = new Date(nowMs).toISOString();
  const lastPoll = db.prepare(`SELECT recorded_at FROM source_polls WHERE source_id=? AND status='ok' AND recorded_at<=?
    ORDER BY id DESC LIMIT 1`);
  const live = SENTINEL_PRODUCTS.map(product => {
    const poll = lastPoll.get(`${coinbaseSourceId}:${product}`, asOf);
    const allowed = providerRights(coinbaseSourceId, 'derive', product).allowed && providerRights(coinbaseSourceId, 'private_display', product).allowed;
    return { instrument: product, basis: 'COINBASE_TRADE_LAST',
      ...(allowed ? {} : { unavailableReason: 'RIGHTS_NOT_ALLOWED' }),
      sourceStale: !poll || nowMs - Date.parse(poll.recorded_at) > marketPollFreshnessMs,
      barsByFrame: Object.fromEntries(model.frames.map(frame => [frame, sentinelMarketView(db, product, frame)])) };
  });
  const brokerRows = brokerTargets.map(([instrument]) => ({ instrument, basis: 'ETORO_BID_ASK',
    unavailableReason: config.broker ? 'BROKER_BARS_NOT_IN_SENTINEL_MATRIX' : 'ETORO_CREDENTIAL_PENDING' }));
  const matrix = buildPressureMatrix([...live, ...brokerRows], nowMs, model);
  const investigations = liveInvestigations(db, true, asOf, Boolean(config.brokerQuoteCustody));
  const dayAgo = nowMs - 86_400_000;
  const context = Object.fromEntries(matrix.rows.map(row => {
    const linked = investigations.filter(item => item.instrument === row.instrument && item.body.supporting?.length &&
      Date.parse(item.first_known_at) >= dayAgo);
    const quote = brokerQuoteFor(config, row.instrument);
    return [row.instrument, {
      marketPressure: row.summary,
      officialInformation: { state: linked.length ? 'LINKED' : 'NONE_LINKED', count: linked.length, attribution: 'ABSTAIN',
        classification: 'NOT_CLASSIFIED', latest: linked.slice(0, 3).map(item => ({ at: item.first_known_at,
          title: String(item.body.supporting[0].title ?? '').slice(0, 160), url: item.body.supporting[0].url ?? null })) },
      analystOutlook: { state: 'SOURCE_NOT_CONNECTED', requirement: 'I01.04' },
      socialSentiment: { state: 'SOURCE_NOT_CONNECTED', requirement: 'I01.09' },
      brokerFeasibility: quote ? { state: quote.stale ? 'STALE_QUOTE' : 'QUOTED', bid: quote.bid, ask: quote.ask, sourceAt: quote.sourceAt }
        : { state: config.broker ? 'NO_QUOTE' : 'ETORO_CREDENTIAL_PENDING' },
    }];
  }));
  return { ...matrix, context, brokerTargets: brokerTargets.map(([instrument, name]) => ({ instrument, name })) };
}
