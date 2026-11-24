import { appendEvidence, evidenceId } from './evidence.js';
import { linkMarketEpisode } from './live-investigations.js';
import { appendRecord, hash, transaction } from './store.js';

export const brokerEvidenceSource = 'etoro-private-quotes';
export const brokerRightsProfile = 'etoro-private-deterministic-quotes/1';
const version = 'SentinelBrokerQuoteObservation/1';
const maxAgeMs = 60_000;
const thresholdPct = 2;

export function brokerAsset(symbol, additionalId) {
  if (additionalId) return `ETORO-${additionalId}`;
  return ['BTC', 'ETH', 'SOL'].includes(symbol) ? symbol + '-USD' : symbol;
}

export function persistBrokerQuotes(db, quotes, { enabled, receivedAt }) {
  if (!enabled) return 0;
  const receiptMs = Date.parse(receivedAt);
  if (!Number.isFinite(receiptMs) || quotes.length > 100) return 0;
  const latest = db.prepare(`SELECT id,body,event_at FROM evidence WHERE kind='BROKER_QUOTE' AND source_id=?
    AND instrument=? ORDER BY event_at DESC,first_known_at DESC,rowid DESC LIMIT 1`);
  const has = db.prepare('SELECT 1 FROM evidence WHERE id=?');
  const active = db.prepare(`SELECT * FROM current_episodes WHERE source_id=? AND instrument=? AND status='active'
    ORDER BY observed_at DESC LIMIT 1`);

  return transaction(db, () => {
    let added = 0;
    for (const quote of quotes) {
      const event = Date.parse(quote.sourceAt);
      if (!Number.isSafeInteger(quote.id) || quote.id <= 0 ||
        !(quote.additional ? /^[\p{L}\p{N} ._^+/:=-]{1,24}$/u : /^[A-Z0-9_-]{1,20}$/).test(quote.symbol) ||
        !Number.isFinite(event) || event > receiptMs || receiptMs - event > maxAgeMs ||
        !Number.isFinite(quote.bid) || !Number.isFinite(quote.ask) || quote.bid <= 0 || quote.ask < quote.bid) continue;
      const instrument = brokerAsset(quote.symbol, quote.additional ? quote.id : null);
      const key = [quote.id, quote.sourceAt, quote.bid, quote.ask];
      const id = evidenceId('BROKER_QUOTE', brokerEvidenceSource, key);
      if (has.get(id)) continue;
      const previous = latest.get(brokerEvidenceSource, instrument);
      const old = previous && JSON.parse(previous.body);
      if (old && old.instrumentId !== quote.id) continue;
      const correction = previous?.event_at === quote.sourceAt;
      const receiptId = appendEvidence(db, { kind: 'BROKER_QUOTE', source: brokerEvidenceSource, key, instrument, eventAt: quote.sourceAt,
        receivedAt, processedAt: receivedAt, producerVersion: version, rightsProfile: brokerRightsProfile,
        lineage: correction ? [previous.id] : [], body: {
          instrumentId: quote.id, symbol: quote.symbol, brokerProductType: quote.type,
          priceBasis: 'BROKER_BID_ASK', bid: quote.bid, ask: quote.ask, spread: quote.ask - quote.bid,
          transport: quote.transport ?? null, providerRateId: quote.providerRateId ?? null,
          quality: 'SAMPLED_QUOTE', corrected: correction,
        } });
      added++;
      if (!previous || event <= Date.parse(previous.event_at) || event - Date.parse(previous.event_at) > maxAgeMs) continue;
      const change = 100 * (quote.bid / old.bid - 1);
      const open = active.get(brokerEvidenceSource, instrument);
      let resolved = false;
      if (open && (Math.abs(change) <= 1 || Math.sign(change) !== Math.sign(open.price_change_pct))) {
        const revision = open.revision + 1;
        appendRecord(db, 'episodes', { ...open, row_id: `${open.id}:${revision}`, revision,
          recorded_at: receivedAt, status: 'resolved', end_at: receivedAt, outbox: 0 });
        appendEvidence(db, {
          kind: 'EPISODE_REVISION', source: brokerEvidenceSource, key: [open.id, revision], instrument,
          eventAt: quote.sourceAt, receivedAt, processedAt: receivedAt, producerVersion: version, rightsProfile: brokerRightsProfile,
          lineage: [evidenceId('EPISODE_REVISION', brokerEvidenceSource, [open.id, open.revision]), receiptId],
          body: { episodeId: open.id, revision, firstDetectedAtMs: Date.parse(open.observed_at), confirmed: false,
            mode: 'READ_ONLY_BROKER', reason: 'SUBSEQUENT_BID_MOVE_SUBSIDED_OR_CHANGED_DIRECTION', state: 'RESOLVED',
            direction: Math.sign(open.price_change_pct) > 0 ? 'UP' : 'DOWN', basis: 'ETORO_BID' },
        });
        resolved = true;
      }
      if (Math.abs(change) <= thresholdPct || open && (!resolved || Math.sign(change) === Math.sign(open.price_change_pct))) continue;
      const direction = change > 0 ? 'UP' : 'DOWN';
      const episodeId = hash(JSON.stringify([brokerEvidenceSource, quote.id, quote.sourceAt, direction, version]));
      const revisionId = appendEvidence(db, { kind: 'EPISODE_REVISION', source: brokerEvidenceSource, key: [episodeId, 1], instrument,
        eventAt: quote.sourceAt, receivedAt, processedAt: receivedAt, producerVersion: version, rightsProfile: brokerRightsProfile,
        lineage: [previous.id, receiptId], body: {
          episodeId, revision: 1, firstDetectedAtMs: receiptMs, direction, state: 'DEVELOPING', confirmed: false,
          change, mode: 'READ_ONLY_BROKER', detector: 'CONSECUTIVE_SAMPLED_BID_DISPLACEMENT', basis: 'ETORO_BID',
        } });
      appendRecord(db, 'episodes', { row_id: `${episodeId}:1`, id: episodeId, revision: 1, recorded_at: receivedAt,
        observed_at: receivedAt, start_at: previous.event_at, end_at: null, status: 'active', source_id: brokerEvidenceSource,
        source_item_id: episodeId, instrument, price_change_pct: change, start_price: old.bid,
        end_price: quote.bid, threshold_pct: thresholdPct, resolve_pct: 1, outbox: 1,
        rights_tag: JSON.stringify({ display: true, profile: brokerRightsProfile, ai: false }) });
      linkMarketEpisode(db, { revisionId, episodeId, instrument, marketAt: quote.sourceAt, receiptAt: receivedAt,
        brokerProfile: brokerRightsProfile });
      appendEvidence(db, { kind: 'NOTIFICATION_INTENT', source: brokerEvidenceSource, key: [episodeId, 1], instrument,
        receivedAt, processedAt: receivedAt, producerVersion: version, rightsProfile: brokerRightsProfile,
        lineage: [revisionId], body: { episodeId, status: 'LOCAL_ONLY', basis: 'ETORO_BID' } });
    }
    return added;
  });
}
