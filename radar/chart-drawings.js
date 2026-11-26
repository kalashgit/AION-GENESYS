// Founder chart drawings (support/resistance levels and Fibonacci retracements), stored as
// append-only private preferences in the canonical evidence store. Never market evidence.
import { appendEvidence } from './evidence.js';
import { nowISO, transaction } from './store.js';
import { MAX_DRAWINGS, validDrawing } from '../terminal/chart-geometry.js';

const source = 'founder-local-terminal';
const kind = 'CHART_DRAWINGS';
const instrumentPattern = /^(?:[A-Z0-9]{1,12}(?:[-.][A-Z0-9]{1,8}){0,2}|ETORO-\d{1,9})$/;
// Each basis keeps its own drawings: an IEX level is never shown on a synthetic or Coinbase chart.
const bases = new Set(['COINBASE_TRADE_LAST', 'ETORO_BID', 'SYNTHETIC', 'ALPACA_IEX_TRADE_LAST', 'DEVELOPMENT_SYNTHETIC']);

function key(input) {
  const instrument = typeof input?.instrument === 'string' ? input.instrument.trim().toUpperCase() : '';
  const basis = typeof input?.basis === 'string' ? input.basis : '';
  if (!instrumentPattern.test(instrument) || !bases.has(basis)) throw new TypeError('Unknown chart instrument or basis');
  return { instrument, basis, slot: `${instrument}|${basis}` };
}

export function chartDrawings(db, input, cutoff = nowISO()) {
  const { instrument, basis, slot } = key(input);
  const row = db.prepare(`SELECT id,body FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(kind, source, slot, cutoff);
  const body = row ? JSON.parse(row.body) : null;
  return { instrument, basis, revision: body?.revision ?? 0, drawings: body?.drawings ?? [], evidenceId: row?.id ?? null };
}

export function setChartDrawings(db, input, recordedAt = nowISO()) {
  const { instrument, basis, slot } = key(input);
  if (!Array.isArray(input.drawings) || input.drawings.length > MAX_DRAWINGS || !input.drawings.every(validDrawing)) {
    throw new TypeError('Invalid chart drawings');
  }
  const drawings = input.drawings.map(item => item.type === 'LEVEL' ? { type: 'LEVEL', price: item.price }
    : item.type === 'TREND' ? { type: 'TREND', t1: item.t1, p1: item.p1, t2: item.t2, p2: item.p2 } : { type: 'FIB', from: item.from, to: item.to });
  return transaction(db, () => {
    const previous = db.prepare(`SELECT id,body,first_known_at FROM evidence WHERE kind=? AND source_id=? AND instrument=?
      ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(kind, source, slot);
    const current = previous ? JSON.parse(previous.body) : null;
    if (current && JSON.stringify(current.drawings) === JSON.stringify(drawings)) return chartDrawings(db, input, recordedAt);
    const at = [recordedAt, previous?.first_known_at ?? ''].sort().at(-1);
    const revision = (current?.revision ?? 0) + 1;
    appendEvidence(db, { kind, source, key: [slot, revision], instrument: slot, receivedAt: at, processedAt: at,
      producerVersion: 'GenesisChartDrawings/1', rightsProfile: 'founder-private-preference/1',
      lineage: previous ? [previous.id] : [], body: { instrument, basis, revision, drawings } });
    return chartDrawings(db, input, at);
  });
}
