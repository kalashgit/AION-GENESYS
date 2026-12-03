// Server side of the Genesis synthesis: gathers the instrument's closed bars per timeframe, its attention record and
// counterevidence, the pressure matrix, cross-asset co-movement, linked official developments and scheduled releases,
// then calls the pure synthesizeInvestigation(). Read-only; cached for 15 s per instrument and minute.
import { opportunityBoard, pressureBoard } from './opportunities.js';
import { sentinelMarketView } from './sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { claimVerification } from './claim-verification.js';
import { projectBlsCalendar } from './economic-calendar.js';
import { providerRights } from './provider-rights.js';
import { sessionAt } from './equity-session.js';
import { SYNTHESIS_MODEL, synthesizeInvestigation } from './genesis-synthesis.js';
import { liveInvestigations } from './live-investigations.js';
import { MOVE_FREQUENCY, moveFrequencyReport } from './move-frequency.js';

const cache = new Map();
const CACHE_MS = 15_000;

export function genesisInvestigation(db, config, instrument, nowMs = Date.now()) {
  if (typeof instrument !== 'string' || !/^[A-Z0-9.-]{1,20}$/.test(instrument)) throw new TypeError('Invalid instrument');
  const equity = Boolean(config.equity?.instruments?.includes(instrument));
  const crypto = SENTINEL_PRODUCTS.includes(instrument) && config.coinbaseLive === true;
  const development = Boolean(config.development?.instruments?.includes(instrument));
  if (!equity && !crypto && !development) throw new TypeError('Instrument not available in this mode');
  // REPLAY never uses the cache: a bucket computed at a later moment would show an earlier one the future.
  const key = config.replay ? null : `${instrument}|${Math.floor(nowMs / CACHE_MS)}`;
  if (key && cache.has(key)) return cache.get(key);
  const asOf = new Date(nowMs).toISOString();
  const board = opportunityBoard(db, config, nowMs);
  const pressure = pressureBoard(db, config, nowMs);
  const attention = [...board.ranked, ...board.ineligible].find(item => item.instrument === instrument) ?? null;
  const pressureRow = pressure.rows.find(row => row.instrument === instrument) ?? null;
  const ticker = pressure.tickers?.find(item => item.instrument === instrument) ?? null;
  const symbol = instrument.replace(/\.IEX$/, '').replace(/-USD$/, '');
  const barsOf = (frame, limit = 350) => (development ? config.development.bars(instrument, frame, { limit })
    : equity ? config.equity.bars(instrument, frame, { limit }) : sentinelMarketView(db, instrument, frame, true, limit, config.replay ? nowMs : null));
  const rightsAllowed = development ? true : equity
    ? providerRights('alpaca-iex', 'derive', instrument).allowed && providerRights('alpaca-iex', 'private_display', instrument).allowed
    : providerRights('coinbase-exchange-private', 'derive', instrument).allowed && providerRights('coinbase-exchange-private', 'private_display', instrument).allowed;
  const developments = claimVerification(db, asOf).developments.filter(d => !d.review?.withdrawn &&
    (d.scope === 'MACRO_CROSS_ASSET' || d.instruments?.includes(instrument) || d.instruments?.includes(symbol)));
  const result = synthesizeInvestigation({
    instrument, basis: development ? 'GENESIS_DEVELOPMENT_SYNTHETIC' : equity ? 'ALPACA_IEX_TRADE_LAST' : 'COINBASE_TRADE_LAST', nowMs,
    barsByFrame: Object.fromEntries(SYNTHESIS_MODEL.frames.map(frame => [frame, rightsAllowed ? barsOf(frame) : []])),
    attention, pressureRow, pressureContext: pressure.context?.[instrument] ?? null, crossAsset: pressure.crossAsset,
    developments, calendar: projectBlsCalendar(db, asOf), sessionState: equity ? sessionAt(nowMs).state : null,
    sourceStale: ticker?.state === 'STALE' || ticker?.state === 'UNAVAILABLE', rightsAllowed,
    historyBars: rightsAllowed ? barsOf(SYNTHESIS_MODEL.primaryFrame, SYNTHESIS_MODEL.historyBars) : [],
    // Measured reactions to official releases (I05) for this instrument: context only, never attributed.
    responses: development ? [] : liveInvestigations(db, config.coinbaseLive === true, asOf, Boolean(config.brokerQuoteCustody), null, Boolean(config.equity))
      .filter(row => row.instrument === instrument && row.body.requestId && row.body.direction === 'NEWS_TO_MARKET').map(row => row.body),
  });
  if (development) result.mode = 'DEVELOPMENT_SYNTHETIC';
  if (config.replay) result.mode = 'REPLAY';
  if (!key) return result;
  cache.set(key, result);
  if (cache.size > 64) cache.delete(cache.keys().next().value);
  return result;
}

// U04 hurdle reality check for the founder's own plan: same bar source and rights gate as the investigation.
const moveCache = new Map();
export function genesisMoveFrequency(db, config, params, nowMs = Date.now()) {
  const instrument = params.get('instrument');
  if (typeof instrument !== 'string' || !/^[A-Z0-9.-]{1,20}$/.test(instrument)) throw new TypeError('Invalid instrument');
  const number = name => { const text = params.get(name); if (text === null || text === '') return null; const value = Number(text); if (!Number.isFinite(value)) throw new RangeError(`${name} must be a number`); return value; };
  const movePct = number('movePct'), adversePct = number('adversePct'), side = params.get('side');
  if (movePct === null) throw new RangeError('movePct is required');
  const equity = Boolean(config.equity?.instruments?.includes(instrument));
  const crypto = SENTINEL_PRODUCTS.includes(instrument) && config.coinbaseLive === true;
  const development = Boolean(config.development?.instruments?.includes(instrument));
  if (!equity && !crypto && !development) throw new TypeError('Instrument not available in this mode');
  const rightsAllowed = development ? true : equity
    ? providerRights('alpaca-iex', 'derive', instrument).allowed && providerRights('alpaca-iex', 'private_display', instrument).allowed
    : providerRights('coinbase-exchange-private', 'derive', instrument).allowed && providerRights('coinbase-exchange-private', 'private_display', instrument).allowed;
  const basis = development ? 'GENESIS_DEVELOPMENT_SYNTHETIC' : equity ? 'ALPACA_IEX_TRADE_LAST' : 'COINBASE_TRADE_LAST';
  if (!rightsAllowed) return { model: MOVE_FREQUENCY.version, instrument, basis, status: 'RIGHTS_NOT_ALLOWED', horizons: [] };
  const key = `${instrument}|${movePct}|${side}|${adversePct}|${Math.floor(nowMs / 60_000)}`;
  if (moveCache.has(key)) return moveCache.get(key);
  const limit = MOVE_FREQUENCY.historyLimit;
  const barsOf = frame => (development ? config.development.bars(instrument, frame, { limit })
    : equity ? config.equity.bars(instrument, frame, { limit }) : sentinelMarketView(db, instrument, frame, false, limit));
  const barsByFrame = Object.fromEntries(MOVE_FREQUENCY.frames.map(frame => [frame, barsOf(frame).filter(bar => !bar.developing)]));
  const result = { instrument, ...moveFrequencyReport(barsByFrame, { movePct, side, adversePct, sessionGaps: equity, basis }) };
  if (development) result.mode = 'DEVELOPMENT_SYNTHETIC';
  if (moveCache.size > 200) moveCache.clear();
  moveCache.set(key, result);
  return result;
}
