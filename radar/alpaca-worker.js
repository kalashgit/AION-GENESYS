// Continuous Alpaca IEX equity worker (issue #105). One bounded WebSocket session feeds the provider-neutral bar
// engine. Rights decide what happens, per purpose:
//   observe          -> connect and count (no rights, no connection)
//   derive           -> build bars in memory (otherwise only counts and freshness)
//   retain           -> chained receipt batches and bar revisions in the shared evidence store, Sentinel episodes
//   private_display  -> bars served to the Terminal
// A dropped stream becomes a recorded coverage gap (bars are flagged, never filled); when retention and derivation
// are allowed, a bounded REST trade backfill may repair it, labelled BACKFILLED and never able to open an episode.
import { statSync } from 'node:fs';
import { appendEvidence } from './evidence.js';
import { hash, transaction } from './store.js';
import { providerRights } from './provider-rights.js';
import { ALPACA, SYMBOL, createAlpacaRest, openAlpacaStream, readAlpacaCredentials } from './alpaca-client.js';
import { EQUITY_BARS, createEquityBarEngine } from './equity-bars.js';
import { sessionAt } from './equity-session.js';
import { conditionFlags } from './equity-conditions.js';
import { publishTrade } from './market-events.js';
import { orderFlow, quoteRule } from './order-flow.js';
import { marketStorageAvailable } from './coinbase-stream.js';

export const ALPACA_SOURCE = 'alpaca-iex';
export const ALPACA_PROFILE = 'alpaca-iex-personal/1';
export const ALPACA_WORKER = Object.freeze({ version: 'alpaca-iex-worker/1', receiptKind: 'EQUITY_RECEIPT_BATCH', flushMs: 1000, healthMs: 15_000,
  pruneMs: 60_000, liveCloseMs: 15_000, backfillPages: 3, maxPendingRows: 20_000, latencySamples: 2000, defaultSymbols: ['NVDA', 'AAPL', 'TSLA', 'SPY', 'QQQ'] });
export const instrumentOf = symbol => `${symbol}.IEX`;

// Shared Sentinel detectors for IEX equity minutes. Contiguity is consecutive regular-session minutes with no recorded
// coverage gap and no voided bar; Coinbase trade-id continuity is never applied to equities.
export const ALPACA_MARKET = Object.freeze({
  source: 'alpaca-iex', rightsProfile: 'alpaca-iex-personal/1', version: 'SentinelEquityBars/1',
  contiguous(minutes, head) {
    return minutes.length > 1 && minutes[0].startMs === head && minutes.every((bar, index) => bar.session === 'REGULAR' && bar.coverage === 'CONNECTED' &&
      !bar.voided && bar.open !== null && (index === 0 || minutes[index - 1].startMs - bar.startMs === 60_000));
  },
  issuerOf: instrument => instrument.slice(0, instrument.lastIndexOf('.')),
  link: { marketSource: 'alpaca-iex', marketProfile: 'alpaca-iex-personal/1', basis: 'ALPACA_IEX_TRADE_LAST' },
});
const iso = ms => new Date(ms).toISOString();
const W = ALPACA_WORKER;
// Provider-aggregated IEX bars for history context: Alpaca timeframe and look-back per Genesis frame. Shown separately,
// never mixed with trade-derived bars, never stored, never used by detectors.
export const EQUITY_HISTORY = Object.freeze({ 60: ['1Min', 2 * 86_400_000], 300: ['5Min', 7 * 86_400_000], 900: ['15Min', 14 * 86_400_000],
  3600: ['1Hour', 60 * 86_400_000], 86_400: ['1Day', 400 * 86_400_000] });

export function parseSymbols(text) {
  const list = String(text ?? '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const unique = [...new Set(list.length ? list : W.defaultSymbols)];
  if (unique.length > ALPACA.maxSymbols || !unique.every(s => SYMBOL.test(s))) throw new Error('GENESIS_ALPACA_SYMBOLS_INVALID');
  return unique;
}

// Compact receipt rows; each is enough to replay the original message.
const toRow = (m, receivedMs, channel) => m.T === 't' ? ['t', m.S, m.x, m.i, m.t, m.p, m.s, m.c ?? [], m.z ?? null, receivedMs, channel]
  : m.T === 'c' ? ['c', m.S, m.x, m.oi, m.ci, m.op, m.os, m.oc ?? [], m.cp, m.cs, m.cc ?? [], m.t, m.z ?? null, receivedMs, channel]
    : ['x', m.S, m.x, m.i, m.p, m.s, m.a, m.t, m.z ?? null, receivedMs, channel];
export const fromRow = r => r[0] === 't' ? [{ T: 't', S: r[1], x: r[2], i: r[3], t: r[4], p: r[5], s: r[6], c: r[7], z: r[8] }, r[9], r[10]]
  : r[0] === 'c' ? [{ T: 'c', S: r[1], x: r[2], oi: r[3], ci: r[4], op: r[5], os: r[6], oc: r[7], cp: r[8], cs: r[9], cc: r[10], t: r[11], z: r[12] }, r[13], r[14]]
    : [{ T: 'x', S: r[1], x: r[2], i: r[3], p: r[4], s: r[5], a: r[6], t: r[7], z: r[8] }, r[9], r[10]];

const contentOf = body => JSON.stringify([body.open, body.high, body.low, body.close, body.volume, body.count, body.quality, body.session, body.excluded, body.coverage, Boolean(body.voided)]);

export function createAlpacaWorker({ db, database, symbols = W.defaultSymbols, credentialFile = ALPACA.defaultCredentialFile, Socket = globalThis.WebSocket,
  fetchImpl = fetch, clock = Date.now, timers = globalThis, maxMiB = 2048, onMinuteClosed = null, onMinuteRevised = null, backfillPages = W.backfillPages, quotes = false,
  storageAvailable = () => !database || marketStorageAvailable(db, database, maxMiB) } = {}) {
  const instruments = symbols.map(instrumentOf);
  const engine = createEquityBarEngine({ symbols });
  const rows = [];
  const bucketBatches = new Map(); // `${symbol}|${15s start}` -> Set(batch evidence id)
  const latencies = [];
  let lastBatch = db.prepare(`SELECT id, body FROM evidence WHERE source_id=? AND kind=? ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(ALPACA_SOURCE, W.receiptKind);
  let lastBatchDigest = lastBatch ? JSON.parse(lastBatch.body).digest : null;
  let rest = null, stream = null, outageStart = null, lastAliveAt = null, cpuMark = process.cpuUsage(), cpuAt = clock();
  let dropFrom = null, dropTo = null; // receipts observed but not retained (queue bound or storage guard)
  const dropped = (count, fromMs, toMs) => { status.retentionDropped += count; dropFrom = Math.min(dropFrom ?? fromMs, fromMs); dropTo = Math.max(dropTo ?? toMs, toMs); };
  const status = { model: W.version, phase: 'IDLE', code: null, symbols: [...symbols], instruments, connectedAt: null, lastMessageAt: null, lastTradeAt: {},
    messages: 0, trades: 0, corrections: 0, cancels: 0, reconnects: 0, outages: [], storagePressure: false, retentionDropped: 0,
    backfill: { state: 'NOT_NEEDED', windows: 0, trades: 0, lastError: null }, resource: {}, restored: null,
    quotes: { enabled: Boolean(quotes), messages: 0, lastAt: null, classified: 0, unclassified: 0 } };
  const latestQuote = new Map(); // symbol -> { bid, ask, eventMs } (memory only, never stored)

  const rights = () => {
    const sample = instruments[0];
    const check = purpose => providerRights(ALPACA_SOURCE, purpose, sample).allowed;
    return { observe: check('observe'), derive: check('derive'), retain: check('retain'), display: check('private_display') };
  };

  function record(m, receivedMs, channel) {
    const allowed = rights();
    if (!allowed.observe) return;
    status.messages += 1;
    status.lastMessageAt = receivedMs;
    if (channel === 'STREAM') lastAliveAt = receivedMs;
    if (m.T === 't') {
      status.trades += 1;
      status.lastTradeAt[m.S] = receivedMs;
      const eventMs = Date.parse(m.t);
      if (Number.isFinite(eventMs)) { latencies.push(receivedMs - eventMs); if (latencies.length > W.latencySamples) latencies.shift(); }
    } else if (m.T === 'c') status.corrections += 1; else status.cancels += 1;
    // Retention and derivation are separate permissions: either may be granted without the other.
    if (allowed.retain) {
      if (rows.length >= W.maxPendingRows) dropped(1, receivedMs, receivedMs);
      else rows.push(toRow(m, receivedMs, channel));
    }
    if (allowed.derive) engine.ingest(m, receivedMs, channel, clock());
    // Stock order flow (only with quotes on): live regular prints get a side from the prevailing IEX quote.
    if (quotes && allowed.derive && m.T === 't' && channel === 'STREAM') {
      const eventMs = Date.parse(m.t);
      if (Number.isSafeInteger(eventMs) && conditionFlags(m.c, sessionAt(eventMs).state).volume) {
        const aggressor = quoteRule(m.p, latestQuote.get(m.S), eventMs);
        status.quotes[aggressor ? 'classified' : 'unclassified'] += 1;
        orderFlow.ingestTrade(instrumentOf(m.S), { id: m.i, eventMs, price: m.p, size: m.s, ...(aggressor ? { aggressor } : {}) });
      }
    }
  }

  function recordQuote(q, receivedMs) {
    const allowed = rights();
    if (!allowed.observe || !allowed.derive || typeof q?.S !== 'string' || !symbols.includes(q.S)) return;
    const eventMs = Date.parse(q.t);
    status.quotes.messages += 1; status.quotes.lastAt = receivedMs;
    if (!Number.isFinite(eventMs) || !(q.bp > 0) || !(q.ap > 0) || q.ap <= q.bp) return; // one-sided or crossed: not a usable quote
    latestQuote.set(q.S, { bid: q.bp, ask: q.ap, eventMs });
    orderFlow.ingestQuote(instrumentOf(q.S), { bid: q.bp, ask: q.ap, bidSize: q.bs, askSize: q.as, sourceTime: q.t, receivedMs, basis: 'IEX_BEST_BID_ASK_LIVE_NOT_STORED' });
  }

  function flush(nowMs) {
    if (!rows.length) return;
    if (!rights().retain) { rows.length = 0; return; }
    if (!storageAvailable()) {
      status.storagePressure = true; dropped(rows.length, rows[0].at(-2), rows.at(-1).at(-2)); rows.length = 0; return;
    }
    status.storagePressure = false;
    if (dropFrom !== null) {
      // The retained record has a hole: replay after a restart must treat it as a coverage gap (live bars are unaffected).
      const [fromMs, toMs] = [dropFrom, dropTo + 1];
      dropFrom = dropTo = null;
      transaction(db, () => appendEvidence(db, { kind: 'COVERAGE_GAP', source: ALPACA_SOURCE, key: [fromMs, toMs, 'RETENTION_DROPPED'], eventAt: iso(fromMs),
        receivedAt: iso(nowMs), processedAt: iso(nowMs), producerVersion: W.version, rightsProfile: ALPACA_PROFILE,
        body: { fromMs, toMs, from: iso(fromMs), to: iso(toMs), reason: 'RETENTION_DROPPED', symbols, droppedTotal: status.retentionDropped,
          note: 'Receipts in this interval were observed live but not retained (storage guard or queue bound).' } }));
    }
    const batch = rows.splice(0, rows.length);
    const digest = hash(JSON.stringify([W.version, lastBatchDigest, batch]));
    const id = transaction(db, () => appendEvidence(db, { kind: W.receiptKind, source: ALPACA_SOURCE, key: [lastBatch?.id ?? null, digest],
      receivedAt: iso(batch[0].at(-2)), processedAt: iso(nowMs), producerVersion: W.version, rightsProfile: ALPACA_PROFILE,
      lineage: lastBatch ? [lastBatch.id] : [], body: { digest, previousId: lastBatch?.id ?? null, previousDigest: lastBatchDigest, count: batch.length, rows: batch } }));
    lastBatch = { id }; lastBatchDigest = digest;
    if (rights().display) {
      const latest = new Map();
      for (const row of batch) {
        const [message, receivedMs, channel] = fromRow(row);
        const eventMs = Date.parse(message.t);
        if (message.T !== 't' || channel !== 'STREAM' || !Number.isSafeInteger(eventMs)) continue;
        if (!conditionFlags(message.c, sessionAt(eventMs).state).last) continue; // the pushed price follows the chart's last-price rule
        const previous = latest.get(message.S);
        const count = (previous?.count ?? 0) + 1;
        if (!previous || eventMs >= previous.eventMs) latest.set(message.S, { venue: 'ALPACA_IEX', instrument: instrumentOf(message.S), price: Number(message.p), eventMs, receivedMs, count });
        else previous.count = count;
      }
      for (const event of latest.values()) publishTrade(event);
    }
    for (const row of batch) {
      const [message] = fromRow(row);
      const ms = Date.parse(message.t);
      if (!Number.isFinite(ms)) continue;
      const key = `${message.S}|${Math.floor(ms / 15_000) * 15_000}`;
      if (!bucketBatches.has(key)) bucketBatches.set(key, new Set());
      bucketBatches.get(key).add(id);
    }
  }

  const headOf = db.prepare(`SELECT b.revision, b.evidence_id, e.body FROM sentinel_bar_heads b JOIN evidence e ON e.id=b.evidence_id
    WHERE b.instrument=? AND b.timeframe=? AND b.start_ms=?`);
  const childHeads = db.prepare(`SELECT evidence_id FROM sentinel_bar_heads WHERE instrument=? AND timeframe=? AND start_ms>=? AND start_ms<? ORDER BY start_ms LIMIT 64`);
  const upsertHead = db.prepare(`INSERT INTO sentinel_bar_heads VALUES (?,?,?,?,?) ON CONFLICT(instrument,timeframe,start_ms)
    DO UPDATE SET revision=excluded.revision, evidence_id=excluded.evidence_id`);
  const CHILD = Object.fromEntries([...EQUITY_BARS.chain, [EQUITY_BARS.dayFrame, 3600]]);

  function persist(revisions, nowMs, live) {
    if (!revisions.length || !rights().retain || status.storagePressure) return;
    const minuteCloses = [], minuteRevisions = [];
    // Children before parents, so a minute cites the 15-second bars that closed in the same pass.
    const ordered = [...revisions].sort((x, y) => (x.frame === EQUITY_BARS.dayFrame ? Infinity : x.frame) - (y.frame === EQUITY_BARS.dayFrame ? Infinity : y.frame));
    transaction(db, () => {
      for (const r of ordered) {
        const head = headOf.get(r.instrument, r.frame, r.startMs);
        if (head && contentOf(JSON.parse(head.body)) === contentOf(r.body)) continue;
        const revision = (head?.revision ?? 0) + 1;
        const lineage = r.frame === 15 ? [...(bucketBatches.get(`${r.symbol}|${r.startMs}`) ?? [])].slice(-20)
          : childHeads.all(r.instrument, CHILD[r.frame], r.startMs, r.startMs + (r.frame === EQUITY_BARS.dayFrame ? 90_000_000 : r.frame * 1000)).map(x => x.evidence_id);
        const id = appendEvidence(db, { kind: 'BAR_REVISION', source: ALPACA_SOURCE, key: [r.instrument, r.frame, r.startMs, revision], instrument: r.instrument,
          eventAt: iso(r.startMs), receivedAt: iso(nowMs), processedAt: iso(nowMs), producerVersion: EQUITY_BARS.version, rightsProfile: ALPACA_PROFILE,
          lineage: [...lineage, ...(head ? [head.evidence_id] : [])], body: { ...r.body, revision } });
        upsertHead.run(r.instrument, r.frame, r.startMs, revision, id);
        // Only a minute that closes now, on connected live receipts, may open an episode: never a restored, backfilled
        // or gap-flagged minute, and never one that closed long ago (no retrospective alerts).
        if (live && r.frame === 60 && r.reason === 'CLOSED' && revision === 1 && r.body.session === 'REGULAR' && !r.body.voided &&
            r.body.coverage === 'CONNECTED' && !r.body.backfilledTrades && nowMs - (r.startMs + 60_000) <= W.liveCloseMs) minuteCloses.push({ instrument: r.instrument, startMs: r.startMs, id });
        else if (r.frame === 60 && revision > 1) minuteRevisions.push({ instrument: r.instrument, startMs: r.startMs });
      }
    });
    for (const close of minuteCloses) onMinuteClosed?.(close.instrument, close.startMs, close.id, iso(nowMs));
    // A closed minute that is later revised (correction, cancel, recorded gap) re-checks episodes built on it.
    for (const revised of minuteRevisions) onMinuteRevised?.(revised.instrument, revised.startMs, iso(nowMs));
  }

  // Restart: closed hourly bars before an hour-aligned floor come from the store; receipts after it are replayed; the
  // time since the worker was last known to be live is recorded as a gap.
  function restore(nowMs) {
    if (!rights().derive || !rights().retain) return;
    const floor = Math.floor((nowMs - EQUITY_BARS.windowMs) / 3_600_000) * 3_600_000;
    engine.setFloor(floor);
    let replayed = 0, seeded = 0, last = null;
    const hours = db.prepare(`SELECT b.start_ms, e.body FROM sentinel_bar_heads b JOIN evidence e ON e.id=b.evidence_id
      WHERE b.instrument=? AND b.timeframe=3600 AND b.start_ms>=? AND b.start_ms<?`);
    for (const symbol of symbols) for (const row of hours.all(instrumentOf(symbol), floor - 86_400_000, floor)) seeded += engine.seedHour(symbol, row.start_ms, JSON.parse(row.body)) ? 1 : 0;
    // Recorded coverage gaps are re-applied first, so a restart never clears a gap flag from a bar.
    for (const row of db.prepare(`SELECT body FROM evidence WHERE source_id=? AND kind='COVERAGE_GAP' AND first_known_at>=? ORDER BY first_known_at, rowid`).all(ALPACA_SOURCE, iso(floor - 86_400_000))) {
      const { fromMs, toMs } = JSON.parse(row.body);
      engine.markGap(fromMs, toMs, nowMs);
    }
    // A batch is flushed after every receipt it holds, so any batch that can hold a print at or after the floor was
    // processed after floor - (future-time tolerance); a margin of a minute covers that. Earlier prints are skipped.
    for (const batch of db.prepare(`SELECT id, body FROM evidence WHERE source_id=? AND kind=? AND processed_at>=? ORDER BY first_known_at, rowid`).iterate(ALPACA_SOURCE, W.receiptKind, iso(floor - 60_000))) {
      for (const row of JSON.parse(batch.body).rows) {
        const [message, receivedMs, channel] = fromRow(row);
        last = Math.max(last ?? receivedMs, receivedMs);
        if (engine.ingest(message, receivedMs, channel, receivedMs).status === 'OUT_OF_WINDOW') continue;
        const ms = Date.parse(message.t);
        if (Number.isFinite(ms)) {
          const key = `${message.S}|${Math.floor(ms / 15_000) * 15_000}`;
          if (!bucketBatches.has(key)) bucketBatches.set(key, new Set());
          bucketBatches.get(key).add(batch.id);
        }
        replayed += 1;
      }
    }
    // The worker was live until its last receipt or, at the latest, one heartbeat timeout before its last healthy
    // poll. Everything after that is unobserved: flag it before bars close, so no bar is first stored as connected.
    const healthy = db.prepare(`SELECT MAX(recorded_at) AS at FROM source_polls WHERE source_id=? AND status='ok'`).get(`${ALPACA_SOURCE}:stream`)?.at;
    const aliveUntil = Math.max(last ?? -Infinity, healthy ? Date.parse(healthy) - ALPACA.heartbeatMs - ALPACA.heartbeatTimeoutMs : -Infinity);
    if (Number.isFinite(aliveUntil)) noteGap(aliveUntil, nowMs, 'RESTART', nowMs);
    engine.tick(nowMs);
    // Replay re-emits every historical revision; only each bar's final state is compared with the stored head.
    const finals = new Map();
    for (const r of engine.drain()) finals.set(`${r.instrument}|${r.frame}|${r.startMs}`, r);
    persist([...finals.values()], nowMs, false);
    status.restored = { replayed, seededHours: seeded, floor: iso(floor), lastReceiptAt: last === null ? null : iso(last), at: iso(nowMs) };
  }

  function gap(fromMs, toMs, reason) {
    const nowMs = clock();
    flush(nowMs);
    if (noteGap(fromMs, toMs, reason, nowMs)) persist(engine.drain(), nowMs, false);
  }

  // Records an unobserved interval (evidence when retained) and flags overlapping bars; returns whether bars changed.
  function noteGap(fromMs, toMs, reason, nowMs) {
    if (!(toMs > fromMs)) return false;
    status.outages.push({ from: iso(fromMs), to: iso(toMs), reason });
    if (status.outages.length > 50) status.outages.shift();
    if (rights().retain && !status.storagePressure) {
      transaction(db, () => appendEvidence(db, { kind: 'COVERAGE_GAP', source: ALPACA_SOURCE, key: [fromMs, toMs, reason], eventAt: iso(fromMs),
        receivedAt: iso(nowMs), processedAt: iso(nowMs), producerVersion: W.version, rightsProfile: ALPACA_PROFILE,
        body: { fromMs, toMs, from: iso(fromMs), to: iso(toMs), reason, symbols, note: 'No receipts were observed in this interval; bars overlapping it are flagged, never filled.' } }));
    }
    if (!rights().derive) return false;
    engine.markGap(fromMs, toMs, nowMs);
    return true;
  }

  async function backfill(fromMs, toMs) {
    const allowed = rights();
    if (!rest || !allowed.retain || !allowed.derive) { status.backfill = { ...status.backfill, state: 'NOT_AUTHORIZED' }; return; }
    status.backfill = { ...status.backfill, state: 'RUNNING', windows: status.backfill.windows + 1 };
    let pageToken = null, pages = 0;
    try {
      do {
        const result = await rest.trades({ symbols, start: iso(fromMs), end: iso(toMs), pageToken });
        if (result.error) { status.backfill = { ...status.backfill, state: 'INCOMPLETE', lastError: result.error }; return; }
        const receivedMs = clock();
        for (const [S, list] of Object.entries(result.json?.trades ?? {})) {
          if (!symbols.includes(S) || !Array.isArray(list)) continue;
          for (const t of list.slice(0, 10_000)) { record({ T: 't', S, x: t.x, i: t.i, t: t.t, p: t.p, s: t.s, c: t.c, z: t.z }, receivedMs, 'REST'); status.backfill.trades += 1; }
        }
        pageToken = result.json?.next_page_token ?? null;
        pages += 1;
      } while (pageToken && pages < backfillPages);
      status.backfill = { ...status.backfill, state: pageToken ? 'INCOMPLETE_PAGE_LIMIT' : 'COMPLETE', lastError: null };
    } catch { status.backfill = { ...status.backfill, state: 'INCOMPLETE', lastError: 'BACKFILL_FAILED' }; }
  }

  function step(nowMs) { flush(nowMs); engine.tick(nowMs); persist(engine.drain(), nowMs, true); }

  function health(nowMs) {
    const live = status.phase === 'SUBSCRIBED';
    const lastTrade = Math.max(0, ...Object.values(status.lastTradeAt));
    db.prepare('INSERT INTO source_polls(source_id,recorded_at,status,data_at,inserted_count,error) VALUES (?,?,?,?,?,?)')
      .run(`${ALPACA_SOURCE}:stream`, iso(nowMs), live ? 'ok' : 'error', lastTrade ? iso(lastTrade) : null, 0, live ? null : (status.code ?? status.phase));
    const cpu = process.cpuUsage(cpuMark);
    const wall = Math.max(1, nowMs - cpuAt);
    cpuMark = process.cpuUsage(); cpuAt = nowMs;
    const size = path => { try { return statSync(path).size; } catch { return null; } };
    const memory = process.memoryUsage();
    status.resource = { rssMiB: Math.round(memory.rss / 1048576), heapMiB: Math.round(memory.heapUsed / 1048576),
      cpuPercent: Math.round(((cpu.user + cpu.system) / 1000) / wall * 1000) / 10, databaseMiB: database ? Math.round((size(database) ?? 0) / 104857.6) / 10 : null,
      walMiB: database ? Math.round((size(`${database}-wal`) ?? 0) / 104857.6) / 10 : null, engine: engine.stats() };
  }

  const historyCache = new Map(); // `${instrument}|${seconds}` -> { at, value }, at most 60 entries, 60 s
  async function history(instrument, seconds) {
    if (!instruments.includes(instrument) || !EQUITY_HISTORY[seconds]) throw new TypeError('Unsupported equity history window');
    if (!providerRights(ALPACA_SOURCE, 'private_display', instrument).allowed) throw new TypeError('Equity display not permitted');
    if (!rest) return { error: 'NOT_CONNECTED' };
    const key = `${instrument}|${seconds}`, now = clock();
    const cached = historyCache.get(key);
    if (cached && now - cached.at < 60_000) return cached.value;
    const [timeframe, span] = EQUITY_HISTORY[seconds];
    const symbol = instrument.slice(0, instrument.lastIndexOf('.'));
    const result = await rest.bars({ symbols: [symbol], timeframe, start: iso(now - span), end: iso(now), limit: 1000 });
    if (result.error) return { error: result.error };
    const rows = Array.isArray(result.json?.bars?.[symbol]) ? result.json.bars[symbol] : [];
    const candles = rows.map(bar => ({ start_ts: Math.floor(Date.parse(bar.t) / 1000), interval_seconds: seconds, open: bar.o, high: bar.h, low: bar.l, close: bar.c,
      volume: bar.v, count: bar.n ?? null, quality: 'ALPACA_IEX_PROVIDER_AGGREGATE' }))
      .filter(bar => Number.isSafeInteger(bar.start_ts) && [bar.open, bar.high, bar.low, bar.close].every(v => typeof v === 'number' && v > 0) && bar.low <= Math.min(bar.open, bar.close) && bar.high >= Math.max(bar.open, bar.close))
      .sort((a, b) => a.start_ts - b.start_ts).slice(-350);
    const value = { instrument, interval_seconds: seconds, candles, provider: 'ALPACA', feed: 'iex', basis: 'ALPACA_IEX_PROVIDER_BARS', retained: false,
      truncated: Boolean(result.json?.next_page_token), receivedAt: iso(now), contentHash: hash(JSON.stringify(candles)),
      note: 'Provider-aggregated IEX bars (Alpaca rules): context only, never mixed with Genesis trade-derived bars or used for detection.' };
    if (historyCache.size >= 60) historyCache.delete(historyCache.keys().next().value);
    historyCache.set(key, { at: now, value });
    return value;
  }

  return {
    history,
    historyFrames: Object.keys(EQUITY_HISTORY).map(Number),
    status() {
      const sorted = [...latencies].sort((a, b) => a - b);
      const pct = p => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
      return { ...status, session: sessionAt(clock()), rights: rights(), receiptToEventMs: { samples: sorted.length, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99) },
        basis: 'IEX single venue via Alpaca: a partial view, not the consolidated US market', unitsNote: 'volume in shares on IEX only' };
    },
    instruments,
    // Closed bars for the chart: from the store when retained, else from memory; nothing without display rights.
    // `developing` appends the bar still forming (in memory, labelled developing, never stored as closed evidence).
    bars(instrument, frame, { developing = false, limit = 350 } = {}) {
      if (!instruments.includes(instrument) || !EQUITY_BARS.frames.includes(frame) || !providerRights(ALPACA_SOURCE, 'private_display', instrument).allowed) return [];
      const allowed = rights();
      // The store is authoritative for every bar it holds; bars only in memory (not yet stored, or not retained under
      // storage pressure) are added and labelled retained:false.
      const stored = allowed.retain
        ? db.prepare(`SELECT e.body FROM sentinel_bar_heads b JOIN evidence e ON e.id=b.evidence_id WHERE b.instrument=? AND b.timeframe=?
          AND json_extract(e.body,'$.closed')=1 AND json_extract(e.body,'$.open') IS NOT NULL ORDER BY b.start_ms DESC LIMIT ?`)
          .all(instrument, frame, limit).reverse().map(row => ({ ...JSON.parse(row.body), developing: false, retained: true }))
        : [];
      const memory = allowed.derive ? engine.bars(instrument, frame, { includeDeveloping: true }) : [];
      const known = new Set(stored.map(bar => bar.start_ts));
      const closed = [...stored, ...memory.filter(bar => !bar.developing && !known.has(bar.start_ts)).map(bar => ({ ...bar, retained: false }))]
        .sort((x, y) => x.start_ts - y.start_ts).slice(-limit);
      const forming = developing ? memory.filter(bar => bar.developing).at(-1) : null;
      return forming && (!closed.length || forming.start_ts > closed.at(-1).start_ts) ? [...closed, { ...forming, retained: false }] : closed;
    },
    lastTrade(symbol) { return providerRights(ALPACA_SOURCE, 'private_display', instrumentOf(symbol)).allowed ? engine.lastTrade(symbol) : null; },
    // Test and replay hook: feed one message as if received now.
    ingestForTest: (m, receivedMs, channel = 'STREAM') => record(m, receivedMs, channel),
    ingestQuoteForTest: (q, receivedMs) => recordQuote(q, receivedMs),
    step: (nowMs = clock()) => step(nowMs),
    restoreForTest: nowMs => restore(nowMs),
    engineStats: () => engine.stats(),
    async run(signal) {
      let backoff = 2000;
      const restoreNow = clock();
      const timer = timers.setInterval(() => { try { step(clock()); } catch (error) { status.code = 'STEP_FAILED'; console.error('Alpaca step failed:', error.message); } }, W.flushMs);
      const healthTimer = timers.setInterval(() => { try { health(clock()); } catch { /* next pass */ } }, W.healthMs);
      const pruneTimer = timers.setInterval(() => {
        const now = clock();
        engine.prune(now);
        for (const key of bucketBatches.keys()) if (Number(key.slice(key.indexOf('|') + 1)) < now - EQUITY_BARS.windowMs) bucketBatches.delete(key);
      }, W.pruneMs);
      try {
        try { restore(restoreNow); } catch (error) { status.restored = { error: error.message }; }
        try { health(clock()); } catch { /* first sample on the next tick */ }
        while (!signal.aborted) {
          if (!rights().observe) { status.phase = 'RIGHTS_BLOCKED'; await wait(60_000, signal, timers); continue; }
          const credentials = await readAlpacaCredentials(credentialFile);
          if (!credentials.ok) { status.phase = 'CREDENTIALS_UNAVAILABLE'; status.code = credentials.code; await wait(60_000, signal, timers); continue; }
          rest = createAlpacaRest({ credentials, fetchImpl, clock });
          const outcome = await new Promise(resolve => {
            stream = openAlpacaStream({ credentials, symbols, Socket, clock, timers, quotes,
              onMessage: (m, receivedMs) => record(m, receivedMs, 'STREAM'), onQuote: (q, receivedMs) => recordQuote(q, receivedMs),
              onState: event => {
                if (event.phase === 'HEARTBEAT' || event.phase === 'SUBSCRIBED') lastAliveAt = event.at;
                if (event.phase === 'HEARTBEAT') return;
                status.phase = event.phase;
                if (event.code) status.code = event.code;
                if (event.phase === 'SUBSCRIBED') {
                  status.connectedAt = event.at; status.code = null; status.acknowledged = event.acknowledged; status.missing = event.missing; backoff = 2000;
                  if (outageStart !== null) { const from = outageStart; outageStart = null; gap(from, event.at, 'STREAM_DISCONNECTED'); void backfill(from, event.at); }
                }
                if (['DISCONNECTED', 'FAILED', 'STALLED', 'CLOSED'].includes(event.phase)) resolve(event);
              } });
            const abort = () => stream.close();
            signal.addEventListener('abort', abort, { once: true });
            stream.done = () => signal.removeEventListener('abort', abort);
          });
          stream.done?.();
          if (signal.aborted) break;
          // The outage starts when the connection was lost, not at the last trade: a quiet market is not a gap. A silent
          // stall is only detected a heartbeat later, so its outage starts at the last sign of life.
          if (outageStart === null) outageStart = outcome.phase === 'STALLED' ? lastAliveAt ?? outcome.at : outcome.at ?? clock();
          if (outcome.fatal) { status.phase = 'FAILED'; await wait(15 * 60_000, signal, timers); continue; }
          status.reconnects += 1;
          await wait(outcome.connectionLimit ? Math.max(60_000, backoff) : backoff, signal, timers);
          backoff = Math.min(backoff * 2, 5 * 60_000);
        }
      } finally {
        timers.clearInterval(timer); timers.clearInterval(healthTimer); timers.clearInterval(pruneTimer);
        try { flush(clock()); } catch { /* shutting down */ }
      }
    },
  };
}

function wait(ms, signal, timers) {
  return new Promise(resolve => {
    if (signal.aborted) return resolve();
    const t = timers.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { timers.clearTimeout(t); resolve(); }, { once: true });
  });
}
