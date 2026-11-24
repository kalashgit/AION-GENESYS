import {
  createSentinelState, ingestSentinelReceipt, sentinelSnapshot, SENTINEL_VERSION,
} from '../terminal/sentinel-core.js';
import { appendEvidence, evidenceByKind, evidenceId, ownedRightsProfile } from './evidence.js';
import { marketContext } from './market-context.js';
import { nowISO, transaction } from './store.js';

const source = 'owned-synthetic-btc-trades';
const instrument = 'BTC-USD';
const originMs = Date.parse('2026-01-01T00:00:00Z');
const asISO = ms => new Date(ms).toISOString();

// Port of Sentinel #92's owned synthetic breakout corpus. The provider value
// is the detector's adapter protocol, while the journaled source stays owned.
export function sentinelFixtureReceipts() {
  const prefix = Array.from({ length: 15 }, (_, index) => {
    const tradeId = index + 1;
    const eventAtMs = originMs + tradeId * 15_000;
    return { tradeId, eventAtMs, receivedAtMs: eventAtMs + 100, price: tradeId === 15 ? 103 : 100, size: 1 };
  });
  const lateEvent = originMs + 239_000;
  const laterEvent = originMs + 17 * 15_000;
  return [...prefix,
    { tradeId: 17, eventAtMs: laterEvent, receivedAtMs: laterEvent + 100, price: 103, size: 1 },
    { tradeId: 16, eventAtMs: lateEvent, receivedAtMs: laterEvent + 200, price: 102, size: 1 },
  ];
}

export function persistSentinelFixture(db, fixtureCutoffMs, processedAt = nowISO()) {
  const fixture = sentinelFixtureReceipts();
  const state = createSentinelState();
  return transaction(db, () => {
    appendEvidence(db, { kind: 'RIGHTS_DECISION', source, key: ownedRightsProfile, instrument,
      receivedAt: asISO(originMs), processedAt, producerVersion: 'owned-fixture/1',
      body: { allow: ['observe', 'retain', 'derive', 'private_display'], deny: ['ai', 'train', 'redistribute', 'broker_write'] } });
    const tradeEvidence = new Map();
    let previousQuality;
    for (const trade of fixture) {
      if (trade.receivedAtMs > fixtureCutoffMs) break;
      const epoch = { eventAt: asISO(trade.eventAtMs), receivedAt: asISO(trade.receivedAtMs), processedAt };
      const raw = appendEvidence(db, { kind: 'RAW_OBSERVATION', source, key: trade.tradeId, instrument, ...epoch,
        producerVersion: 'owned-fixture/1',
        lineage: [evidenceId('RIGHTS_DECISION', source, ownedRightsProfile)], body: trade });
      const outcome = ingestSentinelReceipt(state, {
        ...trade, provider: 'COINBASE_EXCHANGE', product: instrument, priceBasis: 'TRADE_LAST',
        kind: 'TRADE', sequence: trade.tradeId, rights: { profileId: ownedRightsProfile, observation: 'ALLOW' },
      });
      const accepted = appendEvidence(db, { kind: 'MARKET_OBSERVATION', source, key: trade.tradeId, instrument, ...epoch,
        producerVersion: SENTINEL_VERSION, lineage: [raw],
        body: { ...trade, result: outcome.result, basis: 'SYNTHETIC_TRADE_LAST' } });
      tradeEvidence.set(trade.tradeId, accepted);
      if (outcome.sourceQuality !== previousQuality || outcome.result === 'LATE_CORRECTION') {
        const feed = state.feeds.get(instrument);
        appendEvidence(db, { kind: 'SOURCE_INTEGRITY', source, key: trade.tradeId, instrument, ...epoch,
          producerVersion: SENTINEL_VERSION, lineage: [accepted],
          body: { result: outcome.result, tradeGaps: feed.gaps,
            transportDiscontinuities: feed.transportDiscontinuities,
            sourceQuality: outcome.sourceQuality === 'LIVE_UNVERIFIED' ? 'SYNTHETIC' : outcome.sourceQuality } });
        previousQuality = outcome.sourceQuality;
      }
      if (outcome.result === 'LATE_CORRECTION') {
        const corrected = sentinelSnapshot(state, trade.receivedAtMs).feeds.find(feed => feed.product === instrument);
        for (const [seconds, bars] of Object.entries(corrected.bars)) {
          const startMs = Math.floor(trade.eventAtMs / (Number(seconds) * 1000)) * Number(seconds) * 1000;
          const bar = bars.find(item => item.t === startMs);
          if (bar?.history.at(-1)?.reason !== 'LATE_TRADE_CORRECTION') continue;
          appendEvidence(db, { kind: 'MARKET_CORRECTION', source, key: [trade.tradeId, seconds], instrument, ...epoch,
            producerVersion: SENTINEL_VERSION, lineage: [accepted],
            body: { timeframeSeconds: Number(seconds), revisedBar: bar.history.at(-1) } });
        }
      }
    }
    const feed = sentinelSnapshot(state, fixtureCutoffMs).feeds.find(feed => feed.product === instrument);
    const last = fixture.findLast(trade => tradeEvidence.has(trade.tradeId));
    if (last) appendEvidence(db, { kind: 'MARKET_CONTEXT', source, key: ['timeframe-summary', last.tradeId],
      instrument, eventAt: asISO(last.eventAtMs), receivedAt: asISO(last.receivedAtMs), processedAt,
      producerVersion: 'SentinelContext/1', lineage: [...tradeEvidence.values()],
      body: { timeframes: marketContext(feed.bars), sentiment: 'UNAVAILABLE', predictiveValidity: 'NOT_MEASURED' } });
    for (const revision of feed.episodeHistory) {
      const { id, revision: version, firstDetectedAtMs, lastChangedAtMs, evidenceTradeIds, reason, state } = revision;
      const key = [id, version];
      const episode = feed.episodes.find(episode => episode.id === id);
      const changed = asISO(lastChangedAtMs);
      const lineage = evidenceTradeIds.map(tradeId => tradeEvidence.get(tradeId));
      if (version > 1) lineage.push(evidenceId('EPISODE_REVISION', source, [id, version - 1]));
      const revisionId = appendEvidence(db, { kind: 'EPISODE_REVISION', source, key, instrument,
        eventAt: asISO(episode.firstEventAtMs), receivedAt: changed, processedAt,
        producerVersion: SENTINEL_VERSION, lineage,
        body: { episodeId: id, revision: version, firstDetectedAtMs, lastChangedAtMs, direction: episode.direction,
          reason, state, confirmed: false, opposedEpisodeId: episode.opposedEpisodeId, mode: 'SYNTHETIC',
          sourceQuality: revision.sourceQuality === 'LIVE_UNVERIFIED' ? 'SYNTHETIC' : revision.sourceQuality } });
      if (version === 1) appendEvidence(db, { kind: 'NOTIFICATION_INTENT', source, key: id, instrument,
        receivedAt: changed, processedAt, producerVersion: SENTINEL_VERSION, lineage: [revisionId],
        body: { episodeId: id, status: 'LOCAL_ONLY', externalDelivery: false } });
    }
  });
}

export function sentinelEvidence(db, cutoffMs) {
  return evidenceByKind(db, 'EPISODE_REVISION', asISO(cutoffMs));
}
