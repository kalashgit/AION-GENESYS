// Portfolio page: the founder's private trade journal (loopback only). Shows recorded history against the +5% net target.
import { selectedAsset } from './selection.js';
import { reconcileOpen } from './broker-compare.js';
import { gateSnapshot } from './radar-gate.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const pct = value => (value === null || value === undefined ? '—' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)}%`);
const OUTCOMES = { QUALIFYING: 'Reached +5% net', ABOVE_MINIMUM: 'Above 1.5% minimum', SMALL_GAIN: 'Small gain', FLAT: 'Flat', LOSS: 'Loss',
  COST_INCOMPLETE: 'Costs not confirmed', OPEN: 'Open', VOID: 'Void' };
const GENESIS = { WITH_GENESIS: 'With the Genesis lean', AGAINST_GENESIS: 'Against the Genesis lean', NO_GENESIS_DIRECTION: 'Genesis had no direction',
  GENESIS_ABSTAINED: 'Genesis abstained', NOT_CAPTURED: 'Genesis not captured' };

const rate = group => `${group.qualifying} of ${group.trades}${group.qualifyingCi95 ? ` (95% ${Math.round(group.qualifyingCi95[0] * 100)}–${Math.round(group.qualifyingCi95[1] * 100)}%)` : ''}${group.thin ? ' · thin' : ''}`;

export function journalRows(summary) {
  const rows = [['All closed trades', summary.overall]];
  for (const [label, map, names] of [['Setup', summary.bySetup, null], ['Side', summary.bySide, null], ['Genesis', summary.byGenesis, GENESIS], ['Instrument', summary.byInstrument, null]]) {
    for (const [key, group] of Object.entries(map ?? {})) rows.push([`${label}: ${names?.[key] ?? key}`, group]);
  }
  return rows.filter(([, group]) => group.trades > 0);
}

let broker = null, lastSummary = null;
// Open positions eToro reports against your OPEN journal trades: what to record, both ways. Read-only; nothing is changed.
function renderReconcile() {
  const list = $('journal-reconcile');
  if (!list) return;
  if (!broker) { list.replaceChildren(node('li', '', 'eToro keys not added: open positions are checked against your journal once they are.')); return; }
  const r = reconcileOpen(lastSummary?.trades ?? [], broker.positions ?? null);
  if (r.state !== 'OK') { list.replaceChildren(node('li', '', 'eToro positions not received yet.')); return; }
  const items = [...r.missingInJournal.map(p => `On eToro but not in your journal: ${p.symbol} ${p.side?.toLowerCase() ?? ''} (${p.positions} position${p.positions === 1 ? '' : 's'}): record the entry.`),
    ...r.notOnBroker.map(t => `In your journal but not open on eToro: ${t.tradeId} ${t.symbol} ${t.side.toLowerCase()}: closed? Record the exit.`)];
  list.replaceChildren(...(items.length ? items : ['Your open journal trades match the open positions eToro reports.']).map(text => node('li', '', text)));
}

function render(summary) {
  lastSummary = summary;
  renderReconcile();
  $('journal-status').textContent = `${summary.closed} closed · ${summary.open} open`;
  $('journal-status').className = 'status-pill';
  const kv = [['Reached +5% net', summary.overall.trades ? rate(summary.overall) : 'No complete trades yet'],
    ['Above 1.5% minimum', `${summary.aboveMinimum} of ${summary.overall.trades}`], ['Median gain / loss', `${pct(summary.medianGain)} / ${pct(summary.medianLoss === null ? null : -summary.medianLoss)}`],
    ...Object.entries(summary.byCurrency).map(([c, v]) => [`Net P&L ${c}`, `${v.netPnl >= 0 ? '+' : ''}${v.netPnl} (max drawdown ${v.maxDrawdown})`]),
    ['Worst losing streak', String(summary.worstLosingStreak)], ['Costs not confirmed', String(summary.costIncomplete)]];
  $('journal-overview').replaceChildren(...kv.flatMap(([k, v]) => [node('dt', '', k), node('dd', '', v)]));
  $('journal-observations').replaceChildren(...summary.observations.map(text => node('li', '', text)));
  $('journal-groups').replaceChildren(...journalRows(summary).map(([label, group]) => {
    const tr = node('tr'); tr.append(node('td', '', label), node('td', '', String(group.trades)), node('td', '', rate(group)), node('td', '', pct(group.medianRNet))); return tr;
  }));
  $('journal-trades').replaceChildren(...summary.trades.slice(0, 50).map(t => {
    const tr = node('tr');
    const g = t.genesisAtEntry?.status === 'CAPTURED' ? `${t.genesisAtEntry.stance.replaceAll('_', ' ').toLowerCase()} (${t.genesisAtEntry.up}↑ ${t.genesisAtEntry.down}↓)` : 'not captured';
    tr.append(node('td', '', `${t.tradeId}${t.lesson ? ` · ${t.lesson}` : ''}`), node('td', '', t.instrument), node('td', '', t.side), node('td', '', t.setup), node('td', '', g),
      node('td', '', pct(t.rNet)), node('td', '', OUTCOMES[t.outcome] ?? t.outcome));
    return tr;
  }));
  $('journal-close').elements.tradeId.replaceChildren(...summary.trades.filter(t => t.status === 'OPEN').map(t => {
    const option = node('option', '', `${t.tradeId} ${t.instrument} ${t.side} @ ${t.entryPrice}`); option.value = t.tradeId; return option;
  }));
}

async function load() {
  try {
    const response = await fetch('/api/journal', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) { $('journal-status').textContent = response.status === 401 || response.status === 403 ? 'TV ONLY' : 'UNAVAILABLE'; $('journal-panel').classList.add('muted-panel'); return; }
    render(await response.json());
  } catch { $('journal-status').textContent = 'UNAVAILABLE'; }
}

async function submit(body) {
  const response = await fetch('/api/journal', { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  $('journal-form-status').textContent = response.ok ? `Recorded ${result.tradeId} (revision ${result.revision}).` : `Not recorded: ${result.error ?? response.status}`;
  if (response.ok) { await load(); document.dispatchEvent(new CustomEvent('genesis:journal')); }
  return response.ok;
}

export function initJournal() {
  if (!$('journal-panel')) return;
  $('journal-open').addEventListener('submit', async event => {
    event.preventDefault();
    const f = Object.fromEntries(new FormData(event.target));
    // Snapshot Genesis only when the selected chart is the same instrument as the trade, never another market's view.
    const selected = selectedAsset() ?? '';
    const same = selected.replace(/(-USD)?(\.IEX|\.SIM)?$/, '') === String(f.instrument).trim().toUpperCase();
    // The pre-trade check is attached on the same condition: it was evaluated for this market.
    if (await submit({ action: 'OPEN', ...f, genesisInstrument: same ? selected : '', ...(same ? { gateAtEntry: gateSnapshot() } : {}) })) event.target.reset();
  });
  $('journal-close').addEventListener('submit', async event => {
    event.preventDefault();
    const f = Object.fromEntries(new FormData(event.target));
    if (await submit({ action: 'CLOSE', ...f, costsComplete: f.costsComplete === 'on' })) event.target.reset();
  });
  document.addEventListener('genesis:broker', event => { broker = event.detail; renderReconcile(); });
  void load();
  setInterval(() => { if (!document.hidden) void load(); }, 60_000);
}
