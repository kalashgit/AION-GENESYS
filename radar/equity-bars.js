// Provider-neutral causal equity bar engine (issue #105, S03/S04). Trades, corrections and cancels from one venue
// (Alpaca IEX first) become 15-second buckets; 1m/5m/15m/1h are composed from 15s children and the ET trading day
// from 1h children, so every frame is recomputed only for the affected bounded state. Bars close at end + grace and
// change afterwards only through explicit revisions (late trade, correction, cancel, recorded coverage gap).
// Empty intervals are never invented; a bucket with no price-eligible print has no OHLC. Memory is bounded by a
// rolling window; nothing here talks to the network or the store.
import { conditionFlags, CONDITION_POLICY } from './equity-conditions.js';
import { easternParts, easternToUtc, sessionAt } from './equity-session.js';
import { HOST_CLOCK_TOLERANCE_MS } from './clock-tolerance.js';

export const EQUITY_BARS = Object.freeze({
  version: 'genesis-equity-bars/1', baseFrame: 15, chain: [[60, 15], [300, 60], [900, 300], [3600, 900]], dayFrame: 86_400,
  frames: [15, 60, 300, 900, 3600, 86_400], graceMs: 2000, windowMs: 2 * 3_600_000, futureToleranceMs: HOST_CLOCK_TOLERANCE_MS, maxLateMs: 10 * 60_000,
});
const E = EQUITY_BARS;
const TIME = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/;
const SAFE_EXCHANGE = /^[A-Z0-9]{1,2}$/;

export function parseTime(text) {
  const match = typeof text === 'string' ? TIME.exec(text) : null;
  if (!match) return null;
  const seconds = Date.parse(`${match[1]}Z`);
  if (!Number.isSafeInteger(seconds) || new Date(seconds).toISOString().slice(0, 19) !== match[1]) return null;
  const ns = BigInt(seconds) * 1_000_000n + BigInt((match[2] ?? '').padEnd(9, '0'));
  return { ns, ms: Number(ns / 1_000_000n) };
}

const compareTrades = (a, b) => (a.ns < b.ns ? -1 : a.ns > b.ns ? 1 : a.id - b.id);
const validPrice = p => typeof p === 'number' && Number.isFinite(p) && p > 0 && p < 1e7;
const validSize = s => typeof s === 'number' && Number.isFinite(s) && s > 0 && s < 1e10;
const validConds = c => c === undefined || (Array.isArray(c) && c.length <= 10 && c.every(x => typeof x === 'string' && x.length <= 2));

export function createEquityBarEngine({ symbols, venue = 'IEX', feed = 'iex', session = sessionAt, windowMs = E.windowMs, graceMs = E.graceMs } = {}) {
  const allowedSymbols = new Set(symbols);
  const derivedCache = new Map(); // `${symbol}|${frame}|${startMs}` -> aggregate; invalidated only along a touched path
  const openBars = new Set(); // bar keys not yet closed
  const instrumentOf = symbol => `${symbol}.${venue}`;
  const trades = new Map(); // key -> trade
  const buckets = new Map(); // `${symbol}|${startMs}` (15s) -> { symbol, startMs, keys:Set }
  const bars = new Map(); // `${instrument}|${frame}|${startMs}` -> { revision, closed, body, digest }
  const pending = new Map(); // original key -> correction/cancel waiting for its trade
  const gaps = []; // [fromMs, toMs]
  const emitted = [];
  const dirtyDays = new Map(); // `${symbol}|${dayStartMs}` -> latest touch awaiting the day-bar refresh
  const latest = new Map(); // symbol -> newest ACTIVE trade, or null when a correction/cancel may have removed it
  const stats = { accepted: 0, duplicates: 0, conflicts: 0, quarantined: {}, corrections: 0, cancels: 0, unresolved: 0, rejected: {}, outOfWindow: 0 };
  // Messages for buckets older than the in-memory window can no longer be applied exactly (their sibling trades are
  // gone); they are counted, never used to recompute a partial bar. Restart sets the floor to the replay start.
  let floorMs = -Infinity;
  const count = (bucket, code) => { bucket[code] = (bucket[code] ?? 0) + 1; };

  const tradingDate = ms => easternParts(ms)?.date ?? new Date(ms).toISOString().slice(0, 10);
  const keyOf = (symbol, exchange, ms, id) => `${symbol}|${exchange}|${tradingDate(ms)}|${id}`;
  const base = ms => Math.floor(ms / (E.baseFrame * 1000)) * E.baseFrame * 1000;

  function parentStart(frame, ms) {
    if (frame === E.dayFrame) {
      const day = easternParts(ms)?.date;
      return day ? easternToUtc(day, 0) : null;
    }
    return Math.floor(ms / (frame * 1000)) * frame * 1000;
  }
  const endOf = (frame, startMs) => {
    if (frame !== E.dayFrame) return startMs + frame * 1000;
    const day = easternParts(startMs + 3_600_000)?.date;
    const next = day && easternToUtc(day, 24 * 60 - 1);
    return next ? next + 60_000 : startMs + 86_400_000;
  };
  const gapOverlaps = (startMs, endMs) => gaps.some(([from, to]) => from < endMs && to > startMs);

  function body15(symbol, startMs, keys) {
    const list = [...keys].map(k => trades.get(k)).filter(t => t && t.status === 'ACTIVE').sort(compareTrades);
    const state = session(startMs).state;
    let open = null, close = null, high = -Infinity, low = Infinity, volume = 0, priceTrades = 0, volumeOnly = 0, backfilled = 0;
    const excluded = {};
    for (const t of list) {
      const flags = conditionFlags(t.conditions, state);
      for (const code of flags.unknown) count(excluded, code);
      if (t.channel === 'REST') backfilled += 1;
      if (flags.volume) volume += t.size;
      if (flags.last) { if (!open) open = t; close = t; }
      if (flags.highLow) { high = Math.max(high, t.price); low = Math.min(low, t.price); priceTrades += 1; }
      else if (flags.volume) volumeOnly += 1;
      if (!flags.volume && !flags.highLow && !flags.last && !flags.unknown.length) count(excluded, 'NON_TRADE_SUMMARY');
    }
    const unresolved = [...pending.values()].filter(p => p.bucketKey === `${symbol}|${startMs}`).length;
    return { symbol, startMs, list, state, open, close, high, low, volume, priceTrades, volumeOnly, backfilled, excluded, unresolved };
  }

  function makeBody(instrument, frame, startMs, agg, closed) {
    const endMs = endOf(frame, startMs);
    const quality = [`PROVISIONAL_${venue}_SINGLE_VENUE`];
    if (gapOverlaps(startMs, endMs)) quality.push('COVERAGE_GAP');
    if (agg.unresolved) quality.push('UNRESOLVED_CORRECTION');
    if (agg.backfilled) quality.push('BACKFILLED');
    return {
      start_ts: startMs / 1000, interval_seconds: frame, open: agg.open, high: agg.high, low: agg.low, close: agg.close,
      volume: agg.volume, count: agg.count, priceTrades: agg.priceTrades, volumeOnly: agg.volumeOnly, excluded: agg.excluded,
      firstEventNs: agg.firstNs, lastEventNs: agg.lastNs, session: frame === E.dayFrame ? 'DAY' : agg.session,
      quality: quality.join('+'), coverage: quality.includes('COVERAGE_GAP') ? 'GAP_IN_BUCKET' : 'CONNECTED', closed,
      venue, feed, provider: 'ALPACA', basis: 'TRADE_LAST_SINGLE_VENUE', currency: 'USD', policy: CONDITION_POLICY.version,
      model: E.version, instrument, unresolvedCorrections: agg.unresolved, backfilledTrades: agg.backfilled,
    };
  }

  // Aggregate of a 15s bucket in the shape shared by every frame (cached until that bucket changes).
  function aggregate15(symbol, startMs) {
    const cacheKey = `${symbol}|15|${startMs}`;
    if (derivedCache.has(cacheKey)) return derivedCache.get(cacheKey);
    const value = computeAggregate15(symbol, startMs);
    derivedCache.set(cacheKey, value);
    return value;
  }
  function computeAggregate15(symbol, startMs) {
    const bucket = buckets.get(`${symbol}|${startMs}`);
    if (!bucket) return null;
    const b = body15(symbol, startMs, bucket.keys);
    if (!b.list.length) return null;
    return { open: b.open?.price ?? null, close: b.close?.price ?? null, high: b.priceTrades ? b.high : null, low: b.priceTrades ? b.low : null,
      volume: b.volume, count: b.list.length, priceTrades: b.priceTrades, volumeOnly: b.volumeOnly, excluded: b.excluded,
      firstNs: String(b.list[0].ns), lastNs: String(b.list.at(-1).ns), session: b.state, unresolved: b.unresolved, backfilled: b.backfilled,
      openNs: b.open ? b.open.ns : null, closeNs: b.close ? b.close.ns : null };
  }

  function compose(children) {
    const present = children.filter(Boolean);
    if (!present.length) return null;
    const withOpen = present.filter(c => c.open !== null), withHL = present.filter(c => c.high !== null);
    const excluded = {};
    for (const c of present) for (const [k, v] of Object.entries(c.excluded)) excluded[k] = (excluded[k] ?? 0) + v;
    return { open: withOpen[0]?.open ?? null, close: withOpen.at(-1)?.close ?? null, high: withHL.length ? Math.max(...withHL.map(c => c.high)) : null,
      low: withHL.length ? Math.min(...withHL.map(c => c.low)) : null, volume: present.reduce((s, c) => s + c.volume, 0),
      count: present.reduce((s, c) => s + c.count, 0), priceTrades: present.reduce((s, c) => s + c.priceTrades, 0),
      volumeOnly: present.reduce((s, c) => s + c.volumeOnly, 0), excluded, firstNs: present[0].firstNs, lastNs: present.at(-1).lastNs,
      session: present[0].session, unresolved: present.reduce((s, c) => s + c.unresolved, 0), backfilled: present.reduce((s, c) => s + c.backfilled, 0) };
  }

  // Children of a parent bucket, as aggregates, oldest first.
  function childAggregates(symbol, frame, startMs) {
    if (frame === E.dayFrame) {
      const end = endOf(frame, startMs), list = [];
      for (let t = startMs; t < end; t += 3_600_000) list.push(barAggregate(symbol, 3600, t));
      return list;
    }
    const childFrame = E.chain.find(([f]) => f === frame)[1];
    const list = [];
    for (let t = startMs; t < startMs + frame * 1000; t += childFrame * 1000) list.push(childFrame === 15 ? aggregate15(symbol, t) : barAggregate(symbol, childFrame, t));
    return list;
  }
  function barAggregate(symbol, frame, startMs) {
    if (frame === 15) return aggregate15(symbol, startMs);
    const key = `${symbol}|${frame}|${startMs}`;
    if (derivedCache.has(key)) return derivedCache.get(key);
    const value = compose(childAggregates(symbol, frame, startMs));
    derivedCache.set(key, value);
    return value;
  }

  function refresh(symbol, frame, startMs, nowMs, reason) {
    const instrument = instrumentOf(symbol);
    const key = `${instrument}|${frame}|${startMs}`;
    const agg = barAggregate(symbol, frame, startMs);
    const previous = bars.get(key);
    const closed = Boolean(previous?.closed) || endOf(frame, startMs) + graceMs <= nowMs;
    if (!agg || agg.open === null) {
      if (previous?.body && previous.closed) { // a published bar lost every price-eligible print: void it explicitly
        const body = { ...previous.body, open: null, high: null, low: null, close: null, voided: true };
        emit(key, instrument, frame, startMs, body, true, 'VOIDED_BY_CANCEL_OR_CORRECTION');
      } else if (previous) previous.body = null;
      return;
    }
    const body = makeBody(instrument, frame, startMs, agg, closed);
    const digest = JSON.stringify([body.open, body.high, body.low, body.close, body.volume, body.count, body.quality, body.session, body.excluded]);
    if (!previous) {
      bars.set(key, { revision: 0, closed: false, body, digest: null });
      if (closed) emit(key, instrument, frame, startMs, body, true, reason ?? 'CLOSED');
      else openBars.add(key);
      return;
    }
    previous.body = body;
    if (closed && (!previous.closed || previous.digest !== digest)) emit(key, instrument, frame, startMs, body, true, previous.closed ? reason ?? 'REVISED' : 'CLOSED');
  }
  function emit(key, instrument, frame, startMs, body, closed, reason) {
    const bar = bars.get(key) ?? { revision: 0 };
    bar.revision += 1; bar.closed = closed; bar.body = body;
    if (closed) openBars.delete(key);
    bar.digest = JSON.stringify([body.open, body.high, body.low, body.close, body.volume, body.count, body.quality, body.session, body.excluded]);
    bars.set(key, bar);
    emitted.push({ instrument, symbol: instrument.slice(0, instrument.lastIndexOf('.')), frame, startMs, revision: bar.revision, reason, body: { ...body, revision: bar.revision, reason } });
  }

  // Recomputes a 15s bucket and every ancestor frame that contains it.
  function touch(symbol, startMs, nowMs, reason) {
    derivedCache.delete(`${symbol}|15|${startMs}`);
    for (const [frame] of E.chain) derivedCache.delete(`${symbol}|${frame}|${parentStart(frame, startMs)}`);
    const dayStart = parentStart(E.dayFrame, startMs);
    if (dayStart !== null) derivedCache.delete(`${symbol}|${E.dayFrame}|${dayStart}`);
    refresh(symbol, 15, startMs, nowMs, reason);
    for (const [frame] of E.chain) refresh(symbol, frame, parentStart(frame, startMs), nowMs, reason);
    // The trading-day bar composes up to 24 hours; recomputing it on every print dominated the engine's cost, so it is
    // marked dirty here and refreshed once per symbol and day by flushDays() before any tick, drain or read.
    const day = parentStart(E.dayFrame, startMs);
    if (day !== null) dirtyDays.set(`${symbol}|${day}`, { symbol, day, nowMs, reason });
  }
  function flushDays() {
    if (!dirtyDays.size) return;
    const list = [...dirtyDays.values()];
    dirtyDays.clear();
    for (const { symbol, day, nowMs, reason } of list) refresh(symbol, E.dayFrame, day, nowMs, reason);
  }

  function addTrade(t, nowMs, reason) {
    trades.set(t.key, t);
    const newest = latest.get(t.symbol);
    if (newest !== null && (newest === undefined || compareTrades(newest, t) < 0)) latest.set(t.symbol, t);
    const bucketKey = `${t.symbol}|${base(t.ms)}`;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, { symbol: t.symbol, startMs: base(t.ms), keys: new Set() });
    buckets.get(bucketKey).keys.add(t.key);
    const waiting = pending.get(t.key);
    if (waiting) { pending.delete(t.key); apply(waiting.message, waiting.receivedMs, waiting.channel, nowMs); }
    touch(t.symbol, base(t.ms), nowMs, reason);
  }

  function reject(code) { count(stats.rejected, code); return { status: 'REJECTED', code }; }

  function apply(m, receivedMs, channel, nowMs) {
    const time = parseTime(m.t);
    if (!time) return reject('INVALID_TIME');
    if (base(time.ms) < floorMs) { stats.outOfWindow += 1; return { status: 'OUT_OF_WINDOW' }; }
    if (m.T === 'c') {
      if (![m.oi, m.ci].every(Number.isSafeInteger) || m.oi === m.ci || !validPrice(m.op) || !validPrice(m.cp) || !validSize(m.os) || !validSize(m.cs) ||
          !validConds(m.oc) || !validConds(m.cc)) return reject('INVALID_CORRECTION');
      const originalKey = keyOf(m.S, m.x, time.ms, m.oi);
      const original = trades.get(originalKey);
      if (!original) {
        if (!pending.has(originalKey)) { stats.unresolved += 1; derivedCache.delete(`${m.S}|15|${base(time.ms)}`); pending.set(originalKey, { message: m, receivedMs, channel, bucketKey: `${m.S}|${base(time.ms)}` }); touch(m.S, base(time.ms), nowMs, 'UNRESOLVED_CORRECTION'); }
        return { status: 'UNRESOLVED' };
      }
      const correctedKey = keyOf(m.S, m.x, original.ms, m.ci);
      if (original.status === 'CORRECTED' && original.correctedTo === correctedKey) { stats.duplicates += 1; return { status: 'DUPLICATE' }; }
      if (original.status !== 'ACTIVE' || original.price !== m.op || original.size !== m.os) { stats.conflicts += 1; return { status: 'CONFLICT', code: 'CORRECTION_DOES_NOT_MATCH_ORIGINAL' }; }
      original.status = 'CORRECTED'; original.correctedTo = correctedKey;
      if (latest.get(original.symbol) === original) latest.set(original.symbol, null);
      stats.corrections += 1;
      addTrade({ ...original, key: correctedKey, id: m.ci, price: m.cp, size: m.cs, conditions: m.cc ?? original.conditions, status: 'ACTIVE',
        correctedTo: undefined, correctedFrom: originalKey, correctionReceivedMs: receivedMs }, nowMs, 'CORRECTION');
      return { status: 'CORRECTED' };
    }
    if (m.T === 'x') {
      if (!Number.isSafeInteger(m.i) || !validPrice(m.p) || !validSize(m.s) || !['C', 'E'].includes(m.a)) return reject('INVALID_CANCEL');
      const key = keyOf(m.S, m.x, time.ms, m.i);
      const original = trades.get(key);
      if (!original) {
        if (!pending.has(key)) { stats.unresolved += 1; derivedCache.delete(`${m.S}|15|${base(time.ms)}`); pending.set(key, { message: m, receivedMs, channel, bucketKey: `${m.S}|${base(time.ms)}` }); touch(m.S, base(time.ms), nowMs, 'UNRESOLVED_CORRECTION'); }
        return { status: 'UNRESOLVED' };
      }
      if (original.status === 'CANCELLED') { stats.duplicates += 1; return { status: 'DUPLICATE' }; }
      if (original.status !== 'ACTIVE' || original.price !== m.p || original.size !== m.s) { stats.conflicts += 1; return { status: 'CONFLICT', code: 'CANCEL_DOES_NOT_MATCH_ORIGINAL' }; }
      original.status = 'CANCELLED'; original.cancelAction = m.a;
      if (latest.get(original.symbol) === original) latest.set(original.symbol, null);
      stats.cancels += 1;
      touch(original.symbol, base(original.ms), nowMs, 'CANCEL');
      return { status: 'CANCELLED' };
    }
    // Trade.
    if (!Number.isSafeInteger(m.i) || m.i < 0 || !validPrice(m.p) || !validSize(m.s) || !validConds(m.c)) return reject('INVALID_TRADE');
    if (time.ms > receivedMs + E.futureToleranceMs) { count(stats.quarantined, 'FUTURE_SOURCE_TIME'); return { status: 'QUARANTINED', code: 'FUTURE_SOURCE_TIME' }; }
    if (channel === 'STREAM' && receivedMs - time.ms > E.maxLateMs) { count(stats.quarantined, 'LATE_STREAM_TRADE'); return { status: 'QUARANTINED', code: 'LATE_STREAM_TRADE' }; }
    const key = keyOf(m.S, m.x, time.ms, m.i);
    const existing = trades.get(key);
    if (existing) {
      // The same print again (live replay, reconnect or REST overlap) is a duplicate even after a correction or cancel.
      if (existing.ns === time.ns && existing.price === m.p && existing.size === m.s) { stats.duplicates += 1; return { status: 'DUPLICATE' }; }
      stats.conflicts += 1;
      return { status: 'CONFLICT', code: 'TRADE_ID_CONFLICT' };
    }
    stats.accepted += 1;
    addTrade({ key, symbol: m.S, exchange: m.x, tape: m.z ?? null, id: m.i, ns: time.ns, ms: time.ms, price: m.p, size: m.s, conditions: m.c ?? [],
      receivedMs, channel, status: 'ACTIVE' }, nowMs, channel === 'REST' ? 'BACKFILL' : 'LATE_TRADE');
    return { status: 'ACCEPTED', key };
  }

  return {
    // Stream/REST message in Alpaca stock shape: T 't' trade, 'c' correction, 'x' cancel/error.
    ingest(message, receivedMs, channel = 'STREAM', nowMs = receivedMs) {
      if (!message || !['t', 'c', 'x'].includes(message.T) || !allowedSymbols.has(message.S) || typeof message.x !== 'string' || !SAFE_EXCHANGE.test(message.x)) return reject('UNEXPECTED_MESSAGE');
      return apply(message, receivedMs, channel, nowMs);
    },
    tick(nowMs) {
      flushDays();
      // Bars close on their own end + grace even when no new trade arrives; only open bars are scanned.
      for (const key of [...openBars]) {
        const [instrument, frame, startMs] = key.split('|');
        if (endOf(Number(frame), Number(startMs)) + graceMs > nowMs) continue;
        const bar = bars.get(key);
        if (!bar?.body) { openBars.delete(key); continue; }
        refresh(instrument.slice(0, instrument.lastIndexOf('.')), Number(frame), Number(startMs), nowMs, 'CLOSED');
      }
    },
    markGap(fromMs, toMs, nowMs) {
      if (!(toMs > fromMs)) return;
      gaps.push([fromMs, toMs]);
      if (gaps.length > 200) gaps.shift();
      for (const bucket of buckets.values()) if (bucket.startMs < toMs && bucket.startMs + E.baseFrame * 1000 > fromMs) touch(bucket.symbol, bucket.startMs, nowMs, 'COVERAGE_GAP_RECORDED');
      for (const key of [...bars.keys()]) {
        const [instrument, frame, startMs] = key.split('|');
        if (Number(startMs) < toMs && endOf(Number(frame), Number(startMs)) > fromMs) refresh(instrument.slice(0, instrument.lastIndexOf('.')), Number(frame), Number(startMs), nowMs, 'COVERAGE_GAP_RECORDED');
      }
      flushDays();
    },
    drain() { flushDays(); return emitted.splice(0, emitted.length); },
    bars(instrument, frame, { includeDeveloping = true } = {}) {
      flushDays();
      const out = [];
      for (const [key, bar] of bars) {
        const [inst, f] = key.split('|');
        if (inst !== instrument || Number(f) !== frame || !bar.body || bar.body.open === null) continue;
        if (!bar.closed && !includeDeveloping) continue;
        out.push({ ...bar.body, revision: bar.revision, developing: !bar.closed });
      }
      return out.sort((a, b) => a.start_ts - b.start_ts);
    },
    lastTrade(symbol) {
      let last = latest.get(symbol);
      if (last === null) { // rescan only after the newest print was corrected or cancelled
        last = undefined;
        for (const t of trades.values()) if (t.symbol === symbol && t.status === 'ACTIVE' && (!last || compareTrades(last, t) < 0)) last = t;
        latest.set(symbol, last);
      }
      return last ? { price: last.price, ms: last.ms, receivedMs: last.receivedMs } : null;
    },
    // Restart support: aggregates of closed hourly bars before the replay floor, from stored evidence, so the trading
    // day composes from them instead of being recomputed from a partial replay.
    seedHour(symbol, startMs, body) {
      if (!allowedSymbols.has(symbol) || startMs % 3_600_000 !== 0 || !body || body.open === null || body.voided) return false;
      derivedCache.set(`${symbol}|3600|${startMs}`, { open: body.open, close: body.close, high: body.high, low: body.low, volume: body.volume, count: body.count,
        priceTrades: body.priceTrades, volumeOnly: body.volumeOnly, excluded: body.excluded ?? {}, firstNs: body.firstEventNs, lastNs: body.lastEventNs,
        session: body.session, unresolved: body.unresolvedCorrections ?? 0, backfilled: body.backfilledTrades ?? 0 });
      return true;
    },
    setFloor(ms) { floorMs = Math.max(floorMs, ms); },
    prune(nowMs) {
      flushDays();
      const cutoff = nowMs - windowMs;
      floorMs = Math.max(floorMs, cutoff);
      const hourFloor = Math.floor(cutoff / 3_600_000) * 3_600_000;
      for (const [key, bucket] of buckets) {
        if (bucket.startMs >= cutoff) continue;
        for (const k of bucket.keys) { if (latest.get(bucket.symbol) === trades.get(k)) latest.delete(bucket.symbol); trades.delete(k); }
        buckets.delete(key);
      }
      for (const [key, bar] of bars) {
        const [, frame, startMs] = key.split('|');
        if (bar.closed && Number(startMs) + Number(frame) * 1000 < cutoff && Number(frame) < E.dayFrame) bars.delete(key);
        if (bar.closed && Number(frame) === E.dayFrame && Number(startMs) < cutoff - 2 * 86_400_000) bars.delete(key);
      }
      for (const [key, value] of pending) if (value.receivedMs < cutoff) pending.delete(key);
      // Sub-hour aggregates are needed only for the hour that contains the floor; hourly ones serve the day for 2 days.
      for (const key of derivedCache.keys()) {
        const [, frame, startMs] = key.split('|');
        if ((Number(frame) < 3600 && Number(startMs) < hourFloor) || Number(startMs) < cutoff - 2 * 86_400_000) derivedCache.delete(key);
      }
    },
    stats() { flushDays(); return { ...stats, trades: trades.size, buckets: buckets.size, bars: bars.size, pending: pending.size, gaps: gaps.length }; },
  };
}
