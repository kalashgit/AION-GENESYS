import test from 'node:test';
import assert from 'node:assert/strict';
import { freeLabelSlot } from '../chart-geometry.js';

const view = { top: 20, bottom: 300, lineHeight: 12 };
const overlaps = (a, b) => a.top < b.bottom && b.top < a.bottom;

test('a label takes its own place when free and is otherwise moved to the nearest free slot', () => {
  const blocks = [];
  assert.equal(freeLabelSlot(blocks, { ...view, want: 100, heightPx: 12 }), 100);
  blocks.push({ top: 100, bottom: 112 });
  assert.equal(freeLabelSlot(blocks, { ...view, want: 100, heightPx: 12 }), 112, 'next row down is tried before the row above');
  blocks.push({ top: 112, bottom: 124 });
  assert.equal(freeLabelSlot(blocks, { ...view, want: 100, heightPx: 12 }), 88, 'then the row above');
});

test('stacked labels and the price line never overlap, and a label with no room is left out', () => {
  const blocks = [{ top: 150, bottom: 168 }]; // current price line band
  const placed = [];
  for (let i = 0; i < 40; i += 1) {
    const heightPx = i % 3 === 0 ? 24 : 12, want = 150 + (i % 7) * 4;
    const slot = freeLabelSlot(blocks, { ...view, want, heightPx });
    if (slot === null) continue;
    const block = { top: slot, bottom: slot + heightPx };
    assert.ok(slot >= view.top && block.bottom <= view.bottom, 'inside the plot');
    assert.ok(!blocks.some(other => overlaps(block, other)), 'clear of earlier labels and the price line');
    blocks.push(block); placed.push(block);
  }
  assert.ok(placed.length > 5 && placed.length < 40, 'some labels placed, the overflow left out rather than overlapped');
  assert.equal(freeLabelSlot([{ top: 0, bottom: 400 }], { ...view, want: 100, heightPx: 12 }), null);
});
