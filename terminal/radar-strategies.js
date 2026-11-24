// Strategies page: historical research records with their exact evaluation mode. No new runs (FEAT02).
const $ = id => document.getElementById(id);
const LABELS = { NEGATIVE_RESULT: ['Negative result', 'warning'], NO_IMPROVEMENT: ['No improvement', 'warning'], BLOCKED: ['Blocked', 'warning'],
  FROZEN: ['Frozen (FEAT02)', 'subtle'], SYNTHETIC_ONLY: ['Synthetic only', 'subtle'], DIAGNOSTIC: ['Diagnostic', 'subtle'], DESIGN_RECORD: ['Design record', 'subtle'] };
let library;
let selected;
let tab = 'overview';
let query = '';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function render() {
  if (!library) return;
  const records = library.records.filter(record => !query || `${record.name} ${record.family} ${record.mode}`.toLowerCase().includes(query));
  const record = library.records.find(item => item.id === selected) ?? library.records[0];
  selected = record.id;
  $('strategy-counts').replaceChildren(...Object.entries(library.counts).map(([status, count]) => {
    const chip = node('span', 'chip', `${LABELS[status]?.[0] ?? status} ${count}`); return chip;
  }));
  $('library-count').textContent = `(${library.records.length})`;
  $('library-list').replaceChildren(...records.map(item => {
    const li = node('li', item.id === selected ? 'selected' : '');
    const button = node('button', 'library-item');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(item.id === selected));
    button.append(node('b', '', item.name), node('small', '', `${item.family} · ${item.market}`));
    const [label, tone] = LABELS[item.status] ?? [item.status, 'subtle'];
    button.append(node('span', `status-pill ${tone}`, label));
    button.addEventListener('click', () => { selected = item.id; render(); });
    li.append(button);
    return li;
  }));
  const [label, tone] = LABELS[record.status] ?? [record.status, 'subtle'];
  $('record-title').textContent = record.name;
  $('record-status').textContent = label;
  $('record-status').className = `status-pill ${tone}`;
  $('record-mode').textContent = `${record.family} · ${record.mode}`;
  const body = $('record-body');
  if (tab === 'overview') {
    body.replaceChildren(node('p', 'summary-text', record.summary),
      node('p', 'panel-note', 'Equity curve: not available. No machine-readable series is recorded, and no new run is permitted under FEAT02.'));
  } else if (tab === 'metrics') {
    body.replaceChildren(record.metrics.length ? (() => {
      const grid = node('div', 'metric-cards');
      for (const metric of record.metrics) { const card = node('div', 'summary-card'); card.append(node('span', '', metric.label), node('b', '', metric.value)); grid.append(card); }
      return grid;
    })() : node('p', 'panel-note', 'No verified metric is recorded for this entry. Win rate, profit factor and drawdown are not shown because they were not measured here.'),
    ...(record.metricSource ? [node('p', 'panel-note', `Source: ${record.metricSource}`)] : []));
  } else if (tab === 'evaluation') {
    const dl = node('dl', 'kv');
    for (const [key, value] of [['Mode', record.mode], ['Market / data', record.market], ['Status', label], ['Record', record.document]]) dl.append(node('dt', '', key), node('dd', '', value));
    body.replaceChildren(dl);
  } else {
    const ul = node('ul', 'plain-list');
    for (const text of [...record.limitations, library.freeze]) ul.append(node('li', '', text));
    body.replaceChildren(ul);
  }
  const evidence = $('record-evidence');
  evidence.replaceChildren(...[['Record', record.document], ['Evaluation mode', record.mode], ['Data', record.market], ['Live or paper trading', 'None']].flatMap(([key, value]) => [node('dt', '', key), node('dd', '', value)]));
  $('record-related').replaceChildren(...library.records.filter(item => item.family === record.family && item.id !== record.id).map(item => node('li', '', item.name)), ...(library.records.some(item => item.family === record.family && item.id !== record.id) ? [] : [node('li', '', 'None in this family')]));
  $('record-next').replaceChildren(node('li', '', 'No new backtest, training or promotion while FEAT02 is frozen'), node('li', '', 'Founder authorization required for any new experiment'));
}

export function initStrategies() {
  let loaded = false;
  const load = async () => {
    if (loaded || location.hash.slice(1) !== 'strategies') return;
    loaded = true;
    try {
      const response = await fetch('/api/research/library', { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      library = await response.json();
      render();
    } catch (error) { loaded = false; $('record-mode').textContent = `Research library unavailable (${error.message}).`; }
  };
  window.addEventListener('hashchange', load);
  load();
  $('library-search').addEventListener('input', event => { query = event.target.value.trim().toLowerCase(); render(); });
  for (const button of $('record-tabs').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      tab = button.dataset.tab;
      for (const sibling of button.parentElement.children) { sibling.classList.toggle('active', sibling === button); sibling.setAttribute('aria-pressed', String(sibling === button)); }
      render();
    });
  }
}
