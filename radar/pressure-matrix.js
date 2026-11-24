// Multi-timeframe market pressure matrix over closed Sentinel bars (read-only, causal, frozen model).
// Each cell is an ordinal class of the closed-bar drift t-statistic. It is descriptive, uncalibrated
// and never a probability or forecast; missing evidence is shown as unavailable, never imputed.

export const PRESSURE_MODEL = Object.freeze({
  version: 'mtf-pressure/1',
  frozenAt: '2026-11-24',
  frames: Object.freeze([15, 60, 300, 900, 3600, 14_400, 86_400, 604_800]),
  lookbackBars: 20,
  minCoverage: 0.9,
  maxStaleBars: 3,
  statistic: 'z = sum(log returns) / (stdev(log returns) * sqrt(n)) over the last 20 closed bars of the frame',
  classes: Object.freeze([
    Object.freeze({ id: 'STRONG_UP', min: 2, symbol: '↑↑' }),
    Object.freeze({ id: 'UP', min: 1, symbol: '↑' }),
    Object.freeze({ id: 'MIXED', min: -1, symbol: '·' }),
    Object.freeze({ id: 'DOWN', min: -2, symbol: '↓' }),
    Object.freeze({ id: 'STRONG_DOWN', min: -Infinity, symbol: '↓↓' }),
  ]),
  semantics: 'ORDINAL_DESCRIPTIVE_NOT_CALIBRATED',
});

const finite = value => typeof value === 'number' && Number.isFinite(value);

export function pressureCell(rawBars, seconds, asOfMs, model = PRESSURE_MODEL) {
  const needed = model.lookbackBars + 1;
  const closed = (rawBars ?? []).filter(bar => bar.interval_seconds === seconds && (bar.start_ts + seconds) * 1000 <= asOfMs &&
    finite(bar.close) && bar.close > 0).sort((a, b) => a.start_ts - b.start_ts);
  if (!closed.length) return { frame: seconds, state: 'UNAVAILABLE', reason: 'NO_CLOSED_BARS', symbol: '—', bars: 0 };
  const last = closed.at(-1);
  const ageBars = (asOfMs - (last.start_ts + seconds) * 1000) / (seconds * 1000);
  if (ageBars > model.maxStaleBars) return { frame: seconds, state: 'UNAVAILABLE', reason: 'STALE', symbol: '—', bars: closed.length, lastClosedAt: new Date((last.start_ts + seconds) * 1000).toISOString() };
  const window = closed.filter(bar => bar.start_ts > last.start_ts - needed * seconds);
  if (window.length < needed * model.minCoverage || closed.length < needed) {
    return { frame: seconds, state: 'WARMUP', reason: `NEED_${needed}_CONTIGUOUS_BARS`, symbol: '—', bars: window.length, needed };
  }
  const contiguous = window.filter(bar => bar.quality !== 'PROVISIONAL_ID_GAP').length;
  if (contiguous < needed * model.minCoverage) return { frame: seconds, state: 'UNAVAILABLE', reason: 'ID_GAPS', symbol: '—', bars: window.length };
  const returns = window.slice(1).map((bar, index) => Math.log(bar.close / window[index].close));
  const n = returns.length;
  const mean = returns.reduce((sum, value) => sum + value, 0) / n;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
  if (!(variance > 0)) return { frame: seconds, state: 'UNAVAILABLE', reason: 'ZERO_VARIANCE', symbol: '—', bars: window.length };
  const z = (mean * n) / (Math.sqrt(variance) * Math.sqrt(n));
  const cls = model.classes.find(item => z >= item.min);
  return { frame: seconds, state: cls.id, symbol: cls.symbol, z: Number(z.toFixed(3)),
    movePct: Number((window.at(-1).close / window[0].close - 1).toFixed(6)), bars: window.length,
    lastClosedAt: new Date((last.start_ts + seconds) * 1000).toISOString() };
}

// Summarizes only cells that carry evidence; the share is a count of agreeing frames, not a probability.
export function pressureSummary(cells) {
  const available = cells.filter(cell => !['UNAVAILABLE', 'WARMUP'].includes(cell.state));
  const up = available.filter(cell => cell.state.endsWith('UP')).length;
  const down = available.filter(cell => cell.state.endsWith('DOWN')).length;
  const label = !available.length ? 'UNAVAILABLE' : up > down && up * 2 > available.length ? 'POSITIVE'
    : down > up && down * 2 > available.length ? 'NEGATIVE' : 'MIXED';
  return { label, up, down, mixed: available.length - up - down, available: available.length, frames: cells.length };
}

export function buildPressureMatrix(instruments, asOfMs, model = PRESSURE_MODEL) {
  const started = process.hrtime.bigint();
  const rows = instruments.map(item => {
    if (item.unavailableReason) {
      const cells = model.frames.map(frame => ({ frame, state: 'UNAVAILABLE', reason: item.unavailableReason, symbol: '—', bars: 0 }));
      return { instrument: item.instrument, basis: item.basis ?? null, cells, summary: pressureSummary(cells), unavailableReason: item.unavailableReason };
    }
    const cells = model.frames.map(frame => item.sourceStale
      ? { frame, state: 'UNAVAILABLE', reason: 'SOURCE_STALE', symbol: '—', bars: 0 }
      : pressureCell(item.barsByFrame?.[frame] ?? [], frame, asOfMs, model));
    return { instrument: item.instrument, basis: item.basis ?? null, cells, summary: pressureSummary(cells) };
  });
  return { model: model.version, semantics: model.semantics, statistic: model.statistic, asOf: new Date(asOfMs).toISOString(),
    frames: model.frames, rows, computeMs: Number(process.hrtime.bigint() - started) / 1e6 };
}
