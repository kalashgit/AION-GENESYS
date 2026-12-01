// Sweep 4 (ready for the read-only eToro keys): eToro's own bid/ask next to the underlying market, and the open positions
// eToro reports next to the founder's journal. Nothing here is fetched; it reads what the runtime already holds, and every
// comparison states its basis. Different clocks are never compared: when the two prices are more than maxGapMs apart the
// premium is not computed. An eToro price is a broker quote, never an exchange trade.
export const BROKER_COMPARE = Object.freeze({ version: 'genesis-broker-compare/1', maxGapMs: 60_000, wideningFactor: 3, minSamples: 8, maxSamples: 40 });
const B = BROKER_COMPARE;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 2) => (finite(value) ? Number(value.toFixed(digits)) : null);
const median = values => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// broker: { state, bid, ask, sourceAt, canOpen? } from the pressure board; venue: { price, at, basis } (mid of best bid/ask
// when the venue gives one, else its last trade). samples: recent eToro spreads in bps from this screen (oldest first).
export function compareQuote({ broker, venue = null, samples = [], nowMs = Date.now() }) {
  if (!broker || !['QUOTED', 'STALE_QUOTE'].includes(broker.state)) {
    return { state: broker?.state ?? 'NO_BROKER', note: broker?.state === 'ETORO_CREDENTIAL_PENDING' ? 'eToro read-only keys not added yet (genesis.sh etoro-key).'
      : broker?.state === 'NO_QUOTE' ? 'eToro has no quote for this market.' : 'No eToro quote in this mode.' };
  }
  const bid = Number(broker.bid), ask = Number(broker.ask);
  if (!(bid > 0) || !(ask > 0) || ask < bid) return { state: 'INVALID_QUOTE' };
  const mid = (bid + ask) / 2, spreadBps = (ask - bid) / mid * 1e4;
  const brokerAt = Date.parse(broker.sourceAt);
  const out = { state: broker.state === 'STALE_QUOTE' ? 'STALE' : 'LIVE', bid, ask, mid: round(mid, 6), spreadBps: round(spreadBps),
    ageMs: finite(brokerAt) ? nowMs - brokerAt : null, canOpen: broker.canOpen ?? null, basis: 'ETORO_BROKER_BID_ASK' };
  const history = samples.filter(finite).slice(-B.maxSamples);
  out.typicalSpreadBps = history.length >= B.minSamples ? round(median(history)) : null;
  out.widening = out.typicalSpreadBps !== null && spreadBps > B.wideningFactor * Math.max(out.typicalSpreadBps, 1e-9);
  if (venue && venue.price > 0) {
    const venueAt = Date.parse(venue.at);
    const gap = finite(brokerAt) && finite(venueAt) ? Math.abs(brokerAt - venueAt) : null;
    if (gap !== null && gap <= B.maxGapMs) Object.assign(out, { premiumBps: round((mid - venue.price) / venue.price * 1e4), venueBasis: venue.basis, timeGapMs: gap });
    else Object.assign(out, { premiumBps: null, venueBasis: venue.basis, timeGapMs: gap, premiumNote: gap === null ? 'times unknown: not compared' : `prices ${Math.round(gap / 1000)} s apart: not compared` });
  }
  return out;
}

const base = symbol => String(symbol ?? '').toUpperCase().replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '');
// Open positions on eToro against OPEN journal trades, by symbol and side (several positions of one symbol count once).
export function reconcileOpen(journalTrades, positions) {
  if (!Array.isArray(positions)) return { state: 'NO_BROKER_POSITIONS', missingInJournal: [], notOnBroker: [] };
  const sideOf = s => (s === 'LONG' || s === 'BUY' ? 'LONG' : s === 'SHORT' || s === 'SELL' ? 'SHORT' : null);
  const broker = new Map();
  for (const p of positions) {
    const key = `${base(p.symbol ?? p.instrumentId)}|${sideOf(p.side)}`;
    const entry = broker.get(key) ?? { symbol: base(p.symbol ?? p.instrumentId), side: sideOf(p.side), positions: 0, units: 0 };
    entry.positions += 1; entry.units += finite(p.units) ? p.units : 0;
    broker.set(key, entry);
  }
  const open = (journalTrades ?? []).filter(t => t.status === 'OPEN');
  const journal = new Set(open.map(t => `${base(t.instrument)}|${t.side}`));
  return { state: 'OK',
    missingInJournal: [...broker.values()].filter(b => !journal.has(`${b.symbol}|${b.side}`)),
    notOnBroker: open.filter(t => !broker.has(`${base(t.instrument)}|${t.side}`)).map(t => ({ tradeId: t.tradeId, symbol: base(t.instrument), side: t.side })) };
}
