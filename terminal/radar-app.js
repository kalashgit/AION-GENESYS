import './radar-style.css';
import { renderBroker } from './radar-broker.js';
import { PriceChart } from './radar-chart.js';
import { refreshOpportunities } from './radar-opportunities.js';
import { reusePreviousAnalysis } from './analysis-identity.js';
import { attachDrawings, syncDrawingKey } from './radar-drawings.js';
import { refreshPressure } from './radar-pressure.js';
import { initShell, updateShell } from './radar-shell.js';
import { initIntelligence } from './radar-intelligence.js';
import { initJournal } from './radar-journal.js';
import { initCockpit } from './radar-cockpit.js';
import { initDiscipline } from './radar-discipline.js';
import { initTape } from './radar-tape.js';
import { initInternals } from './radar-internals.js';
import { initGate } from './radar-gate.js';
import { CATALYST, formatLatency, intakeLatencyMs, isTier1 } from './catalyst.js';
import { clearAlert, raiseAlert } from './alert-zones.js';
import { initSources } from './radar-sources.js';
import { initStrategies } from './radar-strategies.js';
import { initAlerts } from './radar-alerts.js';
import { bindPicker, selectAsset, selectedAsset } from './selection.js';
import { initPairing } from './radar-pairing.js';

const $ = id => document.getElementById(id);
const chart = new PriceChart($('btc-chart'), $('chart-readout'));
attachDrawings(chart);
initShell(chart);
initIntelligence();
initJournal();
initCockpit();
initDiscipline();
initTape();
initInternals();
initGate();
initSources();
initStrategies();
initAlerts();
chart.onViewChange = () => updateWindowChange();
const money = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
const utc = value => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'UTC', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) + ' UTC' : '—';
const pct = value => `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
let data;
let eventFilter = 'all';
let refreshing = false;
let brokerHistory;
let lastHistoryRequest = 0;
let historySequence = 0;
let chartSource = 'exchange';
let exchangeHistory;
let historyStatus;
let exchangeRequest = 0;
const frameLabels = { 15: '15s', 60: '1m', 300: '5m', 900: '15m', 3600: '1h', 14400: '4h', 21600: '6h', 86400: '1d', 604800: '1w' };
let analysisResult;
let analysisIdentity;
// Live push (/api/stream): the newest stored trade per instrument, stamped with this browser's arrival time.
let liveStream = null;
const liveTicks = new Map();
const paintSamples = [];
let barRefresh = { start: null, at: 0 };
const liveTickFor = instrument => { const tick = liveTicks.get(instrument); return tick && Date.now() - tick.arrivedAt < 60_000 ? tick : null; };
let pendingAnalysis;
let officialQuery;
let officialResults;
let officialRequest = 0;
const eventEvidence = new Map();
const officialMetrics = {
  REAL_GDP: 'Real GDP',
  GOODS_SERVICES_BALANCE: 'Goods and services balance',
  PERSONAL_INCOME: 'Personal income',
  NOMINAL_CONSUMPTION: 'Current-dollar consumer spending',
  CPI: 'Consumer Price Index',
  UNEMPLOYMENT_RATE: 'Unemployment rate',
  PAYROLL_EMPLOYMENT: 'Payroll employment change',
  HOURLY_EARNINGS_CHANGE: 'Average hourly earnings change',
  PPI_FINAL_DEMAND: 'Producer Price Index, final demand',
  EMPLOYMENT_COST_INDEX: 'Employment Cost Index',
  LABOR_PRODUCTIVITY: 'Labor productivity',
  IMPORT_PRICE_INDEX: 'Import Price Index',
  EXPORT_PRICE_INDEX: 'Export Price Index',
};
const officialUnits = { ANNUAL_RATE_PERCENT: '% annualized', MONTHLY_PERCENT: '% month over month', BILLION_USD: ' billion USD',
  PERCENT: '%', JOBS: ' jobs', USD: ' USD', QUARTERLY_PERCENT: '% quarter over quarter' };
let browserNotifications = false;
let pollingNotifications = false;
let inspectedEpisode;
let inspectionRequest = 0;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showError(message) {
  $('connection-error').textContent = message;
  $('connection-error').hidden = false;
}

function alertControls(kind, record) {
  if (!record.outbox) return node('span', 'reviewed', '✓ Reviewed');
  const controls = node('div', 'alert-actions');
  for (const action of ['acknowledge', 'dismiss']) {
    const button = node('button', action === 'dismiss' ? 'dismiss' : '', action === 'dismiss' ? 'Dismiss' : 'Acknowledge');
    button.setAttribute('aria-label', `${action === 'dismiss' ? 'Dismiss' : 'Acknowledge'} ${kind} alert ${record.row_id}`);
    button.addEventListener('click', async () => {
      for (const item of controls.children) item.disabled = true;
      try {
        const response = await fetch('/api/alerts/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'alert-receipt' },
          body: JSON.stringify({ kind, row_id: record.row_id, action }), signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`Receipt HTTP ${response.status}`);
        await refresh();
      } catch (error) { showError(`Alert was not confirmed: ${error.message}. Retry when the local API is available.`); }
      finally { for (const item of controls.children) item.disabled = false; }
    });
    controls.append(button);
  }
  return controls;
}

function renderEvents() {
  const list = $('event-list');
  const open = new Set([...list.querySelectorAll('details[open]')].map(details => details.dataset.eventId));
  list.replaceChildren();
  const all = (officialResults ?? data.events).filter(event => event.rights_tag.display);
  const events = all.filter(event => eventFilter === 'all' || (eventFilter === 'new' ? event.outbox
    : eventFilter === 'tier1' ? isTier1(event) : event.instrument_tags.includes('crypto')));
  // Catalyst corner: a Tier-1 official item first recorded in the last 15 minutes (live sources only), once per item.
  const now = Date.now();
  for (const event of all) {
    const key = `news:${event.id}`;
    const fresh = data.mode === 'LIVE_INTELLIGENCE' && isTier1(event) && (event.revision ?? 1) === 1 && now - Date.parse(event.recorded_at) <= CATALYST.freshMs;
    if (fresh) raiseAlert('catalyst', { key, text: `${String(event.summary).slice(0, 110)}`, level: 'warn', title: event.url ?? '' });
    else clearAlert('catalyst', key);
  }
  $('events-count').textContent = events.length;
  for (const event of events) {
    const sourceName = (data.sources ?? []).find(source => source.id === event.source_id)?.name ?? event.source_id;
    const card = node('article', `event-card${event.outbox ? ' pending' : ''}`);
    const meta = node('div', 'event-meta');
    meta.append(node('span', 'event-source', data.mode === 'SYNTHETIC' ? 'SYNTHETIC RELEASE' : sourceName), node('time', '', utc(event.published_at)));
    const latency = formatLatency(intakeLatencyMs(event));
    if (latency && data.mode === 'LIVE_INTELLIGENCE') meta.append(node('small', 'event-latency', latency));
    const summary = node('h3', 'event-summary', event.summary);
    summary.title = event.summary;
    const tags = node('div', 'event-tags');
    if (isTier1(event)) tags.append(node('span', 'tag tier1', 'TIER-1'));
    for (const tag of event.instrument_tags) tags.append(node('span', 'tag', tag));
    tags.append(node('span', 'tag unverified', event.status === 'verified' ? 'Official publication' : event.status));
    if (event.revision > 1 && data.mode === 'LIVE_INTELLIGENCE') tags.append(node('span', 'tag', `Updated evidence · r${event.revision}`));
    const bottom = node('div', 'event-bottom');
    const link = node('a', '', 'Read release ↗');
    if (data.mode === 'SYNTHETIC') link.textContent = 'Owned fixture';
    else link.href = event.url;
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    bottom.append(link, alertControls('event', event));
    if (data.mode === 'LIVE_INTELLIGENCE') {
      const mute = node('button', 'button', event.muted ? 'Unmute' : 'Mute');
      mute.addEventListener('click', async () => {
        mute.disabled = true;
        try {
          const response = await fetch('/api/intelligence/review', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'intelligence-review' },
            body: JSON.stringify({ id: event.id, action: event.muted ? 'UNMUTE' : 'MUTE' }), signal: AbortSignal.timeout(5000),
          });
          if (!response.ok) throw new Error('Review unavailable');
          await refresh();
        } catch {
          showError('Event review could not be saved.');
        } finally {
          mute.disabled = false;
        }
      });
      bottom.append(mute);
    }
    const codes = { 'federal-reserve': 'FED', 'sec-press': 'SEC', 'ecb-releases': 'ECB', 'bea-releases': 'BEA', 'bls-indicators': 'BLS', 'bls-calendar': 'BLS' };
    const thumb = node('span', 'source-thumb', data.mode === 'SYNTHETIC' ? 'FIX' : codes[event.source_id] ?? String(event.source_id).slice(0, 3).toUpperCase());
    thumb.setAttribute('aria-hidden', 'true');
    card.append(thumb, meta, summary, tags, bottom);
    if (data.mode === 'LIVE_INTELLIGENCE') {
      const history = node('details', 'radar-details');
      history.dataset.eventId = event.id;
      history.open = open.has(event.id);
      const entries = node('ul');
      history.append(node('summary', '', 'Evidence history'), entries);
      history.addEventListener('toggle', async () => {
        if (!history.open || entries.children.length) return;
        try {
          const identity = `${event.id}/${event.revision}`;
          let cached = eventEvidence.get(identity);
          if (!cached || Date.now() - cached.fetchedAt >= 15_000) {
            const response = await fetch(`/api/intelligence/case?id=${encodeURIComponent(event.id)}&source=${encodeURIComponent(event.source_id)}`, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) throw new Error('Failed to load evidence history');
            cached = { ...await response.json(), fetchedAt: Date.now() };
            if (eventEvidence.size >= 100) eventEvidence.delete(eventEvidence.keys().next().value);
            eventEvidence.set(identity, cached);
          }
          for (const revision of cached.timeline) {
            const item = node('li', '', `r${revision.body.revision} · known ${utc(revision.first_known_at)} · ${revision.body.publisher} · ${revision.body.summary}`);
            if (revision.body.verificationScope === 'OFFICIAL_REPORTED_SNAPSHOT') {
              item.append(node('small', '', ` Digest published ${utc(revision.published_at)}. The figures span individual releases.`));
            }
            if (revision.body.facts?.length) {
              const values = node('ul');
              for (const fact of revision.body.facts) {
                const value = node('li', '', `${officialMetrics[fact.metric]} · ${fact.period} · ${fact.value}${officialUnits[fact.unit]}${fact.preliminary ? ' · preliminary' : ''}`);
                if (fact.sourceUrl) {
                  const link = node('a', '', ' · Release page');
                  link.href = fact.sourceUrl;
                  link.target = '_blank';
                  link.rel = 'noopener noreferrer';
                  value.append(link);
                }
                values.append(value);
              }
              item.append(values);
            }
            entries.append(item);
          }
          const responses = cached.investigations.filter(item => item.body.direction === 'NEWS_TO_MARKET');
          const settled = new Set(responses.map(item => item.body.requestId).filter(Boolean));
          for (const { id, instrument, body } of responses) {
            if (settled.has(id)) continue;
            const status = body.state.replaceAll('_', ' ').toLowerCase();
            const windowEnd = body.windowEnd ?? body.deadline;
            const basis = body.basis === 'ETORO_BID' ? ' · eToro bid' : body.basis === 'COINBASE_TRADE_LAST' ? ' · Coinbase trades'
              : body.basis === 'ALPACA_IEX_TRADE_LAST' ? ' · IEX trades (single venue, 15 s bars)' : '';
            const observed = typeof body.observed === 'number' ? ` · ${pct(body.observed)}` : '';
            const samples = typeof body.count === 'number' ? ` · ${body.count} observations` : '';
            entries.append(node('li', '', `${instrument}${basis} · ${status}${observed}${samples} · ${utc(body.windowStart)} to ${utc(windowEnd)} · causation unestablished`));
          }
          const linked = new Set();
          for (const { instrument, body } of cached.investigations) {
            if (body.relatedEventId !== event.id || !body.episodeId || linked.has(body.episodeId)) continue;
            linked.add(body.episodeId);
            const item = node('li', '', `${instrument} · ${body.basis === 'ETORO_BID' ? 'eToro bid' : 'Coinbase trades'} · related market episode`);
            const inspect = node('button', 'button', 'Inspect episode');
            inspect.type = 'button';
            inspect.addEventListener('click', () => beginEpisodeInspection(body.episodeId));
            item.append(' ', inspect);
            entries.append(item);
          }
        } catch {
          showError('Evidence history is unavailable. Reopen the timeline to retry.');
        }
      });
      card.append(history);
    }
    list.append(card);
  }
  if (!events.length) {
    const empty = node('div', 'empty-state');
    empty.append(node('span', '', '▤'), node('b', '', 'No releases in this view'), node('p', '', eventFilter === 'new' ? 'All displayed alerts have been reviewed.' : 'No matching releases in the available evidence.'));
    list.append(empty);
  }
}

function renderEpisodes() {
  const list = $('episode-list');
  const filter = $('episode-filter').value;
  const episodes = data.episodes.filter(episode => episode.rights_tag.display && (filter === 'all' || episode.status === filter));
  list.replaceChildren();
  $('episode-empty').hidden = episodes.length > 0;
  for (const episode of episodes) {
    const row = node('tr');
    const instrument = node('td');
    const broker = episode.source_id === 'etoro-private-quotes';
    instrument.append(node('strong', '', episode.instrument), node('small', '', (broker ? 'eToro bid · ' : '') + utc(episode.observed_at)));
    const move = node('td', episode.price_change_pct >= 0 ? 'up' : 'down', pct(episode.price_change_pct));
    const status = node('td');
    status.append(node('span', `status-pill${episode.status === 'active' ? ' ok' : ''}`, episode.status.toUpperCase()));
    status.title = episode.end_at ? `Resolved ${utc(episode.end_at)}` : `Detected ${utc(episode.observed_at)}; anchored to ${money(episode.start_price)}`;
    const revision = node('td', '', `r${episode.revision}`);
    if (data.mode === 'LIVE_INTELLIGENCE') {
      const inspect = node('button', 'button', 'Evidence');
      inspect.type = 'button';
      inspect.dataset.episodeId = episode.id;
      inspect.setAttribute('aria-label', `Inspect ${episode.instrument} episode evidence`);
      inspect.addEventListener('click', () => beginEpisodeInspection(episode.id));
      revision.append(node('br'), inspect);
    }
    const alert = node('td'); alert.append(alertControls('episode', episode));
    row.append(instrument, move, status, revision, alert);
    list.append(row);
  }
}

function beginEpisodeInspection(id) {
  inspectedEpisode = id;
  $('episode-inspection').hidden = false;
  $('episode-inspection-title').focus();
  $('episode-inspection-status').textContent = 'Loading episode evidence…';
  $('episode-revisions').replaceChildren();
  $('episode-investigations').replaceChildren();
  void loadEpisodeInspection();
}

async function loadEpisodeInspection() {
  const request = ++inspectionRequest;
  try {
    const response = await fetch(`/api/market/episode?id=${encodeURIComponent(inspectedEpisode)}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Episode unavailable');
    const { episode, timeline, investigations } = await response.json();
    if (request !== inspectionRequest) return;
    const label = value => value.replaceAll('_', ' ').toLowerCase();
    $('episode-inspection-title').textContent = `${episode.instrument} episode evidence`;
    $('episode-inspection-status').textContent = `First detected ${utc(episode.observed_at)}`;
    $('episode-revisions').replaceChildren(...timeline.map(({ body, first_known_at: at }) => {
      const row = node('li', '', `r${body.revision} · ${label(body.state)} · known ${utc(at)}`);
      const links = { REVERSED_INTO: 'reversed into', REVERSAL_OF: 'reversal of', CONTINUATION_AFTER_SPLIT: 'continues after a gap split of',
        SPLIT_BY_COVERAGE_GAP: 'split by a coverage gap', MERGED_SIGNAL: 'merged signal' };
      const t = body.transition;
      if (t) {
        row.append(` · ${links[t.type] ?? label(t.type)}`);
        if (t.episodeId) {
          const jump = node('button', 'link-button', ` episode ${t.episodeId.slice(0, 8)}`); jump.type = 'button';
          jump.addEventListener('click', () => beginEpisodeInspection(t.episodeId));
          row.append(jump);
        } else if (t.detector) row.append(` (${label(t.detector)})`);
      }
      if (body.reason && body.revision > 1) row.append(` · ${label(body.reason)}`);
      if (body.detector) row.append(` · ${label(body.detector)}`);
      const structure = body.structure;
      if (structure) row.append(` · prior range ${structure.priorLow}–${structure.priorHigh} · ${structure.relativeVolume.toFixed(2)}× volume`);
      const technical = body.technicalContext;
      if (technical) row.append(` · ${label(technical.state)} · ${label(technical.volatility)} volatility`);
      return row;
    }));
    const cases = $('episode-investigations');
    cases.replaceChildren(...investigations.map(({ body }) => {
      const row = node('li', '', `OIB · ${label(body.state)} · causation unestablished`);
      for (const source of body.supporting ?? []) {
        const link = node('a', '', ` · ${source.title}`);
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        row.append(link);
      }
      return row;
    }));
    if (!investigations.length) cases.append(node('li', '', 'No linked OIB investigation.'));
  } catch {
    if (request === inspectionRequest) $('episode-inspection-status').textContent = 'Episode evidence unavailable. Select the episode to retry.';
  }
}

$('close-episode-inspection').addEventListener('click', () => {
  const previous = inspectedEpisode;
  inspectedEpisode = null;
  inspectionRequest++;
  $('episode-inspection').hidden = true;
  document.querySelector(`[data-episode-id="${CSS.escape(previous)}"]`)?.focus();
});

function renderSources() {
  const list = $('source-list'); list.replaceChildren();
  let fresh = 0;
  for (const source of data.sources) {
    const isFresh = source.status === 'ok' && !source.stale;
    if (isFresh) fresh++;
    const row = node('article', 'source-row');
    const top = node('div', 'source-top');
    top.append(node('strong', '', source.name),
      node('span', `status-pill${isFresh ? ' ok' : ' warning'}`, source.status === 'synthetic' ? 'SYNTHETIC' : source.status === 'error' ? 'ERROR' : isFresh ? 'FRESH' : source.status === 'waiting' ? 'WAITING' : 'STALE'));
    const details = node('div', 'source-details');
    const fields = [['Updated at', utc(source.updated_at)], ['Latest data', utc(source.data_at)],
      ['Origin', source.status === 'synthetic' ? 'Offline fixture' : source.url ? new URL(source.url).hostname : source.trade_span ? 'Coinbase Exchange' : 'Unavailable']];
    if (source.trade_span) {
      fields.push(['Observed trade IDs', `${source.trade_span.gaps} gaps · ${source.trade_span.missingIds.toLocaleString('en-US')} IDs missing`]);
    }
    if (source.transport) {
      fields.push(['Filtered transport sequence', `${source.transport.jumps ?? 0} jumps · ${source.transport.reordered ?? 0} reordered`]);
    }
    if (source.reconciliation) {
      const reconciliation = source.reconciliation;
      fields.push(['REST reconciliation', reconciliation.status === 'ok'
        ? `${reconciliation.inserted_count} inserted · ${utc(reconciliation.recorded_at)}`
        : `${reconciliation.error} · ${utc(reconciliation.recorded_at)}`]);
      const overlap = reconciliation.overlap;
      if (overlap) fields.push(['WebSocket / REST overlap',
        `${overlap.exact}/${overlap.compared} exact · ${overlap.timestampDisagreements} time differences · ${overlap.conflicts} conflicts`]);
    }
    for (const [label, value] of fields) {
      const pair = node('div'); pair.append(node('span', '', label), node('b', '', value)); details.append(pair);
    }
    row.append(top, details);
    if (source.error) row.append(node('p', 'source-error', `${source.error} · last attempt ${utc(source.attempted_at)}`));
    list.append(row);
  }
  for (const provider of data.providers) {
    const row = node('article', 'source-row');
    const top = node('div', 'source-top');
    top.append(node('strong', '', provider.name), node('span', 'status-pill warning', provider.status));
    row.append(top, node('p', 'source-error', provider.reason));
    list.append(row);
  }
  $('source-coverage').textContent = `${fresh} live`;
  const market = (data.market && data.sources.find(source => source.id === data.market.sourceId)) ?? data.sources.find(source => source.kind === 'market');
  const healthy = market.status === 'ok' && !market.stale;
  $('market-health').textContent = market.status === 'synthetic' ? 'SYNTHETIC' : market.status === 'development' ? 'DEVELOPMENT' : healthy ? 'FEED FRESH' : market.status === 'error' ? 'FEED ERROR' : market.stale && market.updated_at ? 'DATA STALE' : 'WAITING';
  $('market-health').className = `status-pill ${healthy ? 'ok' : 'warning'}`;
  $('chart-updated').textContent = `Updated ${utc(market.updated_at)}`;
}

// Issue #105: the picker lists every live market (Coinbase crypto, Alpaca IEX equities) and the frame list follows the
// selected instrument, so an equity never offers a 4h or weekly frame it does not have.
function syncExchangeControls() {
  const picker = $('exchange-instrument');
  const available = data.market.availableInstruments ?? [];
  const groups = data.market.instrumentGroups ?? [{ label: 'Instruments', instruments: available }];
  const signature = JSON.stringify(groups);
  if (picker.dataset.groups !== signature) {
    picker.replaceChildren(...groups.map(group => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      optgroup.append(...group.instruments.map(instrument => new Option(instrument.endsWith('.IEX') ? `${instrument.slice(0, -4)} · IEX`
        : instrument.endsWith('.SIM') ? `${instrument.slice(0, -4)} · SIM` : instrument, instrument)));
      return optgroup;
    }));
    picker.dataset.groups = signature;
    picker.value = available.includes(data.instrument) ? data.instrument : available[0] ?? '';
    const remembered = selectedAsset();
    if (remembered && remembered !== picker.value && available.includes(remembered)) {
      picker.value = remembered;
      picker.dispatchEvent(new Event('change'));
    } else if (picker.value && remembered !== picker.value) {
      // Nothing remembered, or the remembered asset is not served in this mode: the chart's instrument becomes the shared
      // selection, so the dossier, intelligence and cockpit never describe a different market from the chart.
      selectAsset(picker.value);
    }
  }
  const history = $('exchange-series').value === 'history';
  const frames = (history ? data.market.historicalFrames : data.market.frames) ?? [];
  const interval = $('exchange-interval');
  if (frames.length && interval.dataset.frames !== `${history}:${frames.join(',')}`) {
    const previous = Number(interval.value);
    interval.replaceChildren(...frames.map(seconds => new Option(frameLabels[seconds] ?? `${seconds}s`, seconds)));
    interval.value = String(frames.includes(previous) ? previous : 60);
    interval.dataset.frames = `${history}:${frames.join(',')}`;
  }
}

function equityEmptyDetail() {
  if (data.market.rights && !data.market.rights.derive) return 'IEX bars need the founder rights attestation for retain and derive (Sources → Rights). Until then Genesis only counts trades.';
  const session = data.market.session?.state;
  if (session === 'CLOSED') return 'The US market is closed; candles appear when IEX trades print in the next session.';
  if (data.market.streamPhase && data.market.streamPhase !== 'SUBSCRIBED') return `Alpaca stream ${data.market.streamPhase.toLowerCase().replaceAll('_', ' ')}; waiting for the subscription.`;
  return 'Waiting for IEX trades to close the first candle.';
}

function render() {
  $('official-search').hidden = data.mode !== 'LIVE_INTELLIGENCE';
  const watched = $('watched-assets');
  watched.replaceChildren(...(data.watchlist ?? []).map(asset => {
    const button = node('button', 'button', `${asset} ×`);
    button.type = 'button';
    button.setAttribute('aria-label', `Unfollow ${asset}`);
    button.addEventListener('click', () => void updateWatchlist(asset, 'UNFOLLOW'));
    return button;
  }));
  $('notification-controls').hidden = data.mode !== 'LIVE_INTELLIGENCE' || typeof Notification !== 'function';
  if (data.mode === 'LIVE_INTELLIGENCE') {
    $('runtime-mode').textContent = 'READ-ONLY · LIVE INTELLIGENCE';
    $('market-mode').textContent = 'UNAVAILABLE';
    $('market-symbol').textContent = 'Market';
    $('last-price-label').textContent = 'Latest closed candle';
    $('chart-title').textContent = 'Market chart';
    $('chart-source').textContent = 'No authorized continuous market feed is configured';
    $('release-title').textContent = 'Official releases';
    $('release-mode').textContent = 'OFFICIAL METADATA';
    $('release-source').textContent = 'Titles and publication times supplied by the credited agencies.';
  }
  if (data.mode === 'DEVELOPMENT') {
    $('runtime-mode').textContent = 'DEVELOPMENT · SYNTHETIC MARKET';
    $('radar-subtitle').textContent = 'Deterministic synthetic market for development: not market data';
  }
  if (data.mode === 'LIVE_INTELLIGENCE') {
    $('chart-empty-detail').textContent = 'Waiting for authorized broker market data.';
    $('radar-subtitle').textContent = 'Market observations and official releases';
  }
  renderBroker(data.broker);
  $('exchange-chart-controls').hidden = !data.market;
  if (data.market) syncExchangeControls();
  const equity = data.market?.provider === 'ALPACA_IEX';
  const development = data.market?.provider === 'GENESIS_DEVELOPMENT';
  $('exchange-series').hidden = !(data.market?.historicalFrames?.length);
  const useExchangeHistory = Boolean(data.market && chartSource === 'exchange' && $('exchange-series').value === 'history');
  const selectedHistory = (!data.market || chartSource === 'broker') &&
    brokerHistory?.instrument.id === Number($('broker-instrument').value) ? brokerHistory : null;
  if (data.market && !selectedHistory) {
    $('chart-title').textContent = data.instrument;
    $('chart-source').textContent = development
      ? `DEVELOPMENT · deterministic synthetic candles · not market data${data.market.session ? ` · ${(data.market.session.state ?? 'UNKNOWN').toLowerCase()} session (NYSE calendar)` : ''}`
      : equity ? `Alpaca · IEX single venue · provisional trade-derived candles · ${(data.market.session?.state ?? 'UNKNOWN').toLowerCase()} session`
        : 'Coinbase Exchange · provisional trade-derived candles';
    $('chart-source').title = equity || development ? data.market.coverageNote ?? '' : '';
    $('chart-empty-detail').textContent = development ? (data.market.session && data.market.session.state !== 'REGULAR' ? 'Synthetic equities print only in NYSE regular sessions; the last session\'s bars are shown when available.' : 'Generating synthetic bars.')
      : equity ? equityEmptyDetail() : 'Waiting for a later trade to close the first candle.';
    $('market-symbol').textContent = data.instrument;
    $('market-mode').textContent = development ? 'DEVELOPMENT' : equity ? 'IEX' : 'COINBASE';
    $('last-price-label').textContent = development ? 'Latest synthetic close (not a market price)' : equity ? 'Latest provisional IEX close' : 'Latest provisional close';
  }
  if (useExchangeHistory) {
    $('chart-title').textContent = $('exchange-instrument').value;
    $('chart-source').textContent = equity ? 'Alpaca · provider-aggregated IEX bars · context only, never used for detection' : 'Coinbase Exchange · historical REST candles';
    $('chart-empty-detail').textContent = historyStatus || 'Loading closed historical candles.';
    $('market-symbol').textContent = $('exchange-instrument').value;
    $('market-mode').textContent = equity ? 'ALPACA REST' : 'COINBASE REST';
    $('last-price-label').textContent = 'Historical candle close';
  }
  const candles = selectedHistory?.candles ?? (useExchangeHistory ? exchangeHistory?.candles ?? [] : data.candles);
  const latest = candles.at(-1);
  const showAnalysis = selectedHistory ? Boolean(data.broker?.technicalAnalysis) :
    Boolean(data.market?.technicalAnalysis && chartSource === 'exchange' && !(equity && useExchangeHistory));
  $('technical-analysis').hidden = !showAnalysis;
  const analysisKey = showAnalysis && latest
    ? selectedHistory
      ? `etoro/${selectedHistory.instrument.id}/${$('broker-interval').value}/${selectedHistory.candleRevision}`
      : useExchangeHistory
        ? `coinbase-history/${exchangeHistory.instrument}/${exchangeHistory.interval_seconds}/${exchangeHistory.contentHash}`
        : `coinbase/${data.instrument}/${data.interval_seconds}/${latest.start_ts}/${latest.revision}`
    : null;
  const selectedPattern = $('technical-pattern-filter').value;
  // Overlays of the bar before stay drawn while this bar's analysis loads (reusePreviousAnalysis explains the bound).
  chart.technical = analysisKey && analysisResult && (analysisIdentity === analysisKey || reusePreviousAnalysis(analysisIdentity, analysisKey))
    ? { ...analysisResult, patterns: selectedPattern ? analysisResult.patterns.filter(pattern => pattern.key === selectedPattern) : analysisResult.patterns }
    : null;
  const structureWanted = ['levels', 'profile', 'zones', 'scenarios', 'formations', 'vwap', 'liquidity'].some(name => chart.show[name]);
  const vwapState = chart.technical?.intelligence?.vwap?.status;
  $('vwap-toggle').classList.toggle('unavailable', vwapState !== 'OK');
  $('vwap-toggle').title = !chart.technical ? 'Unavailable: VWAP needs the analysis engine, real traded volume and a declared session anchor'
    : vwapState === 'VOLUME_NOT_ELIGIBLE' ? 'Unavailable: this series has no real traded volume (broker quotes)'
      : vwapState !== 'OK' ? 'Unavailable: no bars inside the declared session anchor' : `VWAP: ${chart.technical.intelligence.vwap.anchor}`;
  if (($('technical-analysis').open || structureWanted) && analysisKey && analysisIdentity !== analysisKey) void loadTechnicalAnalysis(analysisKey);
  if (selectedHistory) {
    $('chart-title').textContent = selectedHistory.instrument.name;
    $('chart-source').textContent = `eToro · ${$('broker-interval').value} · bid candles`;
    $('market-symbol').textContent = selectedHistory.instrument.symbol;
    $('market-mode').textContent = 'ETORO BID';
    $('last-price-label').textContent = 'Closed broker bid candle';
  }
  const pushed = data.market && !selectedHistory && !useExchangeHistory && !development ? liveTickFor(data.instrument) : null;
  if (pushed && (!latest || pushed.eventMs >= latest.start_ts * 1000)) {
    $('last-price').textContent = money(pushed.price);
    $('last-price-label').textContent = equity ? 'Last IEX trade · pushed when stored' : 'Last trade · pushed when stored';
  } else $('last-price').textContent = latest ? (selectedHistory ? latest.close.toLocaleString('en-US') : money(latest.close)) : '—';
  $('active-count').textContent = data.counts.active;
  $('pending-count').textContent = data.counts.pending;
  $('threshold-label').textContent = data.detector.structural ? 'Range / displacement' : `|move| > ${data.detector.threshold_pct.toFixed(2)}%`;
  $('detector-description').textContent = data.detector.structural
    ? 'Volume-supported range breaks or >2% adjacent-minute displacement'
    : `Trigger > ${data.detector.threshold_pct}% · recovery ≤ ${data.detector.resolve_pct}%`;
  $('snapshot-time').textContent = `Snapshot ${utc(data.updated_at)}`;
  $('chart-empty').hidden = candles.length > 0;
  chart.releases = data.events ?? [];
  chart.setData(candles, useExchangeHistory ? [] : data.episodes.filter(episode => {
    if (!episode.rights_tag.display) return false;
    const broker = episode.source_id === 'etoro-private-quotes';
    return selectedHistory ? broker && episode.instrument === selectedHistory.instrument.marketInstrument
      : !broker && episode.instrument === data.instrument;
  }),
    selectedHistory ? { interval: selectedHistory.interval_seconds, symbol: selectedHistory.instrument.symbol, volumeUnit: '' }
      : data.market ? { interval: useExchangeHistory ? Number($('exchange-interval').value) : data.interval_seconds,
        symbol: useExchangeHistory ? $('exchange-instrument').value : data.instrument,
        volumeUnit: development ? 'synthetic units' : equity ? 'shares (IEX)' : $('exchange-instrument').value.split('-')[0] } : undefined);
  void syncDrawingKey(selectedHistory ? selectedHistory.instrument.marketInstrument : data.market ? $('exchange-instrument').value : 'BTC-USD',
    selectedHistory ? 'ETORO_BID' : development ? 'DEVELOPMENT_SYNTHETIC' : equity ? 'ALPACA_IEX_TRADE_LAST' : data.market ? 'COINBASE_TRADE_LAST' : 'SYNTHETIC');
  for (const [range, label] of [['60', '1H'], ['180', '3H']]) {
    const button = $('range-controls').querySelector(`[data-range="${range}"]`);
    button.textContent = chart.interval === 60 ? label : `${range} BARS`;
  }
  updateWindowChange();
  const sentinel = data.sentinel.at(-1);
  $('sentinel-evidence').textContent = sentinel
    ? `Sentinel · ${sentinel.body.direction} · ${sentinel.body.state} · revision ${sentinel.body.revision} · provisional`
    : 'Sentinel · no qualifying observation';
  const advisory = data.advisory.at(-1)?.body;
  $('verity-review').textContent = advisory
    ? `Verity advisory · ${advisory.recommendation} · account costs ${advisory.accountCosts} · authority ${advisory.executionAuthority}`
    : 'Verity advisory · unavailable';
  const frames = $('timeframe-context');
  frames.replaceChildren();
  for (const frame of data.timeframeContext?.timeframes ?? []) {
    const seconds = frame.timeframeSeconds;
    const label = seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${seconds / 60}m` : `${seconds / 3600}h`;
    const result = frame.status === 'PROVISIONAL'
      ? `${frame.status} · ${frame.direction} ${pct(frame.movePct)}`
      : `${frame.status} · ${frame.reason.replaceAll('_', ' ').toLowerCase()}`;
    frames.append(node('li', '', `${label} · ${result}`));
  }
  for (const frame of data.market?.technicalByFrame ?? []) {
    const label = frame.timeframe < 60 ? `${frame.timeframe}s` : `${frame.timeframe / 60}m`;
    frames.append(node('li', '', `${label} · ${frame.state.replaceAll('_', ' ').toLowerCase()} · volatility ${frame.volatility.replaceAll('_', ' ').toLowerCase()} · provisional · ${utc(frame.barEndMs)}`));
  }
  const calendarSource = (data.sources ?? []).find(source => source.id === 'bls-calendar');
  const calendar = data.economicCalendar;
  document.dispatchEvent(new CustomEvent('genesis:calendar', { detail: calendar ?? null }));
  const upcoming = calendar ? calendar.events.filter(event => event.status === 'SCHEDULED').slice(0, 8) : [];
  $('upcoming-releases').replaceChildren(...upcoming.map(event => {
    const row = node('tr');
    row.append(node('td', '', utc(event.scheduledAt).replace(' UTC', '')), node('td', '', event.title), node('td', '', calendar.publisher));
    return row;
  }));
  if (calendar) {
    $('calendar-source').href = calendar.sourceUrl;
    $('calendar-source').textContent = `Source: ${calendar.publisher}`;
  } else $('calendar-source').textContent = '';
  $('calendar-status').textContent = !calendar ? (data.mode === 'LIVE_INTELLIGENCE'
    ? `Unavailable: BLS schedule ${calendarSource?.error ? `returned ${calendarSource.error}` : 'not yet received'}. Impact ratings are not assigned without a defined basis.`
    : data.mode === 'DEVELOPMENT' ? 'No official calendar in development mode (no network sources).' : 'No official calendar in fixture mode.')
    : upcoming.length ? 'Scheduled official releases. Impact basis not defined; consensus and forecasts unavailable.' : 'No upcoming entries in the available schedule.';
  $('company-fundamentals').hidden = !data.fundamentals?.length;
  const fundamentals = $('fundamental-metrics');
  fundamentals.replaceChildren();
  for (const company of data.fundamentals ?? []) {
    const entry = node('li', '', `${company.instrument} · received ${utc(company.receivedAt)}`);
    const metrics = node('ul');
    for (const [label, item, percent] of [['Current ratio', company.currentRatio, false], ['Annual net margin', company.annualNetMargin, true]]) {
      const metric = node('li', '', item
        ? `${label} · ${percent ? pct(item.ratio * 100) : item.ratio.toFixed(2)} · ${item.numerator.periodEnd}`
        : `${label} · unavailable`);
      if (item) {
        const link = node('a', '', ` · Form ${item.numerator.form}`);
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        metric.append(link);
      }
      metrics.append(metric);
    }
    entry.append(metrics);
    fundamentals.append(entry);
  }
  const investigations = $('investigations');
  investigations.replaceChildren();
  for (const claim of data.claims) {
    investigations.append(node('li', '', `${claim.body.family} · ${claim.body.summary}`));
  }
  for (const item of data.investigations) {
    const evidence = item.body;
    if (data.mode === 'SYNTHETIC' && evidence.state === 'OBSERVATION_WINDOW_OPEN') continue;
    const state = evidence.state.replaceAll('_', ' ').toLowerCase();
    const response = typeof evidence.observed === 'number' ? ` · ${pct(evidence.observed)}` : '';
    const venue = evidence.basis === 'ETORO_BID' ? ' · eToro bid' : evidence.basis === 'COINBASE_TRADE_LAST' ? ' · Coinbase trade' : '';
    const entry = node('li', '', `${item.instrument} · ${evidence.direction.replaceAll('_', ' ').toLowerCase()} · ${state}${response}${venue} · causation unestablished`);
    if (data.mode === 'LIVE_INTELLIGENCE') for (const source of evidence.supporting ?? []) {
      const link = node('a', '', ` · ${source.title}`);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      entry.append(link);
    }
    investigations.append(entry);
  }
  for (const review of data.investigationReviews) {
    investigations.append(node('li', '', `Advisory review · ${review.body.decision}`));
  }
  const genesis = data.genesisReviews.at(-1)?.body;
  investigations.append(node('li', '', genesis
    ? `Genesis evidence review · ${genesis.action} · ${genesis.candlesReviewed} synthetic candles`
    : 'Genesis evidence review · unavailable'));
  renderEvents(); renderEpisodes(); renderSources();
  if (useExchangeHistory) {
    $('market-health').textContent = exchangeHistory ? 'HISTORICAL · REST' : historyStatus ? 'HISTORY UNAVAILABLE' : 'LOADING HISTORY';
    $('market-health').className = `status-pill ${exchangeHistory ? 'ok' : 'warning'}`;
    $('chart-updated').textContent = exchangeHistory ? `Observed ${utc(exchangeHistory.receivedAt)}` : 'Waiting for history';
  }
  if (selectedHistory) {
    const quote = data.broker?.instruments.find(item => item.id === selectedHistory.instrument.id)?.quote;
    $('market-health').textContent = quote && !quote.stale ? 'BROKER QUOTE FRESH' : 'BROKER QUOTE UNAVAILABLE OR STALE';
    $('market-health').className = `status-pill ${quote && !quote.stale ? 'ok' : 'warning'}`;
    $('chart-updated').textContent = latest ? `Latest close ${utc((latest.start_ts + chart.interval) * 1000)}` : 'No closed candles';
  }
}

function updateWindowChange() {
  const latest = chart.bars.at(-1);
  const first = latest && chart.bars.find(bar => bar.start_ts > latest.start_ts - chart.range * chart.interval);
  const change = latest && first ? (latest.close - first.open) / first.open * 100 : null;
  $('window-change').textContent = change === null ? '—' : `${pct(change)} window`;
  $('window-change').className = `metric-change ${change >= 0 ? 'up' : 'down'}`;
}

// Header price from the newest pushed stored trade, only on the live exchange series and only when it is newer than the last candle.
function paintLivePrice() {
  const tick = liveTickFor(data?.instrument);
  if (!tick || !data.market || chartSource !== 'exchange' || $('exchange-series').value === 'history' || data.market.provider === 'GENESIS_DEVELOPMENT') return;
  const newest = data.candles?.at(-1);
  if (newest && tick.eventMs < newest.start_ts * 1000) return;
  $('last-price').textContent = money(tick.price);
  $('last-price-label').textContent = data.market.provider === 'ALPACA_IEX' ? 'Last IEX trade · pushed when stored' : 'Last trade · pushed when stored';
}

function connectLiveStream() {
  if (liveStream || typeof EventSource === 'undefined' || data?.mode !== 'LIVE_INTELLIGENCE' || !data.market) return;
  liveStream = new EventSource('/api/stream'); // reconnects by itself; the 15 s poll continues regardless
  liveStream.addEventListener('trades', event => {
    const arrival = performance.now();
    let tick;
    try { tick = JSON.parse(event.data); } catch { return; }
    if (typeof tick?.instrument !== 'string' || !Number.isFinite(tick.price) || !Number.isSafeInteger(tick.eventMs)) return;
    tick.arrivedAt = Date.now();
    liveTicks.set(tick.instrument, tick);
    document.dispatchEvent(new CustomEvent('genesis:tick', { detail: tick }));
    if (tick.instrument !== data?.instrument) return;
    paintLivePrice(); // text only: the chart itself redraws when a candle closes
    requestAnimationFrame(() => { if (paintSamples.length < 1000) paintSamples.push(performance.now() - arrival); });
    // A stored trade a whole bar after the newest candle means that candle's successor has closed: refresh now, not at the poll.
    const newest = data.candles?.at(-1), seconds = data.interval_seconds;
    if (newest && seconds && tick.eventMs >= (newest.start_ts + 2 * seconds) * 1000 &&
        (barRefresh.start !== newest.start_ts || Date.now() - barRefresh.at > 5000)) {
      barRefresh = { start: newest.start_ts, at: Date.now() };
      // Coinbase closes a bar when the later trade is stored; IEX bars close after the engine's 2 s grace.
      setTimeout(() => void refresh(), tick.venue === 'ALPACA_IEX' ? 2500 : 400);
    }
  });
}

// Browser half of the display latency (arrival to paint), sent in bounded batches; the host keeps the percentiles.
setInterval(() => {
  if (!paintSamples.length) return;
  const batch = paintSamples.splice(0, 200);
  void fetch('/api/stream/latency', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'latency' },
    body: JSON.stringify({ arrivalToPaintMs: batch }) }).catch(() => {});
}, 30_000);

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  $('refresh').disabled = true;
  try {
    const params = new URLSearchParams({ instrument: $('exchange-instrument').value, seconds: $('exchange-interval').value });
    const response = await fetch(`/api/radar?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`API HTTP ${response.status}`);
    data = await response.json();
    // The cockpit's calculator, tilt guard and journal reconciliation read the read-only eToro account from here.
    document.dispatchEvent(new CustomEvent('genesis:broker', { detail: data.broker ?? null }));
    if (officialQuery) await loadOfficialEvents();
    $('connection-error').hidden = true;
    render();
    connectLiveStream();
    const engines = (data.mode === 'LIVE_INTELLIGENCE' || data.mode === 'DEVELOPMENT') && Boolean(data.market);
    void refreshOpportunities(engines);
    void refreshPressure(engines);
    updateShell(data);
    if (inspectedEpisode) void loadEpisodeInspection();
    if (browserNotifications) void deliverBrowserNotifications();
    if (data.broker?.instruments.length && (!data.market || chartSource === 'broker') && Date.now() - lastHistoryRequest >= 60_000) void refreshBrokerChart();
  } catch (error) { showError(`Local API unavailable: ${error.message}. Last snapshot retained; timestamps may be stale.`); }
  finally { refreshing = false; $('refresh').disabled = false; }
}

async function deliverBrowserNotifications() {
  if (pollingNotifications || !browserNotifications || Notification.permission !== 'granted') return;
  pollingNotifications = true;
  const send = (path, body) => fetch(`/api/notifications/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'browser-notification' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  try {
    const response = await send('claim', {});
    if (!response.ok) throw new Error();
    for (const { id, token, title, body } of await response.json()) {
      if (!browserNotifications) return;
      new Notification(title, { body, tag: id, renotify: false });
      if (!(await send('dispatched', { id, token })).ok) throw new Error();
    }
    $('notification-status').textContent = 'Browser alerts active in this session.';
  } catch {
    $('notification-status').textContent = 'Browser alert dispatch interrupted. The alert inbox remains available.';
  } finally {
    pollingNotifications = false;
  }
}

$('toggle-notifications').addEventListener('click', async () => {
  if (browserNotifications) browserNotifications = false;
  else {
    try { browserNotifications = await Notification.requestPermission() === 'granted'; }
    catch { browserNotifications = false; }
  }
  $('toggle-notifications').setAttribute('aria-pressed', String(browserNotifications));
  $('toggle-notifications').textContent = browserNotifications ? 'Pause browser alerts' : 'Enable browser alerts';
  $('notification-status').textContent = browserNotifications ? 'Browser alerts active in this session.' : 'In-app alerts available.';
  if (browserNotifications) void deliverBrowserNotifications();
});

async function updateWatchlist(asset, action) {
  try {
    const response = await fetch('/api/intelligence/watchlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'intelligence-review' },
      body: JSON.stringify({ asset, action }), signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error();
    data.watchlist = (await response.json()).watchlist;
    if (officialQuery) await loadOfficialEvents();
    render();
  } catch {
    showError('Watchlist update failed. Enter an asset symbol, MACRO or CRYPTO.');
  }
}

$('follow-asset').addEventListener('click', () => void updateWatchlist($('official-asset').value, 'FOLLOW'));

async function loadOfficialEvents() {
  const seq = ++officialRequest;
  const response = await fetch(`/api/intelligence?${officialQuery}`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Intelligence search is unavailable');
  const entries = await response.json();
  if (seq === officialRequest) officialResults = entries;
}

$('official-search').addEventListener('submit', async event => {
  event.preventDefault();
  officialQuery = new URLSearchParams({
    query: $('official-keyword').value, asset: $('official-asset').value, view: $('official-view').value,
  });
  try {
    await loadOfficialEvents();
    renderEvents();
  } catch {
    showError('Intelligence search is unavailable.');
  }
});

const formatTechnical = value => value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: 4 });

function renderTechnicalPatterns(result) {
  const selected = $('technical-pattern-filter').value;
  const matches = selected ? result.patterns.filter(pattern => pattern.key === selected) : result.patterns.slice(0, 20);
  $('technical-patterns').replaceChildren(...matches.map(pattern => {
    const context = pattern.context;
    const details = [utc(pattern.time * 1000), pattern.name, pattern.engine];
    if (pattern.direction) details.push(`${pattern.direction.toLowerCase()} implication · geometric match`);
    if (pattern.points?.length) details.push(pattern.points.map(point => `${point.label} ${formatTechnical(point.price)}`).join(' '));
    if (context?.precedingTrend) details.push(`prior trend ${context.precedingTrend.toLowerCase()}`);
    if (context?.priorVolumeRatio) details.push(`${formatTechnical(context.priorVolumeRatio)}× prior volume`);
    if (context?.emaPeriods) details.push(context.emaPeriods.map(period => `EMA${period}`).join(', '));
    if (pattern.routing) details.push(`${pattern.routing.route.toLowerCase()}: ${pattern.routing.reason}${pattern.routing.confirmation ? ' · next-candle confirmation required' : ''}`);
    if (pattern.guideScore) details.push(`guide score ${formatTechnical(pattern.guideScore.score)}/${pattern.guideScore.max} (uncalibrated, not a probability)`);
    return node('li', '', details.join(' · '));
  }));
  if (!matches.length) $('technical-patterns').append(node('li', '', 'No recognized patterns in the available window.'));
}

const SETUP_WORDS = { PENDING: 'pending follow-through', CONFIRMED: 'confirmed (close beyond signal extreme, relative volume ≥ 1.5)',
  CONFIRMED_THEN_INVALIDATED: 'confirmed, then invalidated', INVALIDATED: 'invalidated', EXPIRED: 'expired without follow-through',
  TRIGGERED_VOLUME_UNAVAILABLE: 'triggered; volume unavailable, not confirmed', COVERAGE_GAP: 'stopped at a coverage gap',
  INSUFFICIENT_WARMUP: 'ATR warming up', NOT_DIRECTIONAL: 'no directional implication', OUTSIDE_WINDOW: 'outside the bar window' };

function renderStructure(result) {
  const structure = result.structureAnalysis, scenarios = result.scenarios;
  const setups = (structure?.setups ?? []).filter(setup => setup.direction).slice(0, 12);
  $('technical-setups').replaceChildren(...setups.map(setup => {
    const parts = [utc(setup.time * 1000), setup.name, setup.direction.toLowerCase(), SETUP_WORDS[setup.state] ?? setup.state.toLowerCase()];
    if (setup.triggerLevel != null) parts.push(`trigger ${formatTechnical(setup.triggerLevel)}`, `invalidation ${formatTechnical(setup.invalidationLevel)}`);
    if (setup.relativeVolume != null) parts.push(`${formatTechnical(setup.relativeVolume)}× volume`);
    if (setup.reason) parts.push(setup.reason.toLowerCase().replaceAll('_', ' '));
    if (setup.confluence?.length) parts.push(`confluence: ${setup.confluence.map(item => item.kind.toLowerCase().replaceAll('_', ' ')).join(', ')}`);
    return node('li', '', parts.join(' · '));
  }));
  if (!setups.length) $('technical-setups').append(node('li', '', 'No directional setups in the available window.'));
  const rows = [];
  if (structure?.status !== 'OK') rows.push(`Structure unavailable: ${(structure?.status ?? 'NOT_COMPUTED').toLowerCase().replaceAll('_', ' ')}.`);
  else {
    const profile = structure.profile;
    rows.push(profile.status === 'OK'
      ? `Volume profile (${profile.method === 'TRADED_AT_PRICE' ? `${profile.trades.toLocaleString('en-US')} trades at their own prices` : `${profile.bars} bars, bar volume spread across each range${profile.tradeProfileStatus ? ` · trade profile ${profile.tradeProfileStatus.toLowerCase().replaceAll('_', ' ')}` : ''}`}) · POC ${formatTechnical(profile.poc)} · value area ${formatTechnical(profile.valueAreaLow)}–${formatTechnical(profile.valueAreaHigh)} · last close ${profile.lastCloseLocation.toLowerCase().replaceAll('_', ' ')}`
      : `Volume profile unavailable: ${profile.status.toLowerCase().replaceAll('_', ' ')}`);
    rows.push(...(structure.levels.levels ?? []).slice(0, 4).map(level => `${level.role.toLowerCase()} ${formatTechnical(level.price)} · ${level.touches} confirmed swings · ${formatTechnical(level.distanceAtr)} ATR from close`));
    rows.push(...structure.zones.filter(zone => zone.status !== 'BROKEN').slice(-3).map(zone => `${zone.kind.toLowerCase()} zone ${formatTechnical(zone.low)}–${formatTechnical(zone.high)} · ${zone.status.toLowerCase()} · impulse ${formatTechnical(zone.impulseAtr)} ATR`));
  }
  const envelope = scenarios?.envelope;
  rows.push(envelope?.status === 'OK'
    ? `${envelope.points.length}-bar past dispersion: ${formatTechnical(envelope.points.at(-1)?.p10Pct)}% to ${formatTechnical(envelope.points.at(-1)?.p90Pct)}% (10th–90th percentile of ${envelope.points.at(-1)?.windows} overlapping past windows; descriptive, not a forecast)`
    : `Scenario envelope unavailable: ${(envelope?.status ?? 'NOT_COMPUTED').toLowerCase().replaceAll('_', ' ')}`);
  rows.push(...(scenarios?.scenarios ?? []).map(item => `If: ${item.condition} (${formatTechnical(item.distancePct)}%, ${formatTechnical(item.distanceAtr)} ATR)`));
  $('technical-structure').replaceChildren(...rows.map(text => node('li', '', text)));
}

async function loadTechnicalAnalysis(key) {
  if (pendingAnalysis === key) return;
  pendingAnalysis = key;
  const filter = $('technical-pattern-filter');
  if (!reusePreviousAnalysis(analysisIdentity, key)) { // the next bar of the same series keeps its panel until the result arrives
    $('technical-status').textContent = 'Calculating from closed candles…';
    $('technical-output').replaceChildren();
    $('technical-patterns').replaceChildren();
    filter.hidden = true;
  }
  const [venue, instrument, interval, history] = key.split('/');
  try {
    const broker = venue === 'etoro';
    const params = new URLSearchParams(broker ? { id: instrument, interval } : { instrument, seconds: interval });
    if (venue === 'coinbase-history') params.set('history', history);
    const receiver = broker ? '/api/broker/analysis' : '/api/market/analysis';
    const response = await fetch(`${receiver}?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (pendingAnalysis !== key) return;
    analysisResult = result;
    analysisIdentity = key;
    const basis = { ETORO_BID: 'eToro bid · ', EXCHANGE_REST_OHLC: 'Coinbase REST candles · ', ALPACA_IEX_TRADE_LAST: 'IEX trades (single venue, regular session) · ' };
    $('technical-status').textContent = result
      ? `${basis[result.basis] ?? ''}${result.candlesUsed} contiguous candles · ${result.engine === 'GENESIS_JS' ? 'Genesis JS engine (TA-Lib not installed on this host)' : `TA-Lib ${result.taLibVersion} · talipp ${result.talippVersion}`}`
      : 'Waiting for a closed candle.';
    if (result?.regime) $('technical-status').textContent += ` · regime ${result.regime.regime.toLowerCase().replace('_', ' ')}${result.regime.reason ? ` (${result.regime.reason})` : ''}`;
    if (!result) return;
    const values = Object.entries(result.indicators).flatMap(([name, outputs]) =>
      Object.entries(outputs).map(([field, value]) => node('li', '', `${name} ${field} · ${formatTechnical(value)}`)));
    $('technical-output').replaceChildren(...[
      node('li', '', `${result.engine === 'GENESIS_JS' ? 'Genesis JS' : 'talipp'} SMA5 (violet) · ${formatTechnical(result.incremental.at(-1)?.SMA5)} · EMA5 (amber) · ${formatTechnical(result.incremental.at(-1)?.EMA5)}`),
      node('li', '', `Prior range · ${formatTechnical(result.structure.priorLow)} to ${formatTechnical(result.structure.priorHigh)}`),
      ...values,
    ]);
    const previous = filter.value;
    const available = [...new Map(result.patterns.map(pattern => [pattern.key, pattern.name]))]
      .sort((a, b) => a[1].localeCompare(b[1]));
    filter.replaceChildren(new Option('All observed patterns', ''), ...available.map(([id, name]) => new Option(name, id)));
    if (available.some(([id]) => id === previous)) filter.value = previous;
    filter.hidden = !available.length;
    renderTechnicalPatterns(result);
    renderStructure(result);
    render();
  } catch {
    if (pendingAnalysis === key) $('technical-status').textContent = 'Technical analysis unavailable. Reopen to retry.';
  } finally {
    if (pendingAnalysis === key) pendingAnalysis = null;
  }
}

$('technical-analysis').addEventListener('toggle', () => {
  if (data && $('technical-analysis').open) render();
});
$('technical-pattern-filter').addEventListener('change', () => {
  if (!analysisResult) return;
  renderTechnicalPatterns(analysisResult);
  render();
});

async function refreshBrokerChart() {
  const id = $('broker-instrument').value;
  if (!id) return;
  const interval = $('broker-interval').value;
  const sequence = ++historySequence;
  lastHistoryRequest = Date.now();
  try {
    const query = new URLSearchParams({ id, interval });
    const response = await fetch(`/api/broker/candles?${query}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('Broker chart history is unavailable');
    const result = await response.json();
    if (sequence !== historySequence) return;
    brokerHistory = result;
  } catch {
    if (sequence !== historySequence) return;
    brokerHistory = null;
    showError('eToro chart history is unavailable for this instrument and interval.');
  }
  render();
}

for (const id of ['broker-instrument', 'broker-interval']) $(id).addEventListener('change', () => {
  brokerHistory = null;
  chartSource = 'broker';
  render();
  void refreshBrokerChart();
});

async function refreshExchangeHistory() {
  const sequence = ++exchangeRequest;
  exchangeHistory = null;
  historyStatus = '';
  render();
  try {
    const query = new URLSearchParams({ instrument: $('exchange-instrument').value, seconds: $('exchange-interval').value });
    const response = await fetch(`/api/market/history?${query}`, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (sequence !== exchangeRequest) return;
    exchangeHistory = result;
    if (!result.candles.length) historyStatus = `${result.provider === 'ALPACA' ? 'Alpaca' : 'Coinbase'} returned no closed candles in this window.`;
  } catch {
    if (sequence !== exchangeRequest) return;
    historyStatus = `${data?.market?.provider === 'ALPACA_IEX' ? 'Alpaca IEX' : 'Coinbase'} historical candles are unavailable. Change the timeframe or click Refresh to retry.`;
  }
  render();
}

$('exchange-series').addEventListener('change', () => {
  chartSource = 'exchange';
  const select = $('exchange-interval');
  const previous = Number(select.value);
  const history = $('exchange-series').value === 'history';
  const choices = history ? data.market.historicalFrames : data.market.frames;
  select.replaceChildren(...choices.map(seconds => new Option(frameLabels[seconds], seconds)));
  select.value = String(choices.includes(previous) ? previous : 60);
  if (history) void refreshExchangeHistory();
  else {
    exchangeRequest++;
    void refresh();
  }
});
for (const id of ['exchange-instrument', 'exchange-interval']) $(id).addEventListener('change', () => {
  chartSource = 'exchange';
  if ($('exchange-series').value === 'history') void refreshExchangeHistory();
  else void refresh();
});
bindPicker();
void initPairing();

function segmented(id, attribute, onChange) {
  for (const button of $(id).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.classList.contains('active')));
    button.addEventListener('click', () => {
      for (const sibling of button.parentElement.children) {
        sibling.classList.toggle('active', sibling === button);
        sibling.setAttribute('aria-pressed', String(sibling === button));
      }
      onChange(button.dataset[attribute]);
    });
  }
}
segmented('range-controls', 'range', value => { chart.range = Number(value); chart.draw(); updateWindowChange(); });
segmented('style-controls', 'style', value => { chart.style = value; chart.draw(); });
segmented('event-controls', 'filter', value => { eventFilter = value; if (data) renderEvents(); });
$('overlay-toggle').addEventListener('change', event => { chart.overlays = event.target.checked; chart.draw(); });
$('episode-filter').addEventListener('change', () => { if (data) renderEpisodes(); });
$('refresh').addEventListener('click', () => {
  if (data?.market && chartSource === 'exchange' && $('exchange-series').value === 'history') void refreshExchangeHistory();
  void refresh();
});
function updateClock() { $('clock').textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC', hour12: false }) + ' UTC'; }
updateClock(); setInterval(updateClock, 1000);
refresh(); setInterval(() => { if (!document.hidden) refresh(); }, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
