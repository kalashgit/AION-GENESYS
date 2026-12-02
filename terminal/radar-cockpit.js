// Radar cockpit: the single TV screen. Sessions and the release countdown tick every second; the market strip, regime
// badge and alert zones redraw from the shared events other modules already emit (pressure, investigation, calendar,
// ticks, selection), so nothing here polls the server or computes market evidence of its own.
import { selectAsset, selectedAsset } from './selection.js';
import { EXCHANGES, exchangeState, formatCountdown, formatIn, nextReleases } from './market-clock.js';
import { clearAlert, initAlertZones, raiseAlert, setSound, soundEnabled } from './alert-zones.js';
import { proxyOf } from './market-proxies.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const SVG = 'http://www.w3.org/2000/svg';
export const WORKSPACES = Object.freeze(['execution', 'macro', 'news']);
const REGIMES = { BULL_TREND: ['Bull trend', 'up'], BEAR_TREND: ['Bear trend', 'down'], HIGH_VOLATILITY: ['High volatility', 'alert'], CRASH: ['Crash', 'alert'],
  CONSOLIDATION: ['Consolidation', ''], TRANSITION: ['Transition', ''], UNMEASURED: ['Warming up', ''] };
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* preference only */ } },
};

let calendar = null, pressure = null, investigation = null;
const liveTicks = new Map();
const pct = value => (value === null || value === undefined ? '—' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)}%`);
const tone = value => (value === null || value === undefined ? '' : value >= 0 ? 'up' : 'down');
const price = value => (value === null || value === undefined ? '—' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 }));
const utcTime = ms => new Date(ms).toISOString().slice(11, 16);
// Server reasons carry full-precision numbers; two decimals are enough to read on a TV.
const tidy = text => String(text).replace(/(\d+\.\d{2})\d+/g, '$1');

// Workspace presets: one key each, remembered on this screen.
export function applyWorkspace(name) {
  const workspace = WORKSPACES.includes(name) ? name : 'execution';
  $('cockpit').dataset.workspace = workspace;
  for (const button of document.querySelectorAll('#workspace-presets button')) {
    const active = button.dataset.workspace === workspace;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  storage.set('genesis-workspace', workspace);
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  return workspace;
}

// Sparkline of [startSeconds, close] points: x by time so a gap stays a gap; the end dot carries the 60-minute direction.
export function sparkline(points, change) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'spark'); svg.setAttribute('viewBox', '0 0 100 24'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  if (!points?.length) return svg;
  const t0 = points[0][0], t1 = points.at(-1)[0], closes = points.map(p => p[1]);
  const lo = Math.min(...closes), hi = Math.max(...closes);
  const x = t => (t1 === t0 ? 100 : ((t - t0) / (t1 - t0)) * 100), y = v => (hi === lo ? 12 : 22 - ((v - lo) / (hi - lo)) * 20);
  let segment = [];
  const flush = () => { if (segment.length > 1) { const line = document.createElementNS(SVG, 'polyline'); line.setAttribute('points', segment.join(' ')); svg.append(line); } segment = []; };
  points.forEach(([t, v], i) => { if (i && t - points[i - 1][0] > 60) flush(); segment.push(`${x(t).toFixed(2)},${y(v).toFixed(2)}`); });
  flush();
  const dot = document.createElementNS(SVG, 'circle');
  dot.setAttribute('cx', x(t1).toFixed(2)); dot.setAttribute('cy', y(closes.at(-1)).toFixed(2)); dot.setAttribute('r', '2.4');
  if (tone(change)) dot.setAttribute('class', tone(change));
  svg.append(dot);
  return svg;
}

const STATE = { LIVE: '', STALE: 'stale', SESSION_CLOSED: 'session closed', SIMULATED: 'synthetic', UNAVAILABLE: 'no bars', ETORO_CREDENTIAL_PENDING: 'eToro pending', NO_QUOTE: 'no quote' };
function renderStrip() {
  // Macro and sector proxies have their own panels; the strip keeps the markets you trade.
  const rows = (pressure?.tickers ?? []).filter(row => Array.isArray(row.spark) && !proxyOf(row.instrument));
  const selected = selectedAsset();
  $('market-strip').replaceChildren(...rows.map(row => {
    const tick = liveTicks.get(row.instrument);
    const last = tick && Date.now() - tick.arrivedAt < 60_000 ? tick.price : row.last;
    const button = node('button', `strip-row${row.instrument === selected ? ' selected' : ''}${last === null ? ' unavailable' : ''}`);
    button.type = 'button'; button.dataset.instrument = row.instrument; button.setAttribute('role', 'listitem');
    const state = [row.state === 'SIMULATED' ? '' : STATE[row.state] ?? row.state?.toLowerCase().replaceAll('_', ' ') ?? '', row.surge ? `vol ${row.rvol}×` : ''].filter(Boolean).join(' · ');
    button.setAttribute('aria-label', `${row.instrument}: ${price(last)}, 15 minutes ${pct(row.change15m)}, 60 minutes ${pct(row.change60m)}${state ? `, ${state}` : ''}`);
    const name = node('b', '', row.instrument.replace('-USD', '').replace('.IEX', '').replace('.SIM', '*'));
    if (state) name.append(node('span', 'state', ` ${state}`));
    button.append(name, sparkline(row.spark, row.change60m), node('span', 'num', price(last)), node('span', `num ${tone(row.change15m)}`, pct(row.change15m)), node('span', `num ${tone(row.change60m)}`, pct(row.change60m)));
    button.addEventListener('click', () => selectAsset(row.instrument));
    return button;
  }));
  // Sweep 7: volume surges and volume-confirmed breakouts on live (or synthetic) markets raise market-corner alerts.
  for (const row of pressure?.tickers ?? []) {
    const live = row.state === 'LIVE' || row.state === 'SIMULATED';
    if (live && row.surge) raiseAlert('market', { key: `volume:${row.instrument}`, text: `${row.instrument}: volume ${row.rvol}× its normal minute (last 5 min)`, level: 'warn' });
    else if (!live || !(row.rvol >= 2)) clearAlert('market', `volume:${row.instrument}`);
    if (live && row.breakoutVolumeConfirmed) raiseAlert('market', { key: `breakout:${row.instrument}`, text: `${row.instrument}: ${row.breakout === 'UP' ? 'above' : 'below'} its 60-minute range on ${row.rvol}× volume`, level: 'warn' });
    else clearAlert('market', `breakout:${row.instrument}`);
  }
  const ranked = rows.filter(row => row.change60m !== null && row.change60m !== undefined).sort((a, b) => b.change60m - a.change60m);
  $('strip-note').textContent = !rows.length ? 'Waiting for closed 1-minute bars.'
    : ranked.length >= 2 ? `Strongest over 60 min: ${ranked[0].instrument} ${pct(ranked[0].change60m)} · weakest: ${ranked.at(-1).instrument} ${pct(ranked.at(-1).change60m)}. Sessions differ: equities move only while their market is open.`
      : 'Relative strength needs two instruments with a full hour of closed bars.';
}

function renderRegime() {
  const inv = investigation;
  $('regime-asset').textContent = inv?.instrument ? `— ${inv.instrument}` : '';
  const regime = inv?.regime;
  const [label, cls] = regime ? REGIMES[regime.regime] ?? [regime.regime, ''] : [inv?.unavailable ? 'Not available' : '—', ''];
  $('regime-badge').textContent = label;
  $('regime-badge').className = `status-pill ${cls}`;
  const measures = regime?.measures ?? {};
  const fixed = value => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '—');
  const rows = regime ? [['Frame', regime.frame ? `${regime.frame / 60}m` : '—'], ['ATR14 ÷ median', fixed(measures.atrToMedian)], ['ADX', fixed(measures.adx)],
    ['Evidence', inv.counts ? `${inv.counts.up} up · ${inv.counts.down} down` : '—']] : [];
  $('regime-measures').replaceChildren(...rows.flatMap(([k, v]) => [node('dt', '', k), node('dd', '', String(v))]));
  const flags = [];
  const risk = inv?.eventRisk;
  if (risk && risk.state && risk.state !== 'NONE_WITHIN_WINDOW') flags.push([risk.state === 'RELEASE_SCHEDULED_SOON' ? `Event window: ${risk.title} in ${risk.minutes} min` : `Event window: ${risk.title} ${risk.minutes} min ago`, 'alert']);
  if (measures.squeeze) flags.push(['Bollinger squeeze', '']);
  const invalidation = inv?.conditions?.invalidation?.[0]?.text;
  let flagList = $('regime-panel').querySelector('.regime-flags');
  if (!flagList) { flagList = node('div', 'regime-flags'); $('regime-measures').after(flagList); }
  flagList.replaceChildren(...flags.map(([text, cls]) => node('span', `regime-flag ${cls}`, text)));
  $('regime-note').textContent = !inv ? 'Waiting for the Genesis synthesis of the selected asset.' : inv.unavailable ? 'Genesis synthesis is not served in this mode.'
    : `${tidy(regime?.reason ?? 'Regime not measured yet')}.${invalidation ? ` Invalidation: ${tidy(invalidation)}.` : ''} Measures, not a confidence score.`;
  if (regime && ['CRASH', 'HIGH_VOLATILITY'].includes(regime.regime)) {
    raiseAlert('market', { key: `regime:${inv.instrument}`, text: `${inv.instrument}: ${label.toLowerCase()} (${regime.reason})`, level: regime.regime === 'CRASH' ? 'critical' : 'warn' });
  } else if (inv?.instrument) clearAlert('market', `regime:${inv.instrument}`);
}

function renderClock(nowMs = Date.now()) {
  const pills = EXCHANGES.map(exchange => {
    const s = exchangeState(exchange, nowMs);
    const li = node('li', `session-pill${s.state === 'OPEN' ? ' open' : ''}`);
    const next = s.atMs ? formatIn(s.atMs - nowMs) : '';
    const text = s.state === 'OPEN' ? `open · ${s.closesFor === 'LUNCH' ? 'lunch' : 'closes'} in ${next}${s.earlyClose ? ' (half day)' : ''}`
      : s.state === 'LUNCH' ? `lunch · reopens in ${next}` : s.state === 'CLOSED' ? `closed · opens in ${next}` : 'unknown';
    li.append(node('i'), node('b', '', s.label), ` ${text}`);
    li.title = `${s.label} (${s.tz}): ${text}.${s.holidaysChecked ? ' Holidays and early closes checked (NYSE calendar).' : ' Regular weekday hours; local holidays are not checked.'}`;
    return li;
  });
  const crypto = node('li', 'session-pill open crypto');
  crypto.append(node('i'), node('b', '', 'Crypto'), ' 24/7');
  crypto.title = 'Coinbase spot trades continuously; there is no session.';
  $('session-pills').replaceChildren(...pills, crypto);

  const upcoming = nextReleases(calendar, nowMs, { limit: 4 });
  const next = upcoming[0];
  const left = next ? next.atMs - nowMs : null;
  $('countdown-label').textContent = next ? `${next.title} · ${utcTime(next.atMs)} UTC` : 'No scheduled release in the loaded calendars';
  $('countdown-time').textContent = next ? formatCountdown(left) : '—';
  $('countdown-basis').textContent = next ? `${next.source}${next.timeBasis === 'USUAL_TIME_NOT_ON_CALENDAR_PAGE' ? ' · usual 14:00 ET statement time (not on the calendar page)' : ' · official schedule'}` : '';
  $('release-countdown').classList.toggle('imminent', left !== null && left <= 5 * 60_000);
  $('release-list').replaceChildren(...upcoming.slice(1).map(item => {
    const li = node('li'); li.append(node('b', '', item.title), node('span', '', `${new Date(item.atMs).toISOString().slice(5, 10)} ${utcTime(item.atMs)} UTC`)); return li;
  }));
  if (next && left <= 5 * 60_000) raiseAlert('catalyst', { key: `release:${next.title}:${next.atMs}`, text: `${next.title} in ${formatCountdown(left).slice(3)}: spreads can widen`, level: 'warn' }, nowMs);
  for (const item of upcoming) if (item.atMs - nowMs > 5 * 60_000) clearAlert('catalyst', `release:${item.title}:${item.atMs}`);
  const offline = !$('connection-error').hidden;
  if (offline) raiseAlert('system', { key: 'connection', text: $('connection-error').textContent.slice(0, 140) || 'Runtime unreachable', level: 'critical' }, nowMs);
  else clearAlert('system', 'connection');
}

function renderSystem() {
  const selected = selectedAsset();
  const row = pressure?.tickers?.find(item => item.instrument === selected);
  if (row && ['STALE', 'UNAVAILABLE'].includes(row.state)) raiseAlert('system', { key: 'feed', text: `${selected}: ${row.state === 'STALE' ? 'feed stale — prices are not live' : 'no closed bars yet'}`, level: 'warn' });
  else clearAlert('system', 'feed');
}

export function initCockpit() {
  if (!$('cockpit')) return;
  initAlertZones();
  applyWorkspace(storage.get('genesis-workspace'));
  for (const button of document.querySelectorAll('#workspace-presets button')) button.addEventListener('click', () => applyWorkspace(button.dataset.workspace));
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName ?? '') || event.target?.isContentEditable) return;
    if ($('cockpit').closest('[data-page]')?.hidden) return;
    const index = ['1', '2', '3'].indexOf(event.key);
    if (index >= 0) { applyWorkspace(WORKSPACES[index]); event.preventDefault(); }
  });
  const sound = $('alert-sound');
  const showSound = () => { sound.textContent = soundEnabled() ? 'Sound on' : 'Sound off'; sound.setAttribute('aria-pressed', String(soundEnabled())); };
  sound.addEventListener('click', () => { setSound(!soundEnabled()); showSound(); });
  showSound();
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; renderStrip(); renderSystem(); });
  document.addEventListener('genesis:investigation', event => { investigation = event.detail; renderRegime(); });
  document.addEventListener('genesis:calendar', event => { calendar = event.detail; renderClock(); });
  document.addEventListener('genesis:select', () => { renderStrip(); renderSystem(); });
  document.addEventListener('genesis:tick', event => {
    const tick = event.detail;
    if (!tick?.instrument) return;
    liveTicks.set(tick.instrument, { price: Number(tick.price), arrivedAt: Date.now() });
    const row = [...document.querySelectorAll('#market-strip .strip-row')].find(item => item.dataset.instrument === tick.instrument);
    const cell = row?.querySelector('.num');
    if (cell && Number.isFinite(Number(tick.price))) cell.textContent = price(Number(tick.price));
  });
  renderClock();
  setInterval(() => { if (!document.hidden) renderClock(); }, 1000);
}
