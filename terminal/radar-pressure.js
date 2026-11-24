// Multi-timeframe market pressure matrix and selected-asset context (read-only; computed by the local runtime).
const $ = id => document.getElementById(id);
const frameLabels = { 15: '15s', 60: '1m', 300: '5m', 900: '15m', 3600: '1H', 14400: '4H', 86400: '1D', 604800: '1W' };
const stateLabels = { STRONG_UP: 'strong up pressure', UP: 'up pressure', MIXED: 'mixed', DOWN: 'down pressure',
  STRONG_DOWN: 'strong down pressure', WARMUP: 'warming up', UNAVAILABLE: 'unavailable' };
const shortLabels = { STRONG_UP: 'Strong up', UP: 'Up', MIXED: 'Mixed', DOWN: 'Down', STRONG_DOWN: 'Strong down', WARMUP: 'Warming up', UNAVAILABLE: 'Unavailable' };
const reasonLabels = { ETORO_CREDENTIAL_PENDING: 'eToro credential pending', BROKER_BARS_NOT_IN_SENTINEL_MATRIX: 'broker bars not in matrix',
  SOURCE_STALE: 'source stale', NO_CLOSED_BARS: 'no closed bars yet', STALE: 'stale bars', ID_GAPS: 'trade-ID gaps', ZERO_VARIANCE: 'no price variation',
  RIGHTS_NOT_ALLOWED: 'rights not allowed' };
let board;
let selected = 'BTC-USD';
let request = 0;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function select(instrument) {
  selected = instrument;
  document.dispatchEvent(new CustomEvent('genesis:select', { detail: instrument }));
  const picker = $('exchange-instrument');
  if (picker && [...picker.options].some(option => option.value === instrument) && picker.value !== instrument) {
    picker.value = instrument;
    picker.dispatchEvent(new Event('change'));
  }
  render();
}

function describe(row, cell) {
  const reason = cell.reason ? ` (${reasonLabels[cell.reason] ?? cell.reason.toLowerCase().replaceAll('_', ' ')})` : '';
  const evidence = cell.z === undefined ? '' : `, z ${cell.z >= 0 ? '+' : ''}${cell.z}, ${cell.bars} closed bars`;
  return `${row.instrument} ${frameLabels[cell.frame]}: ${stateLabels[cell.state] ?? cell.state}${reason}${evidence}`;
}

function renderMatrix() {
  const grid = $('pressure-grid');
  const header = [node('span', 'pressure-corner', ''), ...board.frames.map(frame => node('span', 'pressure-frame', frameLabels[frame]))];
  const rows = board.rows.flatMap(row => {
    const name = node('button', `pressure-name${row.instrument === selected ? ' selected' : ''}`, row.instrument.replace('-USD', ''));
    name.type = 'button';
    name.setAttribute('aria-pressed', String(row.instrument === selected));
    name.setAttribute('aria-label', `Select ${row.instrument}: ${row.summary.label.toLowerCase()} pressure across ${row.summary.available} available frames`);
    name.addEventListener('click', () => select(row.instrument));
    return [name, ...row.cells.map(cell => {
      const box = node('span', `pressure-cell ${cell.state.toLowerCase()}`, cell.symbol);
      box.title = describe(row, cell);
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', box.title);
      return box;
    })];
  });
  grid.replaceChildren(...header, ...rows);
}

function meter(label, value, parts) {
  const item = node('div', 'context-item');
  const head = node('div', 'context-head');
  head.append(node('span', null, label), node('b', null, value));
  const bar = node('div', 'context-bar');
  for (const [width, kind] of parts) {
    if (width <= 0) continue;
    const fill = node('span', kind);
    fill.style.width = `${width * 100}%`;
    bar.append(fill);
  }
  item.append(head, bar);
  return item;
}

function renderContext() {
  const row = board.rows.find(item => item.instrument === selected) ?? board.rows[0];
  const context = board.context[row.instrument];
  const pressure = context.marketPressure;
  $('pressure-selected').textContent = `Selected asset · ${row.instrument}`;
  const total = Math.max(1, pressure.frames);
  const items = [
    meter('Market pressure', pressure.available ? `${pressure.label.toLowerCase()} · ${pressure.up}↑ ${pressure.down}↓ ${pressure.mixed}· of ${pressure.available} frames` : 'Unavailable',
      [[pressure.up / total, 'up'], [pressure.mixed / total, 'mixed'], [pressure.down / total, 'down']]),
    meter('Official information', context.officialInformation.count
      ? `${context.officialInformation.count} linked release(s), 24h · attribution abstains` : 'No linked release in 24h',
      [[context.officialInformation.count ? 1 : 0, 'neutral']]),
    meter('Analyst outlook', 'Source not connected', []),
    meter('Social sentiment', 'Source not connected', []),
    meter('eToro feasibility', context.brokerFeasibility.state === 'QUOTED'
      ? `bid ${context.brokerFeasibility.bid} / ask ${context.brokerFeasibility.ask}` : context.brokerFeasibility.state.toLowerCase().replaceAll('_', ' '), []),
  ];
  for (const release of context.officialInformation.latest) {
    const link = node('a', 'context-link', `${release.at.slice(11, 16)} UTC · ${release.title || 'official source'}`);
    if (release.url) { link.href = release.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    items.splice(2, 0, link);
  }
  $('pressure-context').replaceChildren(...items);
}

function renderCompact() {
  const row = board.rows.find(item => item.instrument === selected) ?? board.rows[0];
  $('pressure-asset').textContent = row.instrument.replace('-USD', '');
  $('pressure-compact').replaceChildren(...row.cells.map(cell => {
    const item = node('li');
    const pill = node('span', `pressure-pill ${cell.state.toLowerCase()}`, `${cell.symbol === '—' ? '—' : cell.symbol} ${shortLabels[cell.state] ?? cell.state}`);
    pill.title = describe(row, cell);
    pill.setAttribute('aria-label', pill.title);
    item.append(node('span', 'frame', frameLabels[cell.frame]), pill);
    return item;
  }));
}

function render() {
  if (!board) return;
  renderCompact();
  renderMatrix();
  renderContext();
  $('pressure-footer').textContent = `${board.model} · drift t-statistic over 20 closed bars · ordinal, not calibrated, not a forecast · ${board.asOf.slice(11, 19)} UTC · ${board.computeMs.toFixed(1)} ms`;
}

export async function refreshPressure(enabled) {
  $('pressure-panel').hidden = !enabled;
  if (!enabled) return;
  const sequence = ++request;
  try {
    const response = await fetch('/api/market/pressure', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const next = await response.json();
    if (sequence !== request) return;
    board = next;
    $('pressure-status').textContent = '';
    render();
    document.dispatchEvent(new CustomEvent('genesis:pressure', { detail: board }));
  } catch (error) {
    if (sequence === request) $('pressure-status').textContent = `Pressure matrix unavailable (${error.message}); previous matrix retained and may be stale.`;
  }
}

$('exchange-instrument')?.addEventListener('change', event => {
  if (event.target.value && event.target.value !== selected) { selected = event.target.value; render(); }
});
document.addEventListener('genesis:select', event => { if (event.detail !== selected) { selected = event.detail; render(); } });
