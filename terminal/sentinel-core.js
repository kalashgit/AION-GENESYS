/**
 * Oracle Sentinel 01 — deterministic, read-only, synthetic/offline core.
 * NOT a live feed, exchange-completeness proof, forecast or trading engine.
 * Caller MUST be a trusted rights/source adapter; untrusted clients cannot supply rights.
 */
export const SENTINEL_PRODUCTS = Object.freeze(['BTC-USD', 'ETH-USD', 'SOL-USD']);
export const SENTINEL_VERSION = 'oracle-sentinel-01.0';
export const BAR_SECONDS = Object.freeze([15, 60, 300, 3600]);
const MAX_TRADES_PER_PRODUCT = 100000; // Explicit fail-closed prototype bound.

function newFeed() {
  return {
    status: 'STARTING', highestTradeId: null, maxSequence: null,
    transportDiscontinuities: 0, gaps: [], tradeById: new Map(),
    bars: new Map(BAR_SECONDS.map(s => [s, new Map()])),
    episodes: [], episodeHistory: [], lastEventAtMs: null, lastReceivedAtMs: null,
    lastHeartbeatAtMs: null, lastHeartbeatTradeId: null,
    rejected: 0, duplicates: 0, corrections: 0
  };
}

export function createSentinelState() {
  return {
    version: SENTINEL_VERSION,
    feeds: new Map(SENTINEL_PRODUCTS.map(p => [p, newFeed()])),
    tradingAuthorized: false, aiInferenceAuthorized: false
  };
}

function requireReceipt(r) {
  if (!r || r.provider !== 'COINBASE_EXCHANGE' ||
      !SENTINEL_PRODUCTS.includes(r.product) || r.priceBasis !== 'TRADE_LAST' ||
      !['TRADE', 'HEARTBEAT'].includes(r.kind) ||
      !Number.isSafeInteger(r.receivedAtMs) || r.receivedAtMs < 0 ||
      !r.rights || r.rights.observation !== 'ALLOW' ||
      typeof r.rights.profileId !== 'string' || !r.rights.profileId.trim()) {
    throw new Error('REJECTED_SOURCE_OR_RIGHTS');
  }
  if (r.sequence != null && (!Number.isSafeInteger(r.sequence) || r.sequence < 0)) {
    throw new Error('REJECTED_TRANSPORT_SEQUENCE');
  }
  if (r.kind === 'TRADE') {
    if (!Number.isSafeInteger(r.tradeId) || r.tradeId < 1 ||
        !Number.isSafeInteger(r.eventAtMs) || r.eventAtMs < 0 ||
        r.eventAtMs > r.receivedAtMs + 30000 ||
        !Number.isFinite(r.price) || r.price <= 0 ||
        !Number.isFinite(r.size) || r.size <= 0) {
      throw new Error('REJECTED_TRADE_FACT');
    }
  } else if (!Number.isSafeInteger(r.lastTradeId) || r.lastTradeId < 0) {
    throw new Error('REJECTED_HEARTBEAT');
  }
}

function addGap(feed, from, to) {
  if (from > to) return;
  const ranges = [...feed.gaps, { from, to }].sort((a,b) => a.from - b.from);
  const merged = [];
  for (const g of ranges) {
    const last = merged.at(-1);
    if (last && g.from <= last.to + 1) last.to = Math.max(last.to, g.to);
    else merged.push({ ...g });
  }
  feed.gaps = merged;
}
function coverGap(feed, tradeId) {
  feed.gaps = feed.gaps.flatMap(g => {
    if (tradeId < g.from || tradeId > g.to) return [g];
    return [
      ...(tradeId > g.from ? [{ from: g.from, to: tradeId - 1 }] : []),
      ...(tradeId < g.to ? [{ from: tradeId + 1, to: g.to }] : [])
    ];
  });
}
function updateTransport(feed, seq) {
  if (seq == null) return;
  // Coinbase product sequence != trade ID. Missing sequence values on filtered
  // channels are NOT proof of missing trades; only an uncertainty counter.
  if (feed.maxSequence !== null && seq > feed.maxSequence + 1) {
    feed.transportDiscontinuities += 1;
  }
  feed.maxSequence = Math.max(feed.maxSequence ?? seq, seq);
}
function computeBar(bucket) {
  const ordered = [...bucket.trades].sort((a,b) => a.eventAtMs - b.eventAtMs || a.tradeId - b.tradeId);
  const first = ordered[0], last = ordered.at(-1);
  const high = ordered.reduce((n,t) => Math.max(n,t.price), -Infinity);
  const low = ordered.reduce((n,t) => Math.min(n,t.price), Infinity);
  return {
    t: bucket.t, o: first.price, h: high,
    l: low, c: last.price,
    v: ordered.reduce((v,t) => v + t.size, 0),
    firstTradeId: first.tradeId, lastTradeId: last.tradeId,
    tradeCount: ordered.length, revision: bucket.revision,
    closedByLaterEvent: bucket.closedByLaterEvent,
    quality: 'PROVISIONAL_NOT_RECONCILED'
  };
}
function addBarRevision(bucket, reason) {
  bucket.revision += 1;
  bucket.history.push({ reason, ...computeBar(bucket) });
}
function updateBars(feed, trade) {
  for (const seconds of BAR_SECONDS) {
    const duration = seconds * 1000;
    const buckets = feed.bars.get(seconds);
    const start = Math.floor(trade.eventAtMs / duration) * duration;
    // An event-time advance closes prior buckets only provisionally; no
    // exchange-source coverage is implied by elapsed time.
    for (const b of buckets.values()) {
      if (!b.closedByLaterEvent && b.t + duration <= trade.eventAtMs) {
        b.closedByLaterEvent = true;
        addBarRevision(b, 'LATER_EVENT_OBSERVED');
      }
    }
    let b = buckets.get(start);
    if (!b) {
      b = { t: start, trades: [], revision: 0, history: [], closedByLaterEvent: false };
      buckets.set(start, b);
    }
    const previouslyClosed = b.closedByLaterEvent;
    b.trades.push(trade);
    if (previouslyClosed) {
      feed.corrections += 1;
      addBarRevision(b, 'LATE_TRADE_CORRECTION');
    }
  }
}
function median(xs) {
  if (!xs.length) return 0;
  const a = [...xs].sort((a,b) => a-b), i = Math.floor(a.length/2);
  return a.length % 2 ? a[i] : (a[i-1]+a[i])/2;
}
function recordEpisode(feed, episode, reason) {
  feed.episodeHistory.push({
    id:episode.id, revision:episode.revision, reason, state:episode.state,
    sourceQuality:episode.sourceQuality, firstDetectedAtMs:episode.firstDetectedAtMs,
    lastChangedAtMs:episode.lastChangedAtMs,
    evidenceTradeIds:[...episode.evidenceTradeIds]
  });
}
function propagateQuality(feed, receivedAtMs) {
  for (const episode of feed.episodes) {
    if (['CLOSED','INVALIDATED'].includes(episode.state)) continue;
    if (episode.sourceQuality !== feed.status) {
      episode.revision += 1;
      episode.sourceQuality = feed.status;
      episode.lastChangedAtMs = receivedAtMs;
      recordEpisode(feed, episode, 'SOURCE_QUALITY_CHANGED');
    }
  }
}
function episodeFromTrade(feed, product, trade, receivedAtMs) {
  const currentStart = Math.floor(trade.eventAtMs / 15000) * 15000;
  const prior = [...feed.bars.get(15).values()]
    .filter(b => b.t < currentStart && b.closedByLaterEvent)
    .sort((a,b) => a.t - b.t).slice(-60).map(computeBar);
  if (prior.length < 12) return null;
  const high = Math.max(...prior.map(b => b.h));
  const low = Math.min(...prior.map(b => b.l));
  const returns = prior.slice(1).map((b,i) => 100 * Math.abs(b.c/prior[i].c - 1));
  const thresholdPct = Math.max(0.75, 6 * median(returns));
  const upPct = 100 * (trade.price/high - 1);
  const downPct = 100 * (1 - trade.price/low);
  const direction = upPct >= thresholdPct ? 'UP' : downPct >= thresholdPct ? 'DOWN' : null;
  if (!direction) return null;
  const movePct = direction === 'UP' ? upPct : downPct;
  const previous = [...feed.episodes].reverse().find(e =>
    e.direction === direction && e.state !== 'INVALIDATED' &&
    trade.eventAtMs >= e.lastEventAtMs &&
    trade.eventAtMs - e.lastEventAtMs <= 20*60*1000
  );
  const sourceQuality = feed.gaps.length ? 'GAP_OPEN' : 'LIVE_UNVERIFIED';
  if (previous) {
    // Do not create an episode revision for every trade in a burst.
    if (movePct <= previous.peakMovePct + 0.10 &&
        receivedAtMs - previous.lastChangedAtMs < 15000) return null;
    previous.revision += 1;
    previous.lastEventAtMs = trade.eventAtMs;
    previous.lastChangedAtMs = receivedAtMs;
    previous.peakMovePct = Math.max(previous.peakMovePct, movePct);
    previous.evidenceTradeIds = [...previous.evidenceTradeIds, trade.tradeId].slice(-20);
    previous.sourceQuality = sourceQuality;
    previous.state = movePct >= 2*thresholdPct ? 'DEVELOPING' : 'WATCHING';
    recordEpisode(feed, previous, 'NEW_EXTREME');
    return { ...previous, evidenceTradeIds: [...previous.evidenceTradeIds] };
  }
  const opposed = [...feed.episodes].reverse().find(e =>
    e.direction !== direction && !['INVALIDATED','CLOSED'].includes(e.state) &&
    trade.eventAtMs >= e.lastEventAtMs &&
    trade.eventAtMs - e.lastEventAtMs <= 20*60*1000
  );
  if (opposed) {
    opposed.state = 'INVALIDATED';
    opposed.revision += 1;
    opposed.invalidationReason = 'OPPOSING_STRUCTURAL_BREAK';
    opposed.lastChangedAtMs = receivedAtMs;
    recordEpisode(feed, opposed, 'OPPOSING_STRUCTURAL_BREAK');
  }
  const episode = {
    id: product + '/' + direction + '/' + trade.tradeId + '/' + SENTINEL_VERSION,
    revision: 1, product, venue: 'COINBASE_EXCHANGE', priceBasis: 'TRADE_LAST',
    direction, state: movePct >= 2*thresholdPct ? 'DEVELOPING' : 'WATCHING',
    sourceQuality, firstEventAtMs: trade.eventAtMs,
    firstDetectedAtMs: receivedAtMs, lastEventAtMs: trade.eventAtMs,
    lastChangedAtMs: receivedAtMs, thresholdPct, peakMovePct: movePct,
    evidenceTradeIds: [trade.tradeId], opposedEpisodeId: opposed?.id ?? null,
    confirmed: false, forecast: null, tradingAuthorized: false
  };
  feed.episodes.push(episode);
  recordEpisode(feed, episode, 'FIRST_QUALIFYING_OBSERVATION');
  return { ...episode, evidenceTradeIds: [...episode.evidenceTradeIds] };
}

/** Ingest an already authorized, trusted adapter receipt. Never called from a browser. */
export function ingestSentinelReceipt(state, r) {
  requireReceipt(r);
  if (!state || state.version !== SENTINEL_VERSION) throw new Error('REJECTED_STATE');
  const feed = state.feeds.get(r.product);
  updateTransport(feed, r.sequence);
  feed.lastReceivedAtMs = Math.max(feed.lastReceivedAtMs ?? 0, r.receivedAtMs);
  if (r.kind === 'HEARTBEAT') {
    feed.lastHeartbeatAtMs = r.receivedAtMs;
    feed.lastHeartbeatTradeId = r.lastTradeId;
    if (feed.highestTradeId !== null && r.lastTradeId > feed.highestTradeId) {
      addGap(feed, feed.highestTradeId + 1, r.lastTradeId);
    }
    feed.status = feed.gaps.length ? 'GAP_OPEN' : 'LIVE_UNVERIFIED';
    propagateQuality(feed, r.receivedAtMs);
    return { result: 'HEARTBEAT', sourceQuality: feed.status, episode: null };
  }
  const trade = { tradeId:r.tradeId, eventAtMs:r.eventAtMs, price:r.price, size:r.size };
  const existing = feed.tradeById.get(trade.tradeId);
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(trade)) {
      feed.status = 'QUARANTINED';
      propagateQuality(feed, r.receivedAtMs);
      feed.rejected += 1;
      return { result:'CONFLICT_QUARANTINED', sourceQuality:feed.status, episode:null };
    }
    feed.duplicates += 1;
    return { result:'DUPLICATE', sourceQuality:feed.status, episode:null };
  }
  if (feed.tradeById.size >= MAX_TRADES_PER_PRODUCT) {
    feed.status = 'CAPACITY_BLOCKED';
    throw new Error('CAPACITY_BLOCKED_NEEDS_DURABLE_STREAMING_ENGINE');
  }
  const late = (feed.lastEventAtMs !== null && trade.eventAtMs < feed.lastEventAtMs) ||
    (feed.highestTradeId !== null && trade.tradeId < feed.highestTradeId);
  if (feed.highestTradeId !== null && trade.tradeId > feed.highestTradeId + 1) {
    addGap(feed, feed.highestTradeId + 1, trade.tradeId - 1);
  }
  feed.highestTradeId = Math.max(feed.highestTradeId ?? trade.tradeId, trade.tradeId);
  coverGap(feed, trade.tradeId);
  feed.tradeById.set(trade.tradeId, trade);
  updateBars(feed, trade);
  feed.lastEventAtMs = Math.max(feed.lastEventAtMs ?? trade.eventAtMs, trade.eventAtMs);
  feed.status = feed.gaps.length ? 'GAP_OPEN' : 'LIVE_UNVERIFIED';
  propagateQuality(feed, r.receivedAtMs);
  // A late backfill may correct past bars but may NEVER backdate a live alert.
  const episode = late ? null : episodeFromTrade(feed, r.product, trade, r.receivedAtMs);
  return { result:late ? 'LATE_CORRECTION' : 'ACCEPTED', sourceQuality:feed.status, episode };
}

export function sentinelSnapshot(state, asOfMs) {
  if (!Number.isSafeInteger(asOfMs)) throw new Error('REJECTED_ASOF');
  if ([...state.feeds.values()].some(f => f.lastReceivedAtMs !== null && f.lastReceivedAtMs > asOfMs)) {
    throw new Error('REJECTED_ASOF_BEFORE_RECEIPT_REPLAY_PREFIX_REQUIRED');
  }
  return {
    version:state.version, tradingAuthorized:false, aiInferenceAuthorized:false,
    feeds:SENTINEL_PRODUCTS.map(product => {
      const f = state.feeds.get(product);
      const transportStale = f.lastReceivedAtMs !== null && asOfMs - f.lastReceivedAtMs > 120000;
      const marketActivityLagged = f.lastEventAtMs !== null && asOfMs - f.lastEventAtMs > 120000;
      const quietExplainedByHeartbeat = f.lastHeartbeatAtMs !== null &&
        asOfMs - f.lastHeartbeatAtMs <= 120000 &&
        f.lastHeartbeatTradeId === f.highestTradeId && f.gaps.length === 0;
      const eventLagged = marketActivityLagged && !quietExplainedByHeartbeat;
      const quality = ['QUARANTINED','CAPACITY_BLOCKED'].includes(f.status) ? f.status :
        transportStale ? 'STALE' : eventLagged ? 'EVENT_LAGGED' : f.status;
      return {
        product, sourceQuality:quality, transportStale, marketActivityLagged,
        quietExplainedByHeartbeat,
        highestTradeId:f.highestTradeId, transportDiscontinuities:f.transportDiscontinuities,
        gaps:f.gaps.map(g => ({...g})), tradeCount:f.tradeById.size,
        duplicates:f.duplicates, rejected:f.rejected, corrections:f.corrections,
        episodes:f.episodes.map(e => ({...e, sourceQuality:quality,
          evidenceTradeIds:[...e.evidenceTradeIds]})),
        episodeHistory:f.episodeHistory.map(e => ({...e, evidenceTradeIds:[...e.evidenceTradeIds]})),
        bars:Object.fromEntries(BAR_SECONDS.map(s => [
          String(s), [...f.bars.get(s).values()].sort((a,b)=>a.t-b.t)
            .slice(-30).map(b => ({...computeBar(b), history:b.history.map(h=>({...h}))}))
        ]))
      };
    })
  };
}
