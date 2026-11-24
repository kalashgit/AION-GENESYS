import { test, expect } from '@playwright/test';

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['TV', { width: 1920, height: 1080 }],
]) {
  test(name + ' displays synthetic observations, episode and release', async ({ page }) => {
    const foreign = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === 'http://127.0.0.1:8789') return route.continue();
      foreign.push(route.request().url());
      return route.abort();
    });
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Market Intelligence Radar.' })).toBeVisible();
    await expect(page.locator('#market-health')).toHaveText('SYNTHETIC');
    await expect(page.locator('#last-price')).toHaveText('$105.00');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /4 closed candles/);
    await expect(page.locator('#episode-list')).toContainText('ACTIVE');
    await expect(page.locator('#sentinel-evidence')).toContainText('UP · DEVELOPING');
    await expect(page.locator('#event-list')).toContainText('Board publishes digital assets release');
    await expect(page.locator('#verity-review')).toContainText('ABSTAIN');
    await page.getByText('OIB investigation evidence', { exact: true }).click();
    await expect(page.locator('#investigations')).toContainText('BTC-USD · market to news');
    await expect(page.locator('#investigations')).toContainText('NVDA · news to market · insufficient coverage');
    await expect(page.locator('#investigations')).toContainText('Genesis evidence review · NO_TRADE');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(foreign).toEqual([]);
    expect(errors).toEqual([]);
    if (process.env.GENESIS_SCREENSHOTS) await page.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/${name}.png`, fullPage: true });
  });
}
