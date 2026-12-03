import { barsAt } from './bars-at.js';
import { appendEvidence, evidenceId } from './evidence.js';
import { HOST_CLOCK_TOLERANCE_MS } from './clock-tolerance.js';
import { appendRecord, hash, transaction } from './store.js';
import { trackTradeIds } from './trade-continuity.js';
import { appendMarketReceiptBatch } from './market-receipt-chain.js';
import { linkMarketEpisode, recordMarketEvidenceCorrection } from './live-investigations.js';
import { providerRights } from './provider-rights.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';

export const coinbaseSourceId = 'coinbase-exchange-private';
export const sentinelFrames = Object.freeze([15, 60, 300, 900, 3600, 14_400, 86_400, 604_800]);
const rightsProfile = 'coinbase-founder-private-deterministic/1';
const version = 'SentinelTradeBars/4.0';
const compactBarVersion = 'SentinelTradeBars/4.1';
export const compactBarPolicy = 'CLOSED_EVIDENCE_WITH_DEVELOPING_PROJECTION';
const iso = ms => new Date(ms).toISOString();
const weekShiftMs = 3 * 86_400_000;
const fraction = time => (/\.(\d{1,9})Z$/.exec(time)?.[1] ?? '').padEnd(9, '0');
const decimal = value => value.replace(/^0+(?=\d)/, '').replace(/(?:\.0+|(\.\d*?[1-9])0+)$/, '$1');

function bucketStart(eventMs, seconds) {
  const shift = seconds === 604_800 ? weekShiftMs : 0;
  return Math.floor((eventMs + shift) / (seconds * 1000)) * seconds * 1000 - shift;
}

const allowed = instrument => ['observe', 'retain', 'derive', 'private_display']
  .every(purpose => providerRights(coinbaseSourceId, purpose, instrument).allowed);

// Host clock uncertainty: a source time up to the shared bound ahead of this host's receipt clock is accepted (the same
// bound as equities and the evidence store, see clock-tolerance.js); anything further ahead is still rejected.
export const COINBASE_FUTURE_TOLERANCE_MS = HOST_CLOCK_TOLERANCE_MS;
export function normalizeCoinbaseTrade(row, product, receivedMs, channel) {
  if (!SENTINEL_PRODUCTS.includes(product) || !Number.isSafeInteger(receivedMs) ||
      !['REST_TRADES', 'WS_MATCHES'].includes(channel) ||
      (channel === 'WS_MATCHES' && row.product_id !== product)) return null;
  const eventMs = Date.parse(row.time);
  if (typeof row.time !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(row.time) ||
      !Number.isSafeInteger(eventMs) ||
      eventMs > receivedMs + COINBASE_FUTURE_TOLERANCE_MS || receivedMs - eventMs > (channel === 'REST_TRADES' ? 600_000 : 30_000)) return null;
  const numeric = value => typeof value === 'string' && /^\d{1,18}(\.\d{1,12})?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0;
  if (!Number.isSafeInteger(row.trade_id) || row.trade_id < 1 || !numeric(row.price) || !numeric(row.size) ||
      (channel === 'WS_MATCHES' && (!Number.isSafeInteger(row.sequence) || row.sequence < 1))) return null;
  // Order flow (sweep 2): Coinbase's `side` is the resting (maker) order's side, so the aggressor is the opposite side. Kept
  // only when it is exactly 'buy' or 'sell'; the taker order id (matches channel only) groups the fills of one aggressive
  // order. Anything else stays null: an unknown side is never guessed.
  const makerSide = row.side === 'buy' || row.side === 'sell' ? row.side : null;
  const takerOrderId = channel === 'WS_MATCHES' && typeof row.taker_order_id === 'string' && /^[0-9a-f-]{8,64}$/i.test(row.taker_order_id) ? row.taker_order_id : null;
  return { product, eventMs, sourceTime: row.time, receivedMs, id: row.trade_id, sequence: row.sequence ?? null,
    price: row.price, size: row.size, channel, basis: 'TRADE_LAST',
    // Present only when sent, so a trade without them keeps its exact earlier evidence bytes (golden run unchanged).
    ...(makerSide ? { makerSide, aggressor: makerSide === 'buy' ? 'SELL' : 'BUY' } : {}), ...(takerOrderId ? { takerOrderId } : {}) };
}

const sizeUnits = size => {
  const [integer, fractional = ''] = size.split('.');
  return BigInt(integer + fractional.padEnd(12, '0'));
};
const sortKey = edge => [edge.eventMs, edge.subMilli.padEnd(9, '0'), edge.tradeId];
function compareEdges(left, right) {
  const [leftMs, leftSub, leftId] = sortKey(left);
  const [rightMs, rightSub, rightId] = sortKey(right);
  return leftMs - rightMs || leftSub.localeCompare(rightSub) || leftId - rightId;
}

function receiptWindow(prior, trades) {
  if (!trades.length) return prior ?? null;
  const digest = trades.reduce((previous, { id }) => hash(JSON.stringify([previous, id])), prior?.digest ?? null);
  return {
    first: prior?.first ?? trades[0].id,
    last: trades.at(-1).id,
    count: (prior?.count ?? 0) + trades.length,
    digest,
  };
}

function reviseBar(db, product, seconds, startMs, processedMs, watermark, previous, trades, batchId) {
  const args = [product, seconds, startMs];
  const developing = batchId && db.prepare(`SELECT body FROM sentinel_developing_bars
    WHERE instrument=? AND timeframe=? AND start_ms=?`).get(...args);
  const previousBody = developing?.body ?? previous?.body;
  const prior = previousBody ? JSON.parse(previousBody) : null;
  const edges = trades.map(({ trade, id }) => ({
    id, tradeId: trade.id, eventMs: trade.eventMs, subMilli: /\.(\d+)Z$/.exec(trade.sourceTime)?.[1] ?? '',
    price: Number(trade.price),
  })).sort(compareEdges);
  const closed = startMs + seconds * 1000 <= watermark;
  if (!trades.length && (!prior || prior.closed === closed)) return;
  const open = prior?.openEdge && (!edges.length || compareEdges(prior.openEdge, edges[0]) <= 0) ? prior.openEdge : edges[0];
  const close = prior?.closeEdge && (!edges.length || compareEdges(prior.closeEdge, edges.at(-1)) >= 0) ? prior.closeEdge : edges.at(-1);
  const low = Math.min(prior?.low ?? Infinity, ...edges.map(edge => edge.price));
  const high = Math.max(prior?.high ?? -Infinity, ...edges.map(edge => edge.price));
  const volume = trades.reduce((acc, { trade }) => acc + sizeUnits(trade.size), BigInt(prior?.volumeUnits ?? 0));
  const firstId = Math.min(prior?.firstId ?? Infinity, ...edges.map(edge => edge.tradeId));
  const lastId = Math.max(prior?.lastId ?? -Infinity, ...edges.map(edge => edge.tradeId));
  const count = (prior?.count ?? 0) + trades.length;
  const revision = (previous?.revision ?? 0) + 1;
  const quality = lastId - firstId + 1 === count ? 'PROVISIONAL_CONTIGUOUS_IDS' : 'PROVISIONAL_ID_GAP';
  const body = {
    start_ts: startMs / 1000, interval_seconds: seconds, open: open.price, close: close.price,
    openEdge: open, closeEdge: close, firstId, lastId, high, low, volume: Number(volume) / 1e12,
    volumeUnits: volume.toString(), count, quality, closed, revision,
    reason: prior?.closed ? 'LATE_TRADE_CORRECTION' : closed ? 'LATER_TRADE_OBSERVED' : 'DEVELOPING',
  };
  if (batchId) {
    body.receiptWindow = receiptWindow(prior?.receiptWindow, trades);
    if (!closed) {
      db.prepare(`INSERT INTO sentinel_developing_bars VALUES (?,?,?,?)
        ON CONFLICT(instrument,timeframe,start_ms) DO UPDATE SET body=excluded.body`).run(...args, JSON.stringify(body));
      return;
    }
    if (developing) db.prepare(`DELETE FROM sentinel_developing_bars
      WHERE instrument=? AND timeframe=? AND start_ms=?`).run(...args);
  }
  const predecessor = previous ? [previous.evidence_id] : [];
  const lineage = batchId ? [...new Set([batchId, ...predecessor, open.id, close.id])]
    : [...trades.map(item => item.id), ...predecessor];
  const time = iso(processedMs);
  const id = appendEvidence(db, { kind: 'BAR_REVISION', source: coinbaseSourceId, key: [...args, revision],
    instrument: product, eventAt: iso(startMs), receivedAt: time, processedAt: time,
    producerVersion: batchId ? compactBarVersion : version, rightsProfile, lineage, body });
  db.prepare(`INSERT INTO sentinel_bar_heads VALUES (?,?,?,?,?) ON CONFLICT(instrument,timeframe,start_ms)
    DO UPDATE SET revision=excluded.revision,evidence_id=excluded.evidence_id`).run(...args, revision, id);
  return { id, previouslyClosed: Boolean(prior?.closed) };
}

export function verifySentinelBarWindow(db, record) {
  if (record.producer_version !== compactBarVersion) return null;
  const body = JSON.parse(record.body);
  const window = body.receiptWindow;
  if (!window) {
    const legacy = db.prepare(`SELECT 1 FROM evidence WHERE source_id=? AND instrument=? AND kind='BAR_REVISION'
      AND producer_version=? AND event_at=? AND json_extract(body,'$.closed')=0
      AND processed_at<=? AND id IN (SELECT value FROM json_each(?))`).get(
      coinbaseSourceId, record.instrument, version, iso(body.start_ts * 1000), record.processed_at, record.lineage,
    );
    if (!legacy) throw new Error('BAR_RECEIPT_WINDOW_MISSING');
    return 0;
  }
  const endpoint = db.prepare(`SELECT rowid FROM evidence WHERE id=? AND source_id=? AND instrument=?
    AND kind='MARKET_OBSERVATION' AND processed_at<=?`);
  const bounds = [window.first, window.last].map(id =>
    endpoint.get(id, coinbaseSourceId, record.instrument, record.processed_at)?.rowid);
  if (bounds.some(bound => bound === undefined)) throw new Error('BAR_RECEIPT_WINDOW_ENDPOINT');
  const rows = db.prepare(`SELECT id FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'
    AND event_at>=? AND event_at<? AND rowid BETWEEN ? AND ? AND processed_at<=? ORDER BY rowid`)
    .iterate(coinbaseSourceId, record.instrument, iso(body.start_ts * 1000),
      iso((body.start_ts + body.interval_seconds) * 1000), ...bounds, record.processed_at);
  let digest = null, count = 0;
  for (const { id } of rows) {
    digest = hash(JSON.stringify([digest, id]));
    count++;
  }
  if (digest !== window.digest || count !== window.count) throw new Error('BAR_RECEIPT_WINDOW_MISMATCH');
  return count;
}

function agreement(stored, observed) {
  const sameAmounts = decimal(stored.price) === decimal(observed.price) && decimal(stored.size) === decimal(observed.size);
  if (!sameAmounts || stored.eventMs !== observed.eventMs) return 'TRADE_ID_CONFLICT';
  if (fraction(stored.sourceTime) === fraction(observed.sourceTime)) return 'EXACT';
  return stored.channel === observed.channel ? 'TRADE_ID_CONFLICT' : 'TRANSPORT_TIMESTAMP_DISAGREEMENT';
}

function appendRestOverlap(db, product, processedAt, comparisons) {
  if (!comparisons.size) return;
  const items = [...comparisons.values()].sort((a, b) => a.trade.id - b.trade.id);
  const exact = [], timestampDisagreements = [], conflicts = [];
  for (const { trade, outcome } of items) {
    if (outcome === 'EXACT') exact.push(trade.id);
    else if (outcome === 'TRANSPORT_TIMESTAMP_DISAGREEMENT') timestampDisagreements.push(trade.id);
    else conflicts.push(trade.id);
  }
  const endpoints = [...new Set([items[0].id, items.at(-1).id])];
  const sampleHash = hash(JSON.stringify(items.map(item => [item.id, item.trade, item.outcome])));
  appendEvidence(db, {
    kind: 'TRADE_TRANSPORT_CHECK', source: coinbaseSourceId, key: [product, processedAt, sampleHash],
    instrument: product, receivedAt: iso(Math.min(...items.map(item => item.trade.receivedMs))),
    firstKnownAt: processedAt, processedAt, producerVersion: 'CoinbaseTransportOverlap/1', rightsProfile,
    lineage: endpoints, body: { exact, timestampDisagreements, conflicts, compared: items.length, sampleHash },
  });
}

const displacementDetector = 'ADJACENT_CLOSED_MINUTE_DISPLACEMENT';
const rangeDetector = 'VOLUME_SUPPORTED_RANGE_BREAK';
const structuralLookback = 20;
const minuteMs = 60_000;

function recentClosedMinutes(db, product, startMs) {
  return db.prepare(`SELECT b.start_ms,b.evidence_id,e.body FROM sentinel_bar_heads b
    JOIN evidence e ON e.id=b.evidence_id WHERE b.instrument=? AND b.timeframe=60
      AND b.start_ms<=? AND json_extract(e.body,'$.closed')=1 ORDER BY b.start_ms DESC LIMIT ?`)
    .all(product, startMs, structuralLookback + 1)
    .map(row => ({ ...JSON.parse(row.body), startMs: row.start_ms, id: row.evidence_id }));
}

function contiguous(minutes, head) {
  return minutes.length > 1 && minutes[0].startMs === head && minutes.every((bar, index) =>
    bar.quality === 'PROVISIONAL_CONTIGUOUS_IDS' && (index === 0 ||
      minutes[index - 1].startMs - bar.startMs === minuteMs && bar.lastId + 1 === minutes[index - 1].firstId));
}

// Provider descriptor for the shared detectors (issue #105). Coinbase keeps its exact behaviour (golden-tested);
// other venues pass their own source, rights profile, version, contiguity rule and OIB link options.
const COINBASE_MARKET = Object.freeze({ source: coinbaseSourceId, rightsProfile, version, contiguous, link: {} });

function rangeBreak(minutes, startMs, market = COINBASE_MARKET) {
  if (minutes.length !== structuralLookback + 1 || !market.contiguous(minutes, startMs)) return null;
  const [current, ...prior] = minutes;
  const meanVolume = prior.reduce((sum, bar) => sum + bar.volume, 0) / prior.length;
  if (!(meanVolume > 0) || current.volume < 1.5 * meanVolume) return null;
  const high = Math.max(...prior.map(bar => bar.high)), low = Math.min(...prior.map(bar => bar.low));
  const averageTrueRange = prior.slice(0, 14).reduce((sum, bar, index) => {
    const previous = prior[index + 1].close;
    return sum + Math.max(bar.high - bar.low, Math.abs(bar.high - previous), Math.abs(bar.low - previous));
  }, 0) / 14;
  if (averageTrueRange <= 0) return null;
  const margin = averageTrueRange * 0.25;
  const anchor = current.close > high + margin ? high : current.close < low - margin ? low : null;
  if (anchor === null) return null;
  const change = 100 * (current.close / anchor - 1);
  return { detector: rangeDetector, change, anchor, threshold: 100 * margin / anchor, resolve: 0,
    structure: { priorHigh: high, priorLow: low, averageTrueRange, relativeVolume: current.volume / meanVolume, lookback: prior.length } };
}

function openingRule(db, episode, market = COINBASE_MARKET) {
  const originalId = evidenceId('EPISODE_REVISION', market.source, [episode.id, 1]);
  const { body } = db.prepare('SELECT body FROM evidence WHERE id=?').get(originalId) ?? {};
  return body ? JSON.parse(body) : { detector: displacementDetector };
}

function correctEpisodes(db, product, revisedMinutes, receiptAt, market = COINBASE_MARKET) {
  if (!revisedMinutes.size) return;
  const episodes = new Map();
  const find = db.prepare(`SELECT * FROM current_episodes WHERE source_id=? AND instrument=? AND start_at BETWEEN ? AND ?`);
  for (const start of revisedMinutes) {
    for (const episode of find.all(market.source, product, iso(start), iso(start + structuralLookback * minuteMs))) {
      const original = openingRule(db, episode, market);
      if (Date.parse(episode.start_at) <= start + minuteMs || original.detector === rangeDetector) {
        episodes.set(episode.id, { entry: episode, original });
      }
    }
  }
  for (const { entry, original } of episodes.values()) {
    const currentStart = Date.parse(entry.start_at);
    const bars = recentClosedMinutes(db, product, currentStart);
    const [current, before] = bars;
    if (!current || !before) continue;
    const structural = original.detector === rangeDetector;
    const revisedSignal = structural ? rangeBreak(bars, currentStart, market) : null;
    const anchor = structural ? revisedSignal?.anchor ?? entry.start_price : before.close;
    // A minute that lost every price-eligible print (an equity cancel or correction) has no close: the move is
    // no longer supported, and no percentage is invented for it. Coinbase minutes always carry a close.
    const voided = current.close === null || current.close === undefined || anchor === null || anchor === undefined;
    const change = voided ? null : 100 * (current.close / anchor - 1);
    const direction = original.direction ?? (entry.price_change_pct > 0 ? 'UP' : 'DOWN');
    const stillSupported = !voided && (structural ? Boolean(revisedSignal) :
      Math.abs(change) > entry.threshold_pct && market.contiguous(bars.slice(0, 2), currentStart)) &&
      (change > 0 ? 'UP' : 'DOWN') === direction;
    const revision = entry.revision + 1;
    const endAt = entry.end_at ?? (stillSupported ? null : receiptAt);
    const revised = { ...entry, row_id: `${entry.id}:${revision}`, revision, end_at: endAt,
      status: endAt ? 'resolved' : 'active', recorded_at: receiptAt, price_change_pct: voided ? entry.price_change_pct : change,
      start_price: voided ? entry.start_price : anchor, end_price: voided ? entry.end_price : current.close, outbox: 1 };
    appendRecord(db, 'episodes', revised);
    const revisionId = appendEvidence(db, {
      kind: 'EPISODE_REVISION', source: market.source, key: [entry.id, revision], instrument: product,
      eventAt: iso(currentStart + 60_000), receivedAt: receiptAt, processedAt: receiptAt, rightsProfile: market.rightsProfile, producerVersion: market.version,
      lineage: [evidenceId('EPISODE_REVISION', market.source, [entry.id, entry.revision]),
        ...(structural ? bars : bars.slice(0, 2)).map(bar => bar.id)],
      body: { episodeId: entry.id, revision, firstDetectedAtMs: Date.parse(entry.observed_at),
        direction, change, detector: original.detector, structure: revisedSignal?.structure ?? null,
        state: endAt ? 'CORRECTED_CLOSED' : 'CORRECTED_DEVELOPING',
        reason: 'BAR_EVIDENCE_CORRECTION', confirmed: false, mode: 'LIVE_RECONSTRUCTED', ...(voided ? { voidedMinute: true } : {}) },
    });
    appendEvidence(db, { kind: 'NOTIFICATION_INTENT', source: market.source, key: [entry.id, revision], instrument: product,
      receivedAt: receiptAt, processedAt: receiptAt, rightsProfile: market.rightsProfile, producerVersion: market.version, lineage: [revisionId],
      body: { episodeId: entry.id, revision, status: 'LOCAL_ONLY', reason: 'BAR_EVIDENCE_CORRECTION' } });
    recordMarketEvidenceCorrection(db, revised, revisionId, receiptAt, market.link);
  }
}

// S06.02 explicit transitions. Every close names its kind (reversed, subsided, invalidated, expired, split by a
// coverage gap); a reversal links predecessor and successor; a second detector's same-direction signal is merged
// into the evolving episode as a revision instead of opening a duplicate; a continuation after a coverage gap
// opens a new episode linked to the one the gap split. First detection is never moved.
const splitWindowMs = 30 * minuteMs;

function closeEpisode(db, entry, { market = COINBASE_MARKET, product, startMs, receivedAt, lineage, state, reason, transition = null }) {
  const revision = entry.revision + 1;
  appendRecord(db, 'episodes', { ...entry, row_id: `${entry.id}:${revision}`, revision, status: 'resolved',
    recorded_at: receivedAt, end_at: receivedAt, outbox: 0 });
  appendEvidence(db, { kind: 'EPISODE_REVISION', source: market.source,
    key: [entry.id, revision], instrument: product, eventAt: iso(startMs), receivedAt,
    processedAt: receivedAt, rightsProfile: market.rightsProfile, producerVersion: market.version,
    lineage: [evidenceId('EPISODE_REVISION', market.source, [entry.id, entry.revision]), ...lineage],
    body: { episodeId: entry.id, revision, firstDetectedAtMs: Date.parse(entry.observed_at),
      reason, direction: Math.sign(entry.price_change_pct) > 0 ? 'UP' : 'DOWN',
      state, transition, confirmed: false, mode: 'LIVE_RECONSTRUCTED' } });
}

function evaluateClosedMinute(db, product, startMs, triggerId, receivedAt, market = COINBASE_MARKET) {
  const bars = recentClosedMinutes(db, product, startMs);
  const adjacent = bars.slice(0, 2);
  const active = db.prepare(`SELECT * FROM current_episodes WHERE instrument=? AND source_id=? AND status='active'
    ORDER BY observed_at DESC LIMIT 1`).get(product, market.source);
  if (!market.contiguous(adjacent, startMs)) {
    // Split: an episode never bridges a coverage gap.
    if (active && adjacent[0]?.startMs === startMs) {
      closeEpisode(db, active, { market, product, startMs, receivedAt, lineage: [adjacent[0].id, triggerId],
        state: 'SPLIT', reason: 'COVERAGE_GAP', transition: { type: 'SPLIT_BY_COVERAGE_GAP', gapBefore: iso(startMs) } });
    }
    return;
  }
  const [current, previous] = adjacent;
  const displacement = 100 * (current.close / previous.close - 1);
  const signal = Math.abs(displacement) > 2
    ? { detector: displacementDetector, anchor: previous.close, change: displacement, threshold: 2, resolve: 1, structure: null }
    : rangeBreak(bars, startMs, market);
  const rule = active && openingRule(db, active, market);
  const activeSign = active ? Math.sign(active.price_change_pct) : 0;
  const activeRange = rule?.detector === rangeDetector;
  const backThroughAnchor = activeRange && activeSign * (current.close - active.start_price) <= 0;
  const expired = activeRange && startMs - Date.parse(active.start_at) >= 30 * minuteMs;
  const reversed = active && !activeRange && Math.sign(displacement) === -activeSign && Math.abs(displacement) > active.resolve_pct;
  const shouldResolve = active && (activeRange ? backThroughAnchor || expired
    : Math.abs(displacement) <= active.resolve_pct || Math.sign(displacement) !== activeSign);
  const direction = signal ? (signal.change > 0 ? 'UP' : 'DOWN') : null;
  const identity = signal ? [market.source, product, direction, market.version, startMs, ...(signal.detector !== displacementDetector ? [signal.detector] : [])] : null;
  const nextId = identity ? hash(JSON.stringify(identity)) : null;
  const opensOpposite = Boolean(signal && active && shouldResolve && Math.sign(signal.change) === -activeSign);
  if (shouldResolve) {
    const [state, reason] = backThroughAnchor ? ['INVALIDATED', 'CLOSE_BACK_THROUGH_BREAK_ANCHOR']
      : expired ? ['EXPIRED', 'RANGE_EPISODE_TIME_LIMIT']
        : reversed || opensOpposite ? ['REVERSED', 'OPPOSITE_DISPLACEMENT'] : ['SUBSIDED', 'MOVEMENT_SUBSIDED'];
    closeEpisode(db, active, { market, product, startMs, receivedAt, lineage: [...adjacent.map(bar => bar.id), triggerId], state, reason,
      transition: opensOpposite ? { type: 'REVERSED_INTO', episodeId: nextId } : null });
  }
  if (signal && active && !shouldResolve && activeSign === Math.sign(signal.change) && signal.detector !== rule.detector) {
    // Merge: a different detector confirms the same move; record it once on the evolving episode.
    const merged = db.prepare(`SELECT 1 FROM evidence WHERE kind='EPISODE_REVISION' AND source_id=? AND json_extract(body,'$.episodeId')=?
      AND json_extract(body,'$.transition.type')='MERGED_SIGNAL' AND json_extract(body,'$.transition.detector')=?`).get(market.source, active.id, signal.detector);
    if (!merged) {
      const revision = active.revision + 1;
      appendRecord(db, 'episodes', { ...active, row_id: `${active.id}:${revision}`, revision, recorded_at: receivedAt, end_price: current.close, outbox: 0 });
      appendEvidence(db, { kind: 'EPISODE_REVISION', source: market.source, key: [active.id, revision], instrument: product,
        eventAt: iso(startMs + 60_000), receivedAt, processedAt: receivedAt, rightsProfile: market.rightsProfile, producerVersion: market.version,
        lineage: [evidenceId('EPISODE_REVISION', market.source, [active.id, active.revision]), ...adjacent.map(bar => bar.id), triggerId],
        body: { episodeId: active.id, revision, firstDetectedAtMs: Date.parse(active.observed_at), direction: activeSign > 0 ? 'UP' : 'DOWN',
          state: 'DEVELOPING', confirmed: false, mode: 'LIVE_RECONSTRUCTED', reason: 'SECOND_DETECTOR_SAME_DIRECTION',
          transition: { type: 'MERGED_SIGNAL', detector: signal.detector, change: signal.change, structure: signal.structure ?? null } } });
    }
    return;
  }
  if (!signal || active && (!shouldResolve || activeSign === Math.sign(signal.change))) return;
  const { detector, anchor, change, threshold, resolve, structure } = signal;
  const id = nextId;
  const key = [id, 1];
  const episodeAt = iso(startMs + 60_000);
  // Predecessor: the reversed episode, or a same-direction episode split by a coverage gap shortly before.
  const splitFrom = !opensOpposite && db.prepare(`SELECT json_extract(body,'$.episodeId') AS id FROM evidence WHERE kind='EPISODE_REVISION'
    AND source_id=? AND instrument=? AND json_extract(body,'$.state')='SPLIT' AND json_extract(body,'$.direction')=?
    AND first_known_at<=? AND first_known_at>=? ORDER BY first_known_at DESC LIMIT 1`)
    .get(market.source, product, direction, receivedAt, iso(Date.parse(receivedAt) - splitWindowMs));
  const transition = opensOpposite ? { type: 'REVERSAL_OF', episodeId: active.id }
    : splitFrom ? { type: 'CONTINUATION_AFTER_SPLIT', episodeId: splitFrom.id } : null;
  const technical = db.prepare(`SELECT id,body FROM evidence WHERE source_id=? AND instrument=? AND kind='TECHNICAL_OBSERVATION'
    AND event_at <= ? AND first_known_at <= ? AND processed_at <= ?
    ORDER BY event_at DESC, first_known_at DESC LIMIT 1`).get(market.source, product, episodeAt, receivedAt, receivedAt);
  const technicalContext = technical ? JSON.parse(technical.body).marketStructure : null;
  const revisionId = appendEvidence(db, { kind: 'EPISODE_REVISION', source: market.source, key, instrument: product,
    eventAt: episodeAt, receivedAt, processedAt: receivedAt, rightsProfile: market.rightsProfile, producerVersion: market.version,
    lineage: [...(detector === rangeDetector ? bars : adjacent).map(bar => bar.id),
      triggerId, ...(technical ? [technical.id] : [])],
    body: { episodeId: id, revision: 1, firstDetectedAtMs: Date.parse(receivedAt),
      direction, state: 'DEVELOPING', confirmed: false, mode: 'LIVE_RECONSTRUCTED',
      detector, anchor, change, structure, technicalContext, transition } });
  appendRecord(db, 'episodes', { row_id: `${id}:1`, id, revision: 1, recorded_at: receivedAt, observed_at: receivedAt,
    start_at: iso(startMs), end_at: null, status: 'active', source_id: market.source, source_item_id: id,
    instrument: product, price_change_pct: change, start_price: anchor, end_price: current.close,
    threshold_pct: threshold, resolve_pct: resolve, outbox: 1,
    rights_tag: JSON.stringify({ display: true, profile: market.rightsProfile, ai: false }) });
  linkMarketEpisode(db, { ...market.link, ...(market.issuerOf ? { issuer: market.issuerOf(product) } : {}), revisionId, episodeId: id, instrument: product,
    marketAt: episodeAt, receiptAt: receivedAt, technicalContext });
  appendEvidence(db, { kind: 'NOTIFICATION_INTENT', source: market.source, key: [id, 1], instrument: product,
    receivedAt, processedAt: receivedAt, rightsProfile: market.rightsProfile, producerVersion: market.version, lineage: [revisionId],
    body: { episodeId: id, status: 'LOCAL_ONLY', externalDelivery: false } });
}

export function evaluateMarketMinute(db, market, instrument, startMs, triggerId, receivedAt) {
  return transaction(db, () => evaluateClosedMinute(db, instrument, startMs, triggerId, receivedAt, market));
}
export function correctMarketEpisodes(db, market, instrument, revisedMinutes, receiptAt) {
  return transaction(db, () => correctEpisodes(db, instrument, revisedMinutes, receiptAt, market));
}

export function persistSentinelTrades(db, product, trades, processedMs, ownsLease = () => true, {
  legacyReplay = false, beforeReceiptChain = false,
} = {}) {
  if (!allowed(product) || !trades.length || trades.length > 750) return 0;
  if (beforeReceiptChain && !legacyReplay) throw new Error('BAR_POLICY_REQUIRES_RECEIPT_CHAIN');
  return transaction(db, () => {
    if (!ownsLease()) return 0;
    const processedAt = iso(processedMs);
    const latest = db.prepare(`SELECT max(event_at) as event FROM evidence WHERE source_id = ? AND instrument = ?
      AND kind = 'MARKET_OBSERVATION'`).get(coinbaseSourceId, product).event;
    const previousWatermark = latest ? Date.parse(latest) : null;
    let watermark = previousWatermark ?? -Infinity;
    const forward = trades.filter(trade => trade.product === product && trade.receivedMs <= processedMs);
    const affected = new Map(sentinelFrames.map(frame => [frame, new Map()]));
    let triggerId;
    const acceptedTrades = [];
    const comparisons = new Map();
    for (const trade of forward) {
      const id = evidenceId('MARKET_OBSERVATION', coinbaseSourceId, [product, trade.id]);
      const existing = db.prepare('SELECT body FROM evidence WHERE id = ?').get(id);
      if (existing) {
        const old = JSON.parse(existing.body);
        const outcome = agreement(old, trade);
        if (trade.channel === 'REST_TRADES' && old.channel === 'WS_MATCHES' && !legacyReplay) {
          const earlier = comparisons.get(trade.id);
          if (!earlier || earlier.outcome === 'EXACT' || outcome === 'TRADE_ID_CONFLICT') {
            comparisons.set(trade.id, { id, trade, outcome });
          }
        }
        if (outcome !== 'EXACT') {
          const conflict = [id, decimal(trade.price), decimal(trade.size), trade.sourceTime];
          if (!db.prepare('SELECT 1 FROM evidence WHERE id = ?').get(evidenceId('SOURCE_INTEGRITY', coinbaseSourceId, conflict))) {
            appendEvidence(db, { kind: 'SOURCE_INTEGRITY', source: coinbaseSourceId, key: conflict, instrument: product,
              eventAt: iso(trade.eventMs), receivedAt: iso(trade.receivedMs), firstKnownAt: processedAt, processedAt, rightsProfile, producerVersion: version,
              lineage: [id], body: { state: outcome, channel: trade.channel, tradeId: trade.id,
                observedSourceTime: trade.sourceTime, observedPrice: trade.price, observedSize: trade.size } });
          }
        }
        continue;
      }
      const rawId = appendEvidence(db, { kind: 'MARKET_OBSERVATION', source: coinbaseSourceId, key: [product, trade.id],
        instrument: product, eventAt: iso(trade.eventMs), receivedAt: iso(trade.receivedMs), processedAt,
        rightsProfile, producerVersion: version, body: trade });
      for (const seconds of sentinelFrames) {
        const start = bucketStart(trade.eventMs, seconds);
        const buckets = affected.get(seconds);
        if (!buckets.has(start)) buckets.set(start, []);
        buckets.get(start).push({ trade, id: rawId });
      }
      if (trade.eventMs > watermark) {
        watermark = trade.eventMs;
        triggerId = rawId;
      }
      acceptedTrades.push({ id: rawId, trade });
    }
    appendRestOverlap(db, product, processedAt, comparisons);
    if (!acceptedTrades.length) return 0;
    const batchId = beforeReceiptChain ? null :
      appendMarketReceiptBatch(db, coinbaseSourceId, product, rightsProfile, processedAt, acceptedTrades);
    if (!legacyReplay) {
      const policyId = evidenceId('BAR_POLICY', coinbaseSourceId, [product, compactBarPolicy]);
      if (!db.prepare('SELECT 1 FROM evidence WHERE id=?').get(policyId)) {
        appendEvidence(db, {
          kind: 'BAR_POLICY', source: coinbaseSourceId, key: [product, compactBarPolicy], instrument: product,
          receivedAt: processedAt, processedAt, producerVersion: compactBarVersion, rightsProfile,
          lineage: [batchId], body: { policy: compactBarPolicy },
        });
      }
    }
    trackTradeIds(db, product, acceptedTrades, processedAt);
    const lookup = db.prepare(`SELECT b.revision, b.evidence_id, e.body
      FROM sentinel_bar_heads b JOIN evidence e ON e.id = b.evidence_id
      WHERE b.instrument = ? AND b.timeframe = ? AND b.start_ms = ?`);
    const revisedMinutes = new Set();
    for (const [seconds, starts] of affected) {
      const oldStart = previousWatermark === null ? null : bucketStart(previousWatermark, seconds);
      if (oldStart !== null && oldStart + seconds * 1000 <= watermark && !starts.has(oldStart)) starts.set(oldStart, []);
      const ordered = [...starts.keys()].sort((a, b) => a - b);
      for (const start of ordered) {
        const revision = reviseBar(db, product, seconds, start, processedMs, watermark,
          lookup.get(product, seconds, start), starts.get(start), legacyReplay ? null : batchId);
        if (seconds === 60 && revision?.previouslyClosed) revisedMinutes.add(start);
      }
    }
    correctEpisodes(db, product, revisedMinutes, processedAt);
    if (triggerId && previousWatermark !== null && bucketStart(previousWatermark, 60) !== bucketStart(watermark, 60) && forward.some(t => t.channel === 'WS_MATCHES')) {
      // Backfills can repair evidence. Only an observed live transition can open an alert.
      const liveOpen = bucketStart(watermark, 60) - 60_000;
      evaluateClosedMinute(db, product, liveOpen, triggerId, processedAt);
    }
    return acceptedTrades.length;
  });
}

// asOfMs (REPLAY only): the bars known at that moment, from the revision history (radar/bars-at.js); null = now.
export function sentinelMarketView(db, product, seconds, includeLineage = false, limit = 350, asOfMs = null) {
  if (!allowed(product) || !sentinelFrames.includes(seconds)) return [];
  if (asOfMs !== null) {
    return barsAt(db, product, seconds, asOfMs, { limit, includeLineage }).map(({ start_ts, interval_seconds, open, high, low, close, volume, quality, revision, evidenceId: id }) =>
      ({ start_ts, interval_seconds, open, high, low, close, volume, quality, revision, ...(includeLineage ? { evidenceId: id } : {}) }));
  }
  return db.prepare(`SELECT e.id, e.body FROM sentinel_bar_heads b JOIN evidence e ON e.id = b.evidence_id
    WHERE b.instrument = ? AND b.timeframe = ? AND json_extract(e.body, '$.closed') = 1
    ORDER BY b.start_ms DESC LIMIT ?`).all(product, seconds, Math.max(1, Math.min(5000, Math.trunc(limit) || 350))).reverse().map(row => {
      const { start_ts, interval_seconds, open, high, low, close, volume, quality, revision } = JSON.parse(row.body);
      return { start_ts, interval_seconds, open, high, low, close, volume, quality, revision, ...(includeLineage ? { evidenceId: row.id } : {}) };
    });
}
