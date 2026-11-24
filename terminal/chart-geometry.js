// Pure chart geometry shared by the Canvas chart and Node tests.
export const FIB_RATIOS = Object.freeze([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
export const MIN_RANGE = 10;
export const MAX_RANGE = 2000;
export const MAX_DRAWINGS = 24;

// Retracement from the first anchor to the second: 0% sits at `to`, 100% back at `from`.
export function fibLevels(from, to) {
  return FIB_RATIOS.map(ratio => ({ ratio, price: to - (to - from) * ratio }));
}

export function zoomRange(range, direction, factor = 1.25) {
  const next = direction > 0 ? Math.round(range * factor) : Math.round(range / factor);
  return Math.min(MAX_RANGE, Math.max(MIN_RANGE, next === range ? range + Math.sign(direction) : next));
}

// Offset counts closed bars hidden to the right of the view; it never exposes an empty view.
export function clampOffset(offset, barCount, minimumVisible = 5) {
  return Math.max(0, Math.min(Math.max(0, barCount - minimumVisible), Math.round(offset)));
}

export function visibleBars(bars, range, interval, offset = 0) {
  if (!bars.length) return [];
  const end = bars.length - clampOffset(offset, bars.length);
  const latest = bars[end - 1].start_ts;
  return bars.slice(0, end).filter(bar => bar.start_ts > latest - range * interval);
}

export function priceAtY(y, { top, bottom, floor, ceiling }) {
  return ceiling - (y - top) / (bottom - top) * (ceiling - floor);
}

export function validDrawing(item) {
  const finite = value => typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e12;
  if (item?.type === 'LEVEL') return finite(item.price);
  if (item?.type === 'FIB') return finite(item.from) && finite(item.to) && item.from !== item.to;
  return false;
}
