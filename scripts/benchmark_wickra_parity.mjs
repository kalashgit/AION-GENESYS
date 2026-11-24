// T12 Wickra: streaming and batch parity with pinned TA-Lib reference outputs, plus Node update cost.
// Usage: node scripts/benchmark_wickra_parity.mjs <talib-reference.json> <wickra module dir> [out.json]
// The reference file is produced from tests/terminal_analysis/test_talib_reference_parity.py fixtures.
/* global process, console */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [referencePath, moduleDir, out = 'docs/omega/benchmarks/t12-wickra-parity.json'] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const wickra = require(join(process.cwd(), moduleDir));
const reference = JSON.parse(readFileSync(referencePath, 'utf8'));
const TOL = 1e-8;
const worst = {}; let compared = 0; let warmupMismatches = 0;
const check = (key, ref, got) => {
  ref.forEach((want, i) => {
    const value = got[i];
    const missing = value === null || value === undefined || Number.isNaN(value);
    if (want === null) { if (!missing) warmupMismatches += 1; return; }
    if (missing) { warmupMismatches += 1; return; }
    const error = Math.abs(value - want) / Math.max(1, Math.abs(want));
    worst[key] = Math.max(worst[key] ?? 0, error);
    compared += 1;
  });
};
const timing = {};
const atrRuns = [];
for (const series of reference.series) {
  for (const n of [5, 14, 50]) {
    for (const name of ['SMA', 'EMA', 'RSI', 'ATR']) {
      const ref = series.ref[`${name}${n}`];
      const streaming = new wickra[name](n);
      const start = process.hrtime.bigint();
      const stream = series.close.map((close, i) => name === 'ATR' ? streaming.update(series.high[i], series.low[i], close) : streaming.update(close));
      const elapsed = Number(process.hrtime.bigint() - start) / series.close.length;
      timing[name] = Math.min(timing[name] ?? Infinity, elapsed);
      if (name === 'ATR') { atrRuns.push({ series, n, stream }); continue; }
      check(`${name} streaming`, ref, stream);
      if (name === 'ATR') continue;
      check(`${name} batch`, ref, new wickra[name](n).batch(series.close));
    }
  }
}
// ATR: Wickra seeds Wilder smoothing with the first bar's high-low as a true range and emits from index n-1.
let atrConventionError = 0, atrTalibGapAfter10n = 0;
for (const { series, n, stream } of atrRuns) {
  const { high: h, low: l, close: c } = series;
  const tr = c.map((_, i) => i === 0 ? h[0] - l[0] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
  let current = null;
  c.forEach((_, i) => {
    if (i < n - 1) return;
    current = i === n - 1 ? tr.slice(0, n).reduce((a, b) => a + b, 0) / n : (current * (n - 1) + tr[i]) / n;
    atrConventionError = Math.max(atrConventionError, Math.abs(stream[i] - current) / Math.max(1, current));
    const talib = series.ref[`ATR${n}`][i];
    if (i >= 10 * n && talib) atrTalibGapAfter10n = Math.max(atrTalibGapAfter10n, Math.abs(stream[i] - talib) / talib);
  });
}
const binary = join(process.cwd(), moduleDir, '..', 'wickra-linux-x64-gnu', 'wickra.linux-x64-gnu.node');
const result = {
  requirement: 'T12 Wickra: streaming indicator numerical parity, performance, supply chain and licence',
  package: { name: 'wickra', version: require(join(process.cwd(), moduleDir, 'package.json')).version, licence: 'MIT OR Apache-2.0 (declared)',
    nativeBinary: 'wickra-linux-x64-gnu 2.1.1 (napi-rs prebuilt)', nativeBinarySha256: createHash('sha256').update(readFileSync(binary)).digest('hex'), installScripts: 'none' },
  reference: `TA-Lib ${reference.talib}, owned synthetic series, seeds 3/17/42, 2,000 bars, periods 5/14/50`,
  tolerance: '|a-b| <= 1e-8 * max(1,|b|) after warmup; null/NaN required exactly where TA-Lib has none',
  comparedValues: compared, warmupMismatches, maxNormalizedError: Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, Number(v.toExponential(3))])),
  pass: warmupMismatches === 0 && Object.values(worst).every(value => value <= TOL),
  scope: 'SMA, EMA and RSI compared with TA-Lib; ATR reported separately as a convention difference',
  atrConvention: { finding: 'Wilder ATR seeded with the first bar high-low as a true range; first output at index n-1 (TA-Lib: index n)',
    maxErrorAgainstThatConvention: Number(atrConventionError.toExponential(3)), maxRelativeGapToTalibAfter10n: Number(atrTalibGapAfter10n.toExponential(3)),
    interchangeableWithTalibATR: false },
  streamingUpdateNs: Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, Math.round(v)])),
  node: process.version,
};
writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
console.log(JSON.stringify({ pass: result.pass, compared, warmupMismatches, worst: result.maxNormalizedError, ns: result.streamingUpdateNs }));
