const colors = { grid: '#1b2735', muted: '#72869f', up: '#65ddd4', down: '#b39af7', text: '#cfdae6' };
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
    canvas.addEventListener('pointermove', event => {
      this.pointer = { x: event.clientX - canvas.getBoundingClientRect().left, y: event.clientY - canvas.getBoundingClientRect().top };
      this.draw();
    });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; this.draw(); });
  }

  setData(bars, episodes, { interval = 60, symbol = 'BTC USD', volumeUnit = 'BTC' } = {}) {
    this.bars = bars; this.episodes = episodes; this.interval = interval; this.symbol = symbol; this.volumeUnit = volumeUnit;
    this.draw();
  }

  draw() {
    const { canvas, interval } = this;
    const labelTime = interval >= 3600 ? seconds => new Date(seconds * 1000).toISOString().slice(5, 16).replace('T', ' ') : time;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.font = '9px ui-monospace, monospace';
    const left = 12, right = width - 77, top = 20, bottom = height - 87, axisBottom = height - 25;
    const plotWidth = right - left;
    const latestTime = this.bars.at(-1)?.start_ts ?? 0;
    const bars = this.bars.filter(bar => bar.start_ts > latestTime - this.range * interval);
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
      ctx.fillStyle = '#b6e68b10';
      ctx.fillRect(start, top, Math.max(3, right - start), bottom - top);
      ctx.strokeStyle = '#a7d98266';
      ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(start, top); ctx.lineTo(start, bottom); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#bbdf9e';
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
      ctx.globalAlpha = .25;
      const volumeHeight = bar.volume / maxVolume * 40;
      ctx.fillRect(x - candleWidth / 2, axisBottom - volumeHeight, candleWidth, volumeHeight);
      ctx.globalAlpha = 1;
      previous = bar;
    }
    ctx.fillStyle = colors.muted;
    ctx.fillText(this.volumeUnit ? `VOL · ${this.volumeUnit}` : 'VOL · PROVIDER', left + 3, bottom + 19);
    ctx.fillText('UTC', right + 9, height - 8);
    if (this.technical && this.overlays) {
      const signals = new Set(this.technical.patterns.map(pattern => pattern.time));
      ctx.fillStyle = colors.violet;
      for (const bar of bars) {
        if (!signals.has(bar.start_ts)) continue;
        const x = xAt(bar.start_ts + interval), y = yAt(bar.high) - 7;
        ctx.beginPath(); ctx.arc(x, y, 2, 0, 2 * Math.PI); ctx.fill();
      }
      for (const [indicator, color] of [['SMA5', colors.violet], ['EMA5', '#e5aa62']]) {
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
    const latest = bars.at(-1);
    const latestY = yAt(latest.close);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = '#65ddd455';
    ctx.beginPath(); ctx.moveTo(left, latestY); ctx.lineTo(right, latestY); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#1b4947'; ctx.fillRect(right + 4, latestY - 8, 72, 17);
    ctx.fillStyle = '#b2eee6'; ctx.fillText(price(latest.close), right + 8, latestY + 3);
    let focused = latest;
    if (this.pointer && this.pointer.x >= left && this.pointer.x <= right && this.pointer.y >= top && this.pointer.y <= axisBottom) {
      focused = bars.reduce((best, bar) => Math.abs(xAt(bar.start_ts + interval) - this.pointer.x) < Math.abs(xAt(best.start_ts + interval) - this.pointer.x) ? bar : best);
      const x = xAt(focused.start_ts + interval);
      ctx.strokeStyle = '#a5b5cb66'; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, axisBottom); ctx.moveTo(left, this.pointer.y); ctx.lineTo(right, this.pointer.y); ctx.stroke(); ctx.setLineDash([]);
    }
    this.readout.textContent = `${labelTime(focused.start_ts)} UTC   O ${price(focused.open)}   H ${price(focused.high)}   L ${price(focused.low)}   C ${price(focused.close)}   VOL ${focused.volume == null ? '—' : focused.volume.toFixed(3)} ${this.volumeUnit}`;
    canvas.setAttribute('aria-label', `${this.symbol}: ${bars.length} closed candles. Latest close ${price(latest.close)} at ${labelTime(latest.start_ts + interval)} UTC. ${this.overlays ? 'Active episodes are shaded from detection time.' : 'Episode overlays are hidden.'}`);
  }
}
