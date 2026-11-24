import { MARKET_SOURCE, NEWS_SOURCE, SOURCES } from './config.js';
import { buildFixtureIntelligence } from './unified-analysis.js';
import { clearAlert, decodeRecord, nowISO, transaction } from './store.js';

export function snapshot(db, config, nowMs = Date.now()) {
  return transaction(db, () => {
    const candles = db.prepare('SELECT * FROM (SELECT * FROM candles WHERE source_id = ? ORDER BY start_ts DESC LIMIT 350) ORDER BY start_ts').all(MARKET_SOURCE);
    const episodes = db.prepare("SELECT * FROM current_episodes WHERE source_id = ? ORDER BY (status = 'active') DESC, observed_at DESC LIMIT 100").all(MARKET_SOURCE).map(decodeRecord);
    const events = db.prepare('SELECT * FROM current_events WHERE source_id = ? ORDER BY published_at DESC LIMIT 50').all(NEWS_SOURCE).map(decodeRecord);
    const sources = SOURCES.map(source => {
      const last = db.prepare('SELECT * FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(source.id);
      const success = db.prepare("SELECT * FROM source_polls WHERE source_id = ? AND status = 'ok' ORDER BY id DESC LIMIT 1").get(source.id);
      const stale = !success || nowMs - Date.parse(success.recorded_at) > source.interval_ms * 2 + 60_000 ||
        (source.id === MARKET_SOURCE && (!success.data_at || nowMs - Date.parse(success.data_at) > 180_000));
      return { ...source, status: last?.status ?? 'waiting', stale, updated_at: success?.recorded_at ?? null,
        data_at: success?.data_at ?? null, attempted_at: last?.recorded_at ?? null, error: last?.error ?? null };
    });
    const activeCount = db.prepare("SELECT count(*) AS n FROM current_episodes WHERE source_id = ? AND status = 'active'").get(MARKET_SOURCE).n;
    const pendingEpisodes = db.prepare('SELECT count(*) AS n FROM current_episodes WHERE source_id = ? AND pending_outbox = 1').get(MARKET_SOURCE).n;
    const pendingEvents = db.prepare('SELECT count(*) AS n FROM current_events WHERE source_id = ? AND pending_outbox = 1').get(NEWS_SOURCE).n;
    const fixture = config.fixtureMode === true;
    const unified = fixture ? buildFixtureIntelligence({ candles, episodes, events, asOfMs: config.fixtureCutoffMs }) : null;
    return { mode: fixture ? 'FIXTURE' : 'UNVERIFIED', unified, updated_at: new Date(nowMs).toISOString(), instrument: 'BTC-USD', interval_seconds: 60,
      detector: { threshold_pct: config.threshold, resolve_pct: config.resolve },
      founder_metric: { label: '+5% per trade', target_pct: 5, measured_return_pct: null, status: 'not_evaluated' },
      trading_enabled: false, additional_spend_usd: 0,
      counts: { active: activeCount, pending: pendingEpisodes + pendingEvents }, candles, episodes, events, sources: fixture ? sources.map(s => ({ ...s, status: 'fixture', stale: true })) : sources };
  });
}

export function acknowledge(db, input) {
  if (!input || typeof input !== 'object' || typeof input.row_id !== 'string' || input.row_id.length > 200) throw new TypeError('Invalid alert receipt');
  return clearAlert(db, input.kind, input.row_id, input.action, nowISO());
}
