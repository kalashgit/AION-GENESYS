/**
 * ORACLE LATTICE / 1 — offline, synthetic-friendly, deterministic depth-field research.
 * NOT Sentinel, a live adapter, a prediction, an execution quote, or trading advice.
 *
 * Input contract: two or more independent, correctly reconstructed spot L2 books.
 * All rights/integrity declarations are trusted-adapter assertions in this prototype;
 * untrusted clients must never be able to set those flags in production.
 */
const ONE = 100000000n;
const BASIS = 10000n;

function decimal(x, tag) {
  if (typeof x !== 'string' || !/^\d{1,12}(?:\.\d{1,8})?$/.test(x)) throw Error('INVALID_' + tag);
  const [whole, fraction = ''] = x.split('.');
  return BigInt(whole) * ONE + BigInt(fraction.padEnd(8, '0'));
}
function round2(n) { return Math.round(n * 100) / 100; }
function abs(n) { return n < 0n ? -n : n; }
function asSafeNumber(n) {
  if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('NOTIONAL_TOO_LARGE');
  return Number(n);
}
function assertTime(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw Error('INVALID_TIME');
}
function decodeBook(book, name) {
  if (!book || !Array.isArray(book.bids) || !Array.isArray(book.asks)) throw Error('MISSING_BOOK');
  if (book.integrity !== 'RECONCILED_BY_ADAPTER') throw Error('UNVERIFIED_BOOK_INTEGRITY');
  if (book.bids.length < 1 || book.asks.length < 1 ||
      book.bids.length > 200 || book.asks.length > 200) throw Error('BAD_BOOK_DEPTH');
  assertTime(book.eventAtMs); assertTime(book.receivedAtMs);
  if (book.eventAtMs > book.receivedAtMs) throw Error('FUTURE_EVENT_TIME');
  const parse = (levels, descending) => levels.map((level, i) => {
    if (!Array.isArray(level) || level.length !== 2) throw Error('BAD_LEVEL_' + name);
    const price = decimal(level[0], 'PRICE');
    const size = decimal(level[1], 'SIZE');
    if (price <= 0n || size <= 0n) throw Error('NONPOSITIVE_LEVEL');
    if (i) {
      const previous = decimal(levels[i - 1][0], 'PRICE');
      if ((descending && previous <= price) || (!descending && previous >= price)) throw Error('UNSORTED_BOOK');
    }
    return { price, size };
  });
  const bids = parse(book.bids, true), asks = parse(book.asks, false);
  if (bids[0].price >= asks[0].price) throw Error('CROSSED_OR_LOCKED_BOOK');
  return { eventAtMs: book.eventAtMs, receivedAtMs: book.receivedAtMs,
    bids, asks, mid: (bids[0].price + asks[0].price) / 2n };
}
function depthCents(book, side, radiusBps) {
  const levels = side === 'BID' ? book.bids : book.asks;
  let total = 0n;
  for (const level of levels) {
    const within = side === 'BID'
      ? level.price * BASIS >= book.mid * (BASIS - BigInt(radiusBps))
      : level.price * BASIS <= book.mid * (BASIS + BigInt(radiusBps));
    if (within) total += (level.price * level.size) / 100000000000000n;
  }
  return asSafeNumber(total);
}
function pctChange(prior, current) {
  if (prior <= 0) throw Error('EMPTY_REFERENCE_DEPTH');
  return (current - prior) / prior;
}
function bpMove(a, b) {
  return Number(abs(a - b) * BASIS / a);
}
function choose(venues, side) {
  const key = side === 'BID' ? 'bid' : 'ask';
  const prev = venues.reduce((sum, v) => sum + v[key].priorCents, 0);
  const now = venues.reduce((sum, v) => sum + v[key].currentCents, 0);
  const delta = pctChange(prev, now);
  const withdrawals = venues.filter(v => v[key].delta <= -0.35);
  const growth = venues.filter(v => v[key].delta >= 0.35);
  let state = 'NO_VERIFIED_SHIFT';
  if (withdrawals.length >= 2 && delta <= -0.35)
    state = 'SYNCHRONIZED_WITHDRAWAL';
  else if (withdrawals.length >= 1 && growth.length >= 1 && Math.abs(delta) <= 0.2)
    state = 'OFFSETTING_CROSS_VENUE_CHANGE';
  return { side, state, totalDepthBeforeUsd: round2(prev / 100),
    totalDepthNowUsd: round2(now / 100), changePct: round2(delta * 100),
    withdrawingVenues: withdrawals.map(v => v.venue), gainingVenues: growth.map(v => v.venue) };
}
export function analyzeLiquidityField({ asOfMs, instrument, venues, radiusBps = 20 } = {}) {
  const fail = reason => ({
    schema: 'OracleLattice/1', status: 'ABSTAIN', reason,
    classification: null, projections: null, tradingIntent: 'NONE',
    genesisEligible: false, realMarketEvidence: false
  });
  try {
    assertTime(asOfMs);
    if (!/^(BTC|ETH|SOL)-USD$/.test(instrument || '')) throw Error('UNSUPPORTED_INSTRUMENT');
    if (!Number.isInteger(radiusBps) || radiusBps < 5 || radiusBps > 100) throw Error('INVALID_RADIUS');
    if (!Array.isArray(venues) || venues.length < 2 || venues.length > 5) throw Error('NEED_INDEPENDENT_VENUES');
    if (new Set(venues.map(v => v.venue)).size !== venues.length) throw Error('DUPLICATE_VENUE');
    const rows = [], clockCurrent = [], clockPrior = [], midCurrent = [], midPrior = [];
    for (const v of venues) {
      if (!v || typeof v.venue !== 'string' || !v.venue.trim() || v.instrument !== instrument ||
          v.quoteCurrency !== 'USD' || v.marketType !== 'SPOT_L2') throw Error('MIXED_MARKET_BASIS');
      if (v.observationRights !== 'ALLOW_VERIFIED' || v.retentionRights !== 'ALLOW_VERIFIED')
        throw Error('RIGHTS_NOT_VERIFIED');
      const a = decodeBook(v.prior, 'PRIOR'), b = decodeBook(v.current, 'CURRENT');
      if (a.eventAtMs >= b.eventAtMs || b.eventAtMs - a.eventAtMs < 10000 ||
          b.eventAtMs - a.eventAtMs > 120000) throw Error('BAD_COMPARISON_WINDOW');
      if (b.receivedAtMs > asOfMs || a.receivedAtMs > asOfMs) throw Error('LOOKAHEAD_RECEIPT');
      if (asOfMs - b.receivedAtMs > 2000 || b.receivedAtMs - b.eventAtMs > 2000)
        throw Error('STALE_OR_DELAYED_BOOK');
      if (bpMove(a.mid, b.mid) > 10) throw Error('PRICE_CHANGE_CONFOUNDS_DEPTH');
      clockCurrent.push(b.eventAtMs); clockPrior.push(a.eventAtMs);
      midCurrent.push(b.mid); midPrior.push(a.mid);
      const bid = { priorCents: depthCents(a, 'BID', radiusBps),
        currentCents: depthCents(b, 'BID', radiusBps) };
      const ask = { priorCents: depthCents(a, 'ASK', radiusBps),
        currentCents: depthCents(b, 'ASK', radiusBps) };
      bid.delta = pctChange(bid.priorCents, bid.currentCents);
      ask.delta = pctChange(ask.priorCents, ask.currentCents);
      rows.push({ venue: v.venue, bid, ask, currentEventAtMs: b.eventAtMs,
        currentReceivedAtMs: b.receivedAtMs });
    }
    if (Math.max(...clockCurrent) - Math.min(...clockCurrent) > 1000 ||
        Math.max(...clockPrior) - Math.min(...clockPrior) > 1000)
      throw Error('CROSS_VENUE_CLOCK_SKEW');
    if (midCurrent.some(mid => bpMove(midCurrent[0], mid) > 30) ||
        midPrior.some(mid => bpMove(midPrior[0], mid) > 30))
      throw Error('CROSS_VENUE_PRICE_BASIS_MISMATCH');
    const sides = [choose(rows, 'BID'), choose(rows, 'ASK')];
    const selected = sides.filter(s => s.state !== 'NO_VERIFIED_SHIFT')
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
    return {
      schema: 'OracleLattice/1', status: 'OBSERVATION_ONLY',
      instrument, radiusBps, asOfMs, classification: selected[0]?.state ?? 'NO_VERIFIED_SHIFT',
      primarySide: selected[0]?.side ?? null,
      findings: sides, venues: rows.map(v => ({
        venue: v.venue, bidDepthBeforeUsd: round2(v.bid.priorCents / 100),
        bidDepthNowUsd: round2(v.bid.currentCents / 100),
        askDepthBeforeUsd: round2(v.ask.priorCents / 100),
        askDepthNowUsd: round2(v.ask.currentCents / 100),
        observedAtMs: v.currentEventAtMs
      })),
      caveat: 'Visible displayed depth can be canceled and is not executable liquidity. L2 alone cannot determine cancellation intent or causality.',
      projections: null, tradingIntent: 'NONE', genesisEligible: false,
      realMarketEvidence: false
    };
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'UNKNOWN_ERROR');
  }
}
