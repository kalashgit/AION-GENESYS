// Sweep 9: REPLAY. The same engines over the stored evidence as of a chosen moment, played forward at a chosen speed.
//
// - Separate process (GENESIS_MODE=REPLAY), loopback only, its own port. The live database is opened READ-ONLY by SQLite,
//   so nothing in a replay can append, revise or delete evidence, and the live runtime keeps running beside it.
// - Every view is computed at one frozen moment per request: bars known then (radar/bars-at.js), episodes, official
//   events, claims, mentions and polls recorded by then. Nothing later is shown, nothing is backfilled into the past.
// - No workers, no polling, no notifications, no broker. Order flow, quotes and eToro were never stored (or are not
//   replayed) and say so. Labelled REPLAY in every payload and on every screen; never mixed with live.
// - What it is for: stepping through past sessions as they were known (founder review, independent labelling), not
//   strategy testing (FEAT02 frozen) and not a backtest.
import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import { barsAt, replaySpan } from './bars-at.js';
import { EQUITY_BARS } from './equity-bars.js';
import { genesisInvestigation } from './genesis-investigation.js';
import { findOfficialEvents } from './intelligence-controls.js';
import { mediaMentions } from './media-mentions.js';
import { opportunityBoard, pressureBoard } from './opportunities.js';
import { providerRights } from './provider-rights.js';
import { sentinelFrames, sentinelMarketView } from './sentinel-live.js';
import { decodeRecord } from './store.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';

export const REPLAY = Object.freeze({
  version: 'genesis-replay/1',
  speeds: Object.freeze([1, 10, 60, 300, 900]),
  steps: Object.freeze([-3_600_000, -900_000, -60_000, 60_000, 900_000, 3_600_000]),
  equityFreshMs: 5 * 60_000, // an equity market with no closed minute in the last 5 minutes reads as stale at the cutoff
  maxRequestMs: 2_000, // views slower than this are reported, never hidden
});
const LIVE_APPLICATION_ID = 0x47454e4c; // radar/fixture.js: a LIVE database; DEVELOPMENT and fixture stores are refused
const EQUITY_SOURCE = 'alpaca-iex';
const iso = ms => new Date(ms).toISOString();

// Read-only by SQLite itself: any write throws. The schema must already be current (the live runtime migrates it).
export function openReplayDatabase(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    if (db.prepare('PRAGMA application_id').get().application_id !== LIVE_APPLICATION_ID) throw new Error('GENESIS_REPLAY_LIVE_DATABASE_REQUIRED');
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'sentinel_bar_heads'").get()) throw new Error('GENESIS_REPLAY_SCHEMA_NOT_CURRENT');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// The replay clock: a moment inside [first, last] of the stored bars that moves at `speed` while playing and stops at the
// end. `wall` is injectable for tests.
export function createReplayClock({ firstMs, lastMs, startMs = firstMs, speed = 60, wall = () => Date.now() }) {
  if (!Number.isSafeInteger(firstMs) || !Number.isSafeInteger(lastMs) || lastMs < firstMs) throw new RangeError('REPLAY_SPAN_INVALID');
  const clamp = ms => Math.min(lastMs, Math.max(firstMs, Math.trunc(ms)));
  let anchorAt = clamp(startMs), anchorWall = wall(), rate = REPLAY.speeds.includes(speed) ? speed : 60, playing = false;
  const now = () => (playing ? clamp(anchorAt + (wall() - anchorWall) * rate) : anchorAt);
  const rebase = () => { anchorAt = now(); anchorWall = wall(); };
  const state = () => {
    const at = now();
    if (playing && at >= lastMs) { anchorAt = lastMs; anchorWall = wall(); playing = false; }
    return { model: REPLAY.version, mode: 'REPLAY', at: iso(at), atMs: at, playing, speed: rate, first: iso(firstMs), last: iso(lastMs), atEnd: at >= lastMs };
  };
  return {
    now: () => state().atMs,
    state,
    control(input = {}) {
      const action = input.action;
      if (action === 'play') { rebase(); playing = anchorAt < lastMs; }
      else if (action === 'pause') { rebase(); playing = false; }
      else if (action === 'seek') {
        const at = typeof input.at === 'string' ? Date.parse(input.at) : Number.NaN;
        if (!Number.isFinite(at)) throw new TypeError('seek needs an ISO time');
        anchorAt = clamp(at); anchorWall = wall();
      } else if (action === 'step') {
        if (!REPLAY.steps.includes(input.stepMs)) throw new TypeError(`step must be one of ${REPLAY.steps.join(', ')} ms`);
        rebase(); anchorAt = clamp(anchorAt + input.stepMs);
      } else if (action === 'speed') {
        if (!REPLAY.speeds.includes(input.speed)) throw new TypeError(`speed must be one of ${REPLAY.speeds.join(', ')}`);
        rebase(); rate = input.speed;
      } else throw new TypeError('action must be play, pause, seek, step or speed');
      return state();
    },
  };
}

// Equity side of a replay at one moment: the same interface the opportunity and pressure boards read from the live
// Alpaca worker, backed by the bars known at atMs.
function replayEquity(db, instruments, atMs) {
  const shown = instrument => providerRights(EQUITY_SOURCE, 'private_display', instrument).allowed;
  const bars = (instrument, frame, { limit = 350 } = {}) => (instruments.includes(instrument) && EQUITY_BARS.frames.includes(frame) && shown(instrument)
    ? barsAt(db, instrument, frame, atMs, { limit }).map(bar => ({ ...bar, developing: false, retained: true })) : []);
  const recent = instruments.some(instrument => {
    const last = bars(instrument, 60, { limit: 1 }).at(-1);
    return last && (last.start_ts + 60) * 1000 >= atMs - REPLAY.equityFreshMs;
  });
  return { instruments, historyFrames: [], bars,
    status: () => ({ phase: 'REPLAY', replayStale: !recent, symbols: instruments.map(i => i.replace(/\.IEX$/, '')), trades: null, reconnects: null, code: null,
      rights: { observe: true, derive: providerRights(EQUITY_SOURCE, 'derive').allowed, retain: false, display: providerRights(EQUITY_SOURCE, 'private_display').allowed } }) };
}

// The configuration every engine sees for one replayed moment. `replay.atMs` marks REPLAY for the boards (cutoff bars,
// no cache, REPLAY ticker state, no broker).
export function replayConfig(db, base, atMs, span = replaySpan(db)) {
  const crypto = SENTINEL_PRODUCTS.filter(product => span.markets.includes(product));
  const equities = span.markets.filter(instrument => instrument.endsWith('.IEX'));
  return { ...base, mode: 'REPLAY', fixtureMode: false, development: undefined, broker: undefined, brokerQuoteCustody: false,
    coinbaseLive: crypto.length > 0, // Coinbase views over the stored Coinbase evidence (no socket is opened)
    equity: equities.length ? replayEquity(db, equities, atMs) : undefined,
    replay: { atMs }, cryptoMarkets: crypto };
}

const officialSourceIds = db => db.prepare('SELECT DISTINCT source_id FROM events ORDER BY source_id').all().map(row => row.source_id);

// Episodes as their latest revision recorded by atMs, for one market, with display rights.
function episodesAt(db, instrument, atMs) {
  const cutoff = iso(atMs);
  return db.prepare(`SELECT * FROM episodes e WHERE e.instrument = ? AND e.recorded_at <= ? AND NOT EXISTS (SELECT 1 FROM episodes n
      WHERE n.id = e.id AND n.revision > e.revision AND n.recorded_at <= ?) ORDER BY e.observed_at DESC LIMIT 50`).all(instrument, cutoff, cutoff)
    .map(decodeRecord).filter(row => providerRights(row.source_id, 'private_display', instrument).allowed);
}

const pick = (object, keys) => Object.fromEntries(keys.filter(key => object?.[key] !== undefined).map(key => [key, object[key]]));

// One replayed moment: chart, tickers, attention, Genesis synthesis, official events and news mentions, all as of atMs.
export async function replayView(db, base, atMs, { instrument = null, seconds = 60 } = {}) {
  const started = performance.now();
  const span = replaySpan(db);
  const config = replayConfig(db, base, atMs, span);
  const markets = [...config.cryptoMarkets, ...(config.equity?.instruments ?? [])];
  const selected = markets.includes(instrument) ? instrument : markets[0] ?? null;
  const equity = Boolean(selected?.endsWith('.IEX'));
  const frames = equity ? EQUITY_BARS.frames : sentinelFrames;
  const frame = frames.includes(seconds) ? seconds : 60;
  const asOf = iso(atMs);
  const pressure = markets.length ? pressureBoard(db, config, atMs) : null;
  const board = markets.length ? opportunityBoard(db, config, atMs) : null;
  let investigation;
  try { investigation = selected ? genesisInvestigation(db, config, selected, atMs) : null; } catch { investigation = { unavailable: 'SYNTHESIS_FAILED' }; } // the reason stays in tests, never raw on screen
  const bars = !selected ? [] : equity ? config.equity.bars(selected, frame) : sentinelMarketView(db, selected, frame, false, 350, atMs);
  let analysis;
  try {
    analysis = bars.length && base.technicalAnalysis ? await base.technicalAnalysis(db, selected, frame, bars, equity ? 'ALPACA_IEX_TRADE_LAST' : 'COINBASE_TRADE_LAST') : null;
  } catch { analysis = null; }
  const sources = officialSourceIds(db);
  const releases = sources.length ? findOfficialEvents(db, sources, new URLSearchParams({ as_of: asOf })) : [];
  const computeMs = Math.round(performance.now() - started);
  return {
    model: REPLAY.version, mode: 'REPLAY', asOf, atMs,
    label: 'REPLAY of stored evidence as it was known at this moment. Read-only, not live; nothing after this moment is shown.',
    span: { first: span.first, last: span.last }, markets, instrument: selected, seconds: frame, frames,
    basis: selected ? (equity ? 'ALPACA_IEX_TRADE_LAST (single venue)' : 'COINBASE_TRADE_LAST') : null,
    chart: { bars, episodes: selected ? episodesAt(db, selected, atMs) : [], releases, analysis },
    tickers: (pressure?.tickers ?? []).filter(t => markets.includes(t.instrument))
      .map(t => pick(t, ['instrument', 'basis', 'state', 'last', 'lastClosedAt', 'change15m', 'change60m', 'session', 'rvol'])),
    attention: board ? { ranked: board.ranked.map(item => pick(item, ['instrument', 'tier', 'phase', 'direction', 'score', 'reasons', 'suppressed'])),
      ineligible: board.ineligible.map(item => pick(item, ['instrument', 'reasons'])) } : null,
    investigation: investigation && !investigation.unavailable
      ? pick(investigation, ['model', 'instrument', 'basis', 'asOf', 'stance', 'stanceReason', 'counts', 'conclusion', 'conditions', 'regime', 'eventRisk', 'mode'])
      : investigation,
    mentions: selected ? mediaMentions(db, { instrument: selected, nowMs: atMs }) : null,
    notReplayed: ['order flow and quotes (live memory only)', 'eToro quotes and account', 'notifications and alerts', 'pre-trade check and journal entry'],
    computeMs, slow: computeMs > REPLAY.maxRequestMs,
  };
}
