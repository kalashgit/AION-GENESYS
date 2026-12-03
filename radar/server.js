import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { claimNotifications, recordNotificationDispatch } from './notification-delivery.js';
import { acknowledge, inspectEpisode, snapshot } from './api.js';
import { brokerEvidenceSource } from './broker-evidence.js';
import { setWatchlist } from './watchlist.js';
import { findOfficialEvents, setEventMute } from './intelligence-controls.js';
import { BrokerUnavailable } from './etoro-client.js';
import { officialTimeline } from './official-intelligence.js';
import { liveInvestigations } from './live-investigations.js';
import { localRequestAllowed } from '../terminal/local-access.js';
import { readCoinbaseHistoryWindow } from './coinbase-history.js';
import { marketPollFreshnessMs } from './coinbase-stream.js';
import { hurdleFromRequest, opportunityBoard, pressureBoard } from './opportunities.js';
import { chartDrawings, setChartDrawings } from './chart-drawings.js';
import { technologyStatus } from './technology-status.js';
import { researchLibrary } from './research-library.js';
import { investigationTrace } from './investigation-trace.js';
import { claimVerification, recordReview } from './claim-verification.js';
import { appendEvidence } from './evidence.js';
import { intelligenceBrief } from './intelligence-brief.js';
import { latestAudits } from './bar-audit.js';
import { createPairing, guardRemote } from './pairing.js';
import { loadRevocations, recordRevocation, revocationRegister } from './rights-revocation.js';
import { loadAttestations, recordAttestation } from './rights-attestation.js';
import { attestedPurposes, providerRights } from './provider-rights.js';
import { coinbaseSourceId } from './sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { hypotheses } from './mechanism-graph.js';
import { genesisInvestigation, genesisMoveFrequency } from './genesis-investigation.js';
import { journalSnapshots, journalSummary, journalTrades, recordSnapshot, recordTrade } from './trade-journal.js';
import { orderFlow, syntheticOrderFlow } from './order-flow.js';
import { coinbaseQuoteStatus } from './coinbase-quotes.js';
import { createNotifier } from './push-notify.js';
import { authenticateVoice, createVoiceDevice, listVoiceDevices, parseVoice, revokeVoiceDevice, voiceStatus } from './voice.js';
import { nextReleases } from '../terminal/market-clock.js';
import { projectBlsCalendar } from './economic-calendar.js';
import { memoryHistory } from './genesis-memory.js';
import { MARKET_EVENTS, displayLatency, subscribeTrades } from './market-events.js';
import { sourceCoverage } from './source-catalog.js';
import { earningsOutlook } from './earnings-cadence.js';
import { replayView } from './replay.js';
import { mediaMentions } from './media-mentions.js';

const root = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

// Explicit LAN mode only: the Host and Origin must equal the configured private origin; forwarded headers are refused.
function lanRequestAllowed(request, lanOrigin) {
  const origin = new URL(lanOrigin);
  return request.headers.host === origin.host && (!request.headers.origin || request.headers.origin === origin.origin) &&
    request.headers['sec-fetch-site'] !== 'cross-site' &&
    !Object.keys(request.headers).some(key => key === 'forwarded' || key.startsWith('x-forwarded-') || key === 'x-real-ip');
}

async function readJson(request, limit) {
  let body = '';
  for await (const chunk of request) {
    body += chunk.toString('utf8');
    if (Buffer.byteLength(body) > limit) throw new RangeError('too large');
  }
  return JSON.parse(body);
}

// Markets this runtime serves, for the voice phrase list.
function servedInstruments(config) {
  return [...(config.coinbaseLive ? SENTINEL_PRODUCTS : []), ...(config.equity?.instruments ?? []), ...(config.development?.instruments ?? [])];
}
// The sentence Siri reads: from the same pressure board, order flow and calendars as the cockpit; no account or journal data.
function voiceStatusFor(db, config, instrument) {
  try {
    const nowMs = Date.now();
    const board = (config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development ? pressureBoard(db, config, nowMs) : null;
    const asset = instrument ?? servedInstruments(config)[0] ?? null;
    const ticker = board?.tickers?.find(t => t.instrument === asset) ?? null;
    const spread = config.coinbaseLive && SENTINEL_PRODUCTS.includes(asset) ? orderFlow.view(asset, { nowMs }).spread : null;
    const nextRelease = nextReleases(projectBlsCalendar(db, new Date(nowMs).toISOString()), nowMs, { limit: 1 })[0] ?? null;
    // Short fields for small screens (a watch) next to the sentence Siri reads; the same values, nothing more.
    return { said: voiceStatus({ instrument: asset, ticker, spread, nextRelease, nowMs }), instrument: asset, last: ticker?.last ?? null,
      change60m: ticker?.change60m ?? null, state: ticker?.state ?? null, spread: spread?.state ?? null,
      nextRelease: nextRelease ? { title: nextRelease.title, at: new Date(nextRelease.atMs).toISOString(), inMinutes: Math.round((nextRelease.atMs - nowMs) / 60_000) } : null };
  } catch { return { said: 'Status is not available right now.' }; }
}

// After a restart the order-flow engine is empty: seed it once per instrument from the last hour of stored trades (bounded).
function seedOrderFlow(db, instrument) {
  if (orderFlow.seeded(instrument)) return;
  orderFlow.markSeeded(instrument);
  const from = new Date(Date.now() - 60 * 60_000).toISOString();
  const rows = db.prepare(`SELECT body FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION' AND event_at>=?
    ORDER BY event_at, rowid LIMIT 60000`).all(coinbaseSourceId, instrument, from);
  orderFlow.ingestTrades(instrument, rows.map(row => JSON.parse(row.body)));
}

// What the founder was looking at, from the views Genesis already serves: the price strip row, the synthesis, the saved
// drawings and the releases linked to the instrument. Each part says UNAVAILABLE rather than failing the snapshot.
function snapshotContext(db, config, input) {
  const instrument = typeof input?.instrument === 'string' ? input.instrument : '';
  const context = { market: { status: 'UNAVAILABLE' }, genesis: { status: 'UNAVAILABLE' }, drawings: null, releases: [] };
  try {
    const board = pressureBoard(db, config, Date.now());
    const row = board.tickers?.find(item => item.instrument === instrument);
    if (row) context.market = { status: 'CAPTURED', last: row.last, basis: row.basis, lastClosedAt: row.lastClosedAt ?? null, state: row.state,
      change15m: row.change15m ?? null, change60m: row.change60m ?? null };
    const linked = board.context?.[instrument]?.officialInformation?.latest ?? [];
    context.releases = linked.map(item => ({ at: item.at, title: item.title, url: item.url }));
  } catch { /* market views unavailable in this mode */ }
  try {
    const inv = genesisInvestigation(db, config, instrument, Date.now());
    context.genesis = { status: 'CAPTURED', model: inv.model, stance: inv.stance, up: inv.counts?.up ?? null, down: inv.counts?.down ?? null,
      regime: inv.regime ? { regime: inv.regime.regime, frame: inv.regime.frame ?? null, reason: inv.regime.reason } : null,
      eventRisk: inv.eventRisk ? { state: inv.eventRisk.state, title: inv.eventRisk.title ?? null, minutes: inv.eventRisk.minutes ?? null } : null,
      invalidation: inv.conditions?.invalidation?.[0]?.text ?? null, confirmation: inv.conditions?.confirmation?.[0]?.text ?? null };
  } catch { /* synthesis not served for this instrument or mode */ }
  try {
    if (typeof input?.basis === 'string') { const d = chartDrawings(db, { instrument, basis: input.basis }); context.drawings = { revision: d.revision, evidenceId: d.evidenceId }; }
  } catch { context.drawings = null; }
  return context;
}

export function createApp(db, config) {
  const pairing = config.pairing ??= createPairing();
  const notifier = config.notifier ??= createNotifier({ db });
  loadRevocations(db);
  loadAttestations(db);
  const intelligenceSources = config.officialSources?.filter(item => item.kind === 'news').map(item => item.id) ?? [config.newsSource];
  return createServer(async (request, response) => {
    const json = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(body));
    };
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    try {
      const local = localRequestAllowed(request, request.socket.localPort);
      if (!local && !(config.lanOrigin && lanRequestAllowed(request, config.lanOrigin))) return json(403, { error: 'Local access only' });
      const url = new URL(request.url, `http://${request.headers.host}`);
      const remote = local ? null : guardRemote(pairing, request, url);
      // Sweep 9 REPLAY: a separate read-only process. Only the replay routes answer; every live, account and write route is
      // closed (the database is also opened read-only by SQLite), and the only page is replay.html.
      if (config.mode === 'REPLAY') {
        const clock = config.replayClock;
        if (url.pathname === '/api/replay/view' && request.method === 'GET') {
          const state = clock.state();
          const view = await replayView(db, config, state.atMs, { instrument: url.searchParams.get('instrument'), seconds: Number(url.searchParams.get('seconds')) });
          return json(200, { ...view, clock: state });
        }
        if (url.pathname === '/api/replay/state' && request.method === 'GET') return json(200, clock.state());
        if (url.pathname === '/api/replay/control' && request.method === 'POST') {
          if (request.headers['x-radar-action'] !== 'replay' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON replay header required' });
          let input;
          try { input = await readJson(request, 512); } catch { return json(400, { error: 'Invalid replay control' }); }
          try { return json(200, clock.control(input)); } catch (error) {
            if (error instanceof TypeError) return json(400, { error: error.message });
            throw error;
          }
        }
        if (url.pathname === '/api/health' && request.method === 'GET') return json(200, { mode: 'REPLAY', status: 'replay', readOnly: true, ...clock.state() });
        if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return json(404, { error: 'Not available in REPLAY: live, account and write routes are closed' });
        if (extname(url.pathname) === '.html' && url.pathname !== '/replay.html') return json(404, { error: 'REPLAY serves replay.html only' });
      }
      // eToro OAuth (loopback only): the registered localhost callback, start, paste-completion, status, disconnect.
      if (local && config.etoroOAuth && (url.pathname === '/auth/etoro/callback' || url.pathname.startsWith('/api/etoro/oauth/'))) {
        const oauth = config.etoroOAuth;
        if (url.pathname === '/auth/etoro/callback' && request.method === 'GET') {
          // The outcome (or error) is shown on Sources through the status route; the redirect carries nothing.
          if (url.searchParams.get('error')) await oauth.complete('https://x/?error=denied');
          else await oauth.complete({ code: url.searchParams.get('code'), state: url.searchParams.get('state') });
          response.writeHead(303, { Location: '/#sources' });
          return response.end();
        }
        if (url.pathname === '/api/etoro/oauth/status' && request.method === 'GET') return json(200, await oauth.status());
        if (request.method !== 'POST' || request.headers['x-radar-action'] !== 'etoro-oauth' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON eToro OAuth header required' });
        try {
          const input = await readJson(request, 8192);
          if (url.pathname === '/api/etoro/oauth/start') return json(200, await oauth.start(input.redirect === 'relay' ? 'relay' : 'local'));
          if (url.pathname === '/api/etoro/oauth/complete') return json(200, await oauth.complete(typeof input.response === 'string' ? input.response.slice(0, 6000) : null));
          if (url.pathname === '/api/etoro/oauth/disconnect') return json(200, await oauth.disconnect());
          return json(404, { error: 'Not found' });
        } catch (error) {
          if (error instanceof RangeError) return json(413, { error: 'Input too large' });
          if (error instanceof SyntaxError) return json(400, { error: 'Invalid input' });
          throw error;
        }
      }
      if (remote && !remote.allowed) return json(remote.status ?? 403, { error: remote.status === 401 ? 'Pair this device from the TV first' : 'Paired devices are read-only' });
      // Sweep 5 voice control: a bearer voice token (radar/voice.js) may change the TV view and hear a status sentence.
      if (url.pathname === '/api/voice/command' && request.method === 'POST') {
        const auth = authenticateVoice(db, request.headers.authorization);
        if (auth.error) return json(auth.error, { error: auth.error === 429 ? 'Too many voice requests' : 'Voice token missing, unknown, revoked or expired' });
        let input;
        try { input = await readJson(request, 1024); } catch { return json(400, { error: 'Invalid voice input' }); }
        if (typeof input?.text !== 'string' || !input.text.trim()) return json(400, { error: 'Send JSON {"text": "..."}' });
        const parsed = parseVoice(input.text.slice(0, 300), { instruments: servedInstruments(config), scopes: auth.scopes });
        for (const command of parsed.commands) pairing.enqueue(command.type, command.value, `voice:${auth.id}`);
        const asset = parsed.commands.find(c => c.type === 'SELECT_ASSET')?.value ?? pairing.selection();
        const status = parsed.status && auth.scopes.includes('status') ? voiceStatusFor(db, config, asset).said : null;
        return json(parsed.understood ? 202 : 200, { understood: parsed.understood, commands: parsed.commands, refused: parsed.refused,
          said: [parsed.commands.length || !status ? parsed.said : null, status].filter(Boolean).join(' ') });
      }
      if (url.pathname === '/api/voice/status' && request.method === 'GET') {
        const auth = authenticateVoice(db, request.headers.authorization);
        if (auth.error) return json(auth.error, { error: 'Voice token missing, unknown, revoked or expired' });
        if (!auth.scopes.includes('status')) return json(403, { error: 'This device may not read status' });
        return json(200, voiceStatusFor(db, config, pairing.selection()));
      }
      // iPhone notifications (radar/push-notify.js): the TV page forwards its new corner alerts; TV-only.
      if (local && (url.pathname === '/api/notify' || url.pathname === '/api/notify/test') && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'notify' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON notify header required' });
        let input;
        try { input = await readJson(request, 1024); } catch { return json(400, { error: 'Invalid notification' }); }
        if (url.pathname === '/api/notify/test') return json(200, await notifier.test());
        return json(200, await notifier.notify({ zone: input?.zone, key: input?.key, level: input?.level }));
      }
      if (local && url.pathname.startsWith('/api/voice/devices')) {
        if (url.pathname === '/api/voice/devices' && request.method === 'GET') return json(200, { devices: listVoiceDevices(db) });
        if (request.method !== 'POST' || request.headers['x-radar-action'] !== 'voice-device' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON voice device header required' });
        }
        try {
          const input = await readJson(request, 512);
          if (url.pathname === '/api/voice/devices') return json(200, createVoiceDevice(db, { name: input.name, snapshot: input.snapshot === true }));
          if (url.pathname === '/api/voice/devices/revoke') return revokeVoiceDevice(db, input.id) ? json(200, { revoked: true }) : json(404, { error: 'Voice device not active' });
          return json(404, { error: 'Not found' });
        } catch (error) {
          if (error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname.startsWith('/api/pairing/')) {
        const action = request.headers['x-radar-action'] === 'pairing' && request.headers['content-type'] === 'application/json';
        try {
          if (url.pathname === '/api/pairing/claim' && request.method === 'POST' && action) {
            const input = await readJson(request, 512);
            const claimed = pairing.claim(input.code, input.pin);
            if (!claimed) return json(410, { error: 'Pairing code invalid, used or expired' });
            response.setHeader('Set-Cookie', claimed.cookie);
            return json(200, { deviceId: claimed.deviceId, expiresAt: claimed.expiresAt });
          }
          if (url.pathname === '/api/pairing/session' && request.method === 'GET') {
            const current = pairing.session(request.headers.cookie);
            return json(200, { local, paired: Boolean(current), ...(current ? { deviceId: current.deviceId, expiresAt: new Date(current.expiresAt).toISOString() } : {}) });
          }
          if (url.pathname === '/api/pairing/command' && request.method === 'POST' && action) {
            const result = pairing.command(request.headers.cookie, await readJson(request, 512));
            return json(result.status, result.status === 202 ? { accepted: true } : { error: 'Command refused' });
          }
          if (!local) return json(403, { error: 'Paired devices are read-only' });
          if (url.pathname === '/api/pairing/start' && request.method === 'POST' && action) {
            const started = pairing.start();
            const base = config.lanOrigin ?? `http://127.0.0.1:${request.socket.localPort}`;
            return json(200, { ...started, url: `${base}/#pair=${started.code}`, lan: Boolean(config.lanOrigin) });
          }
          if (url.pathname === '/api/pairing/devices' && request.method === 'GET') return json(200, { devices: pairing.devices() });
          if (url.pathname === '/api/pairing/revoke' && request.method === 'POST' && action) {
            return pairing.revoke((await readJson(request, 512)).deviceId) ? json(200, { revoked: true }) : json(404, { error: 'Device not active' });
          }
          if (url.pathname === '/api/pairing/commands' && request.method === 'GET') { pairing.noteSelection(url.searchParams.get('selected')); return json(200, { commands: pairing.drain() }); }
          return json(403, { error: 'Pairing action header required' });
        } catch (error) {
          if (error instanceof RangeError) return json(413, { error: 'Pairing input too large' });
          if (error instanceof SyntaxError || error instanceof TypeError) return json(400, { error: 'Invalid pairing input' });
          throw error;
        }
      }
      if (url.pathname === '/api/health' && request.method === 'GET' && (config.fixtureMode || config.mode === 'LIVE_INTELLIGENCE' || config.development)) {
        db.prepare('SELECT 1 FROM schema_migrations LIMIT 1').get();
        const poll = config.fixtureMode ? null : db.prepare('SELECT status, recorded_at FROM source_polls WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(config.newsSource);
        const intelligenceLive = poll?.status === 'ok' && Date.now() - Date.parse(poll.recorded_at) < 300_000;
        const marketPoll = config.coinbaseLive && db.prepare(`SELECT status, recorded_at FROM source_polls
          WHERE source_id = ? ORDER BY id DESC LIMIT 1`).get(`${config.marketSource}:BTC-USD`);
        const marketLive = Boolean(!config.marketRuntime?.storagePressure && marketPoll && marketPoll.status === 'ok' &&
          Date.now() - Date.parse(marketPoll.recorded_at) < marketPollFreshnessMs);
        const equity = config.equity ? config.equity.status() : null;
        return json(200, { schema: 'GenesisHealth/1', status: 'ready', mode: config.mode ?? 'SYNTHETIC', live: marketLive, intelligence_live: intelligenceLive, trading: false, genesis_review: config.genesisReviewStatus ?? 'UNAVAILABLE',
          ...(config.development ? { development: config.development.status() } : {}),
          ...(config.coinbaseLive ? { quotes: coinbaseQuoteStatus() } : {}),
          notify: notifier.status(),
          ...(config.clockMonitor ? { clock: config.clockMonitor.status() } : {}),
          ...(config.langfuse ? { langfuse: config.langfuse.status() } : {}),
          ...(equity ? { equity_live: equity.phase === 'SUBSCRIBED', equity_phase: equity.phase, equity_session: equity.session.state, equity_rights: equity.rights } : {}) });
      }
      if (config.mode === 'LIVE_INTELLIGENCE' && request.method === 'POST' &&
          ['/api/notifications/claim', '/api/notifications/dispatched'].includes(url.pathname)) {
        if (request.headers['x-radar-action'] !== 'browser-notification' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON browser notification header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 4096) return json(413, { error: 'Notification input too large' });
        }
        try {
          const input = JSON.parse(body);
          if (url.pathname.endsWith('/claim')) {
            return json(200, claimNotifications(db, {
              episodeSources: [config.marketSource, ...(config.brokerQuoteCustody ? [brokerEvidenceSource] : [])], intelligenceSources,
            }));
          }
          return recordNotificationDispatch(db, input) ? json(200, { dispatched: true }) : json(409, { error: 'Dispatch lease expired' });
        } catch (error) {
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid notification input' });
          throw error;
        }
      }
      if (url.pathname === '/api/audit/bars' && request.method === 'GET') return json(200, { audits: latestAudits(db) });
      if (url.pathname === '/api/intelligence/brief' && request.method === 'GET') {
        try { return json(200, intelligenceBrief(db, url.searchParams.get('instrument'), new Date().toISOString())); }
        catch (error) { if (error instanceof TypeError) return json(400, { error: error.message }); throw error; }
      }
      if (url.pathname === '/api/intelligence/review' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'development-review' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON development review header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 2048) return json(413, { error: 'Review input too large' });
        }
        try {
          const id = recordReview(db, JSON.parse(body), new Date().toISOString(), appendEvidence);
          return id ? json(200, { recorded: id }) : json(404, { error: 'Development not found' });
        } catch (error) {
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid development review' });
          throw error;
        }
      }
      if (url.pathname === '/api/rights/revocations' && request.method === 'GET') return json(200, revocationRegister(db));
      if (url.pathname === '/api/intelligence/hypotheses' && request.method === 'GET') {
        const instrument = url.searchParams.get('instrument');
        if (typeof instrument !== 'string' || !/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(instrument)) return json(400, { error: 'Invalid instrument' });
        const cutoff = new Date().toISOString();
        const episode = db.prepare(`SELECT start_at, price_change_pct FROM current_episodes WHERE instrument=? AND recorded_at<=?
          ORDER BY observed_at DESC LIMIT 1`).get(instrument, cutoff) ?? null;
        return json(200, hypotheses(claimVerification(db, cutoff).developments, instrument, { episode, cutoff }));
      }
      if (url.pathname === '/api/rights/attest' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'rights' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON rights header required' });
        try {
          const input = await readJson(request, 2048);
          const result = recordAttestation(db, input, new Date().toISOString());
          return json(200, { ...result, attested: attestedPurposes(input.provider) });
        } catch (error) {
          if (error instanceof RangeError) return json(413, { error: 'Attestation input too large' });
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid attestation' });
          throw error;
        }
      }
      if (url.pathname === '/api/rights/revoke' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'rights' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON rights header required' });
        try { return json(200, recordRevocation(db, await readJson(request, 2048), new Date().toISOString())); }
        catch (error) {
          if (error instanceof RangeError) return json(413, { error: 'Revocation input too large' });
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid revocation' });
          throw error;
        }
      }
      if (url.pathname === '/api/intelligence/claims' && request.method === 'GET') {
        return json(200, claimVerification(db, new Date().toISOString()));
      }
      if (config.mode === 'LIVE_INTELLIGENCE' && url.pathname === '/api/intelligence' && request.method === 'GET') {
        try {
          return json(200, findOfficialEvents(db, intelligenceSources, url.searchParams));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (config.mode === 'LIVE_INTELLIGENCE' && url.pathname === '/api/market/episode' && request.method === 'GET') {
        try {
          const result = inspectEpisode(db, config, url.searchParams.get('id'));
          return result ? json(200, result) : json(404, { error: 'Episode unavailable' });
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (config.mode === 'LIVE_INTELLIGENCE' && request.method === 'POST' &&
          ['/api/intelligence/review', '/api/intelligence/watchlist'].includes(url.pathname)) {
        if (request.headers['x-radar-action'] !== 'intelligence-review' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON intelligence review header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 4096) return json(413, { error: 'Review too large' });
        }
        try {
          const input = JSON.parse(body);
          if (url.pathname.endsWith('/watchlist')) return json(200, { watchlist: setWatchlist(db, input) });
          return setEventMute(db, intelligenceSources, input) ? json(200, { accepted: true }) : json(404, { error: 'Event not found' });
        } catch (error) {
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid event review' });
          throw error;
        }
      }
      if (config.mode === 'LIVE_INTELLIGENCE' &&
          ['/api/intelligence/timeline', '/api/intelligence/case'].includes(url.pathname) && request.method === 'GET') {
        try {
          const source = url.searchParams.get('source') ?? config.newsSource;
          if (!intelligenceSources.includes(source)) return json(400, { error: 'Unknown intelligence source' });
          const eventId = url.searchParams.get('id');
          const cutoff = url.searchParams.get('as_of') ?? new Date().toISOString();
          const timeline = officialTimeline(db, source, { eventId, cutoff });
          if (url.pathname.endsWith('/timeline')) return json(200, timeline);
          if (!timeline.length) return json(404, { error: 'Intelligence evidence unavailable' });
          const investigations = liveInvestigations(db, config.coinbaseLive, cutoff, config.brokerQuoteCustody, eventId, Boolean(config.equity));
          return json(200, { timeline, investigations });
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      // Issue #105: US equity status (no secrets), provider history and analysis of IEX trade-derived bars.
      if (url.pathname === '/api/alpaca/status' && request.method === 'GET' && config.equity) return json(200, config.equity.status());
      if (url.pathname === '/api/market/history' && request.method === 'GET' && config.equity?.instruments.includes(url.searchParams.get('instrument'))) {
        try {
          const result = await config.equity.history(url.searchParams.get('instrument'), Number(url.searchParams.get('seconds')));
          return result.error ? json(503, { error: `Alpaca historical bars unavailable (${result.error})` }) : json(200, result);
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'Alpaca historical bars unavailable' });
        }
      }
      if (url.pathname === '/api/market/analysis' && request.method === 'GET' && config.technicalAnalysis &&
          config.development?.instruments.includes(url.searchParams.get('instrument'))) {
        try {
          const instrument = url.searchParams.get('instrument'), seconds = Number(url.searchParams.get('seconds'));
          return json(200, await config.technicalAnalysis(db, instrument, seconds, config.development.bars(instrument, seconds), 'DEVELOPMENT_SYNTHETIC'));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'Technical analysis unavailable' });
        }
      }
      if (url.pathname === '/api/market/analysis' && request.method === 'GET' && config.technicalAnalysis &&
          config.equity?.instruments.includes(url.searchParams.get('instrument'))) {
        try {
          const instrument = url.searchParams.get('instrument'), seconds = Number(url.searchParams.get('seconds'));
          return json(200, await config.technicalAnalysis(db, instrument, seconds, config.equity.bars(instrument, seconds), 'ALPACA_IEX_TRADE_LAST'));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'Technical analysis unavailable' });
        }
      }
      if (url.pathname === '/api/market/history' && request.method === 'GET' && config.marketHistory) {
        try {
          return json(200, await config.marketHistory(url.searchParams.get('instrument'), Number(url.searchParams.get('seconds'))));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'Coinbase historical candles unavailable' });
        }
      }
      if (url.pathname === '/api/market/analysis' && request.method === 'GET' && config.coinbaseLive && config.technicalAnalysis) {
        try {
          const instrument = url.searchParams.get('instrument');
          const seconds = Number(url.searchParams.get('seconds'));
          const history = url.searchParams.get('history');
          if (history !== null) {
            if (!config.marketHistory) return json(404, { error: 'Historical candles unavailable' });
            const window = readCoinbaseHistoryWindow(db, instrument, seconds, history);
            if (!window) return json(404, { error: 'Historical candle window unavailable' });
            return json(200, await config.technicalAnalysis(db, instrument, seconds, window.candles, window.basis));
          }
          const result = await config.technicalAnalysis(db, instrument, seconds);
          return json(200, result);
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'Technical analysis unavailable' });
        }
      }
      if (url.pathname === '/api/trace' && request.method === 'GET') {
        try {
          return json(200, investigationTrace(db, url.searchParams.get('evidence'), new Date().toISOString()));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/research/library' && request.method === 'GET') {
        return json(200, researchLibrary());
      }
      if (url.pathname === '/api/sources/technology' && request.method === 'GET') {
        return json(200, technologyStatus());
      }
      // Sweep 8: Intelligence Bureau coverage map and per-market news mentions (GDELT; unverified media metadata).
      if (url.pathname === '/api/intelligence/coverage' && request.method === 'GET') {
        return json(200, sourceCoverage(db, config, Date.now()));
      }
      if (url.pathname === '/api/intelligence/mentions' && request.method === 'GET') {
        const instrument = url.searchParams.get('instrument') ?? '';
        if (!/^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(instrument)) return json(400, { error: 'instrument required' });
        return json(200, mediaMentions(db, { instrument, nowMs: Date.now() }));
      }
      if (url.pathname === '/api/chart/drawings' && request.method === 'GET') {
        try {
          return json(200, chartDrawings(db, { instrument: url.searchParams.get('instrument'), basis: url.searchParams.get('basis') }));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      // Founder trade journal: private, loopback only (the TV or genesis.sh over SSH); never exposed to a paired phone.
      if (url.pathname === '/api/journal' && request.method === 'GET') {
        return json(200, { ...journalSummary(journalTrades(db)), snapshots: journalSnapshots(db).slice(-10).reverse() });
      }
      if (url.pathname === '/api/journal/snapshot' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'trade-journal' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON trade journal header required' });
        }
        let input;
        try { input = await readJson(request, 2048); } catch { return json(400, { error: 'Invalid snapshot' }); }
        try {
          return json(200, recordSnapshot(db, input, snapshotContext(db, config, input)));
        } catch (error) {
          if (error instanceof TypeError || error instanceof RangeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/journal' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'trade-journal' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON trade journal header required' });
        }
        let input;
        try { input = await readJson(request, 6144); } catch { return json(400, { error: 'Invalid trade record' }); }
        let genesisSnapshot = null;
        if (input?.action === 'OPEN' && typeof input.genesisInstrument === 'string' && input.genesisInstrument) {
          try {
            const inv = genesisInvestigation(db, config, input.genesisInstrument, Date.now());
            genesisSnapshot = { status: 'CAPTURED', model: inv.model, asOf: inv.asOf ?? new Date().toISOString(), stance: inv.stance,
              up: inv.counts?.up ?? null, down: inv.counts?.down ?? null, mode: inv.mode ?? 'LIVE' };
          } catch { genesisSnapshot = { status: 'UNAVAILABLE' }; }
        }
        try {
          return json(200, recordTrade(db, input, { genesisSnapshot }));
        } catch (error) {
          if (error instanceof TypeError || error instanceof RangeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/chart/drawings' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'chart-drawings' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON chart drawing header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 4096) return json(413, { error: 'Drawings too large' });
        }
        try {
          return json(200, setChartDrawings(db, JSON.parse(body)));
        } catch (error) {
          if (error instanceof TypeError || error instanceof SyntaxError) return json(400, { error: 'Invalid chart drawings' });
          throw error;
        }
      }
      if (url.pathname === '/api/opportunities' && request.method === 'GET' && ((config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development)) {
        return json(200, opportunityBoard(db, config, Date.now()));
      }
      if (url.pathname === '/api/market/pressure' && request.method === 'GET' && ((config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development)) {
        return json(200, pressureBoard(db, config, Date.now()));
      }
      if (url.pathname === '/api/genesis/investigation' && request.method === 'GET' &&
          ((config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development)) {
        try {
          const nowMs = Date.now(), instrument = url.searchParams.get('instrument');
          // Guardian gap risk: the estimated earnings window rides along with the synthesis the cockpit already loads.
          return json(200, { ...genesisInvestigation(db, config, instrument, nowMs), earnings: earningsOutlook(db, instrument, nowMs) });
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/orderflow' && request.method === 'GET') {
        const instrument = url.searchParams.get('instrument') ?? '';
        const minutes = Math.max(5, Math.min(240, Number(url.searchParams.get('minutes')) || 60));
        const min = Number(url.searchParams.get('min'));
        const minNotional = Number.isFinite(min) && min > 0 ? min : null;
        if (config.development?.instruments.includes(instrument)) {
          return json(200, syntheticOrderFlow(instrument, config.development.bars(instrument, 60, { limit: 120 }), Date.now(), { minNotional }));
        }
        if (config.coinbaseLive && SENTINEL_PRODUCTS.includes(instrument)) {
          if (!providerRights(coinbaseSourceId, 'derive', instrument).allowed || !providerRights(coinbaseSourceId, 'private_display', instrument).allowed) {
            return json(200, { instrument, status: 'RIGHTS_NOT_ALLOWED' });
          }
          seedOrderFlow(db, instrument);
          return json(200, { ...orderFlow.view(instrument, { minutes, minNotional }), feeds: coinbaseQuoteStatus() });
        }
        if (config.equity?.instruments.includes(instrument)) {
          if (!config.equityQuotes) return json(200, { instrument, status: 'NOT_AVAILABLE_FOR_VENUE', note: 'Stock order flow is off: IEX trades carry no side without quotes. Turn on with genesis.sh stock-flow on (heavier; probe first).' });
          if (!providerRights('alpaca-iex', 'derive', instrument).allowed || !providerRights('alpaca-iex', 'private_display', instrument).allowed) {
            return json(200, { instrument, status: 'RIGHTS_NOT_ALLOWED' });
          }
          return json(200, { ...orderFlow.view(instrument, { minutes, minNotional }), sideMethod: 'QUOTE_RULE_APPROXIMATE',
            venueNote: 'IEX only: one venue\'s quotes and trades, not the consolidated market (NBBO). Side from the prevailing IEX quote; corrections and cancels are not removed from this display.' });
        }
        return json(400, { error: 'Instrument not available in this mode' });
      }
      if (url.pathname === '/api/genesis/move-frequency' && request.method === 'GET' &&
          ((config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development)) {
        try {
          return json(200, genesisMoveFrequency(db, config, url.searchParams, Date.now()));
        } catch (error) {
          if (error instanceof TypeError || error instanceof RangeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/genesis/history' && request.method === 'GET' &&
          ((config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) || config.development)) {
        try {
          return json(200, memoryHistory(db, url.searchParams.get('instrument'), new Date().toISOString()));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/hurdle' && request.method === 'GET') {
        try {
          return json(200, hurdleFromRequest(url.searchParams, config));
        } catch (error) {
          if (error instanceof TypeError || error instanceof RangeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname === '/api/broker/search' && request.method === 'GET' && config.broker) {
        try {
          return json(200, await config.broker.search(url.searchParams.get('query')));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          if (error instanceof BrokerUnavailable) return json(503, { error: error.code });
          throw error;
        }
      }
      if (url.pathname === '/api/broker/watch' && request.method === 'POST' && config.broker) {
        if (request.headers['x-radar-action'] !== 'broker-watch' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON broker watch header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 1024) return json(413, { error: 'Broker watch input too large' });
        }
        try {
          await config.broker.setWatch(JSON.parse(body));
          return json(200, { watchlist: config.broker.snapshot().watchlist });
        } catch (error) {
          if (error instanceof SyntaxError || error instanceof TypeError) return json(400, { error: 'Invalid broker watch' });
          if (error instanceof RangeError || error.code === 'WATCHLIST_FULL') return json(409, { error: 'WATCHLIST_FULL' });
          if (error.code === 'INSTRUMENT_IDENTITY_MISMATCH') return json(409, { error: error.code });
          if (error instanceof BrokerUnavailable) return json(503, { error: error.code });
          throw error;
        }
      }
      if (url.pathname === '/api/broker/candles' && request.method === 'GET' && config.broker) {
        try {
          const result = await config.broker.candles(Number(url.searchParams.get('id')), url.searchParams.get('interval'));
          return json(200, result);
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          if (error instanceof BrokerUnavailable) return json(503, { error: error.code });
          throw error;
        }
      }
      if (url.pathname === '/api/broker/analysis' && request.method === 'GET' &&
          config.broker && config.brokerQuoteCustody && config.technicalAnalysis) {
        try {
          const result = await config.broker.candles(Number(url.searchParams.get('id')), url.searchParams.get('interval'));
          return json(200, await config.technicalAnalysis(db, result.instrument.id, result.interval_seconds, result.candles, 'ETORO_BID'));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          return json(503, { error: 'eToro bid analysis unavailable' });
        }
      }
      if (url.pathname === '/api/broker/costs' && request.method === 'GET' && config.broker) {
        try {
          const params = url.searchParams;
          return json(200, await config.broker.costs(Number(params.get('id')), {
            amount: Number(params.get('amount')), leverage: Number(params.get('leverage')),
            currency: params.get('currency'), direction: params.get('direction'),
          }));
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          if (error instanceof BrokerUnavailable) return json(503, { error: error.code });
          throw error;
        }
      }
      // Live push (B1): stored trades as server-sent events, at most one per instrument per flush interval. Polling stays the fallback.
      if (url.pathname === '/api/stream' && request.method === 'GET' && config.mode === 'LIVE_INTELLIGENCE' && (config.coinbaseLive || config.equity)) {
        const pending = new Map();
        const unsubscribe = subscribeTrades(event => pending.set(event.instrument, event));
        if (!unsubscribe) return json(503, { error: 'Too many live streams; the Terminal keeps polling' });
        response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
        response.write('retry: 3000\n\n');
        const flush = setInterval(() => {
          if (!pending.size) return;
          const sentMs = Date.now();
          for (const event of pending.values()) {
            displayLatency.sent(event.receivedMs, sentMs);
            response.write(`event: trades\ndata: ${JSON.stringify({ ...event, sentMs })}\n\n`);
          }
          pending.clear();
        }, MARKET_EVENTS.flushMs);
        const keepAlive = setInterval(() => response.write(': keep-alive\n\n'), MARKET_EVENTS.keepAliveMs);
        const stop = () => { clearInterval(flush); clearInterval(keepAlive); unsubscribe(); };
        request.on('close', stop);
        response.on('error', stop);
        return;
      }
      if (url.pathname === '/api/stream/latency' && request.method === 'GET') return json(200, displayLatency.summary());
      // Real-receipt test for the Langfuse exporter (local only, not on the phone allowlist): sends one trace holding no market-derived content.
      if (url.pathname === '/api/langfuse/test' && request.method === 'POST' && config.langfuse && local) {
        if (request.headers['x-radar-action'] !== 'langfuse-test') return json(403, { error: 'Langfuse test header required' });
        return json(200, { result: await config.langfuse.sendTest(), status: config.langfuse.status() });
      }
      if (url.pathname === '/api/stream/latency' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'latency' || request.headers['content-type'] !== 'application/json') return json(403, { error: 'JSON latency header required' });
        try {
          const input = await readJson(request, 8192);
          return displayLatency.painted(input?.arrivalToPaintMs) ? json(200, { accepted: input.arrivalToPaintMs.length }) : json(400, { error: 'Invalid latency samples' });
        } catch (error) {
          if (error instanceof RangeError) return json(413, { error: 'Latency input too large' });
          if (error instanceof SyntaxError) return json(400, { error: 'Invalid latency samples' });
          throw error;
        }
      }
      if (url.pathname === '/api/radar' && request.method === 'GET') {
        return json(200, snapshot(db, config, Date.now(), {
          instrument: url.searchParams.get('instrument'), seconds: Number(url.searchParams.get('seconds')),
        }));
      }
      if (url.pathname === '/api/alerts/receipt' && request.method === 'POST') {
        if (request.headers['x-radar-action'] !== 'alert-receipt' || request.headers['content-type'] !== 'application/json') {
          return json(403, { error: 'JSON alert receipt header required' });
        }
        let body = '';
        for await (const chunk of request) {
          body += chunk.toString('utf8');
          if (Buffer.byteLength(body) > 4096) return json(413, { error: 'Receipt too large' });
        }
        let input;
        try { input = JSON.parse(body); } catch { return json(400, { error: 'Invalid JSON' }); }
        try {
          return acknowledge(db, input) ? json(200, { outbox: false }) : json(404, { error: 'Alert not found' });
        } catch (error) {
          if (error instanceof TypeError) return json(400, { error: error.message });
          throw error;
        }
      }
      if (url.pathname.startsWith('/api/')) return json(404, { error: 'Unknown read-only radar route' });
      if (!['GET', 'HEAD'].includes(request.method)) return json(405, { error: 'Method not allowed' });
      // The replay page belongs to the separate REPLAY process only; the live runtime never serves it.
      if (config.mode !== 'REPLAY' && url.pathname === '/replay.html') return json(404, { error: 'REPLAY runs as its own process (genesis.sh replay start)' });
      const staticRoot = config.staticRoot ?? root;
      const homepage = config.mode === 'REPLAY' ? '/replay.html' : config.fixtureMode || config.mode === 'LIVE_INTELLIGENCE' || config.development ? '/radar.html' : '/index.html';
      const path = resolve(staticRoot, `.${decodeURIComponent(url.pathname === '/' ? homepage : url.pathname)}`);
      if (!path.startsWith(staticRoot + sep) || !mime[extname(path)]) return json(404, { error: 'Not found' });
      try {
        const content = await readFile(path);
        response.writeHead(200, { 'Content-Type': mime[extname(path)] });
        response.end(request.method === 'HEAD' ? undefined : content);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(404, { error: 'Run npm run build to serve the UI' });
        throw error;
      }
    } catch {
      console.error('Genesis API request failed');
      if (!response.headersSent) json(500, { error: 'Radar request failed' });
      else response.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  throw new Error('Standalone Radar startup disabled; use unified terminal.');
}
