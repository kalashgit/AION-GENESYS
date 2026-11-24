import { clampOffset, fibLevels, priceAtY, releaseMarkers, visibleBars, zoomRange } from './chart-geometry.js';

const fallback = { grid: '#e8ebed', muted: '#62686c', up: '#087c29', down: '#c5262b', text: '#121516', level: '#53616c', fib: '#3b6ea8',
  release: '#a76a08', episode: '#087c29', crosshair: '#62686c', tag: '#121516', tagText: '#ffffff', pattern: '#3b6ea8', ema: '#a76a08' };
const tokenNames = { grid: '--chart-grid', muted: '--chart-text', up: '--chart-up', down: '--chart-down', text: '--text', level: '--chart-level',
  fib: '--chart-fib', release: '--chart-release', episode: '--chart-episode', crosshair: '--chart-crosshair', tag: '--chart-tag', tagText: '--chart-tag-text',
  pattern: '--chart-fib', ema: '--chart-release' };
const price = value => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const time = seconds => new Date(seconds * 1000).toLocaleTimeString('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });

export class PriceChart {
  constructor(canvas, readout) {
    this.canvas = canvas;
    this.readout = readout;
    this.bars = [];
    this.interval = 60;
    this.symbol = 'BTC USD';
    this.volumeUnit = 'BTC';
    this.technical = null;
    this.episodes = [];
    this.range = 180;
    this.style = 'candles';
    this.overlays = true;
    this.pointer = null;
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(canvas);
    this.offset = 0;          // closed bars hidden to the right (pan)
    this.drawings = [];       // [{ type: 'LEVEL', price } | { type: 'FIB', from, to }]
    this.releases = [];       // official release rows (published_at, recorded_at, source_id, summary)
    this.markers = [];
    this.show = { volume: true, drawings: true, patterns: true, releases: true };
    this.tool = 'none';       // 'none' | 'level' | 'fib'
    this.pendingFib = null;
    this.onDrawingsChange = null;
    this.onViewChange = null;
    this.geometry = null;
    this.drag = null;
    canvas.tabIndex = 0;
    const point = event => ({ x: event.clientX - canvas.getBoundingClientRect().left, y: event.clientY - canvas.getBoundingClientRect().top });
    canvas.addEventListener('pointerdown', event => {
      this.drag = { start: point(event), offset: this.offset, moved: false };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      this.pointer = point(event);
      if (this.drag && this.geometry) {
        const dx = this.pointer.x - this.drag.start.x;
        if (Math.abs(dx) > 4) this.drag.moved = true;
        if (this.drag.moved && this.tool === 'none') {
          this.offset = clampOffset(this.drag.offset + dx / this.geometry.barSpacing, this.bars.length);
          this.onViewChange?.();
        }
      }
      this.draw();
    });
    canvas.addEventListener('pointerup', event => {
      const drag = this.drag;
      this.drag = null;
      if (drag && !drag.moved && this.tool !== 'none') this.place(point(event));
    });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; this.draw(); });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      this.zoom(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    canvas.addEventListener('keydown', event => {
      const step = Math.max(1, Math.round(this.range / 10));
      const actions = { ArrowLeft: () => this.pan(step), ArrowRight: () => this.pan(-step), '+': () => this.zoom(-1), '=': () => this.zoom(-1),
        '-': () => this.zoom(1), Home: () => this.resetView(), Escape: () => { this.pendingFib = null; this.draw(); } };
      if (!actions[event.key]) return;
      event.preventDefault();
      actions[event.key]();
    });
  }

  zoom(direction) {
    this.range = zoomRange(this.range, direction);
    this.onViewChange?.();
    this.draw();
  }

  pan(bars) {
    this.offset = clampOffset(this.offset + bars, this.bars.length);
    this.onViewChange?.();
    this.draw();
  }

  resetView() {
    this.offset = 0;
    this.onViewChange?.();
    this.draw();
  }

  place({ x, y }) {
    const g = this.geometry;
    if (!g || x < g.left || x > g.right || y < g.top || y > g.bottom) return;
    const value = Number(priceAtY(y, g).toPrecision(10));
    if (this.tool === 'level') this.setDrawings([...this.drawings, { type: 'LEVEL', price: value }]);
    else if (this.tool === 'fib' && this.pendingFib === null) { this.pendingFib = value; this.draw(); }
    else if (this.tool === 'fib' && value !== this.pendingFib) {
      const from = this.pendingFib;
      this.pendingFib = null;
      this.setDrawings([...this.drawings, { type: 'FIB', from, to: value }]);
    }
  }

  setReleases(events) {
    this.releases = events ?? [];
    this.draw();
  }

  setDrawings(drawings, notify = true) {
    this.drawings = drawings;
    if (notify) this.onDrawingsChange?.(drawings);
    this.draw();
  }

  setData(bars, episodes, { interval = 60, symbol = 'BTC USD', volumeUnit = 'BTC' } = {}) {
    this.bars = bars; this.episodes = episodes; this.interval = interval; this.symbol = symbol; this.volumeUnit = volumeUnit;
    this.draw();
  }

  palette() {
    const style = getComputedStyle(this.canvas);
    return Object.fromEntries(Object.entries(tokenNames).map(([key, token]) => [key, style.getPropertyValue(token).trim() || fallback[key]]));
  }

  draw() {
    const { canvas, interval } = this;
    const colors = this.palette();
    const labelTime = interval >= 3600 ? seconds => new Date(seconds * 1000).toISOString().slice(5, 16).replace('T', ' ') : time;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.font = '11px ui-monospace, monospace';
    const left = 12, right = width - 77, top = 20, bottom = height - 87, axisBottom = height - 25;
    const plotWidth = right - left;
    this.offset = clampOffset(this.offset, this.bars.length);
    const bars = visibleBars(this.bars, this.range, interval, this.offset);
    for (let i = 0; i <= 5; i++) {
      const y = top + (bottom - top) * i / 5;
      ctx.strokeStyle = colors.grid;
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
    }
    if (!bars.length) {
      this.readout.textContent = 'Waiting for closed candles…';
      canvas.setAttribute('aria-label', `${this.symbol}: no closed candles available`);
      return;
    }
    const min = Math.min(...bars.map(b => b.low));
    const max = Math.max(...bars.map(b => b.high));
    const padding = Math.max((max - min) * .13, max * .0001);
    const floor = min - padding, ceiling = max + padding;
    const firstTime = bars[0].start_ts + interval;
    const lastTime = bars.at(-1).start_ts + interval;
    const span = Math.max(interval, lastTime - firstTime + interval);
    const xAt = seconds => left + ((seconds - firstTime + interval / 2) / span) * plotWidth;
    const yAt = value => top + (ceiling - value) / (ceiling - floor) * (bottom - top);
    const candleWidth = Math.max(1, Math.min(9, plotWidth * interval * 2 / (3 * span)));
    this.geometry = { left, right, top, bottom, floor, ceiling, barSpacing: Math.max(1, plotWidth * interval / span) };
    for (let i = 0; i <= 5; i++) {
      const y = top + (bottom - top) * i / 5;
      ctx.fillStyle = colors.muted;
      ctx.fillText(price(ceiling - (ceiling - floor) * i / 5), right + 9, y + 3);
    }
    const ticks = plotWidth < 400 ? 2 : 4;
    for (let i = 0; i <= ticks; i++) {
      const x = left + plotWidth * i / ticks;
      ctx.strokeStyle = colors.grid;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, axisBottom); ctx.stroke();
      ctx.fillStyle = colors.muted;
      ctx.fillText(labelTime(firstTime + (lastTime - firstTime) * i / ticks), Math.min(x, right - 30), height - 8);
    }
    if (this.overlays) for (const episode of this.episodes.filter(e => e.status === 'active')) {
      const start = Math.max(left, xAt(Date.parse(episode.observed_at) / 1000));
      if (start > right) continue;
      ctx.fillStyle = colors.episode; ctx.globalAlpha = 0.07;
      ctx.fillRect(start, top, Math.max(3, right - start), bottom - top); ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.episode;
      ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(start, top); ctx.lineTo(start, bottom); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = colors.episode;
      ctx.fillText('EPISODE ACTIVE', Math.min(start + 6, right - 90), 11);
    }
    const maxVolume = Math.max(...bars.map(b => b.volume), 1);
    let previous;
    for (const bar of bars) {
      const x = xAt(bar.start_ts + interval);
      const color = bar.close >= bar.open ? colors.up : colors.down;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      if (this.style === 'candles') {
        ctx.beginPath(); ctx.moveTo(x, yAt(bar.high)); ctx.lineTo(x, yAt(bar.low)); ctx.stroke();
        ctx.fillRect(x - candleWidth / 2, Math.min(yAt(bar.open), yAt(bar.close)), candleWidth, Math.max(1, Math.abs(yAt(bar.open) - yAt(bar.close))));
      } else if (previous && bar.start_ts - previous.start_ts === interval) {
        ctx.strokeStyle = colors.up;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(xAt(previous.start_ts + interval), yAt(previous.close)); ctx.lineTo(x, yAt(bar.close)); ctx.stroke();
        ctx.lineWidth = 1;
      }
      if (this.show.volume) {
      ctx.globalAlpha = .25;
      const volumeHeight = bar.volume / maxVolume * 40;
      ctx.fillRect(x - candleWidth / 2, axisBottom - volumeHeight, candleWidth, volumeHeight);
      ctx.globalAlpha = 1;
      }
      previous = bar;
    }
    ctx.fillStyle = colors.muted;
    if (this.show.volume) ctx.fillText(this.volumeUnit ? `VOL · ${this.volumeUnit}` : 'VOL · PROVIDER', left + 3, bottom + 19);
    ctx.fillText('UTC', right + 9, height - 8);
    if (this.technical && this.overlays && this.show.patterns) {
      const signals = new Set(this.technical.patterns.map(pattern => pattern.time));
      ctx.fillStyle = colors.pattern;
      for (const bar of bars) {
        if (!signals.has(bar.start_ts)) continue;
        const x = xAt(bar.start_ts + interval), y = yAt(bar.high) - 7;
        ctx.beginPath(); ctx.arc(x, y, 2, 0, 2 * Math.PI); ctx.fill();
      }
      for (const [indicator, color] of [['SMA5', colors.pattern], ['EMA5', colors.ema]]) {
        ctx.strokeStyle = color;
        let started = false;
        ctx.beginPath();
        for (const item of this.technical.incremental) {
          const value = item[indicator];
          if (value === null || item.time < bars[0].start_ts || item.time > bars.at(-1).start_ts) continue;
          const x = xAt(item.time + interval), y = yAt(value);
          if (started) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
          started = true;
        }
        ctx.stroke();
      }
    }
    const inView = value => value >= floor && value <= ceiling;
    const tag = (y, text, color) => { ctx.fillStyle = color; ctx.fillText(text, right - ctx.measureText(text).width - 4, y - 3); };
    for (const drawing of this.show.drawings ? this.drawings : []) {
      if (drawing.type === 'LEVEL' && inView(drawing.price)) {
        const y = yAt(drawing.price);
        ctx.strokeStyle = colors.level; ctx.setLineDash([6, 3]);
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); ctx.setLineDash([]);
        tag(y, `S/R ${price(drawing.price)}`, colors.level);
      } else if (drawing.type === 'FIB') {
        for (const level of fibLevels(drawing.from, drawing.to)) {
          if (!inView(level.price)) continue;
          const y = yAt(level.price);
          ctx.strokeStyle = colors.fib; ctx.globalAlpha = level.ratio === 0 || level.ratio === 1 ? 0.9 : 0.55;
          ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); ctx.globalAlpha = 1;
          tag(y, `${(level.ratio * 100).toFixed(1)}% ${price(level.price)}`, colors.fib);
        }
      }
    }
    if (this.pendingFib !== null && inView(this.pendingFib)) {
      const y = yAt(this.pendingFib);
      ctx.strokeStyle = colors.fib; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); ctx.setLineDash([]);
      tag(y, 'FIB ANCHOR · select second point', colors.fib);
    }
    const markers = this.show.releases ? releaseMarkers(this.releases, bars[0].start_ts, bars.at(-1).start_ts + interval) : [];
    let lastLabelX = -Infinity, row = 0;
    for (const marker of markers) {
      const x = xAt(marker.atSec);
      if (x < left || x > right) continue;
      ctx.strokeStyle = colors.release; ctx.globalAlpha = 0.55; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(x, top + 2); ctx.lineTo(x + 4, top + 6); ctx.lineTo(x, top + 10); ctx.lineTo(x - 4, top + 6); ctx.closePath();
      if (marker.late) { ctx.strokeStyle = colors.release; ctx.stroke(); } else { ctx.fillStyle = colors.release; ctx.fill(); }
      row = x - lastLabelX < 34 ? (row + 1) % 3 : 0;
      lastLabelX = x;
      ctx.fillStyle = colors.release; ctx.fillText(marker.code, Math.min(x + 6, right - 22), top + 9 + row * 10);
    }
    this.markers = markers.map(marker => ({ ...marker, x: xAt(marker.atSec) }));
    if (this.offset > 0) { ctx.fillStyle = colors.muted; ctx.fillText(`◀ PANNED ${this.offset} BARS · HOME TO RETURN`, left + 3, top - 8); }
    const latest = bars.at(-1);
    const latestY = yAt(latest.close);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = colors.level;
    ctx.beginPath(); ctx.moveTo(left, latestY); ctx.lineTo(right, latestY); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = latest.close >= latest.open ? colors.up : colors.down; ctx.fillRect(right + 4, latestY - 8, 72, 17);
    ctx.fillStyle = colors.tagText; ctx.fillText(price(latest.close), right + 8, latestY + 3);
    let focused = latest;
    if (this.pointer && this.pointer.x >= left && this.pointer.x <= right && this.pointer.y >= top && this.pointer.y <= axisBottom) {
      focused = bars.reduce((best, bar) => Math.abs(xAt(bar.start_ts + interval) - this.pointer.x) < Math.abs(xAt(best.start_ts + interval) - this.pointer.x) ? bar : best);
      const x = xAt(focused.start_ts + interval);
      ctx.strokeStyle = colors.crosshair; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, axisBottom); ctx.moveTo(left, this.pointer.y); ctx.lineTo(right, this.pointer.y); ctx.stroke(); ctx.setLineDash([]);
      if (this.pointer.y <= bottom) {
        const pointerPrice = price(priceAtY(this.pointer.y, this.geometry));
        ctx.fillStyle = colors.tag; ctx.fillRect(right + 4, this.pointer.y - 8, 72, 17);
        ctx.fillStyle = colors.tagText; ctx.fillText(pointerPrice, right + 8, this.pointer.y + 3);
      }
    }
    const nearRelease = this.pointer && this.markers.find(marker => Math.abs(marker.x - this.pointer.x) <= 6 && this.pointer.y >= top && this.pointer.y <= bottom);
    if (nearRelease) {
      const known = new Date(nearRelease.receivedSec * 1000).toISOString().slice(11, 16);
      this.readout.textContent = `${nearRelease.code} RELEASE · published ${labelTime(nearRelease.atSec)} UTC · first received ${known} UTC${nearRelease.late ? ' (LATE INTAKE — not known at the marked time)' : ''} · ${nearRelease.title}`;
    } else this.readout.textContent = `${labelTime(focused.start_ts)} UTC   O ${price(focused.open)}   H ${price(focused.high)}   L ${price(focused.low)}   C ${price(focused.close)}   VOL ${focused.volume == null ? '—' : focused.volume.toFixed(3)} ${this.volumeUnit}`;
    canvas.setAttribute('aria-label', `${this.symbol}: ${bars.length} closed candles${this.offset ? `, panned ${this.offset} bars back` : ''}. Latest visible close ${price(latest.close)} at ${labelTime(latest.start_ts + interval)} UTC. ${this.overlays ? 'Active episodes are shaded from detection time.' : 'Episode overlays are hidden.'} ${this.drawings.length} drawing(s). ${this.markers.length} official release marker(s) in view${this.markers.some(marker => marker.late) ? `, ${this.markers.filter(marker => marker.late).length} late intake` : ''}. Arrow keys pan, plus and minus zoom, Home returns to the latest bar.`);
  }
}
