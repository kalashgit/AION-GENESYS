// Cockpit pre-trade check (sweep 6): gathers what the other modules already broadcast (plan, spreads, market state, calendar,
// synthesis, journal streak, eToro positions) and evaluates the founder's own rules. eToro's spread is preferred when quoted,
// because that is where the trade happens; otherwise the venue's. Rules are this screen's preferences.
import { selectedAsset } from './selection.js';
import { pretradeGate } from './pretrade-gate.js';
import { nextReleases } from './market-clock.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* preference only */ } },
};
const RULES = ['netTargetPct', 'leverage', 'costsPct', 'maxSpreadPct', 'minRR', 'releaseWindowMin', 'maxLossStreak', 'minRvol'];
let pressure = null, orderflow = null, calendar = null, investigation = null, tilt = null, broker = null;
const base = instrument => String(instrument ?? '').replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '');

export function gateContext() {
  const asset = selectedAsset() ?? '';
  const plan = storage.get(`genesis-plan:${asset}`) ?? {};
  const etoro = pressure?.context?.[asset]?.brokerFeasibility;
  const etoroSpread = etoro?.state === 'QUOTED' && etoro.bid > 0 && etoro.ask >= etoro.bid ? (etoro.ask - etoro.bid) / ((etoro.ask + etoro.bid) / 2) * 1e4 : null;
  const venue = orderflow?.instrument === asset && orderflow?.spread?.bps !== undefined && orderflow.spread.state !== 'STALE' ? orderflow.spread : null;
  const ticker = pressure?.tickers?.find(t => t.instrument === asset);
  const release = nextReleases(calendar, Date.now(), { limit: 1 })[0];
  return {
    symbol: base(asset), plan: { entry: plan.entry, stop: plan.stop, target: plan.t1 },
    spread: etoroSpread !== null ? { bps: etoroSpread, source: 'eToro' } : venue ? { bps: venue.bps, source: orderflow.mode === 'DEVELOPMENT_SYNTHETIC' ? 'synthetic' : String(venue.basis).startsWith('IEX') ? 'IEX' : 'Coinbase' } : null,
    market: ticker ? { state: ticker.state, session: ticker.session ?? null } : null,
    rvol: ticker?.rvol ?? null,
    nextRelease: release ? { title: release.title, inMinutes: Math.round((release.atMs - Date.now()) / 60_000) } : null,
    eventRisk: investigation?.instrument === asset ? investigation.eventRisk ?? null : null,
    tilt: tilt ? { consecutiveLosses: tilt.consecutiveLosses } : null,
    positions: Array.isArray(broker?.positions) ? broker.positions : null,
  };
}

function rules() {
  const saved = storage.get('genesis-gate') ?? {};
  const value = name => (saved[name] === undefined ? (name === 'netTargetPct' ? '5' : '') : saved[name]);
  const pct = value('maxSpreadPct');
  return { netTargetPct: value('netTargetPct'), leverage: value('leverage'), costsPct: value('costsPct'),
    maxSpreadShare: pct === '' ? '' : Number(pct) / 100, minRR: value('minRR'), releaseWindowMin: value('releaseWindowMin'), maxLossStreak: value('maxLossStreak'), minRvol: value('minRvol') };
}

export function renderGate() {
  const asset = selectedAsset() ?? '';
  const gate = pretradeGate(gateContext(), rules());
  $('gate-asset').textContent = asset ? `— ${asset}` : '';
  $('gate-status').textContent = gate.summary;
  $('gate-status').className = `status-pill${gate.fail ? ' alert' : ''}`;
  // Failed rules first, then open ones, then passes (their detail on hover), so what matters is in view on the TV.
  const order = { FAIL: 0, UNKNOWN: 1, PASS: 2 };
  $('gate-rows').replaceChildren(...[...gate.rows].sort((a, b) => order[a.state] - order[b.state]).map(r => {
    const li = node('li', `gate-row ${r.state === 'FAIL' ? 'alert' : r.state.toLowerCase()}`);
    li.append(node('b', '', r.state), node('span', '', r.label));
    if (r.state === 'PASS') li.title = r.detail; else li.append(node('small', '', r.detail));
    return li;
  }));
  $('gate-rows').scrollTop = 0;
  $('gate-note').textContent = gate.note;
  return gate;
}

export function initGate() {
  if (!$('gate-panel')) return;
  const form = $('gate-form'), saved = storage.get('genesis-gate') ?? {};
  for (const name of RULES) if (saved[name] !== undefined) form.elements[name].value = saved[name];
  form.addEventListener('input', () => { storage.set('genesis-gate', Object.fromEntries(RULES.map(name => [name, form.elements[name].value.trim()]))); renderGate(); });
  const on = (event, apply) => document.addEventListener(event, e => { apply(e.detail); renderGate(); });
  on('genesis:pressure', d => { pressure = d; });
  on('genesis:orderflow', d => { orderflow = d; });
  on('genesis:calendar', d => { calendar = d; });
  on('genesis:investigation', d => { investigation = d; });
  on('genesis:tilt', d => { tilt = d; });
  on('genesis:broker', d => { broker = d; });
  on('genesis:select', () => {});
  on('genesis:plan', () => {});
  document.getElementById('calc-form')?.addEventListener('input', () => renderGate());
  renderGate();
  setInterval(() => { if (!document.hidden) renderGate(); }, 15_000); // release countdowns move on their own
}
