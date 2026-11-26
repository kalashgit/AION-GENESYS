import { test, expect } from '@playwright/test';

// DEVELOPMENT mode: every label says synthetic, nothing claims a live venue, and the engines fill the Terminal.
const DEV = 'http://127.0.0.1:8792';

for (const [name, viewport] of [['TV', { width: 1920, height: 1080 }], ['phone', { width: 390, height: 844 }]]) {
  test(`${name}: DEVELOPMENT mode is labelled synthetic everywhere and the engines populate the Radar`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.goto(`${DEV}/#radar`);
    await expect(page.locator('#runtime-mode')).toHaveText('DEVELOPMENT · SYNTHETIC MARKET');
    await expect(page.locator('#chart-source')).toContainText('DEVELOPMENT · deterministic synthetic candles · not market data');
    await expect(page.locator('#chart-source')).not.toContainText('Coinbase');
    await expect(page.locator('#market-mode')).toHaveText('DEVELOPMENT');
    await expect(page.locator('#exchange-instrument optgroup')).toHaveCount(2);
    await expect(page.locator('#exchange-instrument optgroup').first()).toHaveAttribute('label', 'Crypto · DEVELOPMENT synthetic');
    await expect(page.locator('#watch-tickers')).toContainText('.SIM');
    await expect(page.locator('#opportunity-list tr').first()).toBeVisible();
    await expect(page.locator('#opportunity-footer')).toContainText('synthetic bars (DEVELOPMENT, not market data)');
    await expect(page.locator('#status-assets')).toContainText('synthetic (.SIM) · 0 live');
    await expect(page.locator('#status-data')).toHaveText('Synthetic development market (deterministic)');
    await expect(page.locator('#status-analysis')).toContainText('Genesis JS analysis on');
    await expect(page.locator('#opportunity-detail')).not.toContainText('No attention record');
    expect(errors).toEqual([]);
  });
}

test('the development API serves the synthesis and refuses live-only actions', async ({ request }) => {
  const health = await (await request.get(`${DEV}/api/health`)).json();
  expect(health.mode).toBe('DEVELOPMENT');
  expect(health.development.phase).toBe('SIMULATED');
  const investigation = await (await request.get(`${DEV}/api/genesis/investigation?instrument=BTC-USD.SIM`)).json();
  expect(investigation.mode).toBe('DEVELOPMENT_SYNTHETIC');
  expect(investigation.conclusion).toContain('not a probability, forecast or instruction');
  expect((await request.get(`${DEV}/api/genesis/investigation?instrument=BTC-USD`)).status()).toBe(400);
  const analysis = await (await request.get(`${DEV}/api/market/analysis?instrument=ETH-USD.SIM&seconds=300`)).json();
  expect(analysis.engine).toBe('GENESIS_JS');
  expect(analysis.basis).toBe('DEVELOPMENT_SYNTHETIC');
  expect(analysis.intelligence.trend.status).toBe('OK');
});
