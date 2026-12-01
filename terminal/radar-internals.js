// Cockpit market internals: macro ETF proxies and the sector heatmap from the shared pressure board (no extra requests).
// Each proxy says what it stands in for; a proxy is never shown as the index. A proxy's 15-minute move beyond 3σ of its
// recent 1-minute volatility raises a market-corner alert, with the measured correlation to the selected market as context
// (a measured co-movement, never an instruction).
import { selectedAsset } from './selection.js';
import { clearAlert, raiseAlert } from './alert-zones.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const pct = v => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`);
const pp = v => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)} pp`);
const tone = v => (v === null || v === undefined ? '' : v >= 0 ? 'up' : 'down');
let pressure = null;

function correlation(a, b) {
  const pair = pressure?.crossAsset?.pairs?.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  return pair?.rho ?? null;
}

function renderMacro(internals) {
  const selected = selectedAsset();
  const rows = internals?.macro ?? [];
  $('macro-rows').replaceChildren(...rows.map(m => {
    const row = node('div', `macro-row${m.unusual ? ' unusual' : ''}${m.fresh ? '' : ' stale'}`);
    row.setAttribute('role', 'listitem');
    const rho = selected && selected !== m.instrument ? correlation(selected, m.instrument) : null;
    const name = node('span', '');
    name.append(node('b', '', m.label), node('small', '', `${m.symbol} proxy · ${m.inverse ? 'price: up = yields down' : m.proxyFor}${rho !== null ? ` · ρ ${rho >= 0 ? '+' : ''}${rho.toFixed(2)} with ${selected.replace(/(-USD)?(\.IEX|\.SIM)?$/, '')}` : ''}`));
    row.title = `${m.note}${m.fresh ? '' : ' Not live now (stale or market closed).'}`;
    row.setAttribute('aria-label', `${m.label} (${m.symbol}, proxy for ${m.proxyFor}): 15 minutes ${pct(m.change15m)}, 60 minutes ${pct(m.change60m)}, session ${pct(m.session?.change)}, ${m.z15 ?? '—'} sigma`);
    row.append(name, node('span', `num ${tone(m.change15m)}`, pct(m.change15m)), node('span', `num ${tone(m.change60m)}`, pct(m.change60m)),
      node('span', `num ${tone(m.session?.change)}`, pct(m.session?.change)), node('span', 'num', m.z15 === null ? '—' : `${m.z15 >= 0 ? '+' : ''}${m.z15.toFixed(1)}σ`));
    if (m.fresh && m.z15 !== null && Math.abs(m.z15) >= (internals.thresholds?.alertZ ?? 3)) {
      raiseAlert('market', { key: `macro:${m.symbol}`, text: `${m.label} proxy ${m.symbol} ${m.z15 > 0 ? '+' : ''}${m.z15.toFixed(1)}σ in 15 min${rho !== null ? ` · ρ ${rho.toFixed(2)} with ${selected}` : ''}`, level: 'warn', title: m.note });
    } else if (!m.fresh || m.z15 === null || Math.abs(m.z15) < (internals.thresholds?.flagZ ?? 2)) clearAlert('market', `macro:${m.symbol}`);
    return row;
  }));
  const crypto = (internals?.crypto ?? []).filter(c => c.rs60VsBtc !== null || c.rsDayVsBtc !== null);
  $('macro-note').textContent = !internals ? 'Unavailable in this mode.'
    : !rows.length ? 'Not enabled: run genesis.sh internals macro on the TV after a passing resource probe.'
      : `${crypto.length ? `Crypto vs BTC: ${crypto.map(c => `${c.instrument.replace(/-USD(\.SIM)?$/, '')} ${pp(c.rs60VsBtc)} (60m), ${pp(c.rsDayVsBtc)} (UTC day)`).join(' · ')}. ` : ''}σ = last 15 min in units of recent 1-minute volatility; ETF proxies on one venue, not the indices.`;
}

function renderSectors(internals) {
  const sectors = internals?.sectors ?? [];
  const ranked = sectors.filter(s => s.rsSession !== null).sort((a, b) => b.rsSession - a.rsSession);
  const leaders = new Set(ranked.slice(0, 2).map(s => s.symbol)), laggards = new Set(ranked.slice(-2).map(s => s.symbol));
  $('sector-grid').replaceChildren(...sectors.map(s => {
    const tile = node('div', `sector-tile${leaders.has(s.symbol) ? ' leader' : laggards.has(s.symbol) ? ' laggard' : ''}${s.fresh ? '' : ' stale'}`);
    tile.setAttribute('role', 'listitem');
    tile.setAttribute('aria-label', `${s.label} (${s.symbol}): session ${pct(s.session?.change)}, ${pp(s.rsSession)} versus SPY`);
    tile.title = `${s.symbol} · session ${s.session?.date ?? '—'}${s.session?.partial ? ' (opening bar missing)' : ''} · 60 min vs SPY ${pp(s.rs60)}`;
    tile.append(node('b', '', s.label), node('span', `num ${tone(s.session?.change)}`, pct(s.session?.change)), node('span', 'num', `vs SPY ${pp(s.rsSession)}`));
    return tile;
  }));
  $('sectors-note').textContent = !internals ? 'Unavailable in this mode.'
    : !sectors.length ? 'Not enabled: genesis.sh internals sectors (after a passing probe at 10 symbols).'
      : ranked.length >= 4 ? `Leading SPY: ${ranked.slice(0, 2).map(s => `${s.label} ${pp(s.rsSession)}`).join(', ')} · lagging: ${ranked.slice(-2).reverse().map(s => `${s.label} ${pp(s.rsSession)}`).join(', ')}. NYSE session ${internals.benchmark?.session?.date ?? '—'}${sectors.some(s => !s.fresh) ? ' (not live now: last session)' : ''}.`
        : 'Relative strength needs SPY and the sectors in the same session.';
}

export function initInternals() {
  if (!$('macro-panel')) return;
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; renderMacro(pressure.internals ?? null); renderSectors(pressure.internals ?? null); });
  document.addEventListener('genesis:select', () => { if (pressure) renderMacro(pressure.internals ?? null); });
  renderMacro(null); renderSectors(null);
}
