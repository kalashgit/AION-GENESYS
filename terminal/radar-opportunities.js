// S07 attention leaderboard and U04 net-hurdle card. Read-only: no order, sizing or trading route.
const $ = id => document.getElementById(id);
const phaseLabels = { INITIAL_MOMENTUM: 'Initial momentum', CONTINUATION: 'Continuation', PULLBACK: 'Pullback',
  POTENTIAL_REVERSAL: 'Potential reversal', QUIET: 'Quiet', UNASSESSED: 'Unassessed' };
let board;
let selected;
let request = 0;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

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
  const tier = item.tier === 'INELIGIBLE' ? `Ineligible · ${item.reasons.join(', ')}`
    : `${item.urgentCandidate ? 'Urgent candidate' : item.tier === 'ATTENTION' ? 'Attention' : 'Observe'}${item.suppressed?.length ? ` · ${item.suppressed.join(', ')}` : ''}`;
  row.append(name,
    node('td', null, item.rank ? String(item.rank) : '—'),
    node('td', null, item.score === null || item.score === undefined ? '—' : item.score.toFixed(3)),
    node('td', null, `${phaseLabels[item.phase] ?? item.phase ?? '—'}${item.direction && item.direction !== 'NONE' ? ` · ${item.direction}` : ''}`),
    node('td', null, item.features ? `${signed(item.features.zLong)} / ${signed(item.features.zShort)}` : '—'),
    node('td', null, item.features ? percent(item.features.movePct) : '—'),
    node('td', null, tier));
  return row;
}

function renderDetail(item) {
  const detail = $('opportunity-detail');
  detail.replaceChildren();
  if (!item) return;
  detail.append(node('h3', null, `${item.instrument} · ${phaseLabels[item.phase] ?? item.phase}`));
  if (item.phaseEvidence) detail.append(node('p', null, item.phaseEvidence));
  const list = node('ul');
  const swings = item.swings ?? {};
  for (const [label, swing] of [['Confirmed swing low', swings.confirmed?.low], ['Tentative low', swings.tentative?.low],
    ['Confirmed swing high', swings.confirmed?.high], ['Tentative high', swings.tentative?.high]]) {
    if (swing) list.append(node('li', null, `${label}: ${swing.price.toPrecision(8)} at ${new Date(swing.at * 1000).toISOString().slice(11, 16)} UTC${swing.confirmsAfterBars ? ` · confirms after ${swing.confirmsAfterBars} more closed bar(s)` : ''}`));
  }
  if (item.invalidation) list.append(node('li', null, `Invalidation reference: ${item.invalidation.price.toPrecision(8)} (not a guaranteed fill)`));
  if (item.contributions) list.append(node('li', null, `Factor contributions: ${Object.entries(item.contributions).map(([key, value]) => `${key} ${value.toFixed(3)}`).join(' · ')}`));
  if (item.features) list.append(node('li', null, `ATR14 ${item.features.atrPct === null ? '—' : percent(item.features.atrPct, 3)} of price · efficiency ${item.features.efficiency ?? '—'} · coverage ${item.coverage}`));
  if (item.episode) list.append(node('li', null, `Sentinel episode ${item.episode.status} · revision ${item.episode.revision}`));
  for (const catalyst of item.catalysts ?? []) {
    const entry = node('li', null, `Linked official source (attribution ${catalyst.attribution}): `);
    if (catalyst.url) {
      const link = node('a', null, catalyst.title || 'source');
      link.href = catalyst.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      entry.append(link);
    } else entry.append(catalyst.title || 'source');
    list.append(entry);
  }
  const changeLabels = { FIRST_DETECTION: 'first detected', RE_DETECTION: 're-detected', DETERIORATION: 'deteriorated', INELIGIBLE_AFTER_DETECTION: 'became ineligible',
    INITIAL_STATE: 'observed', UPGRADE: 'upgraded', INELIGIBLE: 'ineligible', STATE_CHANGE: 'changed' };
  for (const entry of item.history ?? []) {
    const extras = [entry.interrupt ? 'urgent interruption' : '', ...(entry.suppressed ?? [])].filter(Boolean).join(', ');
    list.append(node('li', 'attention-history', `${entry.recordedAt.slice(11, 16)} UTC · r${entry.revision} ${changeLabels[entry.change] ?? entry.change} · ${entry.tier.toLowerCase()} · ${(phaseLabels[entry.phase] ?? entry.phase ?? '').toLowerCase()}${entry.firstDetectedAt ? ` · detection ${entry.firstDetectedAt.slice(11, 16)}` : ''}${extras ? ` · ${extras}` : ''}`));
  }
  if (item.missing?.length) list.append(node('li', null, `Missing (scored zero): ${item.missing.join('; ')}`));
  const feasibility = item.feasibility;
  list.append(node('li', null, feasibility?.status === 'QUOTED'
    ? `eToro bid ${feasibility.bid} / ask ${feasibility.ask} · spread ${percent(feasibility.spreadPct, 3)} · ${feasibility.spreadInAtr ?? '—'} ATR`
    : `Broker feasibility: ${feasibility?.status ?? 'UNAVAILABLE'}`));
  detail.append(list);
  if (item.invalidation && !$('hurdle-form').elements.invalidationBid.value) $('hurdle-form').elements.invalidationBid.value = item.invalidation.price.toFixed(2);
}

function selectInstrument(instrument) {
  selected = instrument;
  const picker = $('exchange-instrument');
  if (picker && [...picker.options].some(option => option.value === instrument) && picker.value !== instrument) {
    picker.value = instrument;
    picker.dispatchEvent(new Event('change'));
  }
  $('hurdle-instrument').textContent = instrument;
  render();
}

function render() {
  if (!board) return;
  const all = [...board.ranked, ...board.ineligible];
  if (!selected) selected = board.ranked[0]?.instrument ?? all[0]?.instrument;
  $('opportunity-list').replaceChildren(...all.map(renderRow));
  $('opportunity-status').textContent = board.message ?? `${board.qualified} qualified · ${board.urgentCandidates.length} urgent candidate(s) · model ${board.model}`;
  $('opportunity-coverage').textContent = `${board.coverage.eligible} / ${board.coverage.requested}`;
  $('opportunity-footer').textContent = `Attention priority, not probability · closed 1m Coinbase bars · as of ${board.asOf.slice(11, 19)} UTC · ${board.computeMs.toFixed(1)} ms`;
  $('hurdle-instrument').textContent = selected ?? '—';
  renderDetail(all.find(item => item.instrument === selected));
}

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
