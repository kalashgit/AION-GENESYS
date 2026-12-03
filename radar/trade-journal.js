// U04 / founder performance: a private journal of the founder's own manual eToro trades, scored against the +5% net
// target on allocated capital, so the founder can see what actually works for them and learn from it.
//
// Genesis never places, edits or closes a trade: the founder executes in eToro and records the facts here (or, once the
// read-only eToro account flow is bound, reconciles them with the broker's own records). Records are append-only
// revisions in the evidence store (corrections and voids keep history), private to this host, never market evidence.
//
// Return convention (constitution U04, ALL_IN_BUDGET): A = all-in cash committed at entry INCLUDING entry fees; E = net
// cash returned at exit AFTER exit fees; costs not already in E (overnight financing, FX conversion) are subtracted once:
// R_net = (E - otherCosts - A) / A. A spread already inside the fill prices is never subtracted again. When the founder has
// not confirmed that every cost is included, the trade is COST_INCOMPLETE: its R_net is shown but it is excluded from every
// rate, because an unknown cost is unknown, not zero.
//
// The summary is descriptive statistics of past decisions with sample sizes and Wilson intervals: not a forecast, a
// strategy test or a model. Nothing is trained (FEAT02 frozen); "learning" is the founder reading their own evidence.
import { appendEvidence } from './evidence.js';
import { nowISO, transaction } from './store.js';
import { wilson } from './pattern-outcomes.js';
import { HOST_CLOCK_TOLERANCE_MS } from './clock-tolerance.js';

export const JOURNAL = Object.freeze({
  version: 'genesis-trade-journal/1', targetNet: 0.05, founderMinimum: 0.015, minSample: 20,
  kind: 'FOUNDER_TRADE', source: 'founder-local-terminal', maxTrades: 5000,
  setups: Object.freeze(['BREAKOUT', 'PULLBACK', 'REVERSAL', 'MOMENTUM', 'NEWS', 'RANGE', 'OTHER']),
});
const J = JOURNAL;
// Snapshots: what the founder was looking at when they pressed the snapshot key (entry or exit on eToro), linked to the
// journal record made within the following window for the same instrument. Context only, never market evidence.
export const SNAPSHOT = Object.freeze({ kind: 'FOUNDER_SNAPSHOT', linkWindowMs: 30 * 60_000, max: 20_000 });
const baseSymbol = instrument => String(instrument ?? '').toUpperCase().replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '');
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 4) => (finite(value) ? Number(value.toFixed(digits)) : null);
const instrumentPattern = /^[A-Z0-9][A-Z0-9.\-/]{0,23}$/;
const median = values => { if (!values.length) return null; const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function positive(value, name, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === '')) return null;
  const number = typeof value === 'string' ? Number(value) : value;
  if (!finite(number) || number <= 0 || number > 1e12) throw new TypeError(`${name} must be a positive number`);
  return number;
}
function nonNegative(value, name) {
  if (value === undefined || value === null || value === '') return 0;
  const number = typeof value === 'string' ? Number(value) : value;
  if (!finite(number) || number < 0 || number > 1e12) throw new TypeError(`${name} must be zero or a positive number`);
  return number;
}
function time(value, name, nowMs) {
  const ms = value === undefined || value === null || value === '' ? nowMs : Date.parse(value);
  if (!finite(ms)) throw new TypeError(`${name} must be a date and time`);
  if (ms > nowMs + HOST_CLOCK_TOLERANCE_MS) throw new TypeError(`${name} is in the future`);
  return new Date(ms).toISOString();
}
// Control characters become spaces (no terminal escapes or line breaks in stored notes).
const text = (value, max) => (typeof value === 'string' ? [...value].map(c => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('').trim().slice(0, max) : '');

// Current revision of every trade (latest first_known_at per trade id), as of a cutoff.
export function journalTrades(db, cutoff = nowISO()) {
  const rows = db.prepare(`SELECT id, body, first_known_at FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? ORDER BY first_known_at, rowid`)
    .all(J.kind, J.source, cutoff);
  const latest = new Map();
  for (const row of rows) { const body = JSON.parse(row.body); latest.set(body.tradeId, { ...body, evidenceId: row.id, recordedAt: row.first_known_at }); }
  return [...latest.values()];
}

export function journalSnapshots(db, cutoff = nowISO()) {
  return db.prepare(`SELECT id, body, first_known_at FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? ORDER BY first_known_at, rowid`)
    .all(SNAPSHOT.kind, J.source, cutoff).map(row => ({ ...JSON.parse(row.body), evidenceId: row.id }));
}

// context is assembled by the server from Genesis' own views (price, synthesis, drawings, linked releases).
export function recordSnapshot(db, input, context = {}, recordedAt = nowISO()) {
  const instrument = text(input?.instrument, 24).toUpperCase();
  if (!instrumentPattern.test(instrument)) throw new TypeError('instrument must be a symbol');
  const frame = Number(input?.frame);
  return transaction(db, () => {
    const count = db.prepare('SELECT COUNT(*) n FROM evidence WHERE kind=? AND source_id=?').get(SNAPSHOT.kind, J.source).n;
    if (count >= SNAPSHOT.max) throw new RangeError('Snapshot store is full');
    const snapshotId = `S-${recordedAt.slice(0, 19).replace(/[-:T]/g, '')}-${String(count + 1).padStart(5, '0')}`;
    const body = { snapshotId, instrument, takenAt: recordedAt, frame: Number.isSafeInteger(frame) && frame > 0 ? frame : null,
      note: text(input?.note, 200), purpose: ['ENTRY', 'EXIT', 'LOOK'].includes(input?.purpose) ? input.purpose : 'LOOK', ...context };
    appendEvidence(db, { kind: SNAPSHOT.kind, source: J.source, key: [snapshotId], instrument, receivedAt: recordedAt, processedAt: recordedAt,
      producerVersion: J.version, rightsProfile: 'founder-private-record/1', lineage: [], body });
    return body;
  });
}

// The latest snapshot of the same instrument taken at most linkWindowMs before the record, if any.
function nearestSnapshot(db, instrument, recordedAt) {
  const base = baseSymbol(instrument), at = Date.parse(recordedAt);
  const from = new Date(at - SNAPSHOT.linkWindowMs).toISOString();
  const rows = db.prepare(`SELECT body FROM evidence WHERE kind=? AND source_id=? AND first_known_at>=? AND first_known_at<=? ORDER BY first_known_at DESC, rowid DESC`)
    .all(SNAPSHOT.kind, J.source, from, recordedAt);
  for (const row of rows) { const body = JSON.parse(row.body); if (baseSymbol(body.instrument) === base) return body.snapshotId; }
  return null;
}

// Guardian v2 accountability: the founder's own pre-trade check as the cockpit showed it when the trade was recorded (counts
// and the ids of failed and open rules). Reported by the screen, not recomputed; anything malformed is NOT_CAPTURED.
const GATE_ROW = /^[a-z]{2,12}$/;
export function gateAtEntry(value) {
  const count = v => (Number.isSafeInteger(v) && v >= 0 && v <= 40 ? v : null);
  const ids = v => (Array.isArray(v) && v.length <= 20 && v.every(id => typeof id === 'string' && GATE_ROW.test(id)) ? [...new Set(v)] : null);
  if (!value || typeof value !== 'object' || typeof value.model !== 'string' || !/^genesis-pretrade-gate\/\d{1,3}$/.test(value.model)) return { status: 'NOT_CAPTURED' };
  const snapshot = { status: 'REPORTED_BY_COCKPIT', model: value.model, pass: count(value.pass), fail: count(value.fail), unknown: count(value.unknown),
    failed: ids(value.failed), open: ids(value.open) };
  if ([snapshot.pass, snapshot.fail, snapshot.unknown, snapshot.failed, snapshot.open].includes(null) || snapshot.failed.length !== snapshot.fail ||
    snapshot.open.length !== snapshot.unknown) return { status: 'NOT_CAPTURED' };
  return snapshot;
}

// action: OPEN | CLOSE | CORRECT | VOID. genesisSnapshot (optional) is what Genesis showed for the instrument at entry.
export function recordTrade(db, input, { recordedAt = nowISO(), genesisSnapshot = null } = {}) {
  const nowMs = Date.parse(recordedAt);
  const action = input?.action;
  if (!['OPEN', 'CLOSE', 'CORRECT', 'VOID'].includes(action)) throw new TypeError('action must be OPEN, CLOSE, CORRECT or VOID');
  return transaction(db, () => {
    const all = journalTrades(db, '9999-12-31T23:59:59.999Z');
    let previous = null, trade;
    if (action === 'OPEN') {
      if (all.length >= J.maxTrades) throw new RangeError('Journal is full');
      const instrument = text(input.instrument, 24).toUpperCase();
      if (!instrumentPattern.test(instrument)) throw new TypeError('instrument must be a symbol such as NVDA or BTC');
      if (input.side !== 'LONG' && input.side !== 'SHORT') throw new TypeError('side must be LONG or SHORT');
      const currency = text(input.currency || 'USD', 3).toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) throw new TypeError('currency must be a three-letter code');
      const setup = J.setups.includes(input.setup) ? input.setup : 'OTHER';
      const day = recordedAt.slice(0, 10).replaceAll('-', '');
      const sameDay = all.filter(t => t.tradeId.startsWith(`T-${day}-`)).length;
      trade = { tradeId: `T-${day}-${String(sameDay + 1).padStart(3, '0')}`, revision: 0, status: 'OPEN', instrument, side: input.side, currency, setup,
        venue: 'ETORO_MANUAL', openedAt: time(input.openedAt, 'openedAt', nowMs), entryPrice: positive(input.entryPrice, 'entryPrice'),
        allocated: positive(input.allocated, 'allocated'), plannedTarget: positive(input.plannedTarget, 'plannedTarget', { optional: true }),
        plannedStop: positive(input.plannedStop, 'plannedStop', { optional: true }), note: text(input.note, 500),
        genesisInstrument: text(input.genesisInstrument, 24) || null, genesisAtEntry: genesisSnapshot ?? { status: 'NOT_CAPTURED' },
        gateAtEntry: gateAtEntry(input.gateAtEntry),
        entrySnapshotId: nearestSnapshot(db, instrument, recordedAt), exitSnapshotId: null,
        closedAt: null, exitPrice: null, proceeds: null, otherCosts: 0, costsComplete: false, lesson: '' };
    } else {
      previous = all.find(t => t.tradeId === input.tradeId);
      if (!previous) throw new TypeError('Unknown tradeId');
      if (previous.status === 'VOID') throw new TypeError('Trade is void');
      trade = { ...previous };
      delete trade.evidenceId; delete trade.recordedAt;
      if (action === 'VOID') { trade.status = 'VOID'; trade.voidReason = text(input.reason, 200) || 'founder withdrew the record'; }
      if (action === 'CLOSE') {
        if (previous.status !== 'OPEN') throw new TypeError('Trade is already closed');
        trade.status = 'CLOSED';
        trade.closedAt = time(input.closedAt, 'closedAt', nowMs);
        if (Date.parse(trade.closedAt) < Date.parse(trade.openedAt)) throw new TypeError('closedAt is before openedAt');
        trade.exitPrice = positive(input.exitPrice, 'exitPrice');
        trade.proceeds = positive(input.proceeds, 'proceeds');
        trade.otherCosts = nonNegative(input.otherCosts, 'otherCosts');
        trade.costsComplete = input.costsComplete === true;
        trade.lesson = text(input.lesson, 500);
        trade.exitSnapshotId = nearestSnapshot(db, trade.instrument, recordedAt);
      }
      if (action === 'CORRECT') {
        for (const field of ['entryPrice', 'allocated', 'exitPrice', 'proceeds']) if (input[field] !== undefined) {
          if (['exitPrice', 'proceeds'].includes(field) && trade.status !== 'CLOSED') throw new TypeError(`${field} needs a closed trade`);
          trade[field] = positive(input[field], field);
        }
        for (const field of ['plannedTarget', 'plannedStop']) if (input[field] !== undefined) trade[field] = positive(input[field], field, { optional: true });
        if (input.otherCosts !== undefined) trade.otherCosts = nonNegative(input.otherCosts, 'otherCosts');
        if (input.costsComplete !== undefined) trade.costsComplete = input.costsComplete === true;
        if (input.setup !== undefined) trade.setup = J.setups.includes(input.setup) ? input.setup : 'OTHER';
        if (input.note !== undefined) trade.note = text(input.note, 500);
        if (input.lesson !== undefined) trade.lesson = text(input.lesson, 500);
        trade.correctionReason = text(input.reason, 200) || 'founder correction';
      }
    }
    trade.revision = (previous?.revision ?? 0) + 1;
    trade.action = action;
    const at = [recordedAt, previous?.recordedAt ?? ''].sort().at(-1);
    appendEvidence(db, { kind: J.kind, source: J.source, key: [trade.tradeId, trade.revision], instrument: trade.instrument, receivedAt: at, processedAt: at,
      producerVersion: J.version, rightsProfile: 'founder-private-record/1', lineage: previous ? [previous.evidenceId] : [], body: trade });
    return scoreTrade({ ...trade, recordedAt: at });
  });
}

// Per-trade facts. Never fills a missing value.
export function scoreTrade(trade) {
  const sign = trade.side === 'SHORT' ? -1 : 1;
  const out = { ...trade };
  if (trade.status !== 'CLOSED') return { ...out, rNet: null, outcome: trade.status };
  const rNet = (trade.proceeds - trade.otherCosts - trade.allocated) / trade.allocated;
  const gross = sign * (trade.exitPrice / trade.entryPrice - 1);
  const stopBreached = finite(trade.plannedStop) ? (sign > 0 ? trade.exitPrice < trade.plannedStop : trade.exitPrice > trade.plannedStop) : null;
  const targetReached = finite(trade.plannedTarget) ? (sign > 0 ? trade.exitPrice >= trade.plannedTarget : trade.exitPrice <= trade.plannedTarget) : null;
  const outcome = !trade.costsComplete ? 'COST_INCOMPLETE' : rNet >= J.targetNet ? 'QUALIFYING' : rNet >= J.founderMinimum ? 'ABOVE_MINIMUM'
    : rNet > 0 ? 'SMALL_GAIN' : rNet === 0 ? 'FLAT' : 'LOSS';
  return { ...out, rNet: round(rNet, 6), pnl: round(trade.proceeds - trade.otherCosts - trade.allocated, 2), grossMove: round(gross, 6),
    frictionImplied: round(gross - rNet, 6), heldMs: Date.parse(trade.closedAt) - Date.parse(trade.openedAt), stopBreached, targetReached, outcome };
}

const agreement = trade => {
  const g = trade.genesisAtEntry;
  if (!g || g.status === 'NOT_CAPTURED' || g.status === 'UNAVAILABLE') return 'NOT_CAPTURED';
  if (g.stance === 'ABSTAIN') return 'GENESIS_ABSTAINED';
  if (g.stance === 'EVIDENCE_LEANS_UP') return trade.side === 'LONG' ? 'WITH_GENESIS' : 'AGAINST_GENESIS';
  if (g.stance === 'EVIDENCE_LEANS_DOWN') return trade.side === 'SHORT' ? 'WITH_GENESIS' : 'AGAINST_GENESIS';
  return 'NO_GENESIS_DIRECTION';
};

// Which state the founder's own checklist was in when the trade was opened. Judged on what was known then: a trade
// opened against a failed check that later worked is not relabelled, and one that passed and lost is not a gate error.
const gateState = trade => {
  const g = trade.gateAtEntry;
  if (!g || g.status !== 'REPORTED_BY_COCKPIT') return 'NOT_CAPTURED';
  return g.fail > 0 ? 'CHECK_FAILED' : g.unknown > 0 ? 'CHECKS_OPEN' : 'ALL_PASSED';
};

function group(scored) {
  const n = scored.length, qualifying = scored.filter(t => t.rNet >= J.targetNet).length, wins = scored.filter(t => t.rNet > 0).length;
  const ci = wilson(qualifying, n);
  return { trades: n, qualifying, qualifyingRate: n ? round(qualifying / n) : null, qualifyingCi95: ci ? ci.map(v => round(v)) : null,
    winners: wins, medianRNet: round(median(scored.map(t => t.rNet)), 6), thin: n < J.minSample };
}

export function journalSummary(trades) {
  const scored = trades.map(scoreTrade);
  const decided = scored.filter(t => t.status === 'CLOSED' && t.costsComplete).sort((a, b) => Date.parse(a.closedAt) - Date.parse(b.closedAt));
  const overall = group(decided);
  const gains = decided.filter(t => t.rNet > 0).map(t => t.rNet), losses = decided.filter(t => t.rNet < 0).map(t => -t.rNet);
  const byCurrency = {};
  for (const t of decided) {
    const c = byCurrency[t.currency] ??= { netPnl: 0, peak: 0, cumulative: 0, maxDrawdown: 0 };
    c.cumulative += t.pnl; c.netPnl += t.pnl; c.peak = Math.max(c.peak, c.cumulative); c.maxDrawdown = Math.max(c.maxDrawdown, c.peak - c.cumulative);
  }
  for (const c of Object.values(byCurrency)) { for (const k of Object.keys(c)) c[k] = round(c[k], 2); delete c.peak; delete c.cumulative; }
  let streak = 0, worstStreak = 0;
  for (const t of decided) { streak = t.rNet < 0 ? streak + 1 : 0; worstStreak = Math.max(worstStreak, streak); }
  const by = key => Object.fromEntries([...new Set(decided.map(key))].sort().map(value => [value, group(decided.filter(t => key(t) === value))]));
  const withStop = decided.filter(t => t.stopBreached !== null);
  const discipline = { withPlannedStop: withStop.length, withoutPlannedStop: decided.length - withStop.length,
    exitedBeyondPlannedStop: withStop.filter(t => t.stopBreached).length,
    reachedPlannedTarget: decided.filter(t => t.targetReached === true).length, withPlannedTarget: decided.filter(t => t.targetReached !== null).length };
  const observations = [];
  if (!decided.length) observations.push('No closed trade with complete costs yet: record trades to start measuring.');
  else {
    observations.push(`${overall.qualifying} of ${overall.trades} closed trades reached +5% net on allocated capital${overall.thin ? ' (thin sample: fewer than 20 trades)' : ''}.`);
    if (losses.length && gains.length) observations.push(`Median gain ${(median(gains) * 100).toFixed(2)}% vs median loss ${(median(losses) * 100).toFixed(2)}% of allocated capital.`);
    if (discipline.exitedBeyondPlannedStop) observations.push(`${discipline.exitedBeyondPlannedStop} of ${discipline.withPlannedStop} trades with a planned invalidation exited beyond it.`);
    if (discipline.withoutPlannedStop) observations.push(`${discipline.withoutPlannedStop} closed trade(s) had no planned invalidation recorded.`);
    const g = by(agreement);
    const k = by(gateState);
    if (k.CHECK_FAILED && (k.ALL_PASSED || k.CHECKS_OPEN)) {
      const rest = [k.ALL_PASSED, k.CHECKS_OPEN].filter(Boolean);
      const n = rest.reduce((a, x) => a + x.trades, 0), q = rest.reduce((a, x) => a + x.qualifying, 0);
      observations.push(`Opened with a failed check: ${k.CHECK_FAILED.qualifying} of ${k.CHECK_FAILED.trades} qualified; with none failed: ${q} of ${n}${k.CHECK_FAILED.thin || n < J.minSample ? ' (thin samples: not yet a difference)' : ''}.`);
    }
    if (g.WITH_GENESIS && g.AGAINST_GENESIS) observations.push(`With the Genesis evidence lean: ${g.WITH_GENESIS.qualifying} of ${g.WITH_GENESIS.trades} qualified; against it: ${g.AGAINST_GENESIS.qualifying} of ${g.AGAINST_GENESIS.trades}${g.WITH_GENESIS.thin || g.AGAINST_GENESIS.thin ? ' (thin samples: not yet a difference)' : ''}.`);
  }
  return { model: J.version, convention: 'ALL_IN_BUDGET: R_net = (E - other costs - A) / A', targetNet: J.targetNet, founderMinimum: J.founderMinimum,
    open: scored.filter(t => t.status === 'OPEN').length, closed: scored.filter(t => t.status === 'CLOSED').length,
    costIncomplete: scored.filter(t => t.outcome === 'COST_INCOMPLETE').length, void: scored.filter(t => t.status === 'VOID').length,
    overall, aboveMinimum: decided.filter(t => t.rNet >= J.founderMinimum).length, losers: losses.length,
    medianGain: round(median(gains), 6), medianLoss: round(median(losses), 6), worstLosingStreak: worstStreak, byCurrency,
    bySetup: by(t => t.setup), byInstrument: by(t => t.instrument), bySide: by(t => t.side), byGenesis: by(agreement), byGate: by(gateState), discipline, observations,
    trades: scored.sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt)),
    note: 'Your recorded trades only: descriptive history with sample sizes, not a forecast, a strategy test or advice. Costs you have not confirmed are excluded from every rate.' };
}
