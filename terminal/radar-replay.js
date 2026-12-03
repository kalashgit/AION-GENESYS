// Sweep 9: the REPLAY page. Everything on it comes from /api/replay/view, computed by the server at one frozen moment
// from the stored evidence; the page never computes or fills anything itself. Controls move the replay clock only.
import './radar-style.css';
import './replay-style.css';
import { PriceChart } from './radar-chart.js';

const $ = id => document.getElementById(id);
const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const FRAMES = { 15: '15s', 60: '1m', 300: '5m', 900: '15m', 3600: '1h', 14400: '4h', 86400: '1d', 604800: '1w' };
const pct = v => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`);
const tone = v => (v === null || v === undefined ? '' : v >= 0 ? 'up' : 'down');
const utc = iso => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC` : '—');
const storage = { get(k) { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } } };

const theme = storage.get('genesis-theme');
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;

const chart = new PriceChart($('replay-chart'), $('replay-readout'));
let instrument = new URLSearchParams(location.search).get('instrument');
let seconds = Number(new URLSearchParams(location.search).get('seconds')) || 60;
let view = null, timer = null, request = 0;

async function control(body) {
  const response = await fetch('/api/replay/control', { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'replay' }, body: JSON.stringify(body) });
  if (!response.ok) $('replay-readout').textContent = `Replay control refused: ${(await response.json().catch(() => ({}))).error ?? response.status}`;
  await load();
}

async function load() {
  clearTimeout(timer);
  const ticket = ++request;
  try {
    const params = new URLSearchParams({ seconds: String(seconds), ...(instrument ? { instrument } : {}) });
    const response = await fetch(`/api/replay/view?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    if (ticket !== request) return;
    view = data; render(data);
  } catch {
    $('replay-state').textContent = 'Replay unavailable';
  }
  // While playing the page asks for the next moment every 2 s; paused, it waits for a control.
  if (view?.clock?.playing) timer = setTimeout(load, 2000);
}

function options(select, values, label, current) {
  const wanted = values.map(String).join('|');
  if (select.dataset.values !== wanted) {
    select.replaceChildren(...values.map(value => new Option(label(value), value)));
    select.dataset.values = wanted;
  }
  select.value = String(current);
}

function render(v) {
  const c = v.clock;
  instrument = v.instrument; seconds = v.seconds;
  document.title = `Genesis REPLAY · ${utc(v.asOf)}`;
  $('replay-asof').textContent = utc(v.asOf);
  $('replay-state').textContent = c.playing ? `Playing ${c.speed}×` : c.atEnd ? 'End of stored evidence' : 'Paused';
  $('replay-state').className = `status-pill${c.playing ? ' replay-playing' : ''}`;
  $('replay-play').textContent = c.playing ? 'Pause' : 'Play';
  $('replay-play').disabled = !c.playing && c.atEnd;
  options($('replay-instrument'), v.markets, value => value, v.instrument ?? '');
  options($('replay-frame'), v.frames, value => FRAMES[value] ?? `${value}s`, v.seconds);
  options($('replay-speed'), [1, 10, 60, 300, 900], value => `${value}×`, c.speed);
  $('replay-span').textContent = `Stored bars ${utc(c.first)} to ${utc(c.last)}`;
  const input = $('replay-seek').elements.at;
  input.min = c.first.slice(0, 16); input.max = c.last.slice(0, 16);
  if (document.activeElement !== input) input.value = v.asOf.slice(0, 16);

  // Chart: closed candles known at the moment, episodes and releases as recorded by then.
  $('replay-chart-title').textContent = v.instrument ? `${v.instrument} · ${FRAMES[v.seconds] ?? v.seconds}` : 'No stored markets';
  $('replay-basis').textContent = v.basis ? `REPLAY · ${v.basis}` : 'REPLAY';
  chart.technical = v.chart.analysis ?? null;
  chart.setData(v.chart.bars, v.chart.episodes, { interval: v.seconds, symbol: `${v.instrument ?? ''} (replay)`,
    volumeUnit: v.instrument?.endsWith('.IEX') ? 'shares on IEX' : v.instrument?.split('-')[0] ?? '' });
  chart.setReleases(v.chart.releases);
  if (!v.chart.bars.length) $('replay-readout').textContent = 'No closed candle of this market and frame was known at this moment.';

  $('replay-tickers').replaceChildren(...v.tickers.map(t => {
    const tr = node('tr', v.instrument === t.instrument ? 'selected' : '');
    const name = node('td'); const button = node('button', 'replay-link', t.instrument); button.type = 'button';
    button.addEventListener('click', () => { instrument = t.instrument; void load(); });
    name.append(button);
    tr.append(name, node('td', 'num', t.last ?? '—'), node('td', `num ${tone(t.change15m)}`, pct(t.change15m)), node('td', `num ${tone(t.change60m)}`, pct(t.change60m)),
      node('td', '', String(t.state ?? '—').toLowerCase().replaceAll('_', ' ')));
    return tr;
  }));

  const ranked = v.attention?.ranked ?? [];
  $('replay-attention').replaceChildren(...(ranked.length ? ranked.slice(0, 8).map(item => node('li', '',
    `${item.instrument} · ${String(item.tier ?? '').toLowerCase()} · ${String(item.phase ?? '').toLowerCase().replaceAll('_', ' ')}${item.direction ? ` ${item.direction.toLowerCase()}` : ''} · score ${item.score ?? '—'}`))
    : [node('li', 'muted', 'No qualified attention at this moment.')]));

  const inv = v.investigation;
  $('replay-stance').textContent = inv?.stance ? inv.stance.toLowerCase().replaceAll('_', ' ') : 'not available';
  $('replay-conclusion').textContent = inv?.conclusion ?? (inv?.unavailable ? `Genesis synthesis not available at this moment (${inv.unavailable.toLowerCase().replaceAll('_', ' ')}).` : 'No synthesis for this market at this moment.');

  $('replay-releases').replaceChildren(...(v.chart.releases.length ? v.chart.releases.slice(0, 10).map(r => {
    const li = node('li'); const link = node('a', '', r.summary); link.href = r.url; link.rel = 'noreferrer'; link.target = '_blank';
    li.append(node('small', 'muted', `${utc(r.published_at)} · recorded ${r.recorded_at.slice(11, 16)}`), document.createElement('br'), link);
    return li;
  }) : [node('li', 'muted', 'No official release recorded by this moment.')]));

  const news = v.mentions;
  $('replay-news').replaceChildren(...(news?.families?.length ? news.families.slice(0, 6).map(f => node('li', '', `${f.title} · ${f.outletCount} outlet${f.outletCount === 1 ? '' : 's'}`))
    : [node('li', 'muted', news ? `No mentions known (${String(news.state).toLowerCase().replaceAll('_', ' ')}).` : 'Not available.')]));

  $('replay-not').textContent = `Not replayed: ${v.notReplayed.join('; ')}. Computed in ${v.computeMs} ms${v.slow ? ' (slow on this device)' : ''}. ${v.label}`;
}

$('replay-play').addEventListener('click', () => void control({ action: view?.clock?.playing ? 'pause' : 'play' }));
$('replay-speed').addEventListener('change', event => void control({ action: 'speed', speed: Number(event.target.value) }));
$('replay-instrument').addEventListener('change', event => { instrument = event.target.value; void load(); });
$('replay-frame').addEventListener('change', event => { seconds = Number(event.target.value); void load(); });
for (const button of document.querySelectorAll('[data-step]')) button.addEventListener('click', () => void control({ action: 'step', stepMs: Number(button.dataset.step) }));
$('replay-seek').addEventListener('submit', event => {
  event.preventDefault();
  const value = event.target.elements.at.value;
  if (value) void control({ action: 'seek', at: new Date(`${value}:00Z`).toISOString() });
});
void load();
