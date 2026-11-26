// S07 attention leaderboard and U04 net-hurdle card. Read-only: no order, sizing or trading route.
import { selectAsset, selectedAsset } from './selection.js';
const $ = id => document.getElementById(id);
const phaseLabels = { INITIAL_MOMENTUM: 'Initial momentum', CONTINUATION: 'Continuation', PULLBACK: 'Pullback',
  POTENTIAL_REVERSAL: 'Potential reversal', QUIET: 'Quiet', UNASSESSED: 'Unassessed' };
let board;
let selected = selectedAsset() ?? undefined;
let request = 0;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const reasonLabels = { INSUFFICIENT_COVERAGE: 'warming up', SOURCE_STALE: 'source stale', STALE_BARS: 'stale bars', NO_CLOSED_BARS: 'no closed bars',
  ZERO_OR_UNKNOWN_VOLATILITY: 'no volatility yet', RIGHTS_NOT_ALLOWED: 'rights not allowed' };
const reasonText = item => (item.reasons ?? []).map(reason => reasonLabels[reason] ?? reason.toLowerCase().replaceAll('_', ' ')).join(', ');
const warmup = item => item.barsUsed !== undefined && item.reasons?.includes('INSUFFICIENT_COVERAGE') ? ` (${item.barsUsed} of 61 closed 1m bars)` : '';
const signed = (value, digits = 2) => value === null || value === undefined ? '—' : `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;
const percent = (value, digits = 2) => value === null || value === undefined ? '—' : `${signed(value * 100, digits)}%`;

function renderRow(item) {
  const row = node('tr');
  row.dataset.instrument = item.instrument;
  if (item.instrument === selected) row.className = 'selected-row';
  const name = node('td');
  const pick = node('button', 'link-button', item.instrument);
  pick.type = 'button';
  pick.setAttribute('aria-label', `Inspect ${item.instrument} chart, evidence and hurdle`);
  pick.addEventListener('click', () => selectInstrument(item.instrument));
  name.append(pick, node('small', null, ` ${item.basis ?? ''}`));
  const tier = item.tier === 'INELIGIBLE' ? `Ineligible · ${reasonText(item)}`
    : `${item.urgentCandidate ? 'Urgent candidate' : item.tier === 'ATTENTION' ? 'Attention' : 'Observe'}${item.suppressed?.length ? ` · ${item.suppressed.join(', ')}` : ''}`;
  row.append(name,
    node('td', null, item.rank ? String(item.rank) : '—'),
    node('td', null, item.score === null || item.score === undefined ? '—' : item.score.toFixed(3)),
    node('td', null, `${phaseLabels[item.phase] ?? item.phase ?? '—'}${item.direction && item.direction !== 'NONE' ? ` · ${item.direction}` : ''}`),
    node('td', null, item.features ? `${signed(item.features.zLong)} / ${signed(item.features.zShort)}` : '—'),
    node('td', null, item.features ? percent(item.features.movePct) : '—'),
    node('td', 'tier', tier));
  row.lastChild.title = item.tier === 'INELIGIBLE' ? `${item.reasons.join(', ')}${warmup(item)}` : tier;
  return row;
}

const changeLabels = { FIRST_DETECTION: 'first detected', RE_DETECTION: 're-detected', DETERIORATION: 'deteriorated', INELIGIBLE_AFTER_DETECTION: 'became ineligible',
  INITIAL_STATE: 'observed', UPGRADE: 'upgraded', INELIGIBLE: 'ineligible', STATE_CHANGE: 'changed' };
const at = seconds => `${new Date(seconds * 1000).toISOString().slice(11, 16)} UTC`;
const level = swing => swing ? `${swing.price.toPrecision(8)} (${swing.state.toLowerCase()}, ${at(swing.at)})` : null;

function renderDetail(item) {
  const detail = $('opportunity-detail');
  detail.replaceChildren();
  if (!item) { detail.append(node('p', 'panel-note', 'No attention record for this asset yet.')); return; }
  const rows = [];
  const add = (label, value) => rows.push([label, value]);
  const swings = item.swings ?? {};
  const up = item.direction === 'UP', down = item.direction === 'DOWN';
  add('Structure', item.eligible ? `${phaseLabels[item.phase] ?? item.phase}${item.direction && item.direction !== 'NONE' ? ` · ${item.direction.toLowerCase()}` : ''}` : `Ineligible · ${reasonText(item)}${warmup(item)}`);
  if (item.phaseEvidence && item.eligible) add('Context', item.phaseEvidence);
  add('Swing lows', [level(swings.confirmed?.low), level(swings.tentative?.low)].filter(Boolean).join(' · ') || 'None in window');
  add('Swing highs', [level(swings.confirmed?.high), level(swings.tentative?.high)].filter(Boolean).join(' · ') || 'None in window');
  const catalysts = (item.catalysts ?? []).map(catalyst => catalyst.title || 'official source');
  add('Catalysts', catalysts.length ? `${catalysts.join('; ')} (attribution abstains)` : 'None linked');
  add('Invalidation', up && swings.confirmed?.low ? `Close below ${swings.confirmed.low.price.toPrecision(8)} breaks the confirmed swing low`
    : down && swings.confirmed?.high ? `Close above ${swings.confirmed.high.price.toPrecision(8)} breaks the confirmed swing high`
      : 'No confirmed opposing swing yet');
  const counter = item.counterevidence;
  if (counter) add('Counterevidence', [...counter.items.map(entry => entry.detail), ...(counter.notAssessed ?? []).filter(code => code !== 'NO_DIRECTION').map(code => `not assessed: ${code.toLowerCase().replaceAll('_', ' ')}`)].join(' · ')
    || 'None found by the recorded checks (higher-frame pressure, structure ahead, value-area extension, invalidation)');
  add('Next confirmation', up && swings.confirmed?.high ? `1m close above ${swings.confirmed.high.price.toPrecision(8)}`
    : down && swings.confirmed?.low ? `1m close below ${swings.confirmed.low.price.toPrecision(8)}` : 'Not defined without a confirmed swing');
  if (item.contributions && item.eligible) add('Attention factors', Object.entries(item.contributions).map(([key, value]) => `${key} ${value.toFixed(3)}`).join(' · '));
  if (item.features) add('Volatility', `ATR14 ${item.features.atrPct === null ? '—' : percent(item.features.atrPct, 3)} of price · coverage ${item.coverage}`);
  if (item.episode) add('Sentinel episode', `${item.episode.status} · revision ${item.episode.revision}`);
  const feasibility = item.feasibility;
  add('eToro feasibility', feasibility?.status === 'QUOTED'
    ? `bid ${feasibility.bid} / ask ${feasibility.ask} · spread ${percent(feasibility.spreadPct, 3)}` : (feasibility?.status ?? 'UNAVAILABLE').toLowerCase().replaceAll('_', ' '));
  if (item.missing?.length && item.eligible) add('Missing (scored zero)', item.missing.join('; '));
  const list = node('dl', 'dossier-list');
  for (const [label, value] of rows) list.append(node('dt', null, label), node('dd', null, value));
  detail.append(list);
  const conclusion = node('div', 'conclusion');
  conclusion.append(node('span', null, 'Genesis conclusion'), node('b', null, 'Not evaluated — no validated forecast method'));
  conclusion.title = 'The dossier shows recorded evidence only. Probabilities, targets and recommendations need a disclosed, validated method.';
  detail.append(conclusion);
  if (item.history?.length) {
    const history = node('ul', 'history');
    for (const entry of item.history) {
      const extras = [entry.interrupt ? 'urgent interruption' : '', ...(entry.suppressed ?? [])].filter(Boolean).join(', ');
      history.append(node('li', 'attention-history', `${entry.recordedAt.slice(11, 16)} UTC · r${entry.revision} ${changeLabels[entry.change] ?? entry.change} · ${entry.tier.toLowerCase()}${entry.firstDetectedAt ? ` · detection ${entry.firstDetectedAt.slice(11, 16)}` : ''}${extras ? ` · ${extras}` : ''}`));
    }
    detail.append(history);
  }
  if (item.invalidation && !$('hurdle-form').elements.invalidationBid.value) $('hurdle-form').elements.invalidationBid.value = item.invalidation.price.toFixed(2);
}

function selectInstrument(instrument) {
  selected = instrument;
  selectAsset(instrument);
  $('hurdle-instrument').textContent = instrument;
  render();
}

function render() {
  if (!board) return;
  const all = [...board.ranked, ...board.ineligible];
  const known = new Set(all.map(item => item.instrument));
  if (!selected || !known.has(selected)) { // follow the chart's instrument when the remembered one is not in this runtime
    const picker = $('exchange-instrument')?.value;
    selected = known.has(picker) ? picker : board.ranked[0]?.instrument ?? all[0]?.instrument;
  }
  $('opportunity-list').replaceChildren(...all.map(renderRow));
  $('opportunity-status').textContent = board.message ?? `${board.qualified} qualified · ${board.urgentCandidates.length} urgent candidate(s) · model ${board.model}`;
  $('opportunity-coverage').textContent = `${board.coverage.eligible} / ${board.coverage.requested}`;
  const basis = board.universe?.scope === 'DEVELOPMENT_SYNTHETIC' ? 'closed 1m synthetic bars (DEVELOPMENT, not market data)'
    : board.universe?.scope?.includes('ALPACA') ? 'closed 1m Coinbase and IEX bars' : 'closed 1m Coinbase bars';
  $('opportunity-footer').textContent = `Attention priority, not probability · ${basis} · as of ${board.asOf.slice(11, 19)} UTC · ${board.computeMs.toFixed(1)} ms`;
  $('hurdle-instrument').textContent = selected ?? '—';
  renderDetail(all.find(item => item.instrument === selected));
}

document.addEventListener('genesis:select', event => { if (event.detail !== selected) { selected = event.detail; render(); } });
$('exchange-instrument')?.addEventListener('change', event => { if (event.target.value !== selected) { selected = event.target.value; render(); } });

export async function refreshOpportunities(enabled) {
  $('opportunity-panel').hidden = !enabled;
  if (!enabled) return;
  const sequence = ++request;
  try {
    const response = await fetch('/api/opportunities', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const next = await response.json();
    if (sequence !== request) return;
    board = next;
    render();
    document.dispatchEvent(new CustomEvent('genesis:attention', { detail: board }));
  } catch (error) {
    if (sequence === request) $('opportunity-status').textContent = `Leaderboard unavailable (${error.message}); previous ranking retained and may be stale.`;
  }
}

function renderHurdle(result) {
  const out = $('hurdle-output');
  out.replaceChildren();
  if (result.status !== 'SOLVED') {
    out.append(node('li', null, `Abstained: ${result.reason}${result.missing?.length ? ` · unknown ${result.missing.join(', ')}` : ''}${result.invalid?.length ? ` · ${result.invalid.join('; ')}` : ''}${result.unknownCosts?.length ? ` · ${result.unknownCosts.join(', ')}` : ''}`),
      node('li', null, `Quote basis: ${result.quoteBasis}`));
    return;
  }
  const lines = [
    `Required exit bid for ${percent(Number(result.targetNet))} net: ${result.requiredExitBid}${result.requiredExitBidAtTick ? ` (tick-rounded ${result.requiredExitBidAtTick}, net ${percent(Number(result.netAtTick), 3)})` : ''}`,
    `Gross move needed: ${percent(Number(result.requiredMoveFromBid), 3)} from current bid · ${percent(Number(result.requiredMoveFromAsk), 3)} from entry ask`,
    `Break-even exit bid: ${result.breakEvenExitBid} · immediate round trip ${percent(Number(result.immediateExitNet), 3)} · spread ${percent(Number(result.roundTripSpread), 3)}`,
    `Entry fees ${result.entryFees} · units ${result.units}`,
    ...(result.invalidation?.netAtInvalidation ? [`At invalidation bid ${result.invalidation.exitBid}: ${percent(Number(result.invalidation.netAtInvalidation), 3)} estimated — ${result.invalidation.note}`] : []),
    `${result.convention}: ${result.definition}`,
    `Quote basis: ${result.quoteBasis} · ${result.fillPolicy}`,
  ];
  out.append(...lines.map(line => node('li', null, line)));
}

$('hurdle-form').addEventListener('submit', async event => {
  event.preventDefault();
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(event.currentTarget)) if (String(value).trim() !== '') params.set(key, String(value).trim());
  if (selected) params.set('instrument', selected);
  $('hurdle-status').textContent = 'Solving…';
  try {
    const response = await fetch(`/api/hurdle?${params}`, { signal: AbortSignal.timeout(5000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
    $('hurdle-status').textContent = result.status === 'SOLVED' ? 'Solved with exact arithmetic' : 'Abstained';
    renderHurdle(result);
  } catch (error) {
    $('hurdle-status').textContent = `Hurdle unavailable: ${error.message}`;
  }
});
