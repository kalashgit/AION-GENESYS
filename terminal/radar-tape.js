// Cockpit Tape: the selected market's aggressive prints, delta/CVD, absorption, spread and (when on) depth, from
// /api/orderflow once a second while the Radar is on screen. Green/red are the aggressor's side; large prints are bold.
// A spread widening or an absorption state raises a market-corner alert; individual large prints do not (they are frequent
// by definition and would flood the urgent budget).
import { selectedAsset } from './selection.js';
import { clearAlert, raiseAlert } from './alert-zones.js';
import { compareQuote } from './broker-compare.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const SVG = 'http://www.w3.org/2000/svg';
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* preference only */ } },
};
let filter = 'all', request = 0, timer = null, pressure = null;
const spreadSamples = new Map(); // instrument -> recent eToro spreads in bps, one per new eToro quote time (this screen only)

// eToro next to the underlying: Coinbase best bid/ask mid for crypto when live, else the venue's last closed price.
function renderEtoro(view) {
  const asset = selectedAsset() ?? '';
  const broker = pressure?.context?.[asset]?.brokerFeasibility ?? null;
  const ticker = pressure?.tickers?.find(t => t.instrument === asset);
  const spread = view?.spread;
  const venue = spread?.bid && spread.state !== 'STALE' ? { price: (spread.bid + spread.ask) / 2, at: new Date(Date.now() - (spread.ageMs ?? 0)).toISOString(), basis: String(spread.basis).startsWith('IEX') ? 'IEX mid (one venue)' : 'Coinbase mid' }
    : ticker?.last ? { price: ticker.last, at: ticker.lastClosedAt, basis: ticker.basis === 'ALPACA_IEX_TRADE_LAST' ? 'IEX last closed minute' : 'last closed minute' } : null;
  if (broker?.bid > 0 && broker?.ask > 0 && broker.sourceAt) {
    const list = spreadSamples.get(asset) ?? [];
    if (list.at(-1)?.at !== broker.sourceAt) { list.push({ at: broker.sourceAt, bps: (broker.ask - broker.bid) / ((broker.ask + broker.bid) / 2) * 1e4 }); if (list.length > 40) list.shift(); }
    spreadSamples.set(asset, list);
  }
  const c = compareQuote({ broker, venue, samples: (spreadSamples.get(asset) ?? []).slice(0, -1).map(x => x.bps) });
  const line = $('etoro-line');
  if (!['LIVE', 'STALE'].includes(c.state)) {
    line.textContent = c.note ?? (c.state === 'INVALID_QUOTE' ? 'eToro quote rejected (bid above ask).' : '');
    clearAlert('market', `etoro-spread:${asset}`);
    return;
  }
  const parts = [`eToro ${c.bid} / ${c.ask} · spread ${c.spreadBps} bps${c.typicalSpreadBps !== null ? ` (typical ${c.typicalSpreadBps})` : ''}${c.state === 'STALE' ? ' · stale' : ''}`];
  if (c.premiumBps !== undefined) parts.push(c.premiumBps === null ? c.premiumNote : `mid ${c.premiumBps >= 0 ? '+' : ''}${c.premiumBps} bps vs ${c.venueBasis}`);
  parts.push(c.canOpen === true ? 'open allowed now' : c.canOpen === false ? 'opening not allowed now' : 'open eligibility unknown');
  line.replaceChildren(node('b', '', parts[0]), document.createTextNode(` · ${parts.slice(1).join(' · ')}`));
  if (c.widening) raiseAlert('market', { key: `etoro-spread:${asset}`, text: `eToro spread on ${asset} widening: ${c.spreadBps} bps vs ${c.typicalSpreadBps} typical`, level: 'warn' });
  else clearAlert('market', `etoro-spread:${asset}`);
}
const compact = value => (value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)}k` : value.toFixed(0));
const qty = value => (value >= 100 ? value.toFixed(1) : value >= 1 ? value.toFixed(3) : value.toPrecision(3));
const px = value => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 });
const SIDE = { CONSISTENT: 'side check consistent', WARMING_UP: 'side check warming up', INCONCLUSIVE: 'side check inconclusive', CONTRADICTED: 'side convention contradicted: delta withheld' };
const ABSORB = { SELLING_ABSORBED: 'Selling absorbed: heavy aggressive selling, price held', BUYING_ABSORBED: 'Buying absorbed: heavy aggressive buying, price held' };

export function cvdChart(svg, bars) {
  svg.replaceChildren();
  if (!bars?.length) return;
  const w = 120 / bars.length, max = Math.max(...bars.map(b => Math.abs(b.delta)), 1e-12);
  const cvds = bars.map(b => b.cvd), lo = Math.min(0, ...cvds), hi = Math.max(0, ...cvds), span = hi - lo || 1;
  bars.forEach((b, i) => {
    const h = Math.abs(b.delta) / max * 12;
    const rect = document.createElementNS(SVG, 'rect');
    rect.setAttribute('x', (i * w + w * 0.1).toFixed(2)); rect.setAttribute('width', (w * 0.8).toFixed(2));
    rect.setAttribute('y', (b.delta >= 0 ? 14 - h : 14).toFixed(2)); rect.setAttribute('height', Math.max(h, 0.3).toFixed(2));
    if (b.delta > 0) rect.setAttribute('class', 'tape-buy'); else if (b.delta < 0) rect.setAttribute('class', 'tape-sell');
    svg.append(rect);
  });
  const line = document.createElementNS(SVG, 'polyline');
  line.setAttribute('points', bars.map((b, i) => `${(i * w + w / 2).toFixed(2)},${(26 - ((b.cvd - lo) / span) * 24).toFixed(2)}`).join(' '));
  svg.append(line);
}

function render(view) {
  renderEtoro(view);
  const asset = selectedAsset() ?? '';
  $('tape-asset').textContent = asset ? `— ${asset}` : '';
  const badge = $('spread-badge');
  if (!view || view.status !== 'OK') {
    badge.textContent = 'Spread —'; badge.className = 'status-pill';
    $('tape-list').replaceChildren();
    $('cvd-chart').replaceChildren();
    $('tape-meta').textContent = '';
    $('tape-note').textContent = !view ? 'Order flow is not available from this runtime.' : view.note ?? (view.status === 'NO_TRADES_YET' ? 'No trades received since this runtime started.'
      : view.status === 'RIGHTS_NOT_ALLOWED' ? 'Source rights do not allow showing order flow.' : view.status);
    clearAlert('market', `spread:${asset}`); clearAlert('market', `absorb:${asset}`);
    return;
  }
  const spread = view.spread ?? {};
  badge.textContent = spread.bps !== undefined && spread.bps !== null ? `Spread ${spread.bps.toFixed(2)} bps${spread.state === 'WIDENING' ? ' · widening' : spread.state === 'STALE' ? ' · stale' : ''}` : 'Spread —';
  badge.className = `status-pill${spread.state === 'WIDENING' ? ' alert' : ''}`;
  badge.title = spread.bps !== undefined ? `Best bid ${px(spread.bid)} · best ask ${px(spread.ask)} · typical ${spread.medianBps5m ?? '—'} bps over 5 min (${spread.samples} samples). ${String(spread.basis).startsWith('IEX') ? 'IEX quotes: one venue, not the consolidated market (NBBO).' : 'Coinbase ticker channel.'} Live, not stored.` : spread.note ?? '';
  if (spread.state === 'WIDENING') raiseAlert('market', { key: `spread:${asset}`, text: `${asset} spread widening: ${spread.bps.toFixed(2)} bps vs ${spread.medianBps5m} typical`, level: 'warn' });
  else clearAlert('market', `spread:${asset}`);
  const absorb = ABSORB[view.absorption?.state];
  if (absorb) raiseAlert('market', { key: `absorb:${asset}`, text: `${asset}: ${absorb.toLowerCase()} (5 min, descriptive)`, level: 'warn' });
  else clearAlert('market', `absorb:${asset}`);
  cvdChart($('cvd-chart'), view.delta?.bars ?? []);
  // [text, bold] parts, rendered as text nodes (never HTML).
  const meta = [];
  if (view.delta?.state === 'OK') {
    const cvd = view.delta.cvd ?? 0;
    meta.push([`CVD ${cvd > 0 ? '+' : cvd < 0 ? '−' : ''}${qty(Math.abs(cvd))}`, true], [` since ${view.delta.window?.from?.slice(11, 16) ?? '—'} UTC`, false]);
  }
  if (view.delta?.unknownShare) meta.push([`side unknown ${(view.delta.unknownShare * 100).toFixed(1)}%`, false]);
  if (SIDE[view.side?.state]) meta.push([SIDE[view.side.state], view.side.state === 'CONTRADICTED']);
  if (absorb) meta.push([absorb, true]);
  const depth = view.depth;
  if (depth?.state === 'LIVE') meta.push([`depth ±${depth.bandPct}%: bids ${qty(depth.bidDepth)} · asks ${qty(depth.askDepth)}${depth.walls.length ? ` · walls ${depth.walls.slice(0, 2).map(w => `${w.side === 'BID' ? 'bid' : 'ask'} ${px(w.price)} (${w.multiple}×)`).join(', ')}` : ''}`, false]);
  else if (depth?.state && depth.state !== 'OFF') meta.push([`depth ${depth.state.toLowerCase()}`, false]);
  $('tape-meta').replaceChildren(...meta.flatMap(([text, bold], i) => {
    const parts = [];
    if (i && !text.startsWith(' ')) parts.push(document.createTextNode(' · '));
    parts.push(bold ? node('b', '', text) : document.createTextNode(text));
    return parts;
  }));
  const prints = (view.tape ?? []).filter(p => filter === 'all' || p.large).slice(0, 10);
  $('tape-list').replaceChildren(...prints.map(p => {
    const li = node('li', `${p.aggressor === 'BUY' ? 'tape-buy' : p.aggressor === 'SELL' ? 'tape-sell' : ''}${p.large ? ' large' : ''}`);
    li.title = `${p.fills} fill${p.fills === 1 ? '' : 's'} at ${p.levels} price level${p.levels === 1 ? '' : 's'}${p.aggregated ? ' (one taker order)' : ''}${p.inProgress ? ', still filling' : ''}`;
    li.append(node('span', '', p.at.slice(11, 19)), node('span', 'side', p.aggressor === 'BUY' ? '▲' : p.aggressor === 'SELL' ? '▼' : '·'),
      node('span', 'num size', qty(p.size)), node('span', 'num', px(p.vwap)), node('span', 'num', `$${compact(p.notional)}`));
    return li;
  }));
  const threshold = view.threshold ?? {};
  $('tape-note').textContent = `${view.mode === 'DEVELOPMENT_SYNTHETIC' ? 'DEVELOPMENT: synthetic prints, not market data. ' : ''}${view.sideMethod === 'QUOTE_RULE_APPROXIMATE' ? 'IEX only; side from the prevailing IEX quote (approximate). ' : ''}Large: ${threshold.basis === 'FOUNDER_NOTIONAL' ? `your $${compact(threshold.value)}`
    : threshold.basis === 'WARMING_UP' ? `top 1% after ${threshold.needed} prints (${threshold.samples} so far)` : `top 1% of the last ${threshold.samples} prints ($${compact(threshold.value)})`}. One print = one aggressive order's fills.`;
}

async function load() {
  const asset = selectedAsset();
  if (!asset || $('cockpit')?.closest('[data-page]')?.hidden || document.hidden) return;
  const ticket = ++request;
  const params = new URLSearchParams({ instrument: asset, minutes: '60' });
  const min = Number($('tape-min').value);
  if (Number.isFinite(min) && min > 0) params.set('min', String(min));
  try {
    const response = await fetch(`/api/orderflow?${params}`, { signal: AbortSignal.timeout(4000) });
    if (ticket !== request) return;
    const view = response.ok ? await response.json() : null;
    document.dispatchEvent(new CustomEvent('genesis:orderflow', { detail: view })); // the pre-trade gate reads the spread
    render(view);
  } catch { if (ticket === request) render(null); }
}

export function initTape() {
  if (!$('tape-panel')) return;
  $('tape-min').value = storage.get('genesis-tape-min') ?? '';
  for (const button of document.querySelectorAll('#tape-filter button')) {
    button.addEventListener('click', () => {
      filter = button.dataset.tape;
      for (const other of document.querySelectorAll('#tape-filter button')) { other.classList.toggle('active', other === button); other.setAttribute('aria-pressed', String(other === button)); }
      void load();
    });
  }
  $('tape-min').addEventListener('input', () => { storage.set('genesis-tape-min', $('tape-min').value.trim()); void load(); });
  document.addEventListener('genesis:select', () => void load());
  document.addEventListener('genesis:pressure', event => { pressure = event.detail; });
  void load();
  clearInterval(timer);
  timer = setInterval(() => void load(), 1000);
}
