import { test, expect } from '@playwright/test';
import { analyzeStructure } from '../../market-structure.js';
import { priceScenarios } from '../../price-scenarios.js';

// Owned synthetic bars: the chart path, not market evidence.
const T0 = 1_764_000_000;
const candles = Array.from({ length: 120 }, (_, i) => {
  const c = 100 + 2 * Math.sin(i / 6) + (i > 110 ? (i - 110) * 0.3 : 0);
  return { start_ts: T0 + i * 60, interval_seconds: 60, open: c - 0.1, high: c + 0.4, low: c - 0.4, close: c, volume: 5 + (i % 7), quality: 'PROVISIONAL', revision: 1 };
});
const patterns = [{ key: 'CDLENGULFING', name: 'Engulfing Pattern', time: candles.at(-2).start_ts, value: 100, engine: 'TA-Lib', context: {} }];
const structureAnalysis = analyzeStructure(candles, patterns);
const analysis = { schema: 'GenesisMarketAnalysis/1', asOfBar: candles.at(-1).start_ts, candlesUsed: 120, taLibVersion: '0.6.8', talippVersion: '2.7.0',
  intervalSeconds: 60, indicators: {}, structure: { priorHigh: null, priorLow: null }, incremental: [], patterns, registry: [], basis: 'COINBASE_TRADE_LAST',
  structureAnalysis, scenarios: priceScenarios(candles, structureAnalysis) };

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['TV', { width: 1920, height: 1080 }]]) {
  test(`${name} draws structure and a labelled projection region that is never a candle`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.route('**/api/radar?*', async route => {
      const body = await (await route.fetch()).json();
      const sourceId = body.sources.find(source => source.kind === 'market')?.id;
      await route.fulfill({ json: { ...body, candles, instrument: 'BTC-USD', interval_seconds: 60,
        market: { technicalByFrame: [], provider: 'COINBASE_EXCHANGE', availableInstruments: ['BTC-USD'], frames: [60], basis: 'TRADE_LAST',
          seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: true, sourceId } } });
    });
    await page.route('**/api/market/analysis?*', route => route.fulfill({ json: analysis }));
    await page.goto('/#charts');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /120 closed candles/);
    await expect(page.locator('#detail-controls [data-detail="clean"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#btc-chart')).not.toHaveAttribute('aria-label', /projected step/); // Clean: no projection band
    await expect(page.locator('#btc-chart')).not.toHaveAttribute('aria-label', /left out for lack of space/); // Clean: every label has its place
    await page.locator('#detail-controls [data-detail="full"]').click();
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /projected step\(s\) of past move dispersion.*not candles or a forecast/);
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /120 closed candles/);
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /POC/);
    await page.locator('#technical-analysis summary').click();
    await expect(page.locator('#technical-setups')).toContainText('Engulfing Pattern');
    await expect(page.locator('#technical-structure')).toContainText('descriptive, not a forecast');
    await expect(page.locator('#technical-structure')).toContainText('Volume profile');
    await page.locator('#overlay-toggles input[data-overlay="scenarios"]').uncheck();
    await expect(page.locator('#btc-chart')).not.toHaveAttribute('aria-label', /projected step/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('overlays stay drawn while the analysis for the next bar loads (TV flashing, 26 Nov)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  let radarCalls = 0, analysisCalls = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    const sourceId = body.sources.find(source => source.kind === 'market')?.id;
    radarCalls += 1;
    // From the second snapshot on, one more closed bar exists: the analysis key changes, as it does every bar live.
    const rows = radarCalls === 1 ? candles
      : [...candles.slice(1), { ...candles.at(-1), start_ts: candles.at(-1).start_ts + 60, revision: 1 }];
    await route.fulfill({ json: { ...body, candles: rows, instrument: 'BTC-USD', interval_seconds: 60,
      market: { technicalByFrame: [], provider: 'COINBASE_EXCHANGE', availableInstruments: ['BTC-USD'], frames: [60], basis: 'TRADE_LAST',
        seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: true, sourceId } } });
  });
  await page.route('**/api/market/analysis?*', async route => {
    analysisCalls += 1;
    if (analysisCalls > 1) await gate; // the next bar's analysis is slow, as on the TV
    await route.fulfill({ json: analysis });
  });
  await page.goto('/#charts');
  await page.locator('#detail-controls [data-detail="full"]').click();
  await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /POC/);
  await page.locator('#refresh').click();
  await expect.poll(() => analysisCalls).toBeGreaterThanOrEqual(2); // the new bar's analysis was requested and is being held
  await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /POC/); // overlays did not drop to the plain chart
  release();
  await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /POC/);
  expect(errors).toEqual([]);
});
