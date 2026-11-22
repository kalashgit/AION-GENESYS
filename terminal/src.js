import './style.css';
import './extra.css';
import './tv.css';
import './terminal.css';
import { attachPaperPanel } from './paper-panel.js';
import { attachGenesysPanel } from './genesys-panel.js';
import { appendTick, aggregateCandles, parseCandles, intervals as liveIntervals, intervalLabel, rangeDuration, gapCount, historyWindows, mergeHistory, closedCandles } from './market-data.js';

const $ = id => document.getElementById(id);
const canvas = $('chart');
const ctx = canvas.getContext('2d');
const state = { market: 'BTC-USD', source: 'coinbase', seconds: 15, range: 'live', candles: [], liveCandles: [], candleWidth: 8, pan: 0, fitAll: false, historyMode: 'overview', historyGeneration: 0, socket: null, reconnect: null, generation: 0, lastPrice: null, firstPrice: null, lastTickAt: null, tickSamples: [], dayHigh: null, dayLow: null, tv: false, live: false };

const paperPanel = attachPaperPanel(() => ({ market: state.market, seconds: state.seconds, live: state.live }));
const liveSeries = new Map();
const overviewSeconds = range => Math.max(state.seconds, range === 'week' ? 3600 : range === 'day' ? 300 : 60);
const historyCache = new Map();
const genesysPanel = attachGenesysPanel(() => {
  const asOf = Date.now();
  const seconds = state.range !== 'live' && state.historyMode !== 'detail' ? overviewSeconds(state.range) : state.seconds;
  return {
    provider: 'COINBASE_EXCHANGE', basis: 'TRADE_LAST', symbol: state.market,
    timeframe_seconds: seconds, as_of_ms: asOf, data_class: 'BROWSER_REFERENCE',
    candles: state.candles.filter(c => c.t + seconds * 1000 <= asOf).slice(-128).map(c => ({
      open_time_ms: c.t, open: c.o, high: c.h, low: c.l, close: c.c, closed: true,
    })),
  };
});
const liveBackfills = new Map();
const historyKey = (market, range) => `${market}.${range}.${state.seconds}`;
const historyFor = (market, range) => {
  const key = historyKey(market, range);
  if (!historyCache.has(key)) historyCache.set(key, { overview: null, detail: null, overviewAt: 0, loadingDetail: null });
  return historyCache.get(key);
};
const fmt = n => n == null ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: n < 1 ? 5 : 2, maximumFractionDigits: n < 1 ? 6 : 2 });
function status(message, live = false) { state.live = live; $('status').textContent = message; $('dot').classList.toggle('online', live); }
function updateCandleInfo() {
  const candle = state.candles.at(-1);
  for (const [id, key] of Object.entries({ open: 'o', high: 'h', low: 'l', close: 'c' })) $(id).textContent = candle ? fmt(candle[key]) : '—';
  const fresh = state.range === 'live' ? state.candles.length - recentSegmentStart(state.candles) : state.candles.length;
  $('candleCount').textContent = fresh < state.candles.length
    ? `${fresh.toLocaleString()} recent · ${state.candles.length.toLocaleString()} saved`
    : `${state.candles.length.toLocaleString()} candles`;
}
// Keep the current live run readable after a long app/browser pause. Saved
// candles remain in the series and are still reachable with the pan controls.
function recentSegmentStart(series) {
  for (let i = series.length - 1; i > 0; i--) {
    if (series[i].t - series[i - 1].t > 10 * 60 * 1000) return i;
  }
  return 0;
}
function tick(price, timestamp, size) {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(timestamp)) return;
  state.lastTickAt = Math.max(state.lastTickAt || 0, timestamp);
  if (timestamp >= (state.latestPriceTime || 0)) state.tickSamples.push({ t: timestamp, p: price });
  while (state.tickSamples.length && state.tickSamples[0].t < state.lastTickAt - 370000) state.tickSamples.shift();
  // Record every timeframe on every tick. Switching 15s -> 30s -> 1m no
  // longer starts a fresh, almost empty chart.
  const oldLength = state.candles.length;
  for (const seconds of liveIntervals) appendTick(liveSeries.get(seconds), seconds, price, timestamp, 5000, size);
  if (state.paused && state.range === "live" && state.candles.length > oldLength) state.pan += state.candles.length - oldLength;
  state.liveCandles = liveSeries.get(state.seconds);
  if (state.range !== 'live' && state.historyMode !== 'detail-loading') {
    const seconds = state.historyMode === 'detail' ? state.seconds : overviewSeconds(state.range);
    // Detail is a detached snapshot, never shared mutable candle objects.
    appendTick(state.candles, seconds, price, timestamp, Math.ceil(rangeDuration(state.range) / (seconds * 1000)) + 2, size);
    while (state.candles.length && state.candles[0].t < Date.now() - rangeDuration(state.range) - seconds * 1000) state.candles.shift();
  }
  if (timestamp < (state.latestPriceTime || 0)) { updateCandleInfo(); schedulePersist(); draw(); return; }
  state.latestPriceTime = timestamp;
  state.lastPrice = price; state.firstPrice ??= price;
  $('price').textContent = '$' + fmt(price);
  const pct = (price / state.firstPrice - 1) * 100;
  $('change').textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(3)}% since connection`;
  $('change').className = 'change ' + (pct >= 0 ? 'positive' : 'negative');
  updateCandleInfo();
  updateTV();
  schedulePersist();
  draw();
}
async function connect() {
  const generation = ++state.generation;
  clearTimeout(state.reconnect);
  if (state.socket) { state.socket.onclose = null; state.socket.close(); state.socket = null; }
  state.connectedAt = null; state.lastHeartbeat = null;
  status('Connecting…');
  if (state.source === 'etoro') {
    $('sourceNote').textContent = 'eToro quoted bid/ask midpoint · not an executable order price. History starts on connection.';
    let ready = false;
    try { const response = await fetch('/api/health'); const health = await response.json(); ready = response.ok && health.ready; } catch { /* eToro relay not running */ }
    if (generation !== state.generation) return;
    if (!ready) { status('eToro API not configured — use Coinbase preview'); return; }
    const feed = new EventSource(`/api/stream?symbol=${encodeURIComponent(state.market.split('-')[0])}`);
    state.socket = { close: () => feed.close(), onclose: null };
    feed.onmessage = event => {
      if (generation !== state.generation) return;
      let data; try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === 'status') { status(data.message, data.message === 'eToro feed connected'); return; }
      if (data.type === 'tick') tick(Number(data.price), Number(data.timestamp));
    };
    feed.onerror = () => { if (generation === state.generation) status('eToro stream disconnected — retrying'); };
    return;
  }
  if (state.range === 'live') updateLiveNote();
  const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
  state.socket = ws;
  ws.onopen = () => { if (generation !== state.generation) return; state.connectedAt = Date.now(); ws.send(JSON.stringify({ type: 'subscribe', product_ids: [state.market], channels: ['matches', 'heartbeat'] })); status('CONNECTED · waiting for trade'); };
  ws.onmessage = event => {
    if (generation !== state.generation) return;
    let data; try { data = JSON.parse(event.data); } catch { return; }
    if (data.type === 'heartbeat') { state.lastHeartbeat = Date.now(); return; }
    if (data.type !== 'match' || data.product_id !== state.market || seenTrades.has(data.trade_id)) return;
    const ts = Date.parse(data.time);
    if (!Number.isFinite(ts) || ts > Date.now() + 60000 || !(Number(data.price) > 0) || !Number.isFinite(Number(data.price)) || data.trade_id == null || !(Number(data.size) > 0) || !Number.isFinite(Number(data.size))) return;
    seenTrades.add(data.trade_id); if (seenTrades.size > 20000) seenTrades.delete(seenTrades.values().next().value);
    if (state.lastEventTime && ts - state.lastEventTime > 30000) state.hasGap = true;
    state.lastEventTime = Math.max(state.lastEventTime || 0, ts);
    const age = Date.now() - Math.max(ts, state.lastTickAt || 0);
    status(age > 15000 ? 'STALE · delayed trade' : 'LIVE', age <= 15000);
    tick(Number(data.price), ts, Number(data.size));
    paperPanel.onTick({ product: data.product_id, sourceMs: ts, receivedMs: Date.now(), price: data.price, tradeId: data.trade_id });
  };
  ws.onerror = () => { if (generation === state.generation) status('Feed error — retrying'); };
  ws.onclose = () => { if (generation !== state.generation) return; state.hasGap = true; status('RECONNECTING'); state.reconnect = setTimeout(connect, 2500); };
}
const seenTrades = new Set();
const savedKey = (seconds = state.seconds) => `aion.chart.v2.${state.market}.${seconds}`;
let persistTimer;
function saveLive() {
  try {
    for (const seconds of liveIntervals) localStorage.setItem(savedKey(seconds), JSON.stringify((liveSeries.get(seconds) || []).slice(-5000)));
  } catch { /* storage full or restricted */ }
}
function schedulePersist() { if (!persistTimer) persistTimer = setTimeout(() => { persistTimer = null; saveLive(); }, 10000); }
function loadLiveSeries() {
  for (const seconds of liveIntervals) {
    let candles = [];
    try {
      const raw = JSON.parse(localStorage.getItem(savedKey(seconds)) || '[]');
      if (Array.isArray(raw)) candles = raw.filter(c => c && [c.t, c.o, c.h, c.l, c.c].every(Number.isFinite) && c.t > Date.now() - 7 * 86400000 && c.t <= Date.now() + seconds * 1000).slice(-5000);
    } catch { /* storage restricted */ }
    liveSeries.set(seconds, candles.sort((a, b) => a.t - b.t));
  }
  // On upgrade, reuse 15-second candles recorded by the older version when
  // the 30s/1m/5m storage slots were previously empty or sparse.
  const shortest = liveSeries.get(15);
  if (shortest.length) for (const seconds of liveIntervals.slice(1)) {
    const existing = liveSeries.get(seconds);
    const merged = new Map(existing.map(c => [c.t, c]));
    for (const candle of aggregateCandles(shortest, seconds)) if (!merged.has(candle.t)) merged.set(candle.t, candle);
    liveSeries.set(seconds, [...merged.values()].sort((a, b) => a.t - b.t).slice(-5000));
  }
  restoreLive();
}
function restoreLive() {
  state.liveCandles = liveSeries.get(state.seconds) || [];
  state.candles = state.liveCandles;
}
function updateLiveNote() {
  $('sourceNote').textContent = state.seconds < 60
    ? `LIVE · ${intervalLabel(state.seconds)} · Observed Coinbase trades only · browser collection · gaps possible`
    : `LIVE · ${intervalLabel(state.seconds)} · Coinbase historical + live trades; not eToro execution prices`;
}
async function seedLiveInterval(seconds) {
  if (seconds < 60) return;
  const market = state.market;
  const key = `${market}.${seconds}`;
  const previous = liveBackfills.get(key);
  if (previous && Date.now() - previous.at < 90000) return;
  if (previous?.loading) return previous.loading;
  const now = Date.now();
  const start = Math.floor((now - Math.min(299 * (seconds === 900 ? 300 : seconds) * 1000, 86400000)) / (seconds * 1000)) * seconds * 1000;
  const loading = (async () => {
    const rows = await requestCandles(market, seconds, start, now);
    const historical = closedCandles(aggregateCandles(parseCandles(rows, start, seconds === 900 ? 300 : seconds, now), seconds), seconds, now);
    if (state.market !== market || !historical.length) return;
    const current = liveSeries.get(seconds) || [];
    const merged = mergeHistory(historical, current);
    liveSeries.set(seconds, merged);
    if (state.range === 'live' && state.seconds === seconds) {
      state.liveCandles = merged; state.candles = merged;
      updateLiveNote(); updateCandleInfo(); draw();
    }
    schedulePersist();
  })().catch(() => { /* Live ticker and already-saved candles still work. */ })
    .finally(() => { liveBackfills.set(key, { at: Date.now(), loading: null }); });
  liveBackfills.set(key, { at: 0, loading });
  return loading;
}
function showRange() {
  document.querySelectorAll('[data-range]').forEach(b => b.classList.toggle('active', b.dataset.range === state.range));
  const period = { live: '1h', four: '4h', day: '24h', week: '7d' }[state.range];
  const shown = state.range === 'live' || state.historyMode === 'detail' ? state.seconds : overviewSeconds(state.range);
  $('chartTitle').textContent = `${state.market.replace('-', ' / ')} · ${intervalLabel(state.seconds)} selected · ${period} range`;
  $('resolution').textContent = `${intervalLabel(shown)} ${shown === state.seconds ? 'candles' : 'overview · + for selected detail'}`;
  if (state.range === 'live') updateLiveNote();
  $('fitAll').classList.toggle('active', state.range !== 'live' && state.fitAll);
  updateCandleInfo(); updateTV(); draw();
}
async function requestCandles(market, seconds, start, finish) {
  const url = new URL(`https://api.exchange.coinbase.com/products/${market}/candles`);
  url.searchParams.set('granularity', String(seconds === 900 ? 300 : seconds));
  url.searchParams.set('start', new Date(start).toISOString());
  url.searchParams.set('end', new Date(finish).toISOString());
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Coinbase history failed (${response.status})`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('Invalid Coinbase candle response');
  return rows;
}
async function loadHistory() {
  const generation = ++state.historyGeneration;
  const range = state.range;
  if (range === 'live') { state.candles = state.liveCandles; showRange(); seedLiveInterval(state.seconds); return; }
  const seconds = overviewSeconds(range);
  const now = Date.now();
  const start = Math.floor((now - rangeDuration(range)) / (seconds * 1000)) * seconds * 1000;
  const market = state.market;
  const cache = historyFor(market, range);
  state.fitAll = true; state.historyMode = 'overview'; state.pan = 0;
  state.candles = cache.overview || [];
  $('sourceNote').textContent = cache.overview ? 'Refreshing overview · saved candles already visible…' : `Loading full ${{four:'4h',day:'24h',week:'7d'}[range]} overview…`;
  showRange();
  // One request instead of six to nine requests. Hourly candles let an entire
  // week remain readable on the TV; detailed 5m data loads only when requested.
  if (cache.overview && now - cache.overviewAt < 90000) {
    $('sourceNote').textContent = `${cache.overview.length} ${intervalLabel(seconds)} candles · ${{four:'4h',day:'24h',week:'7d'}[range]} requested · + for fine detail`;
    return;
  }
  try {
    const rows = await requestCandles(market, seconds, start, now);
    const native = seconds === 900 ? 300 : seconds;
    const parsed = closedCandles(aggregateCandles(parseCandles(rows, start, native, now), seconds), seconds, now);
    if (!parsed.length) throw new Error('No exchange candles returned');
    cache.overview = parsed; cache.overviewAt = Date.now();
    if (generation !== state.historyGeneration || state.market !== market || state.historyMode !== 'overview') return;
    state.candles = parsed;
    $('sourceNote').textContent = `${parsed.length} ${intervalLabel(seconds)} candles · ${{four:'4h',day:'24h',week:'7d'}[range]} requested · + for fine detail`;
    showRange();
  } catch (error) {
    if (generation !== state.historyGeneration) return;
    $('sourceNote').textContent = `History refresh unavailable: ${error.message}. ${cache.overview ? 'Showing previous overview.' : 'Live candles remain saved.'}`;
    updateCandleInfo(); draw();
  }
}
async function loadDetail() {
  if (state.range === 'live') return;
  if (state.seconds < 60) {
    state.historyMode = 'detail'; state.fitAll = false; state.pan = 0; state.candleWidth = 12;
    state.candles = (liveSeries.get(state.seconds) || []).filter(c => c.t >= Date.now() - rangeDuration(state.range)).map(c => ({ ...c }));
    $('sourceNote').textContent = 'Selected sub-minute detail · browser-observed trades only · uncollected history unavailable';
    showRange(); return;
  }
  const generation = state.historyGeneration, range = state.range, market = state.market, seconds = state.seconds;
  const cache = historyFor(market, range);
  if (cache.detail) {
    state.historyMode = 'detail'; state.candles = cache.detail.map(c => ({ ...c })); state.pan = 0; state.candleWidth = 12;
    $('sourceNote').textContent = `${cache.detail.length.toLocaleString()} detailed ${intervalLabel(state.seconds)} candles · FIT ALL to see the whole period`;
    showRange(); return;
  }
  state.historyMode = 'detail-loading'; state.fitAll = false; state.pan = 0; state.candleWidth = 12;
  $('sourceNote').textContent = `Loading ${intervalLabel(state.seconds)} detail… overview remains usable`;
  showRange();
  if (!cache.loadingDetail) {
    cache.loadingDetail = (async () => {
      const now = Date.now(), start = Math.floor((now - rangeDuration(range)) / (seconds * 1000)) * seconds * 1000;
      const windows = historyWindows(start, now, seconds === 900 ? 300 : seconds);
      const pages = new Array(windows.length); let index = 0;
      // Three workers keep detail reasonably quick without flooding Coinbase.
      async function worker() {
        while (index < windows.length) {
          const i = index++;
          pages[i] = await requestCandles(market, seconds, ...windows[i]);
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, windows.length) }, worker));
      const parsed = closedCandles(aggregateCandles(parseCandles(pages.flat(), start, seconds === 900 ? 300 : seconds, now), seconds), seconds, now);
      if (!parsed.length) throw new Error('No detailed candles returned');
      cache.detail = parsed;
      return parsed;
    })().finally(() => { cache.loadingDetail = null; });
  }
  try {
    const candles = await cache.loadingDetail;
    if (generation !== state.historyGeneration || state.range !== range || state.market !== market || state.historyMode !== 'detail-loading') return;
    state.historyMode = 'detail'; state.candles = candles.map(c => ({ ...c })); state.pan = 0;
    $('sourceNote').textContent = `${candles.length.toLocaleString()} detailed ${intervalLabel(state.seconds)} candles · FIT ALL to see the whole period`;
    showRange();
  } catch (error) {
    if (generation !== state.historyGeneration || state.historyMode !== 'detail-loading') return;
    state.historyMode = 'overview'; state.fitAll = true; state.candles = cache.overview || [];
    $('sourceNote').textContent = `Detailed candles unavailable (${error.message}) · overview restored`;
    showRange();
  }
}
function fitAll() {
  if (state.range === 'live') { state.pan = 0; state.fitAll = true; draw(); return; }
  state.historyMode = 'overview'; state.fitAll = true; state.pan = 0;
  state.candles = historyFor(state.market, state.range).overview || [];
  if (!state.candles.length) { loadHistory(); return; }
  $('sourceNote').textContent = 'Full period · press + to inspect individual candles';
  showRange();
}
function setRange(range) {
  state.range = range; state.pan = 0; state.fitAll = range !== 'live';
  try { localStorage.setItem('aion.chart.range', range); } catch { /* ignore */ }
  loadHistory();
}
let contextRequest = 0;
async function loadDayContext() {
  const sequence = ++contextRequest;
  const market = state.market;
  state.dayHigh = state.dayLow = null;
  updateTV();
  try {
    const end = new Date(); const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    const url = new URL(`https://api.exchange.coinbase.com/products/${market}/candles`);
    url.searchParams.set('granularity', '300');
    url.searchParams.set('start', start.toISOString());
    url.searchParams.set('end', end.toISOString());
    const response = await fetch(url);
    if (!response.ok) throw new Error('History unavailable');
    const candles = await response.json();
    if (!Array.isArray(candles) || !candles.length || sequence !== contextRequest) return;
    const highs = candles.map(row => Number(row[2])).filter(Number.isFinite);
    const lows = candles.map(row => Number(row[1])).filter(Number.isFinite);
    if (highs.length && lows.length) { state.dayHigh = Math.max(...highs); state.dayLow = Math.min(...lows); }
    updateTV();
  } catch { /* Header remains unavailable when exchange history cannot load. */ }
}
function updateTV() {
  const seconds = state.range === 'live' || state.historyMode === 'detail' ? state.seconds : overviewSeconds(state.range);
  $('barLabel').textContent = `${intervalLabel(seconds)} BAR CLOSES IN`;
  const remaining = seconds - (Math.floor(Date.now() / 1000) % seconds);
  $('barTimer').textContent = `${String(Math.floor(remaining / 60)).padStart(2,'0')}:${String(remaining % 60).padStart(2,'0')}`;
  for (const [id, span] of [['move1m', 60000], ['move5m', 300000]]) {
    const reference = state.tickSamples.findLast(item => item.t <= Date.now() - span);
    const element = $(id);
    if (reference && state.lastPrice > 0) {
      const percentage = (state.lastPrice / reference.p - 1) * 100;
      element.textContent = `${percentage >= 0 ? '+' : ''}${percentage.toFixed(2)}%`;
      element.className = percentage >= 0 ? 'rise' : 'fall';
    } else { element.textContent = 'Collecting'; element.className = ''; }
  }
  $('dayHigh').textContent = state.dayHigh ? '$' + fmt(state.dayHigh) : '—';
  $('dayLow').textContent = state.dayLow ? '$' + fmt(state.dayLow) : '—';
  const age = state.lastTickAt ? Math.max(0, Math.floor((Date.now() - state.lastTickAt) / 1000)) : null;
  $('feedAge').textContent = age == null ? 'Waiting' : `${age}s ago`;
  $('feedAge').className = age == null || age > 12 ? 'stale' : '';
  if (age != null && age > 15 && state.live) status('STALE · waiting for trades');
  if (state.socket?.readyState === WebSocket.OPEN && state.connectedAt) {
    if (!state.lastTickAt && Date.now() - state.connectedAt > 15000) status('STALE · no trades received');
    if (Date.now() - Math.max(state.lastHeartbeat || state.connectedAt, state.lastTickAt || 0) > 45000) {
      state.hasGap = true; status('RECONNECTING'); state.socket.close();
    }
  }
  const gaps = gapCount(state.candles, seconds);
  $('quality').textContent = gaps || state.hasGap ? 'HISTORY GAP · missing periods are compressed' : 'Browser collection · history may be partial';
}
function setTV(enabled) {
  state.tv = enabled;
  document.body.classList.toggle('tv-mode', enabled);
  $('tvMode').textContent = enabled ? 'NORMAL VIEW' : 'TV VIEW';
  $('tvMode').setAttribute('aria-pressed', String(enabled));
  try { localStorage.setItem('aion.chart.tv', enabled ? 'on' : 'off'); } catch { /* ignore */ }
  requestAnimationFrame(draw);
}
$('tvMode').addEventListener('click', () => setTV(!state.tv));
$('fullScreen').addEventListener('click', async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
  catch { /* Some TV browsers cannot enter fullscreen. */ }
});
document.addEventListener('keydown', event => {
  if (/^(SELECT|INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
  const keys = { '1': 15, '2': 30, '3': 60, '4': 300 };
  if (keys[event.key]) {
    document.querySelector(`[data-seconds="${keys[event.key]}"]`)?.click(); event.preventDefault();
  } else if (event.key === '5' || event.key === '6') {
    document.querySelector(`[data-range="${event.key === '5' ? 'day' : 'week'}"]`)?.click(); event.preventDefault();
  } else if (event.key === '0') { $('fitAll').click(); event.preventDefault(); }
  else if (event.key === 'ArrowLeft' && document.activeElement === canvas) { panBy(15); event.preventDefault(); }
  else if (event.key === 'ArrowRight' && document.activeElement === canvas) { panBy(-15); event.preventDefault(); }
  else if (event.key === '+' || event.key === '=') { $('zoomIn').click(); event.preventDefault(); }
  else if (event.key === '-') { $('zoomOut').click(); event.preventDefault(); }
  else if (event.key.toLowerCase() === 't') { $('tvMode').click(); event.preventDefault(); }
  else if (event.key.toLowerCase() === 'f') { $('fullScreen').click(); event.preventDefault(); }
});
function reset() {
  state.historyGeneration++;
  state.lastPrice = state.firstPrice = null;
  state.tickSamples = []; state.lastTickAt = null; state.latestPriceTime = 0; state.lastEventTime = 0; state.hasGap = false; seenTrades.clear();
  ['price','open','high','low','close'].forEach(id => $(id).textContent = '—');
  $('change').textContent = 'Waiting for tick data';
  state.pan = 0; loadLiveSeries();
  if (state.range !== 'live') loadHistory(); else { showRange(); seedLiveInterval(state.seconds); }
}
$('market').addEventListener('change', event => {
  saveLive(); state.market = event.target.value; paperPanel.observe();
  try { localStorage.setItem('aion.chart.market', state.market); } catch { /* ignore */ }
  reset(); connect(); loadDayContext();
});
document.querySelectorAll('[data-seconds]').forEach(button => button.addEventListener('click', () => {
  saveLive(); state.seconds = Number(button.dataset.seconds);
  document.querySelector('.intervals .active')?.classList.remove('active'); button.classList.add('active');
  try { localStorage.setItem('aion.chart.seconds', String(state.seconds)); } catch { /* ignore */ }
  restoreLive(); state.historyGeneration++; state.pan = 0;
  if (state.range === 'live') showRange(); else loadHistory();
  seedLiveInterval(state.seconds);
}));
document.querySelectorAll('[data-range]').forEach(button => button.addEventListener('click', () => setRange(button.dataset.range)));
const panBy = amount => {
  state.paused = true; $('follow').textContent = 'Resume live';
  if (state.fitAll) { state.fitAll = false; showRange(); }
  state.pan = Math.max(0, Math.min(Math.max(0, state.candles.length - 1), state.pan + amount)); draw();
};
$('fitAll').addEventListener('click', fitAll);
$('older').addEventListener('click', () => panBy(30));
$('newer').addEventListener('click', () => panBy(-30));
$('zoomOut').addEventListener('click', () => {
  if (state.fitAll) return;
  if (state.range !== 'live' && state.candleWidth <= 4) { fitAll(); return; }
  state.candleWidth = Math.max(2, state.candleWidth - 2); draw();
});
$('zoomIn').addEventListener('click', () => {
  if (state.fitAll && state.range === 'live') { state.fitAll = false; state.candleWidth = 12; draw(); return; }
  if (state.fitAll && state.range !== 'live') {
    if (state.candles.length) loadDetail();
    return;
  }
  state.candleWidth = Math.min(24, state.candleWidth + 2); draw();
});
let dragX = null;
canvas.tabIndex = 0;
canvas.addEventListener('pointerdown', event => { dragX = event.clientX; canvas.setPointerCapture(event.pointerId); });
canvas.addEventListener('pointermove', event => {
  const rect = canvas.getBoundingClientRect(); state.crosshair = { x: event.clientX-rect.left, y: event.clientY-rect.top };
  if (dragX === null) { draw(); return; }
  const delta = event.clientX - dragX;
  if (Math.abs(delta) < state.candleWidth) return;
  panBy(Math.round(delta / state.candleWidth)); dragX = event.clientX;
});
canvas.addEventListener('pointerup', () => { dragX = null; });
canvas.addEventListener('pointercancel', () => { dragX = null; });
let renderPending = false;
function draw() { genesysPanel.observe(); if (!renderPending) { renderPending = true; requestAnimationFrame(() => { renderPending = false; renderChart(); }); } }
function renderChart() {
  const rect = canvas.getBoundingClientRect(); if (!rect.width) return;
  const dpr = devicePixelRatio || 1; const width = rect.width, height = rect.height;
  if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
  if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height);
  const left = state.tv ? 20 : 12, right = state.tv ? 128 : 88, top = 24, bottom = state.tv ? 47 : 36, plotW = width - left - right, plotH = height - top - bottom;
  const rangeCandles = state.range === 'live' ? state.candles.filter(c => c.t >= Date.now() - rangeDuration('live')) : state.candles;
  const regularCount = Math.max(4, Math.floor(plotW / state.candleWidth));
  const currentRun = state.range === 'live' && state.pan === 0 && !state.fitAll ? rangeCandles.length - recentSegmentStart(rangeCandles) : 0;
  const visibleCount = state.fitAll
    ? Math.max(4, rangeCandles.length)
    : currentRun > 0 ? Math.min(regularCount, Math.max(16, currentRun + 3)) : regularCount;
  state.pan = Math.min(state.pan, Math.max(0, rangeCandles.length - 1));
  const endIndex = Math.max(0, rangeCandles.length - state.pan);
  const sessionStart = state.range === 'live' && state.pan === 0 && !state.fitAll ? recentSegmentStart(rangeCandles) : 0;
  const candles = rangeCandles.slice(Math.max(sessionStart, Math.min(endIndex, rangeCandles.length) - visibleCount), Math.min(endIndex, rangeCandles.length));
  if (!candles.length) { ctx.fillStyle = '#65718a'; ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText(state.range === 'live' ? 'Waiting for live prices to form candles…' : state.historyMode === 'detail' ? 'No recorded detail for this period · FIT ALL for exchange overview' : 'Historical candles unavailable or loading…', width / 2, height / 2); return; }
  let min = Math.min(...candles.map(c => c.l)), max = Math.max(...candles.map(c => c.h));
  const margin = (max - min) * 0.14 || max * 0.0001; min -= margin; max += margin;
  const y = value => top + (max - value) / (max - min) * plotH;
  ctx.font = `${state.tv ? 17 : 11}px system-ui`; ctx.textAlign = 'left';
  for (let i = 0; i <= 5; i++) { const yy = top + i * plotH / 5; ctx.strokeStyle = '#202b3c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(width - right + 4, yy); ctx.stroke(); ctx.fillStyle = '#8190a8'; ctx.fillText(fmt(max - i * (max - min) / 5), width - right + 12, yy + 4); }
  const slot = plotW / Math.max(16, candles.length), leadingSpace = 0;
  const candleX = i => left + slot * (leadingSpace + i + 0.5);
  const bodyWidth = Math.max(1.5, Math.min(state.range === 'live' ? 22 : 12, slot * 0.67));
  candles.forEach((c, i) => { const x = candleX(i), color = c.c >= c.o ? '#19c99a' : '#fa637e'; ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y(c.h)); ctx.lineTo(x, y(c.l)); ctx.stroke(); const upper = y(Math.max(c.o, c.c)), lower = y(Math.min(c.o, c.c)); ctx.fillRect(x - bodyWidth / 2, upper, bodyWidth, Math.max(1.5, lower - upper)); });
  // Five positions maximum, with measured text widths and a collision guard.
  // This also prevents the final time from running into the right price axis.
  ctx.fillStyle = '#a5b6ce'; ctx.textAlign = 'center'; ctx.font = `${state.tv ? 18 : 12}px system-ui`;
  const labelCount = Math.min(5, candles.length);
  let previousRight = left - 12;
  for (let step = 0; step < labelCount; step++) {
    const i = labelCount === 1 ? 0 : Math.round(step * (candles.length - 1) / (labelCount - 1));
    const date = new Date(candles[i].t);
    const label = state.range === 'week'
      ? date.toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC', ...(state.historyMode === 'detail' ? { hour: '2-digit' } : {}) })
      : state.range === 'day'
        ? `${date.toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' })} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })}`
        : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC', ...(state.seconds < 60 ? { second: '2-digit' } : {}) });
    const textWidth = ctx.measureText(label).width;
    const x = Math.min(width - right - textWidth / 2 - 5, Math.max(left + textWidth / 2 + 5, candleX(i)));
    if (x - textWidth / 2 < previousRight + 16) continue;
    ctx.fillText(label, x, height - 14);
    previousRight = x + textWidth / 2;
  }
  if (state.range === 'live' && candles.length < 10) {
    ctx.font = `${state.tv ? 17 : 13}px system-ui`; ctx.textAlign = 'left'; ctx.fillStyle = '#94a8c4';
    ctx.fillText('Recording · history grows while connected', left + 10, top + 26);
  }
  if (state.crosshair) {
    const { x: mx, y: my } = state.crosshair;
    if (mx >= left && mx <= width-right && my >= top && my <= height-bottom) {
      const i = Math.max(0, Math.min(candles.length-1, Math.floor((mx-left)/slot)));
      const c = candles[i];
      ctx.strokeStyle = '#7a969c'; ctx.setLineDash([3,5]); ctx.beginPath(); ctx.moveTo(mx,top); ctx.lineTo(mx,height-bottom); ctx.moveTo(left,my); ctx.lineTo(width-right,my); ctx.stroke(); ctx.setLineDash([]);
      $('inspection').textContent = `${new Date(c.t).toISOString().replace('T',' ').slice(0,19)} UTC · O ${fmt(c.o)}  H ${fmt(c.h)}  L ${fmt(c.l)}  C ${fmt(c.c)}`;
    }
  }
  const last = candles.at(-1); ctx.strokeStyle = '#6485ae'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(left, y(last.c)); ctx.lineTo(width - right, y(last.c)); ctx.stroke(); ctx.setLineDash([]);
}
new ResizeObserver(draw).observe(canvas);
setInterval(() => { $('clock').textContent = new Date().toLocaleTimeString(); updateTV(); }, 1000);
try {
  const market = localStorage.getItem('aion.chart.market');
  if ([...$('market').options].some(o => o.value === market)) state.market = market;
  const seconds = Number(localStorage.getItem('aion.chart.seconds'));
  if (liveIntervals.includes(seconds)) state.seconds = seconds;
  const range = localStorage.getItem('aion.chart.range');
  if (['live', 'four', 'day', 'week'].includes(range)) state.range = range;
} catch { /* private browsing restrictions */ }
$('market').value = state.market;
document.querySelectorAll('[data-seconds]').forEach(b => b.classList.toggle('active', Number(b.dataset.seconds) === state.seconds));
let tvPreference;
try { tvPreference = localStorage.getItem('aion.chart.tv'); } catch { /* ignore */ }
setTV(tvPreference === 'on' || (tvPreference !== 'off' && window.innerWidth >= 1500 && window.innerHeight >= 700));
loadLiveSeries();
if (state.range !== 'live') loadHistory(); else showRange();
if (state.range === 'live') seedLiveInterval(state.seconds);
loadDayContext();
updateTV();
window.addEventListener('pagehide', saveLive);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveLive();
  else if (state.source === 'coinbase' && (!state.socket || state.socket.readyState === WebSocket.CLOSED)) connect();
});
connect();

canvas.addEventListener('pointerleave', () => { state.crosshair = null; $('inspection').textContent = 'Point or touch chart to inspect · timestamps in UTC'; draw(); });
$('focusMode').addEventListener('click', () => { const on = document.body.classList.toggle('focus-mode'); $('focusMode').setAttribute('aria-pressed', String(on)); requestAnimationFrame(draw); });
$('follow').addEventListener('click', () => { state.paused = !state.paused; if (!state.paused) state.pan = 0; $('follow').textContent = state.paused ? 'Resume live' : 'Pause'; draw(); });
canvas.addEventListener('wheel', event => { event.preventDefault(); $(event.deltaY > 0 ? 'zoomOut' : 'zoomIn').click(); }, { passive: false });

// Spatial focus movement for TV remotes. Select menus keep native arrow behavior.
document.addEventListener('keydown', event => {
  if (!event.key.startsWith('Arrow') || (document.activeElement === canvas && /Left|Right/.test(event.key)) || /^(SELECT|INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
  const controls = [...document.querySelectorAll('button,select,a,#chart')].filter(el => el.getClientRects().length);
  const active = document.activeElement;
  if (!controls.includes(active)) { controls[0]?.focus(); event.preventDefault(); return; }
  const r = active.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
  const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight', sign = /Right|Down/.test(event.key) ? 1 : -1;
  const choices = controls.filter(el => el !== active).map(el => { const b=el.getBoundingClientRect(), dx=b.x+b.width/2-x, dy=b.y+b.height/2-y; return {el,forward:(horizontal?dx:dy)*sign,side:Math.abs(horizontal?dy:dx)}; }).filter(c => c.forward > 1).sort((a,b)=>(a.forward+a.side*3)-(b.forward+b.side*3));
  choices[0]?.el.focus(); event.preventDefault();
});
