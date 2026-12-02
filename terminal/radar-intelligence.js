// Intelligence page: deterministic investigation view over the shared attention and pressure results.
import { selectAsset, selectedAsset } from './selection.js';
// No model calls, probabilities, targets or recommendations without a disclosed validated method.
const $ = id => document.getElementById(id);
const PHASES = { INITIAL_MOMENTUM: 'Initial momentum', CONTINUATION: 'Continuation', PULLBACK: 'Pullback', POTENTIAL_REVERSAL: 'Potential reversal', QUIET: 'Quiet', UNASSESSED: 'Warming up' };
const NAMES = { 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', 'SOL-USD': 'Solana', NVDA: 'NVIDIA', AAPL: 'Apple', TSLA: 'Tesla', SPX500: 'S&P 500',
  SPY: 'SPDR S&P 500 ETF', QQQ: 'Invesco QQQ (Nasdaq-100)', 'NVDA.IEX': 'NVIDIA · IEX', 'AAPL.IEX': 'Apple · IEX', 'TSLA.IEX': 'Tesla · IEX',
  'SPY.IEX': 'SPDR S&P 500 ETF · IEX', 'QQQ.IEX': 'Invesco QQQ · IEX' };
let attention;
let pressure;
let investigation = null; // genesis-synthesis/1 for the selected instrument, when the runtime serves it
let selected = selectedAsset() ?? 'BTC-USD';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const fmt = value => value === null || value === undefined || !Number.isFinite(value) ? '—'
  : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 });
const pct = value => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)}%`;
const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* session only */ } },
};

function item() { return [...(attention?.ranked ?? []), ...(attention?.ineligible ?? [])].find(entry => entry.instrument === selected); }
function ticker() { return pressure?.tickers?.find(entry => entry.instrument === selected); }
function pressureRow() { return pressure?.rows?.find(entry => entry.instrument === selected); }

function list(id, entries) {
  $(id).replaceChildren(...(entries.length ? entries : ['None recorded.']).map(text => node('li', '', text)));
}

function kv(target, rows) {
  target.replaceChildren(...rows.flatMap(([label, value, tone]) => [node('dt', '', label), node('dd', tone ?? '', value)]));
}

function renderWorkflow(entry, tick) {
  const steps = [
    ['Observe', tick?.state === 'LIVE' || tick?.state === 'SIMULATED' ? 'done' : tick ? 'partial' : 'open',
      tick?.state === 'LIVE' ? 'Live closed bars' : tick?.state === 'SIMULATED' ? 'Synthetic closed bars' : tick ? tick.state.toLowerCase().replaceAll('_', ' ') : 'No data'],
    ['Investigate', entry?.eligible ? 'done' : entry ? 'partial' : 'open', entry?.eligible ? 'Attention record' : entry ? 'Warming up' : 'No record'],
    ['Synthesize', entry ? 'done' : 'open', entry ? 'Deterministic summary' : 'Waiting'],
    ['Propose', 'withheld', 'Not evaluated'],
  ];
  $('intel-workflow').replaceChildren(...steps.map(([label, state, note]) => {
    const li = node('li', `step ${state}`);
    li.append(node('b', '', label), node('small', '', note));
    li.setAttribute('aria-label', `${label}: ${note}`);
    return li;
  }));
}

function renderPlan(entry) {
  const form = $('intel-plan');
  const key = `genesis-plan:${selected}`;
  if (form.dataset.asset !== selected) {
    const saved = storage.get(key) ?? {};
    for (const name of ['entry', 't1', 't2', 'stop']) form.elements[name].value = saved[name] ?? '';
    form.dataset.asset = selected;
  }
  const value = name => { const parsed = Number(form.elements[name].value); return form.elements[name].value && Number.isFinite(parsed) && parsed > 0 ? parsed : null; };
  const entryPrice = value('entry'), t1 = value('t1'), t2 = value('t2'), stop = value('stop');
  const out = [];
  if (entryPrice) {
    if (t1) out.push(`T1 ${fmt(t1)}: gross ${pct(t1 / entryPrice - 1)} from entry`);
    if (t2) out.push(`T2 ${fmt(t2)}: gross ${pct(t2 / entryPrice - 1)} from entry`);
    if (stop) out.push(`Invalidation ${fmt(stop)}: gross ${pct(stop / entryPrice - 1)} from entry`);
    const last = ticker()?.last;
    if (last) out.push(`Entry is ${pct(entryPrice / last - 1)} from the last close ${fmt(last)}`);
    if (entry?.features?.atr14) out.push(`Entry to invalidation spans ${stop ? (Math.abs(entryPrice - stop) / entry.features.atr14).toFixed(2) : '—'} × ATR14 (1m)`);
  } else out.push('Enter your entry, targets and invalidation to see gross moves.');
  $('intel-plan-out').replaceChildren(...out.map(text => node('li', '', text)));
  const long = entryPrice && t1 && stop && t1 > entryPrice && stop < entryPrice;
  const short = entryPrice && t1 && stop && t1 < entryPrice && stop > entryPrice;
  scheduleReality(entryPrice, t1, stop);
  $('intel-rr').textContent = long || short ? `${(Math.abs(t1 - entryPrice) / Math.abs(entryPrice - stop)).toFixed(2)} : 1 (your plan)` : 'From your plan only';
}

function renderPulse(entry, row) {
  const higher = (row?.cells ?? []).filter(cell => cell.frame >= 900 && cell.z !== undefined);
  const up = higher.filter(cell => cell.state.endsWith('UP')).length, down = higher.filter(cell => cell.state.endsWith('DOWN')).length;
  const trend = !higher.length ? ['Unavailable', 'muted'] : up > down ? ['Up', 'up'] : down > up ? ['Down', 'down'] : ['Mixed', 'muted'];
  const z = entry?.features?.zShort;
  const momentum = z === null || z === undefined ? ['Unavailable', 'muted'] : Math.abs(z) >= 2 ? [`Strong ${z > 0 ? 'up' : 'down'} (z ${z.toFixed(2)})`, z > 0 ? 'up' : 'down'] : [`Moderate (z ${z.toFixed(2)})`, 'muted'];
  const ratio = entry?.features?.atrExpansion;
  const volatility = !ratio ? 'Unavailable' : ratio > 1.3 ? `Expanding (${ratio.toFixed(2)}× mean range)` : ratio < 0.8 ? `Contracting (${ratio.toFixed(2)}×)` : `Normal (${ratio.toFixed(2)}×)`;
  kv($('intel-pulse'), [['Trend (15m+)', `${trend[0]}${higher.length ? ` · ${up}↑ ${down}↓ of ${higher.length}` : ''}`, trend[1]], ['Momentum (5×1m)', momentum[0], momentum[1]],
    ['Volatility', volatility], ['Market state', entry?.eligible ? PHASES[entry.phase] ?? entry.phase : 'Ineligible'], ['Risk level', 'Not evaluated', 'muted']]);
}

function renderScenarios(entry) {
  const close = entry?.close, atr = entry?.features?.atr14;
  if (!entry?.eligible || !close || !atr) {
    $('intel-scenario-basis').textContent = '';
    $('intel-scenarios').replaceChildren(node('li', 'scenario unavailable', 'Unavailable until the attention model has a full 61-bar window for this asset.'));
    return;
  }
  const high = entry.swings?.confirmed?.high?.price, low = entry.swings?.confirmed?.low?.price;
  $('intel-scenario-basis').textContent = `— ${selected} · as of ${entry.lastClosedBarAt.slice(11, 16)} UTC · next ~14 closed 1m bars`;
  const rows = [
    ['up', 'Upside path', `If 1m closes above ${fmt(high ?? close + atr)}`, `${fmt(close + atr)} – ${fmt(close + 2 * atr)}`],
    ['base', 'Base range', 'Inside ±1 ATR14 of the last close', `${fmt(close - atr)} – ${fmt(close + atr)}`],
    ['down', 'Downside path', `If 1m closes below ${fmt(low ?? close - atr)}`, `${fmt(close - 2 * atr)} – ${fmt(close - atr)}`],
  ];
  $('intel-scenarios').replaceChildren(...rows.map(([tone, label, condition, range]) => {
    const li = node('li', `scenario ${tone}`);
    li.append(node('b', '', label), node('span', '', condition), node('strong', '', range), node('small', '', 'Probability: not evaluated'));
    return li;
  }));
}

function render() {
  const entry = item(), tick = ticker(), row = pressureRow();
  renderWorkflow(entry, tick);
  $('intel-asset-name').textContent = `${selected} · ${NAMES[selected] ?? ''}`;
  $('intel-asset-state').textContent = tick?.state?.toLowerCase().replaceAll('_', ' ') ?? 'no data';
  $('intel-price').textContent = tick?.last ? `${fmt(tick.last)} ${tick.change !== null && tick.change !== undefined ? pct(tick.change) : ''}` : '—';
  $('intel-price-note').textContent = tick?.last ? `Last closed bar ${tick.lastClosedAt?.slice(11, 16)} UTC · ${tick.basis}${tick.changeSince ? ` · change since ${tick.changeSince.slice(11, 16)} UTC` : ''}` : 'No live price for this instrument.';
  const direction = entry?.eligible && entry.direction !== 'NONE' ? `${PHASES[entry.phase] ?? entry.phase} · ${entry.direction === 'UP' ? 'Up ↑' : 'Down ↓'}` : entry?.eligible ? 'No directional structure' : 'No qualified direction';
  $('intel-direction').textContent = direction;
  $('intel-direction').className = `direction-call ${entry?.direction === 'UP' && entry.eligible ? 'up' : entry?.direction === 'DOWN' && entry.eligible ? 'down' : ''}`;
  renderPlan(entry);
  renderPulse(entry, row);
  const summary = pressure?.context?.[selected]?.marketPressure;
  const swingLow = entry?.swings?.confirmed?.low, swingHigh = entry?.swings?.confirmed?.high;
  $('intel-summary').textContent = !entry ? `No attention record for ${selected}.` : [
    `${selected} is ${entry.eligible ? `in a ${(PHASES[entry.phase] ?? entry.phase).toLowerCase()} phase${entry.direction !== 'NONE' ? ` (${entry.direction.toLowerCase()})` : ''}` : 'not yet eligible for attention ranking'}.`,
    summary ? `Pressure: ${summary.up} up, ${summary.down} down and ${summary.mixed} mixed of ${summary.available} available timeframes.` : '',
    swingLow ? `Confirmed swing low ${fmt(swingLow.price)}.` : '', swingHigh ? `Confirmed swing high ${fmt(swingHigh.price)}.` : '',
    entry.catalysts?.length ? `${entry.catalysts.length} linked official release(s); attribution abstains.` : 'No linked official release.',
  ].filter(Boolean).join(' ');
  list('intel-drivers', [
    ...(entry?.catalysts ?? []).map(catalyst => `Official: ${catalyst.title || 'release'} (attribution abstains)`),
    ...(row?.cells ?? []).filter(cell => cell.state === 'STRONG_UP' || cell.state === 'STRONG_DOWN').map(cell => `Strong ${cell.state.endsWith('UP') ? 'up' : 'down'} pressure on ${cell.frame >= 3600 ? `${cell.frame / 3600}h` : cell.frame >= 60 ? `${cell.frame / 60}m` : `${cell.frame}s`} (z ${cell.z})`),
    ...(entry?.episode ? [`Sentinel episode ${entry.episode.status}, revision ${entry.episode.revision}`] : []),
  ]);
  const correlated = (pressure?.crossAsset?.pairs ?? []).filter(pair => (pair.a === selected || pair.b === selected) && pair.rho !== null && Math.abs(pair.rho) >= 0.8);
  list('intel-risks', [
    ...(entry && !entry.eligible ? [`Ineligible: ${entry.reasons.join(', ').toLowerCase().replaceAll('_', ' ')}`] : []),
    ...(entry?.invalidation && entry.features?.atr14 && entry.close ? [`Invalidation ${fmt(entry.invalidation.price)} is ${(Math.abs(entry.close - entry.invalidation.price) / entry.features.atr14).toFixed(2)} × ATR14 away`] : []),
    ...correlated.map(pair => `Moves with ${pair.a === selected ? pair.b : pair.a} (ρ ${pair.rho.toFixed(2)}): not independent evidence`),
    ...(entry?.feasibility?.status !== 'QUOTED' ? ['No executable eToro quote: costs and hurdle unknown'] : []),
    'Macro calendar impact not assessed',
  ]);
  list('intel-context', [
    ...(pressure?.crossAsset?.pairs ?? []).filter(pair => pair.a === selected || pair.b === selected)
      .map(pair => `${pair.a === selected ? pair.b : pair.a}: ${pair.rho === null ? `n/a (${(pair.reason ?? '').toLowerCase().replaceAll('_', ' ')})` : `ρ ${pair.rho.toFixed(2)} over ${pair.samples} × 1m`}`),
    ...((pressure?.tickers ?? []).some(ticker => /\.(IEX|SIM)$/.test(ticker.instrument)) ? [] : ['US equities: not configured in this runtime (Alpaca IEX or DEVELOPMENT)']),
    ...(pressure?.brokerTargets?.length && !(pressure?.tickers ?? []).some(ticker => ticker.basis === 'ETORO_BID_ASK' && ticker.state === 'LIVE') ? ['eToro instruments: quotes need the eToro credential'] : []),
  ]);
  const rows = [...(attention?.ranked ?? []), ...(attention?.ineligible ?? [])];
  $('intel-opps').replaceChildren(...rows.map(entryRow => {
    const tr = node('tr', entryRow.instrument === selected ? 'selected-row' : '');
    const name = node('button', 'link-button', entryRow.instrument);
    name.type = 'button';
    name.addEventListener('click', () => { selected = entryRow.instrument; selectAsset(selected); render(); });
    const cell = node('td'); cell.append(name);
    tr.append(node('td', '', entryRow.rank ? String(entryRow.rank) : '—'), cell, node('td', '', entryRow.eligible ? PHASES[entryRow.phase] ?? entryRow.phase : 'Warming up'),
      node('td', entryRow.direction === 'UP' ? 'up' : entryRow.direction === 'DOWN' ? 'down' : '', entryRow.eligible && entryRow.direction !== 'NONE' ? entryRow.direction.toLowerCase() : '—'),
      node('td', 'muted', 'Not evaluated'), node('td', '', entryRow.score === null || entryRow.score === undefined ? '—' : entryRow.score.toFixed(3)),
      node('td', '', entryRow.tier === 'INELIGIBLE' ? 'Ineligible' : entryRow.urgentCandidate ? 'Urgent candidate' : entryRow.tier === 'ATTENTION' ? 'Attention' : 'Observe'));
    return tr;
  }));
  renderScenarios(entry);
  if (investigation?.instrument === selected) renderInvestigation(investigation);
}

const STANCES = { EVIDENCE_LEANS_UP: ['Evidence leans up ↑', 'up'], EVIDENCE_LEANS_DOWN: ['Evidence leans down ↓', 'down'],
  NO_QUALIFIED_DIRECTION: ['No qualified direction', ''], ABSTAIN: ['Genesis abstains', ''] };
const FRAME_NAMES = { 60: '1m', 300: '5m', 900: '15m', 3600: '1h' };
const arrow = side => (side === 'UP' ? '↑ ' : side === 'DOWN' ? '↓ ' : '');
const lineageText = lineage => !lineage ? '' : lineage.basis === 'DERIVED_FROM_BARS'
  ? `${lineage.model} · ${FRAME_NAMES[lineage.frame] ?? lineage.frame} · ${lineage.bars} closed bars${lineage.from ? ` ${new Date(lineage.from * 1000).toISOString().slice(5, 16).replace('T', ' ')}–${new Date(lineage.to * 1000).toISOString().slice(11, 16)} UTC` : ''}${lineage.evidenceIds ? ` · evidence ${lineage.evidenceIds.map(id => id.slice(0, 7)).join(', ')}` : ''}`
  : `${words(lineage.basis)} · ${lineage.model ?? ''}`;
function cited(text, item) {
  const li = node('li', item.side === 'UP' ? 'up-item' : item.side === 'DOWN' ? 'down-item' : '', `${arrow(item.side)}${text}`);
  li.title = lineageText(item.lineage);
  if (item.category) li.prepend(node('span', 'tag', words(item.category)), ' ');
  return li;
}

// Genesis synthesis: a count of cited observations with conditions, never a probability or instruction.
function renderInvestigation(inv) {
  const [label, tone] = STANCES[inv.stance] ?? [words(inv.stance), ''];
  $('intel-direction').textContent = label;
  $('intel-direction').className = `direction-call ${tone}`;
  $('intel-probability').textContent = 'Not evaluated (no calibration)';
  $('intel-target').textContent = `${inv.counts.up} up · ${inv.counts.down} down`;
  const risk = inv.eventRisk && inv.eventRisk.state !== 'NONE_WITHIN_WINDOW' ? inv.eventRisk : null;
  $('intel-conditions').replaceChildren(...[
    ...(risk ? [node('li', 'caution', risk.state === 'RELEASE_SCHEDULED_SOON'
      ? `Event risk: ${risk.title} in ${risk.minutes} min — wait for the first close after it`
      : `Event risk: ${risk.title} published ${risk.minutes} min ago — patterns around it need next-candle confirmation`)] : []),
    ...inv.conditions.confirmation.slice(0, 2).map(c => node('li', '', `Confirmation: ${c.text}`)),
    ...inv.conditions.invalidation.slice(0, 2).map(c => node('li', 'caution', `Invalidation: ${c.text}`)),
    ...(inv.stance === 'ABSTAIN' ? [node('li', 'caution', `Abstains: ${words(inv.stanceReason)}`)] : []),
  ]);
  $('intel-summary').textContent = inv.conclusion;
  const leaning = inv.stance === 'EVIDENCE_LEANS_UP' ? 'UP' : inv.stance === 'EVIDENCE_LEANS_DOWN' ? 'DOWN' : null;
  const drivers = leaning ? inv.evidence.filter(e => e.side === leaning) : inv.evidence;
  $('intel-drivers').replaceChildren(...(drivers.length ? drivers.slice(0, 8).map(e => cited(e.text, e)) : [node('li', '', 'None recorded.')]));
  const against = [...(leaning ? inv.evidence.filter(e => e.side && e.side !== leaning) : []), ...inv.counterevidence];
  const stale = inv.freshness.filter(f => f.state === 'STALE' || f.state === 'NO_BARS').map(f => `${FRAME_NAMES[f.frame] ?? f.frame} bars ${words(f.state)}`);
  $('intel-risks').replaceChildren(...[
    ...against.slice(0, 6).map(c => cited(c.text, c)),
    ...stale.map(text => node('li', 'caution', text)),
    ...(inv.suppressed ?? []).slice(0, 3).map(item => node('li', 'muted', `Set aside by regime routing: ${item.text}`)),
    ...inv.notAssessed.slice(0, 4).map(text => node('li', 'muted', `Not assessed: ${words(text)}`)),
    ...(inv.feasibility?.state && inv.feasibility.state !== 'QUOTED' ? [node('li', '', `Broker feasibility: ${words(inv.feasibility.state)} (costs and hurdle unknown)`)] : []),
  ]);
  $('intel-context').replaceChildren(...[
    ...inv.crossAsset.map(pair => node('li', pair.strength === 'WEAK' ? 'muted' : '', `${pair.other}: ${(pair.strength ?? '').toLowerCase()} co-movement ρ ${pair.rho.toFixed(2)}${pair.ci95 ? ` (95% ${pair.ci95[0].toFixed(2)}…${pair.ci95[1].toFixed(2)})` : ''}${pair.beta !== null && pair.beta !== undefined ? ` · β ${pair.beta.toFixed(2)}` : ''}${pair.leadLag?.lag ? ` · lead-lag ${pair.leadLag.lag > 0 ? '+' : ''}${pair.leadLag.lag} min (descriptive)` : ''} · ${pair.samples} × 1m`)),
    ...inv.news.map(item => node('li', '', `${item.title} · ${words(item.lifecycle)} · no market effect attributed`)),
    ...(inv.reactions ?? []).filter(r => typeof r.observed === 'number').slice(0, 3).map(r => node('li', '',
      `Measured reaction to a release: ${r.observed >= 0 ? '+' : ''}${r.observed.toFixed(2)}% (${words(r.basis ?? '')}, ${(r.windowStart ?? '').slice(11, 16)}–${(r.windowEnd ?? '').slice(11, 16)} UTC) · not attributed`)),
    ...inv.upcoming.map(event => node('li', '', `Scheduled: ${event.title} · ${event.scheduledAt.slice(5, 16).replace('T', ' ')} UTC${event.publisher ? ` · ${event.publisher}` : ''}`)),
    ...(!inv.crossAsset.length && !inv.news.length && !inv.upcoming.length ? [node('li', 'muted', 'No measured co-movement, linked development or scheduled release.')] : []),
  ]);
  const mtf = inv.multiTimeframe;
  kv($('intel-pulse'), [
    ...mtf.frames.map(f => [`Trend ${FRAME_NAMES[f.frame] ?? f.frame}`, f.status === 'OK' ? `${words(f.direction)} · ${words(f.strength)}${f.adx !== null ? ` (ADX ${f.adx.toFixed(0)})` : ''}` : words(f.status),
      f.direction === 'UP' ? 'up' : f.direction === 'DOWN' ? 'down' : 'muted']),
    ['Alignment', `${words(mtf.alignment)}${mtf.agreement !== null ? ` (${mtf.agreement >= 0 ? '+' : ''}${mtf.agreement.toFixed(2)})` : ''}`],
    ['Structure (5m)', inv.structure ? `${words(inv.structure.trend)}${inv.structure.bias ? ` · bias ${words(inv.structure.bias)}` : ''}` : 'Unavailable', 'muted'],
    ['Regime (5m)', inv.regime ? `${words(inv.regime.regime)}${inv.regime.reason ? ` · ${inv.regime.reason}` : ''}` : 'Not measured', 'muted'],
    ['VWAP', inv.vwap?.status === 'OK' ? `${fmt(inv.vwap.vwap)} (${(inv.vwap.anchor ?? '').split(' (')[0]})` : words(inv.vwap?.status ?? 'unavailable'), 'muted'],
  ]);
  // Pattern history: how the patterns active now followed through before on this instrument (base rates, descriptive).
  const history = inv.baseRates;
  const pct = value => `${(value * 100).toFixed(0)}%`;
  $('intel-history-basis').textContent = history?.status === 'OK'
    ? `${history.window.bars} closed 5m bars · an outcome counts when price reaches +1 ATR in the pattern's direction before −1 ATR against it within ${history.horizonBars} bars · any-bar baseline: up ${history.baseline.BULLISH?.rate !== null ? pct(history.baseline.BULLISH.rate) : '—'}, down ${history.baseline.BEARISH?.rate !== null ? pct(history.baseline.BEARISH.rate) : '—'} · intervals adjusted for ${history.testsRun} patterns tested (Bonferroni, alpha 0.05)`
    : `Not enough stored history (${words(history?.status ?? 'unavailable')}).`;
  const VERDICT = { ABOVE_BASELINE: ['above the any-bar baseline', 'up'], BELOW_BASELINE: ['below the any-bar baseline', 'down'],
    NOT_DIFFERENT_FROM_BASELINE: ['not different from the baseline', 'muted'], INSUFFICIENT_SAMPLE: ['too few decided samples', 'muted'] };
  $('intel-history').replaceChildren(...((history?.patterns ?? []).length ? history.patterns.slice(0, 8).map(rate => {
    const [verdict, tone] = VERDICT[rate.verdict] ?? [words(rate.verdict), 'muted'];
    return node('li', tone, rate.decided
      ? `${rate.name} (${words(rate.direction)}): ${rate.followThrough} of ${rate.decided} followed through (${pct(rate.rate)}, adjusted interval ${pct(rate.ciAdjusted[0])}–${pct(rate.ciAdjusted[1])}) · ${verdict}`
      : `${rate.name} (${words(rate.direction)}): no decided outcome yet · ${verdict}`);
  }) : [node('li', 'muted', 'No pattern active now has an earlier occurrence in this window.')]));
  const workflow = $('intel-workflow').children;
  if (workflow.length === 4) {
    workflow[1].querySelector('small').textContent = `${inv.evidence.length + inv.counterevidence.length} cited items`;
    workflow[2].className = 'step done';
    workflow[2].querySelector('small').textContent = label;
  }
}

// U04 hurdle reality check: how often this instrument's stored price touched a move of the plan's size (or 5% with no plan).
let realityTimer = null, realityRequest = 0, realityKey = '';
function scheduleReality(entryPrice, t1, stop) {
  const side = entryPrice && t1 ? (t1 > entryPrice ? 'LONG' : 'SHORT') : 'LONG';
  const movePct = entryPrice && t1 ? Math.abs(t1 / entryPrice - 1) * 100 : 5;
  const adversePct = entryPrice && t1 && stop && (side === 'LONG' ? stop < entryPrice : stop > entryPrice) ? Math.abs(stop / entryPrice - 1) * 100 : null;
  const key = `${selected}|${movePct.toFixed(3)}|${side}|${adversePct?.toFixed(3) ?? ''}`;
  if (key === realityKey || !(movePct > 0 && movePct <= 100)) return;
  realityKey = key;
  clearTimeout(realityTimer);
  realityTimer = setTimeout(() => void loadReality(selected, movePct, side, adversePct), 600);
}
async function loadReality(asset, movePct, side, adversePct) {
  const request = ++realityRequest;
  const params = new URLSearchParams({ instrument: asset, movePct: movePct.toFixed(3), side });
  if (adversePct) params.set('adversePct', adversePct.toFixed(3));
  try {
    const response = await fetch(`/api/genesis/move-frequency?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (request !== realityRequest) return;
    renderReality(response.ok ? await response.json() : null, movePct, side);
  } catch { if (request === realityRequest) renderReality(null, movePct, side); }
}
export function realityLines(report, movePct, side) {
  if (!report) return ['Not available from this runtime.'];
  if (report.status === 'RIGHTS_NOT_ALLOWED') return ['Source rights do not allow deriving this from stored bars.'];
  const move = `${side === 'LONG' ? '+' : '−'}${movePct.toFixed(2)}%`;
  const lines = report.horizons.map(row => {
    if (!row.windows) return `${row.label}: no complete window in stored history`;
    const ci = row.ci95 ? ` (95% ${Math.round(row.ci95[0] * 100)}–${Math.round(row.ci95[1] * 100)}%)` : '';
    const thin = row.status === 'OK' ? '' : ' · thin sample';
    const order = row.order?.decided ? ` · reached before invalidation ${row.order.TARGET_FIRST} of ${row.order.decided}${row.order.AMBIGUOUS ? `, ${row.order.AMBIGUOUS} same-bar` : ''}` : '';
    return `${row.label}: touched ${move} in ${row.touched} of ${row.windows} windows${ci}; typical best ${row.medianBestMovePct?.toFixed(2) ?? '—'}%${thin}${order}`;
  });
  return [...lines, 'Any start, no signal, touch-based: a fact about the instrument, not the chance this trade works.'];
}
function renderReality(report, movePct, side) {
  $('intel-reality-basis').textContent = report?.basis ? `(${report.basis}${report.mode ? ', synthetic' : ''})` : '';
  $('intel-reality').replaceChildren(...realityLines(report, movePct, side).map(text => node('li', '', text)));
}

let memoryRequest = 0;
async function loadMemory() {
  const ticket = ++memoryRequest, asset = selected;
  try {
    const response = await fetch(`/api/genesis/history?instrument=${encodeURIComponent(asset)}`, { signal: AbortSignal.timeout(5000) });
    if (ticket !== memoryRequest) return;
    if (!response.ok) { $('intel-memory').replaceChildren(node('li', 'muted', 'Investigation memory is recorded in live and DEVELOPMENT runtimes.')); return; }
    const history = await response.json();
    $('intel-memory').replaceChildren(...(history.entries.length ? history.entries.slice(0, 6).map(entry => {
      const [label] = STANCES[entry.stance] ?? [words(entry.stance)];
      const li = node('li', '', `${entry.at.slice(5, 16).replace('T', ' ')} UTC · ${label} (${entry.counts.up} up · ${entry.counts.down} down) · ${words(entry.change)} · r${entry.revision}`);
      li.title = `${entry.conclusion} — ${entry.citations} cited evidence record(s)`;
      return li;
    }) : [node('li', 'muted', 'No recorded synthesis yet (recorded every five minutes when the stance or its conditions change).')]));
  } catch { if (ticket === memoryRequest) $('intel-memory').replaceChildren(node('li', 'muted', 'Investigation memory unavailable.')); }
}

let investigationRequest = 0;
async function loadInvestigation() {
  const ticket = ++investigationRequest, asset = selected;
  try {
    const response = await fetch(`/api/genesis/investigation?instrument=${encodeURIComponent(asset)}`, { signal: AbortSignal.timeout(10_000) });
    if (ticket !== investigationRequest) return;
    investigation = response.ok ? await response.json() : null;
  } catch { if (ticket === investigationRequest) investigation = null; }
  // The Radar cockpit's regime badge reads the same synthesis; it never fetches its own.
  if (ticket === investigationRequest) document.dispatchEvent(new CustomEvent('genesis:investigation', { detail: investigation ?? { instrument: asset, unavailable: true } }));
  render();
}

let claims;
async function review(development, action, status = null) {
  try {
    const response = await fetch('/api/intelligence/review', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'development-review' },
      body: JSON.stringify({ development, action, status }), signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error();
    await loadClaims();
  } catch { $('intel-claims-count').textContent = 'Review not recorded. The local runtime is unavailable.'; }
}
function reviewCell(d) {
  const cell = node('td', 'review-cell');
  const r = d.review ?? {};
  const button = (label, action, pressed) => { const b = node('button', 'chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', () => review(d.id, action)); return b; };
  cell.append(button(r.flagged ? 'Flagged' : 'Flag', r.flagged ? 'UNFLAG' : 'FLAG', Boolean(r.flagged)),
    button(r.withdrawn ? 'Withdrawn' : 'Withdraw', r.withdrawn ? 'RESTORE' : 'WITHDRAW', Boolean(r.withdrawn)));
  const select = node('select'); select.setAttribute('aria-label', `Override status for ${d.title}`);
  select.append(new Option('Machine status', ''), ...['CONFIRMED', 'TENTATIVE', 'DISPUTED', 'WITHDRAWN'].map(s => new Option(`Override: ${words(s)}`, s)));
  select.value = r.override?.status ?? '';
  select.addEventListener('change', () => review(d.id, select.value ? 'OVERRIDE' : 'CLEAR_OVERRIDE', select.value || null));
  cell.append(select);
  if (d.displayStatus !== d.status) cell.append(node('small', '', `Shown as ${words(d.displayStatus)}; machine: ${words(d.status)}`));
  return cell;
}
const words = value => String(value ?? '').toLowerCase().replaceAll('_', ' ');
function renderClaims() {
  if (!claims) return;
  const relevant = development => development.scope === 'MACRO_CROSS_ASSET' || development.instruments.includes(selected);
  const rows = [...claims.developments.filter(relevant), ...claims.developments.filter(d => !relevant(d))].slice(0, 10);
  const c = claims.counts;
  $('intel-claims-count').textContent = `${c.developments} developments · ${c.confirmed} confirmed · ${c.tentative} tentative · ${c.disputed} disputed · ${c.withdrawn} withdrawn · ${c.stale} stale${c.flagged ? ` · ${c.flagged} flagged` : ''}${c.founderWithdrawn ? ` · ${c.founderWithdrawn} withdrawn by founder` : ''}`;
  $('intel-claims').replaceChildren(...rows.map(d => {
    const tr = node('tr');
    const title = node('td'); const link = d.members.at(-1).url ? node('a', '', d.title) : node('span', '', d.title);
    if (link.tagName === 'A') { link.href = d.members.at(-1).url; link.rel = 'noreferrer noopener'; link.target = '_blank'; }
    title.append(link, node('small', '', `${d.members.length} claim(s) · known ${d.lastKnownAt.slice(0, 16).replace('T', ' ')} UTC`));
    tr.append(title, node('td', '', words(d.scope)), node('td', d.status === 'DISPUTED' || d.status === 'WITHDRAWN' ? 'caution' : '', words(d.lifecycle)), node('td', '', words(d.basis)),
      node('td', '', d.independentOrigins.join(', ') || '—'), node('td', '', d.history.map(h => words(h.lifecycle)).join(' → ')),
      node('td', '', `${d.revisions.length} revision(s) · ${d.conflicts.length} conflict(s)${d.refutedClaims.length ? ` · ${d.refutedClaims.length} refuted` : ''}`),
      node('td', '', String(d.competingCatalysts.length)), reviewCell(d));
    return tr;
  }));
  if (!rows.length) { const tr = node('tr'); const td = node('td', 'muted', 'No claims recorded.'); td.colSpan = 9; tr.append(td); $('intel-claims').append(tr); }
}
let hypothesisRequest = 0;
async function loadHypotheses() {
  const ticket = ++hypothesisRequest, asset = selected;
  try {
    const result = await (await fetch(`/api/intelligence/hypotheses?instrument=${encodeURIComponent(asset)}`, { signal: AbortSignal.timeout(5000) })).json();
    if (ticket !== hypothesisRequest) return;
    $('intel-hyp-asset').textContent = `— ${asset}`;
    $('intel-hypotheses').replaceChildren(...result.hypotheses.map(h => {
      const tr = node('tr');
      tr.append(node('td', '', h.title), node('td', '', `${words(h.eventType)} → ${h.mechanismLabel} → ${asset}`), node('td', '', h.conditionalDirection.join('; ')),
        node('td', '', h.observedDirection ? h.observedDirection.toLowerCase() : 'no move'),
        node('td', '', h.temporalOrder ? `${words(h.temporalOrder.state)} (${h.temporalOrder.lagMinutes} min)` : '—'),
        node('td', h.status === 'EXCLUDED_BY_TEMPORAL_ORDER' ? 'caution' : '', words(h.status)), node('td', '', h.contradictedBy));
      return tr;
    }));
    if (!result.hypotheses.length) { const tr = node('tr'); const td = node('td', 'muted', 'No classified development in the last 24 hours reaches this asset.'); td.colSpan = 7; tr.append(td); $('intel-hypotheses').append(tr); }
    $('intel-hyp-note').textContent = `${result.note} Surprise: ${result.surprise}. Base rates: ${result.baseRates}.`;
  } catch { if (ticket === hypothesisRequest) $('intel-hyp-note').textContent = 'Hypotheses unavailable.'; }
}

let briefRequest = 0;
async function loadBrief() {
  const ticket = ++briefRequest, asset = selected;
  try {
    const response = await fetch(`/api/intelligence/brief?instrument=${encodeURIComponent(asset)}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error();
    const brief = await response.json();
    if (ticket !== briefRequest) return;
    $('intel-brief').replaceChildren(...brief.accepted.map(statement => {
      const li = node('li', '', statement.text);
      for (const id of statement.evidenceIds) {
        const cite = node('a', 'cite', id.slice(0, 7));
        cite.href = `/api/trace?evidence=${id}`; cite.target = '_blank'; cite.rel = 'noreferrer'; cite.title = `Evidence ${id} · known ${statement.at}`;
        li.append(' ', cite);
      }
      return li;
    }));
    $('intel-brief-note').textContent = `Grounded brief for ${asset}: ${brief.accepted.length} statement(s) passed ${brief.validator}; ${brief.rejected.length} withheld. Each cites its evidence. No AI model was invoked.`;
  } catch { if (ticket === briefRequest) $('intel-brief-note').textContent = 'Grounded brief unavailable.'; }
}

// Sweep 8: headlines naming the selected market (GDELT DOC 2.0), grouped by syndication family. Unverified media reports.
const NEWS_STATES = { NOT_POLLED: 'News mentions have not been polled yet (live mode only; first poll within 15 minutes of start).',
  LAST_POLL_FAILED: 'The last news-mention poll failed; showing what was recorded before.', STALE: 'News mentions are stale (no successful poll in the last 30 minutes).',
  RIGHTS_BLOCKED: 'News mentions are blocked by your rights settings.' };
const ago = (iso, now) => { const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000)); return m < 90 ? `${m} min ago` : `${(m / 60).toFixed(1)} h ago`; };
let newsRequest = 0;
async function loadNews() {
  const ticket = ++newsRequest, asset = selected;
  if (!asset) return;
  try {
    const response = await fetch(`/api/intelligence/mentions?instrument=${encodeURIComponent(asset)}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error();
    const news = await response.json();
    if (ticket !== newsRequest) return;
    const now = Date.now();
    $('intel-news-count').textContent = `${news.mentions24h ?? 0} in 24 h`;
    const v = news.velocity;
    $('intel-news-pace').textContent = NEWS_STATES[news.state] ? NEWS_STATES[news.state]
      : v ? `Last hour: ${v.lastHour} mention${v.lastHour === 1 ? '' : 's'} vs ${v.perHourBefore} per hour over the previous ${v.hours} h${v.ratio !== null ? ` (${v.ratio}×)` : ''}. Pace of coverage, not direction.`
        : `Last hour: ${news.lastHour ?? 0}. Pace shown after 6 hours of polling.`;
    $('intel-news').replaceChildren(...(news.families.length ? news.families.map(f => {
      const li = node('li');
      const a = node('a', '', f.title); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      li.append(a, node('small', '', `${f.outlets[0]}${f.outletCount > 1 ? ` +${f.outletCount - 1} more outlet${f.outletCount > 2 ? 's' : ''}` : ''} · first seen ${ago(f.firstSeenAt, now)} · media report, unverified`));
      return li;
    }) : [node('li', 'muted', news.state === 'CURRENT' ? 'No headline named this market in the last 24 hours.' : 'No recorded headlines for this market.')]));
  } catch { if (ticket === newsRequest) $('intel-news-pace').textContent = 'News mentions unavailable (local runtime not reachable).'; }
}

async function loadClaims() {
  try {
    const response = await fetch('/api/intelligence/claims', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error();
    claims = await response.json();
    renderClaims();
  } catch { $('intel-claims-count').textContent = 'Claim verification unavailable'; }
}

export function initIntelligence() {
  void loadClaims();
  void loadBrief();
  void loadHypotheses();
  void loadInvestigation();
  void loadMemory();
  void loadNews();
  setInterval(() => { if (!document.hidden) { void loadClaims(); void loadBrief(); void loadHypotheses(); void loadInvestigation(); void loadMemory(); void loadNews(); } }, 60_000);
  document.addEventListener('genesis:attention', event => { attention = event.detail; render(); });
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; render(); });
  document.addEventListener('genesis:select', event => { selected = event.detail; render(); renderClaims(); void loadBrief(); void loadHypotheses(); void loadInvestigation(); void loadMemory(); void loadNews(); });
  // The cockpit calculator edits the same per-asset plan: re-read it from storage when it changes there.
  document.addEventListener('genesis:plan', event => { if (event.detail?.from !== 'intelligence' && event.detail?.asset === selected) { $('intel-plan').dataset.asset = ''; renderPlan(item()); } });
  $('exchange-instrument').addEventListener('change', event => { selected = event.target.value; render(); void loadInvestigation(); void loadMemory(); void loadNews(); });
  $('intel-plan').addEventListener('input', () => {
    const form = $('intel-plan');
    storage.set(`genesis-plan:${selected}`, Object.fromEntries(['entry', 't1', 't2', 'stop'].map(name => [name, form.elements[name].value])));
    document.dispatchEvent(new CustomEvent('genesis:plan', { detail: { asset: selected, from: 'intelligence' } }));
    renderPlan(item());
  });
  render();
}
