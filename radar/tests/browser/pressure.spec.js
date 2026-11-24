import { test, expect } from '@playwright/test';

// Owned synthetic responses for a LIVE-mode rendering regression. No provider data is used here.
const frames = [15, 60, 300, 900, 3600, 14400, 86400, 604800];
const cell = (frame, state, z) => state === 'UNAVAILABLE'
  ? { frame, state, reason: 'ETORO_CREDENTIAL_PENDING', symbol: '—', bars: 0 }
  : { frame, state, symbol: { STRONG_UP: '↑↑', UP: '↑', MIXED: '·', DOWN: '↓', WARMUP: '—' }[state], z, bars: 21 };
const zFor = { STRONG_UP: 2.6, UP: 1.4, MIXED: 0.2, DOWN: -1.3, WARMUP: undefined };
const row = (instrument, states) => ({ instrument, cells: frames.map((frame, i) => cell(frame, states[i], zFor[states[i]])),
  summary: { label: 'POSITIVE', up: 3, down: 1, mixed: 1, available: 5, frames: 8 } });
const pressure = {
  model: 'mtf-pressure/1', semantics: 'ORDINAL_DESCRIPTIVE_NOT_CALIBRATED', asOf: '2026-11-24T14:00:00.000Z', frames, computeMs: 1.2,
  rows: [row('BTC-USD', ['UP', 'STRONG_UP', 'UP', 'MIXED', 'DOWN', 'WARMUP', 'WARMUP', 'WARMUP']),
    { ...row('NVDA', Array(8).fill('UNAVAILABLE')), summary: { label: 'UNAVAILABLE', up: 0, down: 0, mixed: 0, available: 0, frames: 8 } }],
  context: Object.fromEntries(['BTC-USD', 'NVDA'].map(instrument => [instrument, {
    marketPressure: instrument === 'NVDA' ? { label: 'UNAVAILABLE', up: 0, down: 0, mixed: 0, available: 0, frames: 8 } : { label: 'POSITIVE', up: 3, down: 1, mixed: 1, available: 5, frames: 8 },
    officialInformation: { state: 'NONE_LINKED', count: 0, attribution: 'ABSTAIN', latest: [] },
    analystOutlook: { state: 'SOURCE_NOT_CONNECTED' }, socialSentiment: { state: 'SOURCE_NOT_CONNECTED' },
    brokerFeasibility: { state: 'ETORO_CREDENTIAL_PENDING' } }])),
};

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['TV', { width: 1920, height: 1080 }]]) {
  test(`${name} renders the live pressure matrix with explicit unavailable sources`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/radar?*', async route => {
      const body = await (await route.fetch()).json();
      await route.fulfill({ json: { ...body, mode: 'LIVE_INTELLIGENCE', market: { provider: 'OWNED_TEST', availableInstruments: ['BTC-USD'],
        frames: [60], basis: 'TRADE_LAST', seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: false, technicalByFrame: [], sourceId: 'owned' } } });
    });
    await page.route('**/api/market/pressure', route => route.fulfill({ json: pressure }));
    await page.route('**/api/opportunities', route => route.fulfill({ status: 404, json: { error: 'not in test' } }));
    await page.setViewportSize(viewport);
    await page.goto('/');
    const panel = page.locator('#pressure-panel');
    await expect(panel).toBeVisible();
    await expect(page.locator('#pressure-compact li')).toHaveCount(8);
    await expect(page.locator('#pressure-compact li').nth(1)).toHaveText('1m↑↑ Strong up');
    await expect(page.locator('#pressure-compact li').nth(5)).toHaveText('4H— Warming up');
    await page.getByText('All assets and context').click();
    await expect(page.locator('.pressure-cell')).toHaveCount(16);
    await expect(page.locator('.pressure-cell.strong_up')).toHaveAttribute('aria-label', /BTC-USD 1m: strong up pressure, z \+2.6/);
    await expect(page.locator('.pressure-cell.unavailable').first()).toHaveAttribute('aria-label', /NVDA 15s: unavailable \(eToro credential pending\)/);
    await expect(page.locator('#pressure-context')).toContainText('Analyst outlookSource not connected');
    await expect(page.locator('#pressure-context')).toContainText('Social sentimentSource not connected');
    await expect(page.locator('#pressure-footer')).toContainText('not calibrated, not a forecast');
    await page.getByRole('button', { name: /Select NVDA/ }).click();
    await expect(page.locator('#pressure-selected')).toHaveText('Selected asset · NVDA');
    await expect(page.locator('#pressure-context')).toContainText('Market pressureUnavailable');
    await expect(page.locator('#pressure-context')).toContainText('etoro credential pending');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    if (process.env.GENESIS_SCREENSHOTS) await panel.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/pressure-${name}.png` });
  });
}
