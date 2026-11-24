import { test, expect } from '@playwright/test';

// Owned synthetic pressure rows; checks that one selection moves every view and survives a reload.
const frames = [15, 60, 300, 900, 3600, 14400, 86400, 604800];
const row = instrument => ({ instrument, cells: frames.map(frame => ({ frame, state: 'MIXED', symbol: '·', z: 0.1, bars: 21 })),
  summary: { label: 'MIXED', up: 0, down: 0, mixed: 5, available: 5, frames: 8 } });
const context = { marketPressure: { label: 'MIXED', up: 0, down: 0, mixed: 5, available: 5, frames: 8 }, officialInformation: { state: 'NONE_LINKED', count: 0, attribution: 'ABSTAIN', latest: [] },
  analystOutlook: { state: 'SOURCE_NOT_CONNECTED' }, socialSentiment: { state: 'SOURCE_NOT_CONNECTED' }, brokerFeasibility: { state: 'ETORO_CREDENTIAL_PENDING' } };
const pressure = { model: 'mtf-pressure/1', semantics: 'ORDINAL_DESCRIPTIVE_NOT_CALIBRATED', asOf: '2026-11-24T14:00:00.000Z', frames, computeMs: 1,
  rows: ['BTC-USD', 'ETH-USD', 'SOL-USD'].map(row), context: { 'BTC-USD': context, 'ETH-USD': context, 'SOL-USD': context } };

test('one selected asset drives the pressure matrix, chart picker, intelligence page and persists', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, mode: 'LIVE_INTELLIGENCE', market: { provider: 'OWNED_TEST', availableInstruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
      frames: [60], basis: 'TRADE_LAST', seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: false, technicalByFrame: [], sourceId: 'owned' } } });
  });
  await page.route('**/api/market/pressure', route => route.fulfill({ json: pressure }));
  await page.route('**/api/opportunities', route => route.fulfill({ status: 404, json: { error: 'not in test' } }));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto('/');
  await page.getByText('All assets and context').click();
  await page.getByRole('button', { name: /Select ETH-USD/ }).click();
  await expect(page.locator('#pressure-selected')).toHaveText('Selected asset · ETH-USD');
  await expect(page.locator('#exchange-instrument')).toHaveValue('ETH-USD');
  await page.locator('#exchange-instrument').selectOption('SOL-USD');
  await expect(page.locator('#pressure-selected')).toHaveText('Selected asset · SOL-USD', { timeout: 5000 });
  await page.reload();
  await expect(page.locator('#exchange-instrument')).toHaveValue('SOL-USD');
  expect(errors).toEqual([]);
});
