// Live S07 leaderboard and U04 hurdle projection over the canonical evidence store (read-only).
import { volumeSignals } from './volume-signals.js';
import { marketInternals } from './market-internals.js';
import { counterevidence } from './counterevidence.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { ATTENTION_MODEL, rankAttention } from './opportunity-attention.js';
import { solveNetHurdle } from './net-hurdle.js';
import { PRESSURE_MODEL, buildPressureMatrix } from './pressure-matrix.js';
import { attentionHistory } from './attention-history.js';
import { coinbaseSourceId, sentinelMarketView } from './sentinel-live.js';
import { liveInvestigations } from './live-investigations.js';
import { providerRights } from './provider-rights.js';
import { marketPollFreshnessMs } from './coinbase-stream.js';
import { sessionAt } from './equity-session.js';

// Issue #105: US equities from the Alpaca IEX worker join the same volatility-normalized ranking. They stay a
// separate basis (one venue's trades, not the consolidated tape, not an eToro quote) and are ineligible outside
// the regular session or when the stream is not subscribed.
const EQUITY_SOURCE = 'alpaca-iex';
const symbolOf = instrument => instrument.slice(0, instrument.lastIndexOf('.'));
function equityRows(config, nowMs) {
  const equity = config.equity;
  if (!equity) return [];
  const status = equity.status();
  const session = sessionAt(nowMs);
  return equity.instruments.map(instrument => ({ instrument, symbol: symbolOf(instrument), session,
    sourceStale: status.replayStale ?? status.phase !== 'SUBSCRIBED', // REPLAY: no closed bar in the last minutes before the cutoff
    rightsAllowed: providerRights(EQUITY_SOURCE, 'derive', instrument).allowed && providerRights(EQUITY_SOURCE, 'private_display', instrument).allowed }));
}

function brokerQuoteFor(config, product) {
  const instrument = config.broker?.snapshot().instruments?.find(item => item.marketInstrument === product);
  const quote = instrument?.quote;
  return quote ? { id: instrument.id, symbol: instrument.symbol, bid: quote.bid, ask: quote.ask, stale: quote.stale, sourceAt: quote.sourceAt,
    canOpen: instrument.eligibility?.canOpen ?? null, canClose: instrument.eligibility?.canClose ?? null } : null;
}

// DEVELOPMENT rows: the synthetic market joins the same ranking and pressure code under its own basis.
function developmentRows(config, nowMs) {
  const dev = config.development;
  if (!dev) return [];
  return dev.instruments.map(instrument => ({ instrument, basis: 'DEVELOPMENT_SYNTHETIC', session: dev.isSession(instrument) ? sessionAt(nowMs) : null }));
}

export function opportunityInputs(db, config, nowMs, model = ATTENTION_MODEL) {
  const asOf = new Date(nowMs).toISOString();
  const lastPoll = db.prepare(`SELECT recorded_at FROM source_polls WHERE source_id=? AND status='ok' AND recorded_at<=?
    ORDER BY id DESC LIMIT 1`);
  const episodes = db.prepare(`SELECT e.id,e.revision,e.status,e.observed_at,e.recorded_at FROM episodes e
    WHERE e.source_id=? AND e.instrument=? AND e.recorded_at<=? AND NOT EXISTS (SELECT 1 FROM episodes n
      WHERE n.id=e.id AND n.revision>e.revision AND n.recorded_at<=?)
    ORDER BY e.observed_at DESC LIMIT 20`);
  const investigations = liveInvestigations(db, true, asOf, Boolean(config.brokerQuoteCustody), null, Boolean(config.equity));
  const catalystsOf = instrument => investigations.filter(item => item.instrument === instrument && item.body.supporting?.length)
    .map(item => ({ id: item.id, at: item.first_known_at, title: String(item.body.supporting[0].title ?? '').slice(0, 160),
      url: item.body.supporting[0].url ?? null, attribution: item.body.attribution ?? 'ABSTAIN' }));
  const equities = equityRows(config, nowMs).map(row => ({
    instrument: row.instrument, basis: 'ALPACA_IEX_TRADE_LAST', sessionState: row.session.state,
    bars: row.rightsAllowed ? config.equity.bars(row.instrument, model.timeframeSeconds) : [],
    sourceStale: row.sourceStale, rightsAllowed: row.rightsAllowed,
    episodes: episodes.all(EQUITY_SOURCE, row.instrument, asOf, asOf), catalysts: catalystsOf(row.instrument),
    brokerQuote: brokerQuoteFor(config, row.symbol),
  }));
  const development = developmentRows(config, nowMs).map(row => ({ instrument: row.instrument, basis: row.basis,
    ...(row.session ? { sessionState: row.session.state } : {}), bars: config.development.bars(row.instrument, model.timeframeSeconds),
    sourceStale: false, rightsAllowed: true, episodes: [], catalysts: [], brokerQuote: null }));
  if (config.development && !config.coinbaseLive && !config.equity) return development;
  return [...SENTINEL_PRODUCTS.map(product => {
    const poll = lastPoll.get(`${coinbaseSourceId}:${product}`, asOf);
    const catalysts = investigations.filter(item => item.instrument === product && item.body.supporting?.length)
      .map(item => ({ id: item.id, at: item.first_known_at, title: String(item.body.supporting[0].title ?? '').slice(0, 160),
        url: item.body.supporting[0].url ?? null, attribution: item.body.attribution ?? 'ABSTAIN' }));
    return {
      instrument: product, basis: 'COINBASE_TRADE_LAST',
      bars: sentinelMarketView(db, product, model.timeframeSeconds, false, 350, config.replay ? nowMs : null),
      sourceStale: !poll || nowMs - Date.parse(poll.recorded_at) > marketPollFreshnessMs,
      rightsAllowed: providerRights(coinbaseSourceId, 'derive', product).allowed && providerRights(coinbaseSourceId, 'private_display', product).allowed,
      episodes: episodes.all(coinbaseSourceId, product, asOf, asOf),
      catalysts, brokerQuote: brokerQuoteFor(config, product),
    };
  }), ...equities];
}

export function opportunityBoard(db, config, nowMs = Date.now(), model = ATTENTION_MODEL) {
  const started = process.hrtime.bigint();
  const inputs = opportunityInputs(db, config, nowMs, model);
  const ranked = rankAttention(inputs, nowMs, model);
  const asOf = new Date(nowMs).toISOString();
  let pressure = null;
  try { pressure = pressureBoard(db, config, nowMs); } catch { pressure = null; }
  const barsOf = instrument => inputs.find(input => input.instrument === instrument)?.bars ?? [];
  const withHistory = item => ({ ...item, history: attentionHistory(db, item.instrument, asOf, 6),
    counterevidence: counterevidence(item, barsOf(item.instrument), pressure?.rows?.find(row => row.instrument === item.instrument)) });
  const board = { ...ranked, ranked: ranked.ranked.map(withHistory), ineligible: ranked.ineligible.map(withHistory) };
  return { ...board, modelDefinition: model, computeMs: Number(process.hrtime.bigint() - started) / 1e6,
    universe: { scope: config.development ? 'DEVELOPMENT_SYNTHETIC' : config.equity ? 'COINBASE_SENTINEL_PRODUCTS+ALPACA_IEX_EQUITIES' : 'COINBASE_SENTINEL_PRODUCTS',
      instruments: config.development ? config.development.instruments : [...SENTINEL_PRODUCTS, ...(config.equity?.instruments ?? [])], brokerUniverse: config.broker ? 'QUOTES_ONLY' : 'UNAVAILABLE',
      ...(config.equity ? { equityBasis: 'IEX single venue via Alpaca: partial view of US trading, not the consolidated tape', equitySession: sessionAt(nowMs).state } : {}) } };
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
  const developmentOnly = Boolean(config.development) && !config.coinbaseLive && !config.equity;
  const live = (developmentOnly ? [] : SENTINEL_PRODUCTS).map(product => {
    const poll = lastPoll.get(`${coinbaseSourceId}:${product}`, asOf);
    const allowed = providerRights(coinbaseSourceId, 'derive', product).allowed && providerRights(coinbaseSourceId, 'private_display', product).allowed;
    return { instrument: product, basis: 'COINBASE_TRADE_LAST',
      ...(allowed ? {} : { unavailableReason: 'RIGHTS_NOT_ALLOWED' }),
      sourceStale: !poll || nowMs - Date.parse(poll.recorded_at) > marketPollFreshnessMs,
      barsByFrame: Object.fromEntries(model.frames.map(frame => [frame, sentinelMarketView(db, product, frame, false, 350, config.replay ? nowMs : null)])) };
  });
  for (const row of developmentRows(config, nowMs)) {
    live.push({ instrument: row.instrument, basis: row.basis, ...(row.session ? { session: row.session.state } : {}), sourceStale: false,
      barsByFrame: Object.fromEntries(model.frames.map(frame => [frame, config.development.bars(row.instrument, frame)])) });
  }
  for (const row of equityRows(config, nowMs)) {
    live.push({ instrument: row.instrument, basis: 'ALPACA_IEX_TRADE_LAST', session: row.session.state,
      ...(row.rightsAllowed ? {} : { unavailableReason: 'RIGHTS_NOT_ALLOWED' }), sourceStale: row.sourceStale,
      barsByFrame: Object.fromEntries(model.frames.map(frame => [frame, row.rightsAllowed ? config.equity.bars(row.instrument, frame) : []])) });
  }
  const brokerRows = brokerTargets.map(([instrument]) => ({ instrument, basis: 'ETORO_BID_ASK',
    unavailableReason: config.replay ? 'BROKER_NOT_IN_REPLAY' : config.broker ? 'BROKER_BARS_NOT_IN_SENTINEL_MATRIX' : 'ETORO_CREDENTIAL_PENDING' }));
  const matrix = buildPressureMatrix([...live, ...brokerRows], nowMs, model);
  const investigations = liveInvestigations(db, true, asOf, Boolean(config.brokerQuoteCustody), null, Boolean(config.equity));
  const dayAgo = nowMs - 86_400_000;
  const context = Object.fromEntries(matrix.rows.map(row => {
    const linked = investigations.filter(item => item.instrument === row.instrument && item.body.supporting?.length &&
      Date.parse(item.first_known_at) >= dayAgo);
    const quote = brokerQuoteFor(config, row.instrument.endsWith('.IEX') ? symbolOf(row.instrument) : row.instrument);
    return [row.instrument, {
      marketPressure: row.summary,
      officialInformation: { state: linked.length ? 'LINKED' : 'NONE_LINKED', count: linked.length, attribution: 'ABSTAIN',
        classification: 'NOT_CLASSIFIED', latest: linked.slice(0, 3).map(item => ({ at: item.first_known_at,
          title: String(item.body.supporting[0].title ?? '').slice(0, 160), url: item.body.supporting[0].url ?? null })) },
      analystOutlook: { state: 'SOURCE_NOT_CONNECTED', requirement: 'I01.04' },
      socialSentiment: { state: 'SOURCE_NOT_CONNECTED', requirement: 'I01.09' },
      brokerFeasibility: quote ? { state: quote.stale ? 'STALE_QUOTE' : 'QUOTED', bid: quote.bid, ask: quote.ask, sourceAt: quote.sourceAt,
        canOpen: quote.canOpen, canClose: quote.canClose, symbol: quote.symbol }
        : { state: config.replay ? 'NOT_IN_REPLAY' : config.broker ? 'NO_QUOTE' : 'ETORO_CREDENTIAL_PENDING' },
    }];
  }));
  const minuteBars = Object.fromEntries(live.map(item => [item.instrument, (item.barsByFrame[60] ?? [])
    .filter(bar => (bar.start_ts + 60) * 1000 <= nowMs)]));
  const tickers = [...live.map(item => {
    const bars = minuteBars[item.instrument];
    const last = bars.at(-1), first = bars[0];
    return { instrument: item.instrument, basis: item.basis, ...(item.session ? { session: item.session } : {}),
      state: !last ? 'UNAVAILABLE' : item.sourceStale ? 'STALE' : item.session && item.session !== 'REGULAR' ? 'SESSION_CLOSED'
        : item.basis === 'DEVELOPMENT_SYNTHETIC' ? 'SIMULATED' : config.replay ? 'REPLAY' : 'LIVE',
      last: last?.close ?? null, lastClosedAt: last ? new Date((last.start_ts + 60) * 1000).toISOString() : null,
      change: last && first && first !== last ? last.close / first.open - 1 : null,
      changeSince: first ? new Date(first.start_ts * 1000).toISOString() : null, ...recentMoves(bars),
      ...volumeSignals(bars, { equity: /\.(IEX|SIM)$/.test(item.instrument) && !/-USD\./.test(item.instrument), nowMs }) };
  }), ...brokerTargets.map(([instrument]) => {
    const quote = brokerQuoteFor(config, instrument);
    return quote ? { instrument, basis: 'ETORO_BID_ASK', state: quote.stale ? 'STALE' : 'LIVE', last: quote.bid, lastClosedAt: quote.sourceAt, change: null, changeSince: null }
      : { instrument, basis: 'ETORO_BID_ASK', state: config.replay ? 'NOT_IN_REPLAY' : config.broker ? 'NO_QUOTE' : 'ETORO_CREDENTIAL_PENDING', last: null, change: null };
  })];
  return { ...matrix, context, tickers, crossAsset: crossAssetCorrelation(minuteBars, { nowMs }), internals: marketInternals(live, tickers, nowMs),
    brokerTargets: brokerTargets.map(([instrument, name]) => ({ instrument, name })) };
}

// Cockpit strip: the last hour of closed 1-minute closes as [bar start seconds, close] (gaps stay gaps, nothing is filled) and
// the change over exactly 15 and 60 minutes, measured only when the bar that far back exists; otherwise null, never estimated.
export function recentMoves(bars, nowCloses = 60) {
  const last = bars?.at(-1);
  if (!last) return { spark: [], change15m: null, change60m: null };
  const byStart = new Map(bars.map(bar => [bar.start_ts, bar]));
  const back = minutes => { const bar = byStart.get(last.start_ts - minutes * 60); return bar ? last.close / bar.close - 1 : null; };
  return { spark: bars.filter(bar => bar.start_ts > last.start_ts - nowCloses * 60).map(bar => [bar.start_ts, bar.close]),
    change15m: back(15), change60m: back(60) };
}

// Pearson correlation of aligned closed 1-minute log returns over the latest common window. Measured
// co-movement only: it states no direction of influence and no causal mechanism.
export function crossAssetCorrelation(barsByInstrument, { window = 60, minimum = 30, nowMs = null, maxAgeMs = 5 * 60_000, baselineWindow = 240, baselineMinimum = 60 } = {}) {
  const returns = Object.fromEntries(Object.entries(barsByInstrument).map(([instrument, bars]) => {
    const map = new Map();
    for (let i = 1; i < bars.length; i += 1) {
      if (bars[i].start_ts - bars[i - 1].start_ts === 60) map.set(bars[i].start_ts, Math.log(bars[i].close / bars[i - 1].close));
    }
    return [instrument, map];
  }));
  const names = Object.keys(returns);
  const pairs = [];
  for (let a = 0; a < names.length; a += 1) for (let b = a + 1; b < names.length; b += 1) {
    const left = returns[names[a]], right = returns[names[b]];
    // With a clock, only returns inside the latest `window` minutes count: a window may not span an outage.
    const earliest = nowMs === null ? -Infinity : nowMs / 1000 - (window + 1) * 60;
    const common = [...left.keys()].filter(time => right.has(time) && time >= earliest).sort((x, y) => x - y).slice(-window);
    if (common.length < minimum) { pairs.push({ a: names[a], b: names[b], rho: null, samples: common.length, reason: `NEED_${minimum}_ALIGNED_RETURNS` }); continue; }
    if (nowMs !== null && nowMs - (common.at(-1) + 60) * 1000 > maxAgeMs) {
      pairs.push({ a: names[a], b: names[b], rho: null, samples: common.length, reason: 'STALE_WINDOW', to: new Date((common.at(-1) + 60) * 1000).toISOString() });
      continue;
    }
    const x = common.map(time => left.get(time)), y = common.map(time => right.get(time));
    const stats = pearson(x, y);
    const measured = stats && stats.sxx > 0 && stats.syy > 0;
    const rho = measured ? stats.sxy / Math.sqrt(stats.sxx * stats.syy) : null;
    // Lead-lag: a at t against b at t + k minutes inside the same window; descriptive only, never a direction of influence.
    let lead = { lag: 0, rho: rho === null ? null : Number(rho.toFixed(3)), samples: common.length };
    if (measured) for (const k of [-3, -2, -1, 1, 2, 3]) {
      const times = common.filter(time => right.has(time + k * 60));
      if (times.length < minimum) continue;
      const lagged = pearson(times.map(time => left.get(time)), times.map(time => right.get(time + k * 60)));
      if (!lagged || !(lagged.sxx > 0 && lagged.syy > 0)) continue;
      const value = lagged.sxy / Math.sqrt(lagged.sxx * lagged.syy);
      if (Math.abs(value) > Math.abs(lead.rho) + 0.05) lead = { lag: k, rho: Number(value.toFixed(3)), samples: times.length };
    }
    const z = rho === null || Math.abs(rho) >= 1 || common.length <= 3 ? null : Math.atanh(rho), se = 1 / Math.sqrt(common.length - 3);
    // Divergence: the same pair's correlation over the aligned returns just before this window (non-overlapping). Flagged
    // only when the two 95% Fisher intervals separate; descriptive, never a prediction of what happens next.
    let baseline = { status: 'BASELINE_UNAVAILABLE', samples: 0 };
    if (measured && z !== null) {
      const before = [...left.keys()].filter(time => right.has(time) && time < common[0]).sort((x, y) => x - y).slice(-baselineWindow);
      const b = before.length >= baselineMinimum ? pearson(before.map(time => left.get(time)), before.map(time => right.get(time))) : null;
      if (b && b.sxx > 0 && b.syy > 0) {
        const r = b.sxy / Math.sqrt(b.sxx * b.syy);
        const zb = Math.abs(r) >= 1 ? null : Math.atanh(r), seb = 1 / Math.sqrt(before.length - 3);
        const ciNow = [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)];
        const ciBase = zb === null ? [r, r] : [Math.tanh(zb - 1.96 * seb), Math.tanh(zb + 1.96 * seb)];
        baseline = { status: ciNow[1] < ciBase[0] || ciNow[0] > ciBase[1] ? 'DIVERGING' : 'IN_LINE', rho: Number(r.toFixed(3)),
          ci95: ciBase.map(v => Number(v.toFixed(3))), samples: before.length,
          from: new Date(before[0] * 1000).toISOString(), to: new Date((before.at(-1) + 60) * 1000).toISOString() };
      } else baseline = { status: 'BASELINE_UNAVAILABLE', samples: before.length };
    }
    pairs.push({ baseline, a: names[a], b: names[b], rho: rho === null ? null : Number(rho.toFixed(3)), samples: common.length,
      from: new Date(common[0] * 1000).toISOString(), to: new Date((common.at(-1) + 60) * 1000).toISOString(),
      ...(measured ? { betaAonB: Number((stats.sxy / stats.syy).toFixed(3)),
        ci95: z === null ? [Number(rho.toFixed(3)), Number(rho.toFixed(3))] : [Number(Math.tanh(z - 1.96 * se).toFixed(3)), Number(Math.tanh(z + 1.96 * se).toFixed(3))],
        leadLag: lead } : { reason: 'ZERO_VARIANCE' }) });
  }
  return { method: 'Pearson correlation of aligned closed 1-minute log returns', window, minimum, maxAgeMs, baselineWindow, baselineMinimum, semantics: 'MEASURED_CO_MOVEMENT_NOT_CAUSAL',
    measures: { betaAonB: 'cov(a, b) / var(b) on the same returns', ci95: 'Fisher z interval, assumes independent returns (optimistic for autocorrelated series)',
      leadLag: 'correlation of a at t with b at t + lag minutes, reported only when 0.05 stronger than lag 0; descriptive, not causal',
      baseline: 'the same correlation over up to baselineWindow aligned returns before the current window; DIVERGING when the two 95% intervals do not overlap' }, pairs };
}

function pearson(x, y) {
  if (!x.length || x.length !== y.length) return null;
  const mx = x.reduce((sum, v) => sum + v, 0) / x.length, my = y.reduce((sum, v) => sum + v, 0) / y.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i += 1) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return { sxy, sxx, syy };
}
