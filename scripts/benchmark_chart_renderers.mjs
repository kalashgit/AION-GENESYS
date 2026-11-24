// T07 / scorecard B2: interaction-to-frame latency of the Genesis Canvas chart versus Lightweight Charts
// on the same 2,000 owned synthetic candles at TV size. Usage (after `npm run build`):
//   node scripts/benchmark_chart_renderers.mjs <lightweight-charts.standalone.production.js> [out.json]
// Headless Chromium in the current host: this is not physical TV or iPhone evidence.
/* global process, console, document, window, fetch, setTimeout, performance, requestAnimationFrame, KeyboardEvent, PointerEvent, MouseEvent, LightweightCharts */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const lwcPath = process.argv[2];
const out = process.argv[3] ?? 'docs/omega/benchmarks/t07-chart-renderers.json';
if (!lwcPath) throw new Error('Pass the Lightweight Charts standalone build path');
const SAMPLES = 200, CANDLES = 2000, PORT = 8799, T0 = 1_764_000_000;
const candles = (() => {
  let close = 100; let seed = 7;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 - 0.5; };
  return Array.from({ length: CANDLES }, (_, i) => {
    const open = close; close = Math.max(1, open * (1 + rand() * 0.006));
    return { start_ts: T0 + i * 60, interval_seconds: 60, open, high: Math.max(open, close) * 1.001, low: Math.min(open, close) * 0.999, close, volume: 1 + Math.abs(rand()) };
  });
})();
const pct = (values, p) => { const sorted = [...values].sort((a, b) => a - b); return Number(sorted[Math.min(sorted.length - 1, Math.ceil(p / 100 * sorted.length) - 1)].toFixed(2)); };
const stats = values => ({ samples: values.length, p50: pct(values, 50), p95: pct(values, 95), p99: pct(values, 99), max: Number(Math.max(...values).toFixed(2)) });

// Measures from dispatch until two animation frames later (the frame containing the update has been produced).
async function measure(page, kind) {
  return page.evaluate(async ({ kind, samples }) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const results = [], sync = [];
    const target = kind.startsWith('canvas') ? document.getElementById('btc-chart') : document.querySelector('#lwc canvas');
    const box = target.getBoundingClientRect();
    for (let i = 0; i < samples; i += 1) {
      const start = performance.now();
      if (kind === 'canvas-pan') target.dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowRight' : 'ArrowLeft', bubbles: true }));
      else if (kind === 'canvas-crosshair') target.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + 50 + (i * 7) % (box.width - 150), clientY: box.top + box.height / 2, bubbles: true }));
      else if (kind === 'lwc-pan') window.__chart.timeScale().scrollToPosition(i % 2 ? -10 : 0, false);
      else window.__lwcTarget.dispatchEvent(new MouseEvent('mousemove', { clientX: box.left + 50 + (i * 7) % (box.width - 150), clientY: box.top + box.height / 2, bubbles: true }));
      sync.push(performance.now() - start);
      await frame();
      results.push(performance.now() - start);
    }
    return { results, sync };
  }, { kind, samples: SAMPLES });
}

const work = mkdtempSync(join(tmpdir(), 'genesis-bench-'));
const server = spawn(process.execPath, ['scripts/unified-radar.js'], { env: { ...process.env, GENESIS_PORT: String(PORT), GENESIS_DB: join(work, 'fixture.sqlite') }, stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i += 1) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, candles, episodes: [], events: [] } });
  });
  await page.goto(`http://127.0.0.1:${PORT}/#charts`);
  await page.waitForFunction(() => /closed candles/.test(document.getElementById('btc-chart').getAttribute('aria-label') ?? ''));
  await page.locator('#btc-chart').focus();
  for (let i = 0; i < 20; i += 1) await page.keyboard.press('-');
  const canvasLabel = await page.locator('#btc-chart').getAttribute('aria-label');
  const canvasVisible = Number(/: (\d+) closed candles/.exec(canvasLabel)?.[1]);
  const { results: canvasPan, sync: canvasPanSync } = await measure(page, 'canvas-pan');
  const { results: canvasCrosshair, sync: canvasCrosshairSync } = await measure(page, 'canvas-crosshair');

  const lwc = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await lwc.setContent('<!doctype html><body style="margin:0"><div id="lwc" style="width:1800px;height:900px"></div></body>');
  await lwc.addScriptTag({ path: lwcPath });
  const initialRender = await lwc.evaluate(async rows => {
    const start = performance.now();
    const chart = LightweightCharts.createChart(document.getElementById('lwc'), { width: 1800, height: 900 });
    const series = chart.addSeries(LightweightCharts.CandlestickSeries);
    series.setData(rows.map(row => ({ time: row.start_ts, open: row.open, high: row.high, low: row.low, close: row.close })));
    chart.timeScale().fitContent();
    window.__chart = chart;
    window.__lwcTarget = document.querySelector('#lwc canvas');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return performance.now() - start;
  }, candles);
  const { results: lwcPan } = await measure(lwc, 'lwc-pan');
  const { results: lwcCrosshair } = await measure(lwc, 'lwc-crosshair');
  const chromiumVersion = browser.version();
  await browser.close();
  const result = {
    requirement: 'T07 Lightweight Charts evaluation; scorecard B2 (TV interaction p95 <= 150 ms on >= 2,000 candles)',
    method: 'Dispatch an interaction, then wait two animation frames; 200 samples each; same owned synthetic 2,000 one-minute candles. Frame-bound results quantize to the 60 Hz frame; the Canvas synchronous draw time is reported separately.',
    environment: { chromium: chromiumVersion, headless: true, viewport: '1920x1080', dpr: 1, cpu: cpus()[0]?.model, cores: cpus().length, memoryGiB: Math.round(totalmem() / 2 ** 30), node: process.version },
    lightweightCharts: { version: '5.1.0', licence: 'Apache-2.0', standaloneSha256: createHash('sha256').update(readFileSync(lwcPath)).digest('hex'), initialRenderMs: Number(initialRender.toFixed(2)) },
    canvas: { visibleCandles: canvasVisible, pan: stats(canvasPan), crosshair: stats(canvasCrosshair), synchronousDrawMs: { pan: stats(canvasPanSync), crosshair: stats(canvasCrosshairSync) } },
    lightweight: { pan: stats(lwcPan), crosshair: stats(lwcCrosshair) },
    b2Threshold: { p95Ms: 150, canvasPan: pct(canvasPan, 95) <= 150 ? 'PASS_HEADLESS' : 'FAIL', canvasCrosshair: pct(canvasCrosshair, 95) <= 150 ? 'PASS_HEADLESS' : 'FAIL' },
    functionParity: {
      canvas: ['candles and line', 'volume', 'episode shading', 'release markers with late intake', 'pattern markers', 'S/R and Fibonacci drawings persisted per basis', 'keyboard and remote pan/zoom', 'price crosshair tag', 'theme tokens'],
      lightweightBuiltIn: ['candles and line', 'volume histogram', 'series markers', 'price lines', 'crosshair', 'pan/zoom'],
      lightweightMissing: ['Fibonacci retracement tool', 'persisted drawings', 'episode shading', 'late-intake release semantics (need custom plugins)'],
    },
    limitations: ['Headless Chromium on a shared cloud container; not the founder TV or iPhone', 'Frame timing approximated by two requestAnimationFrame callbacks'],
  };
  writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
  console.log(JSON.stringify({ canvas: result.canvas, lightweight: result.lightweight, initialRenderMs: result.lightweightCharts.initialRenderMs }));
} finally {
  server.kill('SIGTERM');
  rmSync(work, { recursive: true, force: true });
}
