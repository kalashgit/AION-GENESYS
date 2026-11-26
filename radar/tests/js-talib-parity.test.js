import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adxSeries, emaSeries } from '../market-intelligence.js';
import { bollingerSeries, rsiSeries } from '../pattern-structures.js';
import { atrSeries } from '../market-structure.js';

// T01 / constitution 5A C1: the Python-free Genesis JS engine reproduces pinned TA-Lib outputs on the same bars.
// Reference built by scripts/build_js_talib_reference.py with requirements/terminal-analysis.txt (TA-Lib 0.6.8).
const doc = JSON.parse(readFileSync(new URL('./fixtures/talib-reference.json', import.meta.url), 'utf8'));
const bars = doc.bars, closes = bars.map(bar => bar.close);
const { plusDI, minusDI, adx } = adxSeries(bars, 14);
const bands = bollingerSeries(closes, 20, 2);
const js = { EMA20: emaSeries(closes, 20), EMA50: emaSeries(closes, 50), ADX14: adx, PLUS_DI14: plusDI, MINUS_DI14: minusDI,
  RSI14: rsiSeries(closes, 14), ATR14: atrSeries(bars, 14), BB_UPPER: bands.map(b => b?.upper ?? null), BB_MIDDLE: bands.map(b => b?.middle ?? null),
  BB_LOWER: bands.map(b => b?.lower ?? null) };

test(`JS indicators match TA-Lib ${doc.talib} within 1e-9 relative, with identical warm-up`, () => {
  assert.equal(doc.talib, '0.6.8');
  for (const [name, reference] of Object.entries(doc.reference)) {
    assert.equal(js[name].length, reference.length, name);
    for (let i = 0; i < reference.length; i += 1) {
      const r = reference[i], v = js[name][i];
      if (r === null) { assert.equal(v, null, `${name}[${i}] must still be warming up`); continue; }
      assert.ok(v !== null && Math.abs(v - r) <= 1e-9 * Math.max(1, Math.abs(r)), `${name}[${i}] js ${v} ta-lib ${r}`);
    }
  }
});
