// Sweep 2 order flow for Coinbase spot (the founder confirmed on 1 Dec 2026 that the Coinbase approval covers trades,
// best bid/ask and order-book data; founder-reported, not independently verified). In memory and bounded; derived from
// trades that were already validated and persisted, so nothing here is new evidence and nothing is filled in.
//
// - Tape: consecutive fills of one taker order (same taker order id, matches channel) form one print: the size an
//   aggressive order took. REST-recovered trades carry no order id and stay single fills.
// - Large prints: notional at or above the founder's own threshold, else the 99th percentile of the last 20,000 prints
//   (needs 500 prints; until then "warming up").
// - Delta: aggressive buy minus aggressive sell volume per minute; CVD is its running sum over the shown window. Volume
//   whose side is unknown is counted separately and never assigned.
// - Absorption (descriptive): the last 5 closed minutes' delta is beyond 6 times the median absolute minute delta of the
//   prior hour while price did not move with it.
// - Side check: Coinbase's `side` is the maker side, so the aggressor is the opposite. This is checked against the tick rule
//   (a trade above the previous price is usually buyer-initiated); if the two mostly disagree, delta is withheld.
// - Spread: best bid/ask from the ticker channel (live, not stored); widening when 3x the 5-minute median.
// - Depth (optional): level-2 book kept from snapshot plus updates; levels within 1% of mid; walls at 4x the median level.
export const ORDER_FLOW = Object.freeze({
  version: 'genesis-order-flow/1',
  maxPrints: 400, maxNotionals: 20_000, minThresholdSamples: 500, quantile: 0.99, thresholdCacheMs: 30_000,
  minuteHistory: 240, maxSeenIds: 20_000, tapeSize: 40,
  absorption: Object.freeze({ recentMinutes: 5, scaleMinutes: 60, minScaleMinutes: 30, factor: 6 }),
  sideCheck: Object.freeze({ minCompared: 200, consistent: 0.6, inverted: 0.4 }),
  spread: Object.freeze({ windowMs: 5 * 60_000, minSamples: 30, wideningFactor: 3, staleMs: 30_000, maxSamples: 3000 }),
  book: Object.freeze({ levels: 50, bandPct: 1, wallFactor: 4, staleMs: 10_000 }),
});
const F = ORDER_FLOW;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 8) => (finite(value) ? Number(value.toFixed(digits)) : null);
const median = values => { if (!values.length) return null; const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quantile = (values, q) => { const s = [...values].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]; };

function newState() {
  return { seen: new Set(), seenOrder: [], open: null, prints: [], notionals: [], threshold: null, minutes: new Map(), lastPrice: null,
    sideCheck: { compared: 0, agree: 0 }, quote: null, spreads: [], book: null, since: null, seeded: false };
}

// Stocks (IEX via Alpaca): trades carry no aggressor, so the side comes from the quote prevailing at the trade: at or
// above the ask a buy, at or below the bid a sell, otherwise the side of the midpoint; exactly at the midpoint, or with
// no fresh quote, the side stays unknown. An approximation on one venue's quotes, labelled as such.
export const QUOTE_RULE = Object.freeze({ maxQuoteAgeMs: 1000, maxQuoteLeadMs: 50 });
export function quoteRule(price, quote, tradeMs = null) {
  const p = Number(price), bid = Number(quote?.bid), ask = Number(quote?.ask);
  if (!(p > 0) || !(bid > 0) || !(ask > 0) || ask <= bid) return null;
  if (tradeMs !== null && Number.isFinite(quote.eventMs)) {
    const age = tradeMs - quote.eventMs;
    if (age > QUOTE_RULE.maxQuoteAgeMs || age < -QUOTE_RULE.maxQuoteLeadMs) return null; // no prevailing quote
  }
  if (p >= ask) return 'BUY';
  if (p <= bid) return 'SELL';
  const mid = (bid + ask) / 2;
  return p > mid ? 'BUY' : p < mid ? 'SELL' : null;
}

export function createOrderFlow({ clock = Date.now } = {}) {
  const products = new Map();
  const state = product => { if (!products.has(product)) products.set(product, newState()); return products.get(product); };
  const pushPrint = (s, print) => {
    s.prints.push(print); if (s.prints.length > F.maxPrints) s.prints.shift();
    s.notionals.push(print.notional); if (s.notionals.length > F.maxNotionals) s.notionals.shift();
    s.threshold = null;
  };
  const closeOpen = s => { if (s.open) { pushPrint(s, s.open); s.open = null; } };

  function ingestTrade(product, trade) {
    const s = state(product);
    const price = Number(trade?.price), size = Number(trade?.size);
    if (!Number.isSafeInteger(trade?.id) || !(price > 0) || !(size > 0) || !Number.isSafeInteger(trade.eventMs) || s.seen.has(trade.id)) return false;
    s.seen.add(trade.id); s.seenOrder.push(trade.id);
    if (s.seenOrder.length > F.maxSeenIds) s.seen.delete(s.seenOrder.shift());
    s.since ??= trade.eventMs;
    const aggressor = trade.aggressor === 'BUY' || trade.aggressor === 'SELL' ? trade.aggressor : null;
    // Tick-rule check of the side convention (zero ticks say nothing).
    if (aggressor && s.lastPrice !== null && price !== s.lastPrice) {
      s.sideCheck.compared += 1;
      if ((price > s.lastPrice) === (aggressor === 'BUY')) s.sideCheck.agree += 1;
    }
    s.lastPrice = price;
    const t = Math.floor(trade.eventMs / 60_000) * 60;
    let bucket = s.minutes.get(t);
    if (!bucket) {
      bucket = { t, buy: 0, sell: 0, unknown: 0, trades: 0, close: price, closeId: trade.id };
      s.minutes.set(t, bucket);
      for (const key of s.minutes.keys()) { if (s.minutes.size <= F.minuteHistory) break; s.minutes.delete(key); }
    }
    bucket[aggressor === 'BUY' ? 'buy' : aggressor === 'SELL' ? 'sell' : 'unknown'] += size;
    bucket.trades += 1;
    if (trade.id >= bucket.closeId) { bucket.close = price; bucket.closeId = trade.id; }
    const taker = typeof trade.takerOrderId === 'string' ? trade.takerOrderId : null;
    if (taker && s.open?.takerOrderId === taker && s.open.aggressor === aggressor) {
      const o = s.open;
      o.size += size; o.notional += price * size; o.last = price; o.fills += 1; o.lastEventMs = trade.eventMs;
      o.levels.add(price);
    } else {
      closeOpen(s);
      s.open = { takerOrderId: taker, aggressor, size, notional: price * size, first: price, last: price, fills: 1, eventMs: trade.eventMs,
        lastEventMs: trade.eventMs, firstId: trade.id, levels: new Set([price]), aggregated: Boolean(taker) };
      if (!taker) closeOpen(s);
    }
    return true;
  }

  function ingestQuote(product, quote) {
    const bid = Number(quote?.bid), ask = Number(quote?.ask);
    if (!(bid > 0) || !(ask > 0) || ask < bid || !Number.isSafeInteger(quote.receivedMs)) return false;
    const s = state(product);
    s.quote = { bid, ask, bidSize: Number(quote.bidSize) || null, askSize: Number(quote.askSize) || null, sourceTime: quote.sourceTime ?? null, receivedMs: quote.receivedMs,
      basis: typeof quote.basis === 'string' ? quote.basis : 'BEST_BID_ASK_LIVE_NOT_STORED' };
    s.spreads.push({ t: quote.receivedMs, bps: (ask - bid) / ((ask + bid) / 2) * 1e4 });
    while (s.spreads.length > F.spread.maxSamples || (s.spreads.length && s.spreads[0].t < quote.receivedMs - F.spread.windowMs)) s.spreads.shift();
    return true;
  }

  // Level 2: a snapshot replaces the book; updates set a price level's size (0 removes it).
  function bookSnapshot(product, { bids, asks, receivedMs }) {
    const toMap = rows => new Map((rows ?? []).map(([p, q]) => [Number(p), Number(q)]).filter(([p, q]) => p > 0 && q > 0));
    state(product).book = { bids: toMap(bids), asks: toMap(asks), updatedMs: receivedMs, snapshotMs: receivedMs };
  }
  function bookUpdate(product, { changes, receivedMs }) {
    const book = state(product).book;
    if (!book) return false;
    for (const [side, p, q] of changes ?? []) {
      const map = side === 'buy' ? book.bids : side === 'sell' ? book.asks : null;
      const price = Number(p), size = Number(q);
      if (!map || !(price > 0) || !(size >= 0)) continue;
      if (size === 0) map.delete(price); else map.set(price, size);
    }
    book.updatedMs = receivedMs;
    return true;
  }
  function dropBook(product) { if (products.has(product)) products.get(product).book = null; }

  function view(product, { minutes = 60, minNotional = null, nowMs = clock() } = {}) {
    const s = products.get(product);
    if (!s || s.since === null) return { model: F.version, instrument: product, status: 'NO_TRADES_YET', note: 'No trades received since this runtime started.' };
    const prints = [...s.prints, ...(s.open ? [s.open] : [])];
    // Threshold: the founder's own notional, else the cached 99th percentile of recent prints.
    let threshold;
    if (finite(minNotional) && minNotional > 0) threshold = { basis: 'FOUNDER_NOTIONAL', value: minNotional };
    else if (s.notionals.length < F.minThresholdSamples) threshold = { basis: 'WARMING_UP', value: null, samples: s.notionals.length, needed: F.minThresholdSamples };
    else {
      if (!s.threshold || nowMs - s.threshold.at > F.thresholdCacheMs) s.threshold = { at: nowMs, value: quantile(s.notionals, F.quantile), samples: s.notionals.length };
      threshold = { basis: 'P99_RECENT_PRINTS', value: round(s.threshold.value, 2), samples: s.threshold.samples };
    }
    const tape = prints.slice(-F.tapeSize).reverse().map(p => ({ aggressor: p.aggressor, size: round(p.size), notional: round(p.notional, 2),
      vwap: round(p.notional / p.size, 8), first: p.first, last: p.last, fills: p.fills, levels: p.levels.size, aggregated: p.aggregated,
      at: new Date(p.eventMs).toISOString(), large: threshold.value !== null && p.notional >= threshold.value, inProgress: p === s.open }));
    // Side convention check.
    const check = s.sideCheck, agreement = check.compared ? check.agree / check.compared : null;
    const sideState = check.compared < F.sideCheck.minCompared ? 'WARMING_UP' : agreement >= F.sideCheck.consistent ? 'CONSISTENT'
      : agreement <= F.sideCheck.inverted ? 'CONTRADICTED' : 'INCONCLUSIVE';
    const withhold = sideState === 'CONTRADICTED';
    // Delta and CVD over the shown minutes (the current minute is marked open).
    const nowMinute = Math.floor(nowMs / 60_000) * 60;
    const shown = [...s.minutes.values()].filter(b => b.t > nowMinute - minutes * 60).sort((a, b) => a.t - b.t);
    let cvd = 0;
    const deltaBars = shown.map(b => { const delta = b.buy - b.sell; cvd += delta; return { t: b.t, buy: round(b.buy), sell: round(b.sell), unknown: round(b.unknown),
      delta: round(delta), cvd: round(cvd), close: b.close, open: b.t === nowMinute }; });
    const unknown = shown.reduce((n, b) => n + b.unknown, 0), total = shown.reduce((n, b) => n + b.buy + b.sell + b.unknown, 0);
    // Absorption on closed minutes only.
    const closed = [...s.minutes.values()].filter(b => b.t < nowMinute).sort((a, b) => a.t - b.t);
    const A = F.absorption;
    let absorption = { state: 'WARMING_UP', rule: `last ${A.recentMinutes} closed minutes' delta beyond ${A.factor}x the median absolute minute delta of the prior hour, price not following` };
    if (!withhold && closed.length >= A.recentMinutes + A.minScaleMinutes) {
      const recent = closed.slice(-A.recentMinutes), prior = closed.slice(-(A.recentMinutes + A.scaleMinutes), -A.recentMinutes);
      const scale = median(prior.map(b => Math.abs(b.buy - b.sell)));
      const sum = recent.reduce((n, b) => n + b.buy - b.sell, 0);
      const before = prior.at(-1).close, after = recent.at(-1).close;
      const state = !(scale > 0) ? 'NO_SCALE' : sum <= -A.factor * scale && after >= before ? 'SELLING_ABSORBED'
        : sum >= A.factor * scale && after <= before ? 'BUYING_ABSORBED' : 'NONE';
      absorption = { ...absorption, state, delta: round(sum), scale: round(scale), priceChange: round(after - before), from: new Date(recent[0].t * 1000).toISOString() };
    }
    // Spread from the ticker channel.
    let spread = { state: 'NO_QUOTES', note: 'Best bid/ask arrive with the ticker channel.' };
    if (s.quote) {
      const age = nowMs - s.quote.receivedMs;
      const recentSpreads = s.spreads.filter(x => x.t >= nowMs - F.spread.windowMs).map(x => x.bps);
      const typical = recentSpreads.length >= F.spread.minSamples ? median(recentSpreads) : null;
      const bps = (s.quote.ask - s.quote.bid) / ((s.quote.ask + s.quote.bid) / 2) * 1e4;
      spread = { state: age > F.spread.staleMs ? 'STALE' : typical === null ? 'WARMING_UP' : bps > F.spread.wideningFactor * Math.max(typical, 1e-9) ? 'WIDENING' : 'NORMAL',
        bid: s.quote.bid, ask: s.quote.ask, bidSize: s.quote.bidSize, askSize: s.quote.askSize, bps: round(bps, 3), medianBps5m: round(typical, 3), ageMs: age,
        samples: recentSpreads.length, basis: s.quote.basis };
    }
    return { model: F.version, instrument: product, status: 'OK', since: new Date(s.since).toISOString(), mode: 'LIVE',
      side: { state: sideState, compared: check.compared, agreement: round(agreement, 3), convention: 'aggressor = opposite of Coinbase maker side' },
      tape: withhold ? tape.map(p => ({ ...p, aggressor: null })) : tape, threshold,
      delta: withhold ? { state: 'WITHHELD_SIDE_CONTRADICTED', bars: [] } : { state: 'OK', bars: deltaBars, cvd: round(cvd), unknownShare: total ? round(unknown / total, 4) : null,
        window: deltaBars.length ? { from: new Date(deltaBars[0].t * 1000).toISOString(), minutes } : null },
      absorption, spread, depth: depthView(s.book, s.quote, nowMs) };
  }

  function depthView(book, quote, nowMs) {
    if (!book) return { state: 'OFF', note: 'Order-book depth is off (genesis.sh depth on) or not received.' };
    const bestBid = Math.max(...book.bids.keys()), bestAsk = Math.min(...book.asks.keys());
    if (!finite(bestBid) || !finite(bestAsk)) return { state: 'EMPTY' };
    const mid = (bestBid + bestAsk) / 2, band = mid * F.book.bandPct / 100;
    const side = (map, desc) => [...map].filter(([p]) => Math.abs(p - mid) <= band).sort((a, b) => (desc ? b[0] - a[0] : a[0] - b[0])).slice(0, F.book.levels);
    const bids = side(book.bids, true), asks = side(book.asks, false);
    const walls = (levels, kind) => {
      const typical = median(levels.map(([, q]) => q));
      return typical ? levels.filter(([, q]) => q >= F.book.wallFactor * typical).map(([p, q]) => ({ side: kind, price: p, size: round(q), multiple: round(q / typical, 2) })) : [];
    };
    return { state: nowMs - book.updatedMs > F.book.staleMs ? 'STALE' : 'LIVE', bestBid, bestAsk, mid: round(mid, 8), bandPct: F.book.bandPct,
      bids: bids.map(([p, q]) => [p, round(q)]), asks: asks.map(([p, q]) => [p, round(q)]),
      bidDepth: round(bids.reduce((n, [, q]) => n + q, 0)), askDepth: round(asks.reduce((n, [, q]) => n + q, 0)),
      walls: [...walls(bids, 'BID'), ...walls(asks, 'ASK')], updatedAt: new Date(book.updatedMs).toISOString(), basis: 'COINBASE_LEVEL2_LIVE_NOT_STORED',
      quoteAgrees: quote ? Math.abs(quote.bid - bestBid) / mid < 0.001 : null };
  }

  return { ingestTrade, ingestTrades: (product, trades) => trades.reduce((n, t) => n + (ingestTrade(product, t) ? 1 : 0), 0), ingestQuote,
    bookSnapshot, bookUpdate, dropBook, view, seeded: product => Boolean(products.get(product)?.seeded),
    markSeeded: product => { state(product).seeded = true; }, reset: () => products.clear() };
}

// One engine per process, shared by intake (writer) and the API (reader), like the market-events bus.
export const orderFlow = createOrderFlow();

// DEVELOPMENT mode: deterministic synthetic prints from the synthetic 1-minute bars, so the cockpit tape can be built and
// tested without a market. Labelled synthetic everywhere; never mixed with the live engine.
export function syntheticOrderFlow(instrument, bars, nowMs, { minNotional = null } = {}) {
  const engine = createOrderFlow({ clock: () => nowMs });
  let id = 1;
  for (const bar of (bars ?? []).slice(-90)) {
    const up = bar.close >= bar.open, volume = Math.max(Number(bar.volume) || 1, 1e-6);
    for (let k = 0; k < 4; k += 1) {
      const buy = (k + (up ? 0 : 1)) % 4 !== 3;
      const large = (bar.start_ts / 60) % 15 === 0 && k === 0;
      const size = volume * (large ? 0.9 : 0.025) * (1 + k / 10);
      const price = bar.open + (bar.close - bar.open) * (k / 3);
      const taker = `0000dev${String(id).padStart(8, '0')}`;
      for (let fill = 0; fill < (large ? 3 : 1); fill += 1) {
        engine.ingestTrade(instrument, { id: id++, price, size: size / (large ? 3 : 1), eventMs: (bar.start_ts + 10 + k * 12) * 1000 + fill, aggressor: buy ? 'BUY' : 'SELL', takerOrderId: taker });
      }
    }
  }
  const last = bars?.at(-1);
  if (last) engine.ingestQuote(instrument, { bid: last.close * (1 - 0.00005), ask: last.close * (1 + 0.00005), receivedMs: nowMs - 500 });
  const view = engine.view(instrument, { nowMs, minNotional });
  return { ...view, mode: 'DEVELOPMENT_SYNTHETIC', note: 'DEVELOPMENT: synthetic prints derived from synthetic bars; not market data.' };
}
