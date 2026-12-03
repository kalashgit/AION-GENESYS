// Cockpit bottom bar: position-size arithmetic of the founder's own inputs, the tilt guard over the private journal, and the
// snapshot key. The plan fields (entry, target, invalidation) are the same per-asset plan the Intelligence page edits, so
// both screens show one plan. Equity, risk % and limits are this screen's preferences, never evidence.
import { selectedAsset } from './selection.js';
import { positionSize } from './position-size.js';
import { tiltState } from './tilt-guard.js';
import { clearAlert, raiseAlert } from './alert-zones.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* preference only */ } },
};
const money = value => value.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: value < 100 ? 2 : 0 });
const pct = value => `${(value * 100).toFixed(2)}%`;
let investigation = null, pressure = null, journal = null, journalStatus = 'LOADING', broker = null;
const brokerEquity = () => { const a = broker?.aggregates; return a && Number.isFinite(a.equity) ? { value: a.equity, currency: a.currency ?? '', at: broker.sources?.aggregates?.receivedAt ?? null } : null; };

// ---- Position size --------------------------------------------------------------------------------------------------
function loadCalculator() {
  const form = $('calc-form'), asset = selectedAsset() ?? '';
  // The plan is the one the Intelligence page edits (same key and JSON shape), so both screens show one plan.
  const prefs = storage.get('genesis-calc') ?? {}, plan = storage.get(`genesis-plan:${asset}`) ?? {};
  form.elements.equity.value = prefs.equity ?? '';
  form.elements.riskPct.value = prefs.riskPct ?? '';
  form.elements.entry.value = plan.entry ?? '';
  form.elements.stop.value = plan.stop ?? '';
  form.elements.target.value = plan.t1 ?? '';
  form.dataset.asset = asset;
  $('calculator-asset').textContent = asset ? `— ${asset}` : '';
}

function saveCalculator() {
  const form = $('calc-form'), asset = form.dataset.asset;
  storage.set('genesis-calc', { equity: form.elements.equity.value, riskPct: form.elements.riskPct.value });
  if (asset) {
    const previous = storage.get(`genesis-plan:${asset}`) ?? {};
    storage.set(`genesis-plan:${asset}`, { ...previous, entry: form.elements.entry.value, stop: form.elements.stop.value, t1: form.elements.target.value });
    document.dispatchEvent(new CustomEvent('genesis:plan', { detail: { asset, from: 'cockpit' } }));
  }
}

export function calculatorLines(result, atr = null) {
  if (result.status === 'INCOMPLETE') return [`Enter ${result.missing.map(name => ({ equity: 'equity', riskPct: 'risk %', entry: 'entry', stop: 'invalidation' })[name]).join(', ')}. Nothing is assumed.`];
  if (result.status === 'INVALID') return [result.reason];
  const lines = [
    `${result.side === 'LONG' ? 'Long' : 'Short'} · risk ${money(result.riskAmount)} · stop ${pct(result.stopDistance)} · exposure ${money(result.exposure)} (${result.exposureToEquity.toFixed(2)}× equity, ${result.units.toPrecision(4)} units)`,
    `Cash in: ${result.cashAtLeverage.map(c => `X${c.leverage} ${money(c.cash)}${c.exceedsEquity ? '!' : ''}`).join(' · ')}${result.cashAtLeverage.some(c => c.exceedsEquity) ? ' (! above equity)' : ''}`,
  ];
  if (result.rr !== undefined) lines.push(`R:R ${result.rr.toFixed(2)} : 1 · target ${pct(result.targetMove)} away · gross ${money(result.rewardAtTarget)} · on cash X1 ${pct(result.grossReturnOnCash[0].value)}, X2 ${pct(result.grossReturnOnCash[1].value)}`);
  if (atr) lines.push(`Stop spans ${(Math.abs(atr.entry - atr.stop) / atr.value).toFixed(2)} × ATR14 (${atr.frame})`);
  lines.push('CAVEAT:Gross, before spread, fees and financing; leverage only where eToro offers it. A stop is not a guaranteed fill: a gap can lose more than the risk amount.');
  return lines;
}

function renderCalculator() {
  const form = $('calc-form');
  if (form.dataset.asset !== (selectedAsset() ?? '')) loadCalculator();
  const values = Object.fromEntries(['equity', 'riskPct', 'entry', 'stop', 'target'].map(name => [name, form.elements[name].value]));
  const result = positionSize(values);
  const atrValue = investigation?.instrument === selectedAsset() ? investigation?.regime?.measures?.atr : null;
  const atr = result.status === 'OK' && Number.isFinite(atrValue) && atrValue > 0
    ? { value: atrValue, entry: Number(values.entry), stop: Number(values.stop), frame: investigation.regime.frame ? `${investigation.regime.frame / 60}m` : 'primary frame' } : null;
  const lines = calculatorLines(result, atr);
  const feasibility = pressure?.context?.[selectedAsset()]?.brokerFeasibility;
  if (feasibility && result.status === 'OK') {
    lines.splice(lines.length - 1, 0, feasibility.state === 'ETORO_CREDENTIAL_PENDING' ? 'eToro: keys not added, so eligibility and costs are unknown'
      : feasibility.canOpen === true ? 'eToro: opening this instrument is allowed now (read-only eligibility)'
        : feasibility.canOpen === false ? 'eToro: opening this instrument is NOT allowed now' : 'eToro: open eligibility unknown');
  }
  $('calc-out').replaceChildren(...lines.map(text => text.startsWith('CAVEAT:') ? node('li', 'calc-caveat', text.slice(7)) : node('li', '', text)));
  const equity = brokerEquity(), button = $('calc-use-etoro');
  button.hidden = !equity;
  if (equity) button.textContent = `Use eToro equity (${equity.currency} ${money(equity.value)}${equity.at ? ` at ${equity.at.slice(11, 16)} UTC` : ''})`;
}

// ---- Tilt guard -------------------------------------------------------------------------------------------------------
function limits() { return storage.get('genesis-tilt') ?? {}; }
function loadLimits() {
  const form = $('tilt-form'), saved = limits();
  for (const name of ['dailyLoss', 'currency', 'maxTrades', 'maxConsecutiveLosses']) if (saved[name] !== undefined) form.elements[name].value = saved[name];
}

const LEVEL_TEXT = { ok: 'Within your limits', amber: 'Near a limit', red: 'Limit reached', NO_LIMITS_SET: 'No limits set' };
function renderTilt() {
  const status = $('tilt-status');
  if (journalStatus !== 'OK' || !journal) {
    status.textContent = journalStatus === 'TV_ONLY' ? 'TV only' : journalStatus === 'LOADING' ? '—' : 'Unavailable';
    status.className = 'status-pill';
    $('tilt-rows').replaceChildren(node('li', '', journalStatus === 'TV_ONLY' ? 'Your journal is private to the TV; open the cockpit there.' : 'The trade journal is not available from this runtime.'));
    clearAlert('risk', 'tilt');
    return;
  }
  const own = limits();
  const state = tiltState(journal.trades, own);
  document.dispatchEvent(new CustomEvent('genesis:tilt', { detail: state }));
  $('tilt-day').textContent = `— ${state.day}`;
  status.textContent = LEVEL_TEXT[state.level];
  status.className = `status-pill ${state.level === 'red' ? 'tilt-red' : state.level === 'amber' ? 'tilt-amber' : ''}`;
  $('tilt-panel').classList.toggle('tilt-red', state.level === 'red');
  $('tilt-panel').classList.toggle('tilt-amber', state.level === 'amber');
  const row = (label, check, text) => {
    const li = node('li', check ? `tilt-row ${check.level === 'red' ? 'tilt-red' : check.level === 'amber' ? 'tilt-amber' : ''}` : 'tilt-row');
    li.append(node('span', '', label), node('b', '', text));
    if (check) { const meter = node('meter'); meter.min = 0; meter.max = 1; meter.value = Math.min(1, check.ratio); meter.setAttribute('aria-label', `${label}: ${Math.round(check.ratio * 100)}% of your limit`); li.append(meter); }
    return li;
  };
  const c = state.checks;
  $('tilt-rows').replaceChildren(
    row(`Loss today (${state.currency})`, c.dailyLoss, `${money(Math.max(0, -state.pnlToday))}${c.dailyLoss ? ` of ${money(c.dailyLoss.limit)}` : ''}${state.pnlToday > 0 ? ` · net +${money(state.pnlToday)}` : ''}`),
    row('Trades today', c.trades, `${state.tradesToday}${c.trades ? ` of ${c.trades.limit}` : ''}`),
    row('Losses in a row', c.consecutiveLosses, `${state.consecutiveLosses}${c.consecutiveLosses ? ` of ${c.consecutiveLosses.limit}` : ''}`),
  );
  const open = broker?.balances?.find(b => Number.isFinite(b.pnl));
  if (open) $('tilt-rows').append(row(`Open P&L on eToro (${open.currency ?? '—'})`, null, `${open.pnl >= 0 ? '+' : '−'}${money(Math.abs(open.pnl))} · unrealized, not in your limits`));
  const notes = ['From your private trade journal on this TV. A warning only: nothing is blocked.'];
  if (state.costIncompleteToday) notes.push(`${state.costIncompleteToday} closed today without confirmed costs: the real loss can be larger.`);
  if (state.otherCurrenciesToday.length) notes.push(`Trades in ${state.otherCurrenciesToday.join(', ')} are not added to the ${state.currency} total.`);
  $('tilt-note').textContent = notes.join(' ');
  if (state.level === 'red' || state.level === 'amber') {
    const hit = Object.entries(c).filter(([, v]) => v && v.level === state.level).map(([k]) => ({ dailyLoss: 'daily loss', trades: 'trades a day', consecutiveLosses: 'losses in a row' })[k]);
    raiseAlert('risk', { key: 'tilt', text: `${LEVEL_TEXT[state.level]}: ${hit.join(', ')} (your own limit)`, level: state.level === 'red' ? 'critical' : 'warn' });
  } else clearAlert('risk', 'tilt');
}

async function loadJournal() {
  try {
    const response = await fetch('/api/journal', { signal: AbortSignal.timeout(5000) });
    // Parse first, then publish status and data together: another event may render while the body is still arriving.
    const body = response.ok ? await response.json() : null;
    journal = body;
    journalStatus = response.ok ? 'OK' : response.status === 401 || response.status === 403 ? 'TV_ONLY' : 'UNAVAILABLE';
  } catch { journalStatus = 'UNAVAILABLE'; journal = null; }
  // Open trades for the gate's overlap and related-exposure checks (TV only, like the journal itself).
  document.dispatchEvent(new CustomEvent('genesis:journal-open', { detail: journalStatus === 'OK' && Array.isArray(journal?.trades)
    ? journal.trades.filter(t => t.status === 'OPEN').map(t => ({ instrument: t.instrument, side: t.side })) : null }));
  renderTilt();
}

// ---- Snapshot key -----------------------------------------------------------------------------------------------------
let snapshotTimer = null;
async function takeSnapshot() {
  const instrument = selectedAsset();
  const status = $('snapshot-status');
  if (!instrument) { status.textContent = 'Select an asset first.'; return; }
  const basis = pressure?.tickers?.find(row => row.instrument === instrument)?.basis ?? null;
  const frame = Number($('exchange-interval')?.value) || null;
  status.textContent = 'Saving…';
  try {
    const response = await fetch('/api/journal/snapshot', { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' },
      body: JSON.stringify({ instrument, frame, basis }), signal: AbortSignal.timeout(10_000) });
    const body = await response.json().catch(() => ({}));
    status.textContent = response.ok ? `Snapshot ${body.snapshotId} saved: it links to your next journal entry or exit of ${instrument} within 30 min`
      : response.status === 401 || response.status === 403 ? 'Snapshots are saved on the TV only.' : `Not saved: ${body.error ?? response.status}`;
  } catch { status.textContent = 'Not saved: Genesis did not answer.'; }
  clearTimeout(snapshotTimer);
  snapshotTimer = setTimeout(() => { status.textContent = ''; }, 10_000);
}

export function initDiscipline() {
  if (!$('calc-form')) return;
  loadCalculator(); loadLimits();
  $('calc-form').addEventListener('input', () => { saveCalculator(); renderCalculator(); });
  $('tilt-form').addEventListener('input', () => {
    const form = $('tilt-form');
    storage.set('genesis-tilt', Object.fromEntries(['dailyLoss', 'currency', 'maxTrades', 'maxConsecutiveLosses'].map(name => [name, form.elements[name].value.trim()])));
    renderTilt();
  });
  $('snapshot-button').addEventListener('click', () => void takeSnapshot());
  document.addEventListener('genesis:take-snapshot', () => void takeSnapshot()); // from a voice device created with --snapshot
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName ?? '') || event.target?.isContentEditable) return;
    if ($('cockpit')?.closest('[data-page]')?.hidden) return;
    if (event.key === 's' || event.key === 'S') { event.preventDefault(); void takeSnapshot(); }
  });
  document.addEventListener('genesis:select', () => { loadCalculator(); renderCalculator(); });
  document.addEventListener('genesis:plan', event => { if (event.detail?.from !== 'cockpit') { loadCalculator(); renderCalculator(); } });
  document.addEventListener('genesis:investigation', event => { investigation = event.detail; renderCalculator(); });
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; });
  document.addEventListener('genesis:journal', () => void loadJournal());
  document.addEventListener('genesis:broker', event => { broker = event.detail; renderCalculator(); renderTilt(); });
  $('calc-use-etoro').addEventListener('click', () => {
    const equity = brokerEquity();
    if (!equity) return;
    $('calc-form').elements.equity.value = String(equity.value);
    saveCalculator(); renderCalculator();
  });
  renderCalculator();
  void loadJournal();
  setInterval(() => { if (!document.hidden) void loadJournal(); }, 60_000);
}
