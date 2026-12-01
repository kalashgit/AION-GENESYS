import { clampOffset, fibLevels, freeLabelSlot, priceAtY, releaseMarkers, timeAtX, visibleBars, zoomRange } from './chart-geometry.js';

const fallback = { grid: '#e8ebed', muted: '#62686c', up: '#087c29', down: '#c5262b', text: '#121516', level: '#53616c', fib: '#3b6ea8',
  release: '#a76a08', episode: '#087c29', crosshair: '#62686c', tag: '#121516', tagText: '#ffffff', pattern: '#3b6ea8', ema: '#a76a08',
  caution: '#a76a08', vwap: '#7a3fbf', liquidity: '#0b7f86' };
const tokenNames = { grid: '--chart-grid', muted: '--chart-text', up: '--chart-up', down: '--chart-down', text: '--text', level: '--chart-level',
  fib: '--chart-fib', release: '--chart-release', episode: '--chart-episode', crosshair: '--chart-crosshair', tag: '--chart-tag', tagText: '--chart-tag-text',
  pattern: '--chart-fib', ema: '--chart-release', caution: '--chart-emerging', vwap: '--chart-vwap', liquidity: '--chart-liquidity' };
const pillPath = (ctx, x, y, w, h, r) => {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
};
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
    // 'clean' (default) draws candles, volume, the nearest auto support/resistance and the latest formation; 'full' every layer.
    this.detail = 'clean';
    this.show = { volume: true, drawings: true, patterns: true, releases: true, levels: true, profile: false, zones: false, scenarios: false,
      formations: true, vwap: false, liquidity: false };
    this.tool = 'none';       // 'none' | 'level' | 'fib' | 'trend'
    this.pendingFib = null;
    this.pendingTrend = null;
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
        '-': () => this.zoom(1), Home: () => this.resetView(), Escape: () => { this.pendingFib = null; this.pendingTrend = null; this.draw(); } };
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
    else if (this.tool === 'trend') {
      const point = { t: timeAtX(x, g), p: value };
      if (!this.pendingTrend) { this.pendingTrend = point; this.draw(); }
      else if (point.t !== this.pendingTrend.t) {
        const { t, p } = this.pendingTrend;
        this.pendingTrend = null;
        this.setDrawings([...this.drawings, { type: 'TREND', t1: t, p1: p, t2: point.t, p2: point.p }]);
      }
    } else if (this.tool === 'fib' && this.pendingFib === null) { this.pendingFib = value; this.draw(); }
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
    // Labels live in a column right of the last candle and every horizontal line stops at its edge, so no text is ever drawn over
    // candles, lines or other chart information.
    const gutter = Math.round(Math.min(190, Math.max(112, (right - left) * 0.17)));
    const gutterLeft = right - gutter;
    const plotWidth = gutterLeft - left;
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
    const structure = this.technical && this.overlays ? this.technical.structureAnalysis : null;
    const envelope = this.technical && this.show.scenarios && this.offset === 0 && this.technical.scenarios?.envelope?.status === 'OK'
      ? this.technical.scenarios.envelope : null;
    const projected = envelope && envelope.anchorTime === bars.at(-1).start_ts ? envelope.points : [];
    const min = Math.min(...bars.map(b => b.low), ...projected.map(p => p.p10));
    const max = Math.max(...bars.map(b => b.high), ...projected.map(p => p.p90));
    const padding = Math.max((max - min) * .13, max * .0001);
    const floor = min - padding, ceiling = max + padding;
    const firstTime = bars[0].start_ts + interval;
    const lastTime = bars.at(-1).start_ts + interval;
    const span = Math.max(interval, lastTime - firstTime + interval) + projected.length * interval;
    const xAt = seconds => left + ((seconds - firstTime + interval / 2) / span) * plotWidth;
    const yAt = value => top + (ceiling - value) / (ceiling - floor) * (bottom - top);
    const candleWidth = Math.max(1, Math.min(9, plotWidth * interval * 2 / (3 * span)));
    this.geometry = { left, right, top, bottom, floor, ceiling, barSpacing: Math.max(1, plotWidth * interval / span), plotWidth, span, firstTime, interval, gutterLeft };
    // Gutter labels: wrapped at ' · ', truncated to the column, stacked at their price (nearest free slot) and never over the current
    // price line; a label with no free slot is not drawn and is counted in the chart's accessible description.
    const blocks = [], lineH = 12, textW = gutter - 10, textX = gutterLeft + 5;
    const latestBand = yAt(bars.at(-1).close);
    blocks.push({ top: latestBand - 9, bottom: latestBand + 9 });
    const fit = text => { let out = text; while (out.length > 1 && ctx.measureText(out).width > textW) out = `${out.slice(0, -2)}…`; return out; };
    this.hiddenLabels = 0;
    this.wideTags = textW >= 118; // wide column: 'Resistance', narrow column: 'R'
    // Horizontal lines a pattern name must not sit on (levels, POC, the price line, user levels).
    const hLines = [latestBand];
    this.noteLine = y => { if (Number.isFinite(y)) hLines.push(y); };
    for (const drawing of this.show.drawings ? this.drawings : []) {
      if (drawing.type === 'LEVEL') hLines.push(yAt(drawing.price));
      else if (drawing.type === 'FIB') for (const level of fibLevels(drawing.from, drawing.to)) hLines.push(yAt(level.price));
    }
    // A pattern's name goes above the pattern, in the free space over the candles it spans: higher than every candle high in its
    // width and than the pattern's own top (topY), clear of horizontal lines and of other names. No room: false, and the caller
    // falls back to the label column. Drawn before the candles, which it never overlaps.
    const names = [];
    this.placeAbove = (text, { x1, x2, topY, color }) => {
      const w = ctx.measureText(text).width + 12, h = 16;
      const x = Math.max(left + 2, Math.min(gutterLeft - w - 2, (x1 + x2) / 2 - w / 2));
      let highest = topY;
      for (const bar of bars) { const bx = xAt(bar.start_ts + interval); if (bx >= x - 5 && bx <= x + w + 5) highest = Math.min(highest, yAt(bar.high)); }
      let boxTop = highest - 14 - h;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const line = hLines.find(y => y >= boxTop - 3 && y <= boxTop + h + 3);
        const other = names.find(n => x < n.x2 && n.x1 < x + w && boxTop < n.bottom + 2 && n.top < boxTop + h + 2);
        if (!line && !other) break;
        boxTop = (line !== undefined ? line : other.top) - 4 - h;
        if (attempt === 9) return false;
      }
      if (boxTop < top) return false;
      names.push({ x1: x, x2: x + w, top: boxTop, bottom: boxTop + h });
      ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fillRect(x - 1, boxTop - 1, w + 2, h + 2); ctx.restore();
      pillPath(ctx, x, boxTop, w, h, 4); ctx.fillStyle = color; ctx.globalAlpha = 0.14; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = color; ctx.fillText(text, x + 6, boxTop + 12);
      return true;
    };
    // style 'solid': dark tag with light text (levels, POC); 'soft': tinted tag with coloured text (formations, zones, others).
    this.placeLabel = (text, _x, y, color, style = 'soft') => {
      const lines = text.replace(' (', ' · (').split(' · ').map(fit), heightPx = lines.length * lineH + 4, lineY = y + 3;
      const topPx = freeLabelSlot(blocks, { want: lineY - heightPx / 2, heightPx, top, bottom, lineHeight: 6, tries: 31 });
      if (topPx === null) { this.hiddenLabels += 1; return false; }
      blocks.push({ top: topPx, bottom: topPx + heightPx });
      ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fillRect(gutterLeft + 1, topPx - 1, gutter - 2, heightPx + 2); ctx.restore();
      if (Math.abs(topPx + heightPx / 2 - lineY) > 3) { ctx.strokeStyle = color; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(gutterLeft - 2, lineY); ctx.lineTo(gutterLeft + 3, topPx + heightPx / 2); ctx.stroke(); ctx.globalAlpha = 1; }
      pillPath(ctx, gutterLeft + 3, topPx, gutter - 8, heightPx, 4);
      if (style === 'solid') { ctx.fillStyle = colors.tag; ctx.fill(); ctx.fillStyle = colors.tagText; }
      else { ctx.fillStyle = color; ctx.globalAlpha = 0.14; ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = color; }
      lines.forEach((line, i) => ctx.fillText(line, textX, topPx + 12 + i * lineH));
      return true;
    };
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
    const structureView = { ctx, colors, bars, left, right, gutterLeft, top, bottom, xAt, yAt, floor, ceiling, interval, projected };
    // The projection note is an honesty label: it is placed first so no other label can take its slot.
    if (projected.length) this.placeLabel('PROJECTION · past dispersion · NOT A FORECAST', 0, top + 11, colors.muted);
    if (structure?.status === 'OK') this.drawStructure(structure, structureView);
    if (this.technical) this.drawIntelligence(structureView);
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
    const tag = (y, text, color) => this.placeLabel(text, 0, y - 3, color, 'solid');
    for (const drawing of this.show.drawings ? this.drawings : []) {
      if (drawing.type === 'LEVEL' && inView(drawing.price)) {
        const y = yAt(drawing.price);
        ctx.strokeStyle = colors.level; ctx.setLineDash([6, 3]);
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(gutterLeft, y); ctx.stroke(); ctx.setLineDash([]);
        tag(y, `S/R ${price(drawing.price)}`, colors.level);
      } else if (drawing.type === 'TREND') {
        const [a, b] = drawing.t1 < drawing.t2 ? [[drawing.t1, drawing.p1], [drawing.t2, drawing.p2]] : [[drawing.t2, drawing.p2], [drawing.t1, drawing.p1]];
        const x1 = xAt(a[0]), x2 = xAt(b[0]), y1 = yAt(a[1]), y2 = yAt(b[1]);
        ctx.save(); ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
        ctx.strokeStyle = colors.level; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        const slope = (y2 - y1) / (x2 - x1);
        ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(right, y2 + slope * (right - x2)); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      } else if (drawing.type === 'FIB') {
        for (const level of fibLevels(drawing.from, drawing.to)) {
          if (!inView(level.price)) continue;
          const y = yAt(level.price);
          ctx.strokeStyle = colors.fib; ctx.globalAlpha = level.ratio === 0 || level.ratio === 1 ? 0.9 : 0.55;
          ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(gutterLeft, y); ctx.stroke(); ctx.globalAlpha = 1;
          tag(y, `${(level.ratio * 100).toFixed(1)}% ${price(level.price)}`, colors.fib);
        }
      }
    }
    if (this.pendingTrend && inView(this.pendingTrend.p)) {
      ctx.fillStyle = colors.level; ctx.beginPath(); ctx.arc(xAt(this.pendingTrend.t), yAt(this.pendingTrend.p), 3, 0, 2 * Math.PI); ctx.fill();
      tag(yAt(this.pendingTrend.p), 'TREND ANCHOR · select second point', colors.level);
    }
    if (this.pendingFib !== null && inView(this.pendingFib)) {
      const y = yAt(this.pendingFib);
      ctx.strokeStyle = colors.fib; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(gutterLeft, y); ctx.stroke(); ctx.setLineDash([]);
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
    if (projected.length) this.drawProjection(projected, this.technical.scenarios, structureView);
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
    const structureNote = structure?.status === 'OK' ? ` Structure: ${structure.levels.levels?.length ?? 0} auto level(s), ${structure.zones.filter(z => z.status !== 'BROKEN').length} zone(s)${structure.profile.status === 'OK' ? `, POC ${price(structure.profile.poc)}` : ''}.` : '';
    const projectionNote = projected.length ? ` ${projected.length} projected step(s) of past move dispersion are drawn right of the last candle; they are not candles or a forecast.` : '';
    canvas.setAttribute('aria-label', `${this.symbol}: ${bars.length} closed candles${this.offset ? `, panned ${this.offset} bars back` : ''}. Latest visible close ${price(latest.close)} at ${labelTime(latest.start_ts + interval)} UTC. ${this.overlays ? 'Active episodes are shaded from detection time.' : 'Episode overlays are hidden.'} ${this.drawings.length} drawing(s). ${this.markers.length} official release marker(s) in view${this.markers.some(marker => marker.late) ? `, ${this.markers.filter(marker => marker.late).length} late intake` : ''}. Arrow keys pan, plus and minus zoom, Home returns to the latest bar.${structureNote}${projectionNote}${this.hiddenLabels ? ` ${this.hiddenLabels} label(s) left out for lack of space.` : ''}`);
  }

  drawStructure(structure, { ctx, colors, bars, left, gutterLeft, xAt, yAt, floor, ceiling, interval, projected }) {
    const inView = value => value >= floor && value <= ceiling;
    const edge = projected.length ? xAt(bars.at(-1).start_ts + interval) : gutterLeft;
    const label = (y, text, color, style) => this.placeLabel(text, left + 4, y - 3, color, style);
    const profile = structure.profile;
    if (this.show.profile && profile?.status === 'OK') {
      const hi = yAt(Math.min(profile.valueAreaHigh, ceiling)), lo = yAt(Math.max(profile.valueAreaLow, floor));
      ctx.fillStyle = colors.level; ctx.globalAlpha = 0.06; ctx.fillRect(left, hi, edge - left, lo - hi); ctx.globalAlpha = 1;
      if (inView(profile.poc)) {
        const y = yAt(profile.poc);
        ctx.strokeStyle = colors.level; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(edge, y); ctx.stroke(); ctx.lineWidth = 1;
        this.noteLine(y);
        const whole = value => (value >= 1000 ? Math.round(value).toLocaleString('en-US') : price(value));
        label(y, `Most traded ${price(profile.poc)} · Value area ${whole(profile.valueAreaLow)}–${whole(profile.valueAreaHigh)}`, colors.level, 'solid');
      }
      // Horizontal profile histogram on the left edge, scaled to the largest bin.
      const peak = Math.max(...profile.bins.map(b => b.share));
      ctx.fillStyle = colors.level; ctx.globalAlpha = 0.18;
      for (const bin of profile.bins) {
        if (!inView(bin.low) && !inView(bin.high)) continue;
        const y1 = yAt(Math.min(bin.high, ceiling)), y2 = yAt(Math.max(bin.low, floor));
        ctx.fillRect(left, y1, 60 * bin.share / peak, Math.max(1, y2 - y1 - 1));
      }
      ctx.globalAlpha = 1;
    }
    if (this.show.zones) for (const zone of structure.zones.filter(z => z.status !== 'BROKEN')) {
      if (!inView(zone.low) && !inView(zone.high)) continue;
      const x = Math.max(left, xAt(zone.baseFrom + interval) - 4), y1 = yAt(Math.min(zone.high, ceiling)), y2 = yAt(Math.max(zone.low, floor));
      const color = zone.kind === 'DEMAND' ? colors.up : colors.down;
      ctx.fillStyle = color; ctx.globalAlpha = 0.08; ctx.fillRect(x, y1, edge - x, Math.max(2, y2 - y1)); ctx.globalAlpha = 1;
      ctx.strokeStyle = color; ctx.globalAlpha = 0.5; ctx.strokeRect(x, y1, edge - x, Math.max(2, y2 - y1)); ctx.globalAlpha = 1;
      this.placeLabel(`${zone.kind === 'DEMAND' ? 'Demand' : 'Supply'} zone · ${price(zone.low)}–${price(zone.high)} · ${zone.status.toLowerCase()}`, Math.min(x + 4, edge - 110), (y1 + y2) / 2 - 3, color);
    }
    const allLevels = structure.levels.levels ?? [], lastClose = bars.at(-1).close;
    const nearest = list => [...list].sort((a, b) => Math.abs(a.price - lastClose) - Math.abs(b.price - lastClose)).slice(0, 2);
    const levels = this.detail === 'full' ? allLevels : [...nearest(allLevels.filter(l => l.price <= lastClose)), ...nearest(allLevels.filter(l => l.price > lastClose))];
    if (this.show.levels) for (const level of levels) {
      if (!inView(level.price)) continue;
      const y = yAt(level.price);
      ctx.strokeStyle = colors.level; ctx.setLineDash([1, 3]); ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(edge, y); ctx.stroke(); ctx.setLineDash([]);
      this.noteLine(y);
      const word = this.wideTags ? (level.role === 'SUPPORT' ? 'Support' : 'Resistance') : (level.role === 'SUPPORT' ? 'S' : 'R');
      this.placeLabel(`${word} ${price(level.price)}`, edge - 92, y - 3, colors.level, 'solid');
    }
    const liveSetups = (structure.setups ?? []).filter(setup => ['PENDING', 'CONFIRMED'].includes(setup.state));
    // Clean: one label per structure. A pending setup of a formation that is already labelled as completed or emerging is that same
    // structure and is not drawn twice.
    const labelled = new Set([...(this.technical?.patterns ?? []).filter(p => p.engine === 'GENESIS_STRUCTURE').map(p => p.name),
      ...(this.technical?.structurePatterns?.emerging ?? []).map(f => f.name)]);
    const setups = this.detail === 'full' ? liveSetups
      : [...liveSetups].filter(setup => !labelled.has(setup.name)).sort((a, b) => b.time - a.time).slice(0, 1);
    if (this.show.patterns) for (const setup of setups) {
      const x = xAt(setup.time + interval);
      if (x < left || x > edge) continue;
      for (const [value, dash] of [[setup.triggerLevel, []], [setup.invalidationLevel, [4, 3]]]) {
        if (!inView(value)) continue;
        const y = yAt(value);
        ctx.strokeStyle = colors.pattern; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(Math.min(edge, x + 60), y); ctx.stroke(); ctx.setLineDash([]);
      }
      this.placeLabel(setup.state === 'PENDING' ? `${setup.name} · pending ${setup.barsRemaining}` : `${setup.name} · confirmed`, Math.min(x + 4, edge - 120), yAt(setup.triggerLevel) - 4, colors.pattern);
    }
  }

  // Formations (completed: solid, by implication; emerging: dashed caution), session VWAP with its 1-sigma band and
  // equal-highs/lows liquidity. Geometry comes from the engines; nothing here is a forecast.
  drawIntelligence({ ctx, colors, bars, left, gutterLeft, xAt, yAt, floor, ceiling, interval, projected }) {
    const technical = this.technical;
    const first = bars[0].start_ts, last = bars.at(-1).start_ts;
    const edge = projected.length ? xAt(last + interval) : gutterLeft;
    const clampX = x => Math.max(left, Math.min(edge, x));
    const inView = value => value >= floor && value <= ceiling;
    const segment = (line, color, dash) => {
      if (line.to.time < first || line.from.time > last + interval) return null;
      const x1 = clampX(xAt(line.from.time + interval)), x2 = clampX(xAt(line.to.time + interval));
      const y1 = yAt(Math.min(ceiling, Math.max(floor, line.from.price))), y2 = yAt(Math.min(ceiling, Math.max(floor, line.to.price)));
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      return { x: x2, y: y2 };
    };
    // Horizontal extent and highest point of a pattern's lines as drawn (clamped to the view), for placing its name above it.
    const spanOf = lines => {
      const xs = lines.flatMap(line => [line.from, line.to]).map(point => clampX(xAt(point.time + interval)));
      const ys = lines.flatMap(line => [line.from, line.to]).map(point => yAt(Math.min(ceiling, Math.max(floor, point.price))));
      return { x1: Math.min(...xs), x2: Math.max(...xs), topY: Math.min(...ys) };
    };
    if (this.show.formations) {
      // The three most recent distinct completed structures (repeats of one pattern would bury the chart).
      const seen = new Set();
      const completed = (technical.patterns ?? []).filter(p => p.engine === 'GENESIS_STRUCTURE' && p.lines?.length && p.time >= first)
        .filter(p => !seen.has(p.key) && seen.add(p.key)).slice(0, this.detail === 'full' ? 3 : 1);
      for (const pattern of completed) {
        const color = pattern.direction === 'BULLISH' ? colors.up : pattern.direction === 'BEARISH' ? colors.down : colors.pattern;
        let end = null;
        for (const line of pattern.lines) end = segment(line, color, []) ?? end;
        const name = `${pattern.name} · completed`;
        if (end && !this.placeAbove(name, { ...spanOf(pattern.lines), color })) this.placeLabel(name, Math.min(end.x + 4, edge - 150), end.y - 4, color);
      }
      for (const formation of (technical.structurePatterns?.emerging ?? []).slice(0, this.detail === 'full' ? 8 : 1)) {
        let end = null;
        for (const line of formation.lines ?? []) end = segment(line, colors.caution, [6, 4]) ?? end;
        const name = `${formation.name} (emerging)`;
        if (end && formation.lines?.length && !this.placeAbove(name, { ...spanOf(formation.lines), color: colors.caution })) this.placeLabel(name, Math.min(end.x + 4, edge - 150), end.y + 12, colors.caution);
      }
    }
    const vwap = technical.intelligence?.vwap;
    if (this.show.vwap && vwap?.status === 'OK' && vwap.series?.length) {
      const points = vwap.series.filter(p => p.time >= first && p.time <= last);
      for (const [key, dash, alpha] of [['vwap', [], 0.9], ['upper', [2, 3], 0.5], ['lower', [2, 3], 0.5]]) {
        ctx.strokeStyle = colors.vwap; ctx.globalAlpha = alpha; ctx.setLineDash(dash); ctx.beginPath();
        let started = false, previous = null;
        for (const point of points) {
          const x = xAt(point.time + interval), y = yAt(point[key]);
          if (!inView(point[key])) { started = false; continue; }
          // A new session anchor restarts the line: the reset is not a price move.
          if (started && previous && point.time - previous.time === interval && point.anchor === previous.anchor) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          started = true; previous = point;
        }
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      const lastPoint = points.at(-1);
      if (lastPoint && inView(lastPoint.vwap)) this.placeLabel(`VWAP ${price(lastPoint.vwap)}`, edge - 92, yAt(lastPoint.vwap) - 3, colors.vwap);
    }
    // Plausible stop clusters (day highs/lows, round numbers): faint full-width lines, labelled, never observed orders.
    if (this.show.liquidity) for (const level of (technical.intelligence?.stopClusters?.levels ?? []).slice(0, 6)) {
      if (!inView(level.price)) continue;
      const y = yAt(level.price);
      ctx.globalAlpha = 0.55; ctx.strokeStyle = colors.liquidity; ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.moveTo(clampX(xAt(first)), y); ctx.lineTo(edge, y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      this.placeLabel(`${level.label} ${price(level.price)}`, edge - 150, y - 3, colors.liquidity);
    }
    // Resting pools and sweeps only: a pool closed through is no longer resting liquidity.
    if (this.show.liquidity) for (const pool of (technical.intelligence?.liquidity?.pools ?? []).filter(p => p.status !== 'BROKEN').slice(0, 4)) {
      if (!inView(pool.level)) continue;
      const y = yAt(pool.level), x = clampX(xAt(pool.formedAt + interval) - 40);
      ctx.strokeStyle = colors.liquidity; ctx.setLineDash([1, 2]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(edge, y); ctx.stroke(); ctx.setLineDash([]);
      this.placeLabel(`${pool.side === 'EQUAL_HIGHS' ? 'Equal highs' : 'Equal lows'} · ${pool.status.toLowerCase()}`, Math.min(x + 4, edge - 140), y - 3, colors.liquidity);
      if (pool.status === 'SWEPT' && pool.eventAt >= first) {
        const sx = xAt(pool.eventAt + interval);
        ctx.strokeStyle = colors.liquidity; ctx.beginPath(); ctx.moveTo(sx - 4, y - 4); ctx.lineTo(sx + 4, y + 4); ctx.moveTo(sx + 4, y - 4); ctx.lineTo(sx - 4, y + 4); ctx.stroke();
      }
    }
  }

  // Projection area: hatched separator, dashed past-dispersion band and conditional levels. Never candle-shaped.
  drawProjection(points, scenarios, { ctx, colors, bars, gutterLeft, top, bottom, xAt, yAt, floor, ceiling, interval }) {
    const start = xAt(bars.at(-1).start_ts + interval);
    ctx.fillStyle = colors.muted; ctx.globalAlpha = 0.05; ctx.fillRect(start, top, gutterLeft - start, bottom - top); ctx.globalAlpha = 1;
    ctx.strokeStyle = colors.muted; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(start, top); ctx.lineTo(start, bottom); ctx.stroke(); ctx.setLineDash([]);
    const anchor = bars.at(-1).close;
    const path = key => [[start, yAt(anchor)], ...points.map(p => [xAt(p.time + interval), yAt(p[key])])];
    ctx.strokeStyle = colors.crosshair; ctx.setLineDash([5, 4]);
    for (const key of ['p10', 'p50', 'p90']) {
      ctx.globalAlpha = key === 'p50' ? 0.8 : 0.5; ctx.beginPath();
      path(key).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.setLineDash([]);
    for (const scenario of scenarios.scenarios ?? []) {
      if (scenario.level < floor || scenario.level > ceiling) continue;
      const y = yAt(scenario.level);
      ctx.strokeStyle = scenario.kind.includes('INVALIDATION') || scenario.kind.startsWith('DOWNSIDE') ? colors.down : colors.up;
      ctx.globalAlpha = 0.6; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(start, y); ctx.lineTo(gutterLeft, y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
}
