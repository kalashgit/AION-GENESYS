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
  const time = value => Number.isSafeInteger(value) && value > 1_000_000_000 && value < 4_000_000_000;
  if (item?.type === 'TREND') return time(item.t1) && time(item.t2) && item.t1 !== item.t2 && finite(item.p1) && finite(item.p2);
  return false;
}

// Seconds at a canvas x position (inverse of the chart's time axis).
export function timeAtX(x, { left, plotWidth, span, firstTime, interval }) {
  return Math.round((x - left) / plotWidth * span + firstTime - interval / 2);
}

const sourceCodes = { 'federal-reserve': 'FED', 'sec-press': 'SEC', 'ecb-releases': 'ECB', 'bea-releases': 'BEA',
  'bls-indicators': 'BLS', 'bls-calendar': 'BLS' };
export const LATE_INTAKE_SECONDS = 300;

// Official releases inside the visible window, at publication time. A release first received more than
// five minutes after publication is flagged late: the system did not know it at the marked moment.
export function releaseMarkers(events, firstSec, lastSec) {
  const latest = new Map();
  for (const event of events ?? []) {
    if (!event?.rights_tag?.display || !event.published_at || !event.recorded_at) continue;
    const current = latest.get(event.id);
    if (!current || event.revision > current.revision) latest.set(event.id, event);
  }
  return [...latest.values()].map(event => {
    const atSec = Date.parse(event.published_at) / 1000, receivedSec = Date.parse(event.recorded_at) / 1000;
    return { id: event.id, atSec, receivedSec, late: receivedSec - atSec > LATE_INTAKE_SECONDS,
      code: sourceCodes[event.source_id] ?? String(event.source_id).slice(0, 3).toUpperCase(),
      title: String(event.summary ?? '').slice(0, 140), status: event.status };
  }).filter(marker => Number.isFinite(marker.atSec) && marker.atSec >= firstSec && marker.atSec <= lastSec)
    .sort((a, b) => a.atSec - b.atSec || a.id.localeCompare(b.id));
}

// Vertical slot for a label in the chart's label column: the free position nearest to `want` (the top it would like), trying
// 0, +1, -1, +2, -2 ... rows, kept inside [top, bottom] and clear of every block already used (earlier labels and the current
// price line). Returns the top of the slot, or null when there is none, in which case the label is left out, never overlapped.
export function freeLabelSlot(blocks, { want, heightPx, top, bottom, lineHeight = 12, tries = 17 }) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const slot = want + Math.ceil(attempt / 2) * lineHeight * (attempt % 2 ? 1 : -1);
    if (slot < top || slot + heightPx > bottom) continue;
    if (blocks.some(block => slot < block.bottom && block.top < slot + heightPx)) continue;
    return slot;
  }
  return null;
}
