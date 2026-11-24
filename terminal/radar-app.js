import './radar-style.css';
import { renderBroker } from './radar-broker.js';
import { PriceChart } from './radar-chart.js';

const $ = id => document.getElementById(id);
const chart = new PriceChart($('btc-chart'), $('chart-readout'));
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
let analysisResult;
let analysisIdentity;
let pendingAnalysis;
let officialQuery;
let officialResults;
let officialRequest = 0;
let browserNotifications = false;
let pollingNotifications = false;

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
  list.replaceChildren();
  const events = (officialResults ?? data.events).filter(event => event.rights_tag.display &&
    (eventFilter === 'all' || (eventFilter === 'new' ? event.outbox : event.instrument_tags.includes('crypto'))));
  $('events-count').textContent = events.length;
  for (const event of events) {
    const card = node('article', `event-card${event.outbox ? ' pending' : ''}`);
    const meta = node('div', 'event-meta');
    meta.append(node('span', 'event-source', data.mode === 'SYNTHETIC' ? 'SYNTHETIC RELEASE' : event.source_id.startsWith('sec-edgar:') ? 'SEC EDGAR' : 'FEDERAL RESERVE'), node('time', '', utc(event.published_at)));
    const summary = node('h3', 'event-summary', event.summary);
    summary.title = event.summary;
    const tags = node('div', 'event-tags');
    for (const tag of event.instrument_tags) tags.append(node('span', 'tag', tag));
    tags.append(node('span', 'tag unverified', event.status === 'verified' ? 'Official publication' : event.status));
    if (event.revision > 1 && data.mode === 'LIVE_INTELLIGENCE') tags.append(node('span', 'tag', `Updated metadata · r${event.revision}`));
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
    card.append(meta, summary, tags, bottom);
    if (event.revision > 1 && data.mode === 'LIVE_INTELLIGENCE') {
      const history = node('details', 'radar-details');
      const entries = node('ul');
      history.append(node('summary', '', 'Evidence history'), entries);
      history.addEventListener('toggle', async () => {
        if (!history.open || entries.children.length) return;
        try {
          const response = await fetch(`/api/intelligence/timeline?id=${encodeURIComponent(event.id)}&source=${encodeURIComponent(event.source_id)}`, { signal: AbortSignal.timeout(5000) });
          if (!response.ok) throw new Error('Failed to load evidence history');
          for (const revision of await response.json()) {
            entries.append(node('li', '', `r${revision.body.revision} · known ${utc(revision.first_known_at)} · ${revision.body.summary}`));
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
    instrument.append(node('strong', '', episode.instrument), node('small', '', utc(episode.observed_at)));
    const move = node('td', episode.price_change_pct >= 0 ? 'up' : 'down', pct(episode.price_change_pct));
    const status = node('td');
    status.append(node('span', `status-pill${episode.status === 'active' ? ' ok' : ''}`, episode.status.toUpperCase()));
    status.title = episode.end_at ? `Resolved ${utc(episode.end_at)}` : `Detected ${utc(episode.observed_at)}; anchored to ${money(episode.start_price)}`;
    const revision = node('td', '', `r${episode.revision}`);
    const alert = node('td'); alert.append(alertControls('episode', episode));
    row.append(instrument, move, status, revision, alert);
    list.append(row);
  }
}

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
  $('market-health').textContent = market.status === 'synthetic' ? 'SYNTHETIC' : healthy ? 'FEED FRESH' : market.status === 'error' ? 'FEED ERROR' : market.stale && market.updated_at ? 'DATA STALE' : 'WAITING';
  $('market-health').className = `status-pill ${healthy ? 'ok' : 'warning'}`;
  $('chart-updated').textContent = `Updated ${utc(market.updated_at)}`;
}

function render() {
  $('official-search').hidden = data.mode !== 'LIVE_INTELLIGENCE';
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
    $('release-source').textContent = data.sources.some(source => source.id.startsWith('sec-edgar:'))
      ? 'Sources: Federal Reserve Board and SEC EDGAR' : 'Source: Board of Governors of the Federal Reserve System';
  }
  if (data.mode === 'LIVE_INTELLIGENCE') {
    $('chart-empty-detail').textContent = 'Waiting for authorized broker market data.';
    $('radar-subtitle').textContent = 'Market observations and official releases';
  }
  renderBroker(data.broker);
  $('exchange-chart-controls').hidden = !data.market;
  const selectedHistory = (!data.market || chartSource === 'broker') &&
    brokerHistory?.instrument.id === Number($('broker-instrument').value) ? brokerHistory : null;
  if (data.market && !selectedHistory) {
    $('chart-title').textContent = data.instrument;
    $('chart-source').textContent = 'Coinbase Exchange · provisional trade-derived candles';
    $('chart-empty-detail').textContent = 'Waiting for a later trade to close the first candle.';
    $('market-symbol').textContent = data.instrument;
    $('market-mode').textContent = 'COINBASE';
    $('last-price-label').textContent = 'Latest provisional close';
  }
  const candles = selectedHistory?.candles ?? data.candles;
  const latest = candles.at(-1);
  const showAnalysis = Boolean(data.market?.technicalAnalysis && !selectedHistory && chartSource === 'exchange');
  $('technical-analysis').hidden = !showAnalysis;
  const analysisKey = showAnalysis && latest ? `${data.instrument}/${data.interval_seconds}/${latest.start_ts}/${latest.revision}` : null;
  chart.technical = analysisKey && analysisIdentity === analysisKey ? analysisResult : null;
  if ($('technical-analysis').open && analysisKey && analysisIdentity !== analysisKey) void loadTechnicalAnalysis(analysisKey);
  if (selectedHistory) {
    $('chart-title').textContent = selectedHistory.instrument.name;
    $('chart-source').textContent = `eToro · ${$('broker-interval').value} · bid candles`;
    $('market-symbol').textContent = selectedHistory.instrument.symbol;
    $('market-mode').textContent = 'ETORO BID';
    $('last-price-label').textContent = 'Closed broker bid candle';
  }
  $('last-price').textContent = latest ? (selectedHistory ? latest.close.toLocaleString('en-US') : money(latest.close)) : '—';
  $('active-count').textContent = data.counts.active;
  $('pending-count').textContent = data.counts.pending;
  $('threshold-label').textContent = `|move| > ${data.detector.threshold_pct.toFixed(2)}%`;
  $('detector-description').textContent = `Trigger > ${data.detector.threshold_pct}% · recovery ≤ ${data.detector.resolve_pct}%`;
  $('snapshot-time').textContent = `Snapshot ${utc(data.updated_at)}`;
  $('chart-empty').hidden = candles.length > 0;
  chart.setData(candles, selectedHistory ? [] : data.episodes.filter(episode => episode.rights_tag.display),
    selectedHistory ? { interval: selectedHistory.interval_seconds, symbol: selectedHistory.instrument.symbol, volumeUnit: '' }
      : data.market ? { interval: data.interval_seconds, symbol: data.instrument, volumeUnit: data.instrument.split('-')[0] } : undefined);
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
    const entry = node('li', '', `${item.instrument} · ${evidence.direction.replaceAll('_', ' ').toLowerCase()} · ${state}${response} · causation unestablished`);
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

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  $('refresh').disabled = true;
  try {
    const params = new URLSearchParams({ instrument: $('exchange-instrument').value, seconds: $('exchange-interval').value });
    const response = await fetch(`/api/radar?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`API HTTP ${response.status}`);
    data = await response.json();
    if (officialQuery) await loadOfficialEvents();
    $('connection-error').hidden = true;
    render();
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

async function loadTechnicalAnalysis(key) {
  if (pendingAnalysis === key) return;
  pendingAnalysis = key;
  $('technical-status').textContent = 'Calculating from closed candles…';
  $('technical-output').replaceChildren();
  $('technical-patterns').replaceChildren();
  const [instrument, seconds] = key.split('/');
  try {
    const params = new URLSearchParams({ instrument, seconds });
    const response = await fetch(`/api/market/analysis?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (pendingAnalysis !== key) return;
    analysisResult = result;
    analysisIdentity = key;
    $('technical-status').textContent = result
      ? `${result.candlesUsed} contiguous candles · TA-Lib ${result.taLibVersion} · talipp ${result.talippVersion}`
      : 'Waiting for a closed candle.';
    if (!result) return;
    const formatted = value => value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: 4 });
    const values = Object.entries(result.indicators).flatMap(([name, outputs]) =>
      Object.entries(outputs).map(([field, value]) => node('li', '', `${name} ${field} · ${formatted(value)}`)));
    $('technical-output').replaceChildren(...[
      node('li', '', `talipp SMA5 (violet) · ${formatted(result.incremental.at(-1)?.SMA5)} · EMA5 (amber) · ${formatted(result.incremental.at(-1)?.EMA5)}`),
      node('li', '', `Prior range · ${formatted(result.structure.priorLow)} to ${formatted(result.structure.priorHigh)}`),
      ...values,
    ]);
    $('technical-patterns').replaceChildren(...result.patterns.slice(0, 20).map(pattern =>
      node('li', '', `${utc(pattern.time * 1000)} · ${pattern.name} · ${pattern.engine}`)));
    if (!result.patterns.length) $('technical-patterns').append(node('li', '', 'No recognized patterns in the available window.'));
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

for (const id of ['exchange-instrument', 'exchange-interval']) $(id).addEventListener('change', () => {
  chartSource = 'exchange';
  void refresh();
});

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
$('refresh').addEventListener('click', refresh);
function updateClock() { $('clock').textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC', hour12: false }) + ' UTC'; }
updateClock(); setInterval(updateClock, 1000);
refresh(); setInterval(() => { if (!document.hidden) refresh(); }, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
