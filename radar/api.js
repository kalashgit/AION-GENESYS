import { MARKET_SOURCE, NEWS_SOURCE, SOURCES } from './config.js';
import { brokerEvidenceSource } from './broker-evidence.js';
import { watchlistAt } from './watchlist.js';
import { projectCompanyFundamentals } from './company-fundamentals.js';
import { historicalFrames } from './coinbase-history.js';
import { projectBlsCalendar } from './economic-calendar.js';
import { findOfficialEvents } from './intelligence-controls.js';
import { liveInvestigations } from './live-investigations.js';
import { evidenceByKind, evidenceId } from './evidence.js';
import { providerRights, providerStatuses } from './provider-rights.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { coinbaseSourceId, sentinelFrames, sentinelMarketView } from './sentinel-live.js';
import { tradeContinuity } from './trade-continuity.js';
import { sentinelEvidence } from './sentinel-fixture.js';
import { buildFixtureIntelligence } from './unified-analysis.js';
import { clearAlert, decodeRecord, nowISO, transaction } from './store.js';

export function snapshot(db, config, nowMs = Date.now(), selection = {}) {
  const fixture = config.fixtureMode === true;
  const marketSource = config.marketSource ?? MARKET_SOURCE;
  const episodeSources = [marketSource, ...(config.brokerQuoteCustody ? [brokerEvidenceSource] : [])];
  const episodePlaceholders = episodeSources.map(() => '?').join(',');
  const coinbase = config.coinbaseLive === true;
  const instrument = coinbase && SENTINEL_PRODUCTS.includes(selection.instrument) ? selection.instrument : 'BTC-USD';
  const interval = coinbase && sentinelFrames.includes(selection.seconds) ? selection.seconds : 60;
  const newsSource = config.newsSource ?? NEWS_SOURCE;
  const newsSources = config.officialSources?.filter(source => source.kind === 'news').map(source => source.id) ?? [newsSource];
  const configuredSources = config.sources ?? SOURCES;
  const newsPlaceholders = newsSources.map(() => '?').join(',');
  return transaction(db, () => {
    const candles = coinbase ? sentinelMarketView(db, instrument, interval) : db.prepare('SELECT * FROM (SELECT * FROM candles WHERE source_id = ? ORDER BY start_ts DESC LIMIT 350) ORDER BY start_ts').all(marketSource);
    const episodes = db.prepare(`SELECT * FROM current_episodes WHERE source_id IN (${episodePlaceholders})
      ORDER BY (status='active') DESC, observed_at DESC LIMIT 100`).all(...episodeSources).map(decodeRecord);
    const liveIntelligence = config.mode === 'LIVE_INTELLIGENCE';
    const events = liveIntelligence ? findOfficialEvents(db, newsSources, new URLSearchParams({ as_of: new Date(nowMs).toISOString() }))
      : db.prepare(`SELECT * FROM current_events WHERE source_id IN (${newsPlaceholders}) ORDER BY published_at DESC LIMIT 50`).all(...newsSources).map(decodeRecord);
    const sources = configuredSources.map(source => {
      const pressure = source.kind === 'market' && config.marketRuntime?.storagePressure;
      const asset = coinbase && source.id.startsWith(coinbaseSourceId + ':') ? source.id.split(':')[1] : null;
      const tradeSpan = asset ? tradeContinuity(db, asset) : null;
      const heartbeat = asset ? db.prepare(`SELECT body FROM evidence WHERE kind='SOURCE_HEARTBEAT' AND source_id=?
        AND instrument=? ORDER BY first_known_at DESC LIMIT 1`).get(coinbaseSourceId, asset) : null;
      const transport = heartbeat ? JSON.parse(heartbeat.body).transportFiltered : null;
      const reconciliation = asset ? db.prepare(`SELECT status,recorded_at,inserted_count,error FROM source_polls
        WHERE source_id=? ORDER BY id DESC LIMIT 1`).get(`${coinbaseSourceId}:rest:${asset}`) : null;
      const overlap = asset ? db.prepare(`SELECT id,body,processed_at FROM evidence WHERE source_id=? AND instrument=?
        AND kind='TRADE_TRANSPORT_CHECK' AND first_known_at<=? ORDER BY first_known_at DESC,rowid DESC LIMIT 1`)
        .get(coinbaseSourceId, asset, new Date(nowMs).toISOString()) : null;
      if (reconciliation && overlap) {
        const { compared, exact, timestampDisagreements, conflicts } = JSON.parse(overlap.body);
        reconciliation.overlap = { compared, exact: exact.length, timestampDisagreements: timestampDisagreements.length,
          conflicts: conflicts.length, recordedAt: overlap.processed_at, evidenceId: overlap.id };
      }
      const last = db.prepare('SELECT * FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(source.id);
      const success = db.prepare("SELECT * FROM source_polls WHERE source_id = ? AND status = 'ok' ORDER BY id DESC LIMIT 1").get(source.id);
      const stale = !success || nowMs - Date.parse(success.recorded_at) > source.interval_ms * 2 + 60_000 ||
        (source.id === marketSource && (!success.data_at || nowMs - Date.parse(success.data_at) > 180_000));
      return { id: source.id, name: source.name, kind: source.kind, url: source.url, interval_ms: source.interval_ms,
        trade_span: tradeSpan, transport, reconciliation, status: pressure ? 'error' : last?.status ?? 'waiting', stale: Boolean(pressure || stale), updated_at: success?.recorded_at ?? null,
        data_at: success?.data_at ?? null, attempted_at: last?.recorded_at ?? null, error: pressure ? 'STORAGE_PRESSURE' : last?.error ?? null };
    });
    const activeCount = db.prepare(`SELECT count(*) AS n FROM current_episodes WHERE source_id IN (${episodePlaceholders}) AND status='active'`).get(...episodeSources).n;
    const pendingEpisodes = db.prepare(`SELECT count(*) AS n FROM current_episodes WHERE source_id IN (${episodePlaceholders}) AND pending_outbox=1`).get(...episodeSources).n;
    const pendingEvents = db.prepare(`SELECT count(*) AS n FROM current_events WHERE source_id IN (${newsPlaceholders}) AND pending_outbox = 1
      AND COALESCE((SELECT action FROM intelligence_controls WHERE event_id = current_events.id ORDER BY recorded_at DESC,id DESC LIMIT 1), '') != 'MUTE'`).get(...newsSources).n;
    const unified = fixture ? buildFixtureIntelligence({ candles, episodes, events, asOfMs: config.fixtureCutoffMs }) : null;
    const sentinel = fixture ? sentinelEvidence(db, config.fixtureCutoffMs) : coinbase ?
      db.prepare(`SELECT id, body, first_known_at FROM evidence WHERE kind = 'EPISODE_REVISION' AND source_id = ?
        AND instrument = ? ORDER BY first_known_at DESC, id DESC LIMIT 20`).all(coinbaseSourceId, instrument)
        .reverse().map(row => ({ ...row, body: JSON.parse(row.body) })) : [];
    const technicalObservations = coinbase ? db.prepare(`SELECT body FROM evidence WHERE kind = 'TECHNICAL_OBSERVATION'
      AND source_id = ? AND instrument = ? AND first_known_at <= ? ORDER BY first_known_at DESC LIMIT 50`)
      .all(coinbaseSourceId, instrument, new Date(nowMs).toISOString())
      .map(row => JSON.parse(row.body).marketStructure) : [];
    const technicalByFrame = [...new Map(technicalObservations.reverse().map(item => [item.timeframe, item])).values()]
      .sort((a, b) => a.timeframe - b.timeframe);
    const timeframeContext = fixture ? evidenceByKind(db, 'MARKET_CONTEXT', new Date(config.fixtureCutoffMs).toISOString()).at(-1)?.body : null;
    const advisory = fixture ? evidenceByKind(db, 'ADVISORY_REVIEW', new Date(config.fixtureCutoffMs).toISOString()) : [];
    const cutoff = fixture ? new Date(config.fixtureCutoffMs).toISOString() : null;
    const investigations = cutoff ? evidenceByKind(db, 'INVESTIGATION', cutoff)
      : config.mode === 'LIVE_INTELLIGENCE' ? liveInvestigations(db, coinbase, new Date(nowMs).toISOString(), config.brokerQuoteCustody) : [];
    const investigationReviews = cutoff ? evidenceByKind(db, 'INVESTIGATION_REVIEW', cutoff) : [];
    const claims = cutoff ? evidenceByKind(db, 'INTELLIGENCE_CLAIM', cutoff) : [];
    const genesisReviews = cutoff ? evidenceByKind(db, 'RESEARCH_EVALUATION', cutoff) : [];
    const broker = config.broker ? { ...config.broker.snapshot(), technicalAnalysis: Boolean(config.brokerQuoteCustody && config.technicalAnalysis) } : null;
    const fundamentals = config.officialSources?.filter(item => item.kind === 'fundamentals').map(item => item.id) ?? [];
    return { watchlist: liveIntelligence ? watchlistAt(db, new Date(nowMs).toISOString()) : [], fundamentals: projectCompanyFundamentals(db, fundamentals, new Date(nowMs).toISOString()), economicCalendar: liveIntelligence ? projectBlsCalendar(db, new Date(nowMs).toISOString()) : null, market: coinbase ? { technicalByFrame, provider: 'COINBASE_EXCHANGE', availableInstruments: SENTINEL_PRODUCTS, frames: sentinelFrames,
      basis: 'TRADE_LAST', seriesQuality: 'PROVISIONAL', historicalFrames: config.marketHistory ? historicalFrames : [], technicalAnalysis: Boolean(config.technicalAnalysis), sourceId: `${coinbaseSourceId}:${instrument}` } : null, broker, sentinel, timeframeContext, advisory, investigations, investigationReviews, claims, genesisReviews, providers: providerStatuses().filter(provider => fixture || config.mode === 'LIVE_INTELLIGENCE' && !configuredSources.some(source => (source.policyId ?? source.id) === provider.id) && !(provider.id === 'etoro' && config.broker)), schema: 'GenesisRadar/1', mode: fixture ? 'SYNTHETIC' : config.mode ?? 'UNVERIFIED', unified, updated_at: new Date(nowMs).toISOString(), instrument, interval_seconds: interval,
      detector: { threshold_pct: config.threshold, resolve_pct: config.resolve, structural: coinbase },
      founder_metric: { label: '+5% realized net on allocated capital per qualifying trade', target_pct: 5, measured_return_pct: null, status: 'not_evaluated' },
      trading_enabled: false, additional_spend_usd: 0,
      counts: { active: activeCount, pending: pendingEpisodes + pendingEvents }, candles, episodes, events, sources: fixture ? sources.map(s => ({ ...s, status: 'synthetic', stale: false })) : sources };
  }, { deferred: true });
}

export function acknowledge(db, input) {
  if (!input || typeof input !== 'object' || typeof input.row_id !== 'string' || input.row_id.length > 200) throw new TypeError('Invalid alert receipt');
  return clearAlert(db, input.kind, input.row_id, input.action, nowISO());
}

export function inspectEpisode(db, config, id, cutoff = nowISO()) {
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new TypeError('Invalid episode identity');
  const sources = [
    ...(config.coinbaseLive ? [coinbaseSourceId] : []),
    ...(config.brokerQuoteCustody ? [brokerEvidenceSource] : []),
  ];
  const episode = db.prepare('SELECT * FROM episodes WHERE id=? AND recorded_at<=? ORDER BY revision DESC LIMIT 1').get(id, cutoff);
  if (!episode || !sources.includes(episode.source_id) || !JSON.parse(episode.rights_tag).display) return null;
  const marketSource = episode.source_id;
  const broker = marketSource === brokerEvidenceSource;
  if (!broker && !providerRights(marketSource, 'private_display', episode.instrument).allowed) return null;
  const rightsProfile = broker ? 'etoro-private-deterministic-quotes/1' : 'coinbase-founder-private-deterministic/1';
  const revisions = db.prepare(`SELECT revision FROM episodes WHERE id=? AND recorded_at<=?
    ORDER BY revision DESC LIMIT 20`).all(id, cutoff).map(row => row.revision);
  if (!revisions.includes(1)) revisions.push(1);
  const findRevision = db.prepare(`SELECT id,first_known_at,body,lineage FROM evidence WHERE id=? AND rights_profile=?
    AND first_known_at<=? AND processed_at<=?`);
  const decode = ({ body, lineage, ...row }) => ({ ...row, body: JSON.parse(body), lineage: JSON.parse(lineage) });
  const timeline = revisions.map(revision => findRevision.get(
    evidenceId('EPISODE_REVISION', marketSource, [id, revision]), rightsProfile, cutoff, cutoff,
  )).filter(Boolean).map(decode);
  const investigations = db.prepare(`SELECT id,first_known_at,body,lineage FROM evidence
    WHERE source_id='oracle-intelligence-bureau' AND kind='INVESTIGATION' AND instrument=? AND rights_profile=?
      AND json_extract(body,'$.episodeId')=? AND first_known_at<=? AND processed_at<=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 20`)
    .all(episode.instrument, rightsProfile, id, cutoff, cutoff).map(decode);
  return { episode: decodeRecord(episode), timeline, investigations };
}
