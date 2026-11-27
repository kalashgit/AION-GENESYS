// S05.01 / guide Part V: alternative, noise-filtering charts as deterministic transforms of the same closed bars, with the
// standard signal each chart is read for. Close-based throughout (the order of high and low inside a bar is unknown, so a
// high/low method would invent a path). Box and reversal sizes are fixed from the window's first ATR14 and declared with the
// result. Range bars need the trade sequence itself and are never approximated from OHLC bars.
import { atrSeries } from './market-structure.js';

export const ALTERNATIVE_CHARTS = Object.freeze({
  version: 'genesis-alternative-charts/1', atrPeriod: 14, renkoReversalBoxes: 2, pnfReversalBoxes: 3, minPriorBricks: 2,
  rangeAccelerationBars: 3, rangeMedianBars: 20, rangeAccelerationShare: 1 / 3,
});
const A = ALTERNATIVE_CHARTS;

export const ALTERNATIVE_DEFINITIONS = Object.freeze({
  RENKO_REVERSAL: { name: 'Renko reversal brick', guide: 'Renko Bricks', source: 'Nison (Beyond Candlesticks): close-based bricks, 2-box reversal', rule: 'the first brick against a run of 2+ bricks; box = window ATR14' },
  KAGI_SHIFT: { name: 'Kagi yang/yin shift', guide: 'Kagi Charts', source: 'Nison (Beyond Candlesticks): close-based, reversal = window ATR14', rule: 'yang when the line rises above the prior shoulder, yin when it falls below the prior waist' },
  PNF_BREAKOUT: { name: 'Point & figure double top/bottom break', guide: 'Point & Figure (P&F)', source: 'Dorsey 3-box reversal, close method; box = window ATR14', rule: 'an X column one box above the prior X top, or an O column one box below the prior O bottom' },
  RANGE_BAR_ACCELERATION: { name: 'Range-bar acceleration', guide: 'Range Bars', source: 'Genesis convention on range bars built from the trade sequence', rule: 'the last 3 range bars each completed in under a third of the median time of the 20 before' },
});
const D = ALTERNATIVE_DEFINITIONS;
const round = value => (Number.isFinite(value) ? Number(value.toPrecision(12)) : null);
const signal = (key, bar, direction, measures) => ({ key, name: D[key].name, guideEntry: D[key].guide, engine: 'GENESIS_ALTERNATIVE_CHART', family: 'ALTERNATIVE_CHART',
  direction, value: direction === 'BULLISH' ? 100 : -100, time: bar.start_ts, interpretation: 'GEOMETRIC_MATCH', definitionSource: D[key].source,
  measures: Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) });

// The window's box: ATR14 at the first bar where it exists, fixed for the window.
export function windowBox(bars) {
  const atr = atrSeries(bars, A.atrPeriod);
  const index = atr.findIndex(value => Number.isFinite(value) && value > 0);
  return index < 0 ? null : { box: atr[index], from: index };
}

export function renko(bars, box) {
  const bricks = [], signals = [];
  let reference = bars[0].close, direction = 0, run = 0;
  for (const bar of bars) {
    for (;;) {
      const up = bar.close >= reference + (direction === -1 ? A.renkoReversalBoxes : 1) * box;
      const down = bar.close <= reference - (direction === 1 ? A.renkoReversalBoxes : 1) * box;
      if (!up && !down) break;
      const next = up ? 1 : -1;
      // On a reversal the first brick starts one box beyond the last brick's open (the 2-box rule).
      const from = next !== direction && direction !== 0 ? reference + next * box : reference;
      const to = from + next * box;
      if (next !== direction && direction !== 0 && run >= A.minPriorBricks) signals.push(signal('RENKO_REVERSAL', bar, next === 1 ? 'BULLISH' : 'BEARISH', { box, priorBricks: run }));
      run = next === direction ? run + 1 : 1;
      direction = next;
      reference = to;
      bricks.push({ time: bar.start_ts, direction: next, from: round(from), to: round(to) });
    }
  }
  return { bricks, signals };
}

export function kagi(bars, reversal) {
  const signals = [], lines = [];
  let direction = 0, extreme = bars[0].close, shoulder = null, waist = null, yang = null;
  for (const bar of bars) {
    const price = bar.close;
    if (direction >= 0 && price >= extreme) { extreme = price; if (direction === 0 && price > bars[0].close) direction = 1; }
    else if (direction <= 0 && price <= extreme) { extreme = price; if (direction === 0 && price < bars[0].close) direction = -1; }
    else if (direction === 1 && price <= extreme - reversal) { shoulder = extreme; lines.push({ time: bar.start_ts, turn: 'SHOULDER', price: round(extreme) }); direction = -1; extreme = price; }
    else if (direction === -1 && price >= extreme + reversal) { waist = extreme; lines.push({ time: bar.start_ts, turn: 'WAIST', price: round(extreme) }); direction = 1; extreme = price; }
    // Thickness changes when price crosses the prior shoulder (up) or waist (down).
    if (direction === 1 && shoulder !== null && price > shoulder && yang !== true) {
      if (yang === false) signals.push(signal('KAGI_SHIFT', bar, 'BULLISH', { shoulder, reversal }));
      yang = true;
    } else if (direction === -1 && waist !== null && price < waist && yang !== false) {
      if (yang === true) signals.push(signal('KAGI_SHIFT', bar, 'BEARISH', { waist, reversal }));
      yang = false;
    }
  }
  return { lines, signals, state: yang === null ? 'UNDETERMINED' : yang ? 'YANG' : 'YIN' };
}

export function pointAndFigure(bars, box) {
  const columns = [], signals = [];
  const level = price => Math.floor(price / box);
  let column = null;
  for (const bar of bars) {
    const at = level(bar.close);
    if (!column) { column = { type: null, top: at, bottom: at, time: bar.start_ts }; continue; }
    if (column.type !== 'O' && at > column.top) {
      const prior = columns.filter(c => c.type === 'X').at(-1);
      const before = column.top;
      column.top = at; column.type ??= 'X';
      if (column.type === 'X' && prior && before <= prior.top && at > prior.top) signals.push(signal('PNF_BREAKOUT', bar, 'BULLISH', { box, priorTop: (prior.top + 1) * box }));
    } else if (column.type !== 'X' && at < column.bottom) {
      const prior = columns.filter(c => c.type === 'O').at(-1);
      const before = column.bottom;
      column.bottom = at; column.type ??= 'O';
      if (column.type === 'O' && prior && before >= prior.bottom && at < prior.bottom) signals.push(signal('PNF_BREAKOUT', bar, 'BEARISH', { box, priorBottom: prior.bottom * box }));
    } else if (column.type === 'X' && at <= column.top - A.pnfReversalBoxes) {
      columns.push(column); column = { type: 'O', top: column.top - 1, bottom: at, time: bar.start_ts };
      const prior = columns.filter(c => c.type === 'O').at(-1);
      if (prior && at < prior.bottom) signals.push(signal('PNF_BREAKOUT', bar, 'BEARISH', { box, priorBottom: prior.bottom * box }));
    } else if (column.type === 'O' && at >= column.bottom + A.pnfReversalBoxes) {
      columns.push(column); column = { type: 'X', top: at, bottom: column.bottom + 1, time: bar.start_ts };
      const prior = columns.filter(c => c.type === 'X').at(-1);
      if (prior && at > prior.top) signals.push(signal('PNF_BREAKOUT', bar, 'BULLISH', { box, priorTop: (prior.top + 1) * box }));
    }
  }
  if (column?.type) columns.push(column);
  return { columns: columns.map(c => ({ ...c, topPrice: round((c.top + 1) * box), bottomPrice: round(c.bottom * box) })), signals };
}

// Range bars from an ordered trade sequence [{ price, ms }]: a bar closes when its high-low reaches `size`.
export function rangeBars(trades, size) {
  const bars = [];
  let current = null;
  for (const trade of trades) {
    if (!current) current = { open: trade.price, high: trade.price, low: trade.price, close: trade.price, fromMs: trade.ms, toMs: trade.ms };
    current.high = Math.max(current.high, trade.price); current.low = Math.min(current.low, trade.price); current.close = trade.price; current.toMs = trade.ms;
    if (current.high - current.low >= size) { bars.push(current); current = null; }
  }
  const signals = [];
  for (let i = A.rangeMedianBars + A.rangeAccelerationBars - 1; i < bars.length; i += 1) {
    const durations = bars.slice(i - A.rangeMedianBars - A.rangeAccelerationBars + 1, i - A.rangeAccelerationBars + 1).map(b => b.toMs - b.fromMs).sort((a, b) => a - b);
    const median = durations[Math.floor(durations.length / 2)];
    const recent = bars.slice(i - A.rangeAccelerationBars + 1, i + 1);
    if (median > 0 && recent.every(b => b.toMs - b.fromMs < median * A.rangeAccelerationShare) &&
        !(signals.at(-1)?.index >= i - A.rangeAccelerationBars + 1)) {
      const up = bars[i].close >= bars[i - A.rangeAccelerationBars + 1].open;
      signals.push({ ...signal('RANGE_BAR_ACCELERATION', { start_ts: Math.floor(bars[i].toMs / 1000) }, up ? 'BULLISH' : 'BEARISH', { size, medianMs: median }), index: i });
    }
  }
  return { bars, signals: signals.map(({ index: _index, ...rest }) => rest), open: current };
}

export function alternativeCharts(bars) {
  const box = windowBox(bars ?? []);
  if (!box || bars.length < box.from + 2) return { model: A.version, status: 'INSUFFICIENT_BARS', detections: [] };
  const tail = bars.slice(box.from);
  const r = renko(tail, box.box), k = kagi(tail, box.box), p = pointAndFigure(tail, box.box);
  return { model: A.version, status: 'OK', box: round(box.box), basis: 'CLOSE', detections: [...r.signals, ...k.signals, ...p.signals],
    renko: { bricks: r.bricks.length, last: r.bricks.at(-1) ?? null }, kagi: { state: k.state, turns: k.lines.length },
    pointAndFigure: { columns: p.columns.length, last: p.columns.at(-1) ?? null },
    rangeBars: { status: 'REQUIRES_TRADE_SEQUENCE', note: 'Range bars are built from trades, never approximated from OHLC bars.' } };
}
