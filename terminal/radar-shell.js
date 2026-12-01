// Shared Genesis shell: routes, theme, watchlist strip, chart header, overlay switches, cross-asset watch and status footer.
import { selectAsset, selectedAsset } from './selection.js';
// Presentation only: every value comes from the local runtime; missing evidence is shown as unavailable.
const $ = id => document.getElementById(id);
const ROUTES = ['radar', 'charts', 'intelligence', 'portfolio', 'strategies', 'sources', 'alerts', 'calendar', 'settings'];
const NAMES = { 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', 'SOL-USD': 'Solana', NVDA: 'NVIDIA', AAPL: 'Apple', TSLA: 'Tesla', SPX500: 'S&P 500',
  SPY: 'SPDR S&P 500 ETF', QQQ: 'Invesco QQQ (Nasdaq-100)', 'NVDA.IEX': 'NVIDIA · IEX', 'AAPL.IEX': 'Apple · IEX', 'TSLA.IEX': 'Tesla · IEX',
  'SPY.IEX': 'SPDR S&P 500 ETF · IEX', 'QQQ.IEX': 'Invesco QQQ · IEX' };
const LOGOS = { 'BTC-USD': '₿', 'ETH-USD': 'Ξ', 'SOL-USD': 'S', NVDA: 'N', AAPL: 'A', TSLA: 'T', SPX500: 'S&P' };
const FRAME_LABELS = { 15: '15s', 60: '1m', 300: '5m', 900: '15m', 3600: '1H', 14400: '4H', 86400: '1D', 604800: '1W' };
const PHASES = { INITIAL_MOMENTUM: 'Initial momentum', CONTINUATION: 'Continuation', PULLBACK: 'Pullback', POTENTIAL_REVERSAL: 'Potential reversal',
  QUIET: 'Quiet', UNASSESSED: 'Warming up' };
let chart;
let pressure;
let attention;
let snapshot;
let selected = selectedAsset() ?? 'BTC-USD';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* preference stays session-only */ } },
};

export function applyTheme(preference) {
  const value = ['light', 'dark'].includes(preference) ? preference : 'system';
  if (value === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
  storage.set('genesis-theme', value);
  $('theme-toggle').setAttribute('aria-label', `Theme: ${value}`);
  $('theme-toggle').title = `Theme: ${value}`;
  $('theme-toggle').textContent = value === 'light' ? '☀' : value === 'dark' ? '☾' : '◐';
  $('theme-select').value = value;
  chart?.draw();
}

function route() {
  const name = location.hash.slice(1).split('/')[0];
  return ROUTES.includes(name) ? name : 'radar';
}

function showRoute() {
  const current = route();
  document.body.dataset.route = current;
  for (const page of document.querySelectorAll('[data-page]')) page.hidden = page.dataset.page !== current;
  for (const link of document.querySelectorAll('.primary-nav a, .rail-link')) {
    const active = link.dataset.route === current;
    link.classList.toggle('current', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
  const panel = $('chart-panel');
  const slot = current === 'charts' ? $('chart-slot-charts') : $('chart-slot-radar');
  if (panel.parentElement !== slot) slot.append(panel);
  document.title = `AION Genesis · ${current[0].toUpperCase()}${current.slice(1)}`;
  requestAnimationFrame(() => chart?.draw());
}

function selectInstrument(instrument) {
  selected = instrument;
  selectAsset(instrument);
  render();
}

function formatPrice(value) {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 });
}

// Pushed stored trades (radar-app's live stream): the strip shows the newest one while it is under a minute old.
const liveTicks = new Map();
const liveTick = instrument => { const tick = liveTicks.get(instrument); return tick && Date.now() - tick.arrivedAt < 60_000 ? tick : null; };

function renderTickers() {
  const rows = pressure?.tickers ?? (snapshot?.candles?.length ? [{ instrument: snapshot.instrument ?? 'BTC-USD', state: 'FIXTURE',
    last: snapshot.candles.at(-1).close, change: snapshot.candles.at(-1).close / snapshot.candles[0].open - 1, changeSince: null }] : []);
  $('watch-tickers').replaceChildren(...rows.map(row => {
    const tick = liveTick(row.instrument);
    const last = tick ? tick.price : row.last;
    const item = node('button', `ticker${row.instrument === selected ? ' selected' : ''}${last === null ? ' unavailable' : ''}`);
    item.dataset.instrument = row.instrument;
    item.type = 'button';
    item.setAttribute('role', 'listitem');
    const since = row.changeSince ? ` since ${row.changeSince.slice(11, 16)} UTC` : '';
    const state = { ETORO_CREDENTIAL_PENDING: 'eToro credential pending', NO_QUOTE: 'no broker quote', UNAVAILABLE: 'no closed bars yet', STALE: 'stale', FIXTURE: 'owned fixture', LIVE: 'live closed bar' }[row.state] ?? row.state;
    item.title = last === null ? `${row.instrument}: unavailable (${state})` : `${row.instrument}: ${tick ? 'last stored trade, pushed live' : state}${row.change !== null ? `, change${since}` : ''}`;
    item.setAttribute('aria-label', item.title);
    const change = node('span', row.change === null ? '' : row.change >= 0 ? 'up' : 'down', row.change === null ? '' : `${row.change >= 0 ? '+' : ''}${(row.change * 100).toFixed(2)}%`);
    item.append(node('b', '', row.instrument.replace('-USD', '')), node('span', 'price', last === null ? '—' : formatPrice(last)), change);
    item.addEventListener('click', () => selectInstrument(row.instrument));
    return item;
  }));
  $('global-search-options').replaceChildren(...rows.map(row => { const option = node('option'); option.value = row.instrument; return option; }));
}

function renderFrames() {
  const picker = $('exchange-interval');
  const live = !$('exchange-chart-controls').hidden;
  $('frame-buttons').replaceChildren(...[...picker.options].map(option => {
    const button = node('button', option.value === picker.value && live ? 'active' : '', FRAME_LABELS[option.value] ?? option.textContent);
    button.type = 'button';
    button.disabled = !live;
    button.title = live ? `Show ${option.textContent} closed bars` : 'Timeframes need the live Coinbase feed';
    button.setAttribute('aria-pressed', String(option.value === picker.value && live));
    button.addEventListener('click', () => { picker.value = option.value; picker.dispatchEvent(new Event('change')); renderFrames(); });
    return button;
  }));
}

function renderChips() {
  const item = [...(attention?.ranked ?? []), ...(attention?.ineligible ?? [])].find(entry => entry.instrument === selected);
  // An emerging formation (precondition met, awaiting its completion close) is shown first, then the latest completed match.
  const emerging = chart?.technical?.structurePatterns?.emerging?.find(item => item.direction !== 'EITHER') ?? chart?.technical?.structurePatterns?.emerging?.[0];
  const pattern = chart?.technical?.patterns?.[0];
  $('chip-pattern').textContent = `Pattern: ${emerging ? `${emerging.name} (emerging)` : pattern ? `${pattern.name} (closed bar, uncalibrated)` : 'none in window'}`;
  $('chip-pattern').title = emerging ? `Precondition met; completes on a close ${emerging.direction === 'BEARISH' ? 'below' : emerging.direction === 'BULLISH' ? 'above' : 'beyond'} ${typeof emerging.completionLevel === 'number' ? emerging.completionLevel : `${emerging.completionLevel?.upper} / ${emerging.completionLevel?.lower}`}. Not a forecast.` : $('chip-pattern').textContent; // full text when the cockpit shortens the chip
  $('chip-phase').textContent = `Phase: ${item?.eligible ? PHASES[item.phase] ?? item.phase : item ? 'Ineligible' : '—'}`;
  const direction = item?.eligible && item.direction !== 'NONE' ? item.direction : null;
  $('chip-direction').textContent = `Direction: ${direction ? (direction === 'UP' ? 'Up ↑' : 'Down ↓') : '—'}`;
  $('chip-direction').className = `chip${direction === 'UP' ? ' positive' : direction === 'DOWN' ? ' negative' : ''}`;
  $('chip-direction').title = 'Observed attention direction, not a trade instruction or probability';
  $('asset-logo').textContent = LOGOS[selected] ?? LOGOS[selected.replace(/\.IEX$/, '')] ?? selected.slice(0, 1);
  $('dossier-asset').textContent = `— ${selected}`;
  $('flows-asset').textContent = `— ${selected.replace('-USD', '').replace(/\.IEX$/, '')}`;
}

function renderCrossAsset() {
  const target = $('cross-asset');
  const pairs = (pressure?.crossAsset?.pairs ?? []).filter(pair => pair.a === selected || pair.b === selected);
  const center = node('div', 'node', selected.replace('-USD', ''));
  if (!pairs.length) {
    target.replaceChildren(node('p', 'panel-note', snapshot?.mode === 'LIVE_INTELLIGENCE'
      ? `No measured relationships for ${selected}: fewer than 30 aligned closed 1-minute returns with another live instrument.`
      : snapshot?.mode === 'DEVELOPMENT' ? `No measured relationships for ${selected} yet (synthetic equities only print in NYSE sessions).` : 'Unavailable in fixture mode.'));
    return;
  }
  const items = pairs.map(pair => {
    const other = pair.a === selected ? pair.b : pair.a;
    const li = node('li');
    const reason = { STALE_WINDOW: `latest common window ended ${pair.to?.slice(11, 16)} UTC (stale)`, ZERO_VARIANCE: 'no price variation' }[pair.reason] ?? (pair.reason ?? '').toLowerCase().replaceAll('_', ' ');
    const base = pair.baseline;
    const baseText = base?.rho !== undefined && base?.rho !== null ? ` Before: ρ ${base.rho >= 0 ? '+' : ''}${base.rho.toFixed(2)} over ${base.samples} returns${base.status === 'DIVERGING' ? ' — the intervals separate (diverging)' : ''}.` : '';
    li.title = pair.rho === null ? `${other}: ${reason}` : `${pair.samples} aligned 1m returns, ${pair.from.slice(11, 16)}–${pair.to.slice(11, 16)} UTC.${baseText} Co-movement, not causation.`;
    if (base?.status === 'DIVERGING') li.classList.add('diverging');
    li.append(node('span', '', other.replace('-USD', '')), node('b', '', pair.rho === null ? (pair.reason === 'STALE_WINDOW' ? 'stale' : 'n/a') : `ρ ${pair.rho >= 0 ? '+' : ''}${pair.rho.toFixed(2)}`));
    if (base?.status === 'DIVERGING') li.append(node('small', 'diverge-flag', `⇄ was ${base.rho >= 0 ? '+' : ''}${base.rho.toFixed(2)}`));
    return li;
  });
  const left = node('ul'), right = node('ul');
  items.forEach((li, index) => (index % 2 ? right : left).append(li));
  if (snapshot?.mode === 'LIVE_INTELLIGENCE' && !snapshot?.broker) {
    const unavailable = ['NVDA', 'AAPL', 'TSLA', 'SPX500'].map(symbol => { const li = node('li'); li.title = 'eToro credential pending'; li.append(node('span', '', `${symbol} eToro`), node('b', '', '—')); return li; });
    right.append(...unavailable.slice(0, Math.max(0, left.children.length - right.children.length + 1)));
  }
  target.replaceChildren(left, center, right, node('p', 'panel-note', `${pressure.crossAsset.method}; up to ${pressure.crossAsset.window} samples. Measured co-movement, not causation.`));
}

function renderFooter() {
  if (!snapshot) return;
  const live = snapshot.mode === 'LIVE_INTELLIGENCE', development = snapshot.mode === 'DEVELOPMENT';
  $('engine-mode').textContent = live ? 'Live intelligence · read-only' : development ? 'DEVELOPMENT · synthetic market · read-only' : 'Synthetic fixture · read-only';
  $('runtime-mode').classList.toggle('live', live);
  $('runtime-mode').classList.toggle('development', development);
  $('status-analysis').textContent = !snapshot.market?.technicalAnalysis ? 'Technical analysis off'
    : snapshot.market.technicalEngine === 'GENESIS_JS' ? 'Genesis JS analysis on (TA-Lib not installed here)' : 'TA-Lib + talipp analysis on';
  $('status-patterns').textContent = chart?.technical?.registry?.length ? String(chart.technical.registry.length) : '—';
  const brokerCount = snapshot.broker?.instruments?.length ?? 0;
  const groups = snapshot.market?.instrumentGroups ?? [];
  const equities = groups.find(group => group.label.startsWith('US equities'))?.instruments.length ?? 0;
  const crypto = groups.length ? groups.find(group => group.label.startsWith('Crypto'))?.instruments.length ?? 0
    : snapshot.market?.availableInstruments?.length ?? (snapshot.candles?.length ? 1 : 0);
  $('status-assets').textContent = development ? `${snapshot.market?.availableInstruments?.length ?? 0} synthetic (.SIM) · 0 live`
    : `${crypto} Coinbase · ${equities ? `${equities} IEX · ` : ''}${brokerCount} eToro`;
  const official = (snapshot.sources ?? []).filter(source => source.kind === 'news');
  const healthy = official.filter(source => source.status === 'ok' && !source.stale).length;
  $('status-feeds').textContent = official.length ? `${healthy} / ${official.length} healthy` : '—';
  const cryptoLive = (snapshot.market?.instrumentGroups ?? [{ label: 'Crypto' }]).some(group => group.label.startsWith('Crypto'));
  const iex = (snapshot.sources ?? []).find(source => source.id === 'alpaca-iex:stream');
  $('status-data').textContent = development ? 'Synthetic development market (deterministic)' : live ? `Coinbase ${snapshot.market && cryptoLive ? 'live' : 'off'}${iex ? ` · IEX ${iex.phase === 'SUBSCRIBED' ? 'subscribed' : (iex.phase ?? 'waiting').toLowerCase()}` : ''} · eToro ${snapshot.broker ? 'connected' : 'not connected'}` : 'Owned fixture';
  const stale = (snapshot.sources ?? []).filter(source => source.stale).length;
  $('status-health').textContent = stale ? `${stale} source(s) stale or failing` : 'All configured sources fresh';
  $('status-health').className = stale ? 'caution' : 'ok'; // health is not direction: green/red stay reserved for price moves
}

function render() {
  renderTickers();
  renderFrames();
  renderChips();
  renderCrossAsset();
  renderFooter();
}

function buildChartRail() {
  const tools = [['none', '✥', 'Pan'], ['level', '―', 'Support/resistance level'], ['fib', '≣', 'Fibonacci retracement']];
  const actions = [['zoom-in', '+', 'Zoom in'], ['zoom-out', '−', 'Zoom out'], ['reset-view', '⇥', 'Return to latest bar'], ['undo-drawing', '↶', 'Undo drawing'], ['clear-drawings', '⌫', 'Clear drawings']];
  const rail = $('chart-rail');
  rail.replaceChildren(...tools.map(([tool, glyph, label]) => {
    const button = node('button', '', glyph);
    button.type = 'button'; button.title = label; button.setAttribute('aria-label', label); button.dataset.tool = tool;
    button.addEventListener('click', () => $('drawing-tools').querySelector(`[data-tool="${tool}"]`).click());
    return button;
  }), ...actions.map(([id, glyph, label]) => {
    const button = node('button', '', glyph);
    button.type = 'button'; button.title = label; button.setAttribute('aria-label', label);
    button.addEventListener('click', () => $(id).click());
    return button;
  }));
  const sync = () => {
    const active = $('drawing-tools').querySelector('.active')?.dataset.tool;
    for (const button of rail.querySelectorAll('[data-tool]')) button.classList.toggle('active', button.dataset.tool === active);
  };
  $('drawing-tools').addEventListener('click', () => setTimeout(sync));
  sync();
}

// TV remote / keyboard: arrow keys move between items of the top navigation and the side rail (roving focus);
// Enter follows the link as usual.
function rovingNavigation(container, keys) {
  container.addEventListener('keydown', event => {
    const step = keys[event.key];
    if (!step) return;
    const items = [...container.querySelectorAll('a[href]')].filter(item => item.offsetParent !== null);
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length].focus();
  });
}

export function initShell(target) {
  chart = target;
  const nav = document.querySelector('.primary-nav'), rail = document.querySelector('.rail');
  if (nav) rovingNavigation(nav, { ArrowRight: 1, ArrowLeft: -1 });
  if (rail) rovingNavigation(rail, { ArrowDown: 1, ArrowUp: -1 });
  applyTheme(storage.get('genesis-theme') ?? 'system');
  $('theme-toggle').addEventListener('click', () => {
    const order = ['system', 'light', 'dark'];
    applyTheme(order[(order.indexOf(storage.get('genesis-theme') ?? 'system') + 1) % order.length]);
  });
  $('theme-select').addEventListener('change', event => applyTheme(event.target.value));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => chart?.draw());
  window.addEventListener('hashchange', showRoute);
  showRoute();
  for (const input of document.querySelectorAll('[data-overlay]')) {
    input.addEventListener('change', () => { chart.show[input.dataset.overlay] = input.checked; chart.draw(); });
  }
  // Detail preset: Clean (default) or Full. VWAP and Liquidity stay the viewer's own choice.
  const presets = { clean: { profile: false, zones: false, scenarios: false }, full: { profile: true, zones: true, scenarios: true } };
  const applyDetail = name => {
    const detail = name === 'full' ? 'full' : 'clean';
    chart.detail = detail;
    for (const [layer, on] of Object.entries(presets[detail])) {
      chart.show[layer] = on;
      const input = document.querySelector(`[data-overlay="${layer}"]`);
      if (input) input.checked = on;
    }
    for (const button of document.querySelectorAll('#detail-controls button')) {
      button.classList.toggle('active', button.dataset.detail === detail);
      button.setAttribute('aria-pressed', String(button.dataset.detail === detail));
    }
    chart.draw();
  };
  for (const button of document.querySelectorAll('#detail-controls button')) {
    button.addEventListener('click', () => { storage.set('genesis-chart-detail', button.dataset.detail); applyDetail(button.dataset.detail); });
  }
  applyDetail(storage.get('genesis-chart-detail'));
  $('exchange-instrument').addEventListener('change', event => { selected = event.target.value; render(); });
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; render(); });
  document.addEventListener('genesis:tick', event => {
    liveTicks.set(event.detail.instrument, event.detail);
    const price = [...document.querySelectorAll('#watch-tickers .ticker')].find(item => item.dataset.instrument === event.detail.instrument)?.querySelector('.price');
    if (price) price.textContent = formatPrice(event.detail.price);
  });
  document.addEventListener('genesis:select', event => { if (event.detail !== selected) { selected = event.detail; render(); } });
  document.addEventListener('genesis:attention', event => { attention = event.detail; renderChips(); });
  $('global-search-form').addEventListener('submit', event => {
    event.preventDefault();
    const query = $('global-search').value.trim().toUpperCase();
    const match = (pressure?.tickers ?? []).find(row => row.instrument === query || row.instrument.replace('-USD', '') === query);
    if (match) { selectInstrument(match.instrument); location.hash = 'radar'; return; }
    if (!$('official-search').hidden) {
      $('official-keyword').value = $('global-search').value.trim();
      $('official-search').requestSubmit();
      location.hash = 'radar';
      $('events').scrollIntoView({ block: 'start' });
    }
  });
  buildChartRail();
}

export function updateShell(data) {
  snapshot = data;
  document.dispatchEvent(new CustomEvent('genesis:snapshot', { detail: data }));
  if (data.market && !pressure) selected = $('exchange-instrument').value;
  render();
}

export function selectedInstrument() { return selected; }
export const shellRoutes = ROUTES;
export const assetNames = NAMES;
