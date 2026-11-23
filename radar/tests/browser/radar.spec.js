import { test, expect } from '@playwright/test';

test('canvas controls, official events, episode filters and responsive layout work', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Market Intelligence Radar.' })).toBeVisible();
  await expect(page.locator('#last-price')).toHaveText('$105.00');
  await expect(page.locator('#active-count')).toHaveText('1');
  await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /4 closed candles/);
  await expect(page.locator('.event-card')).toHaveCount(2);
  await expect(page.locator('#market-health')).toHaveText('DATA STALE');
  await expect(page.locator('#source-list')).toContainText('Updated at');
  const withOverlay = await page.locator('#btc-chart').screenshot();
  await page.getByLabel('Episode overlay', { exact: true }).uncheck();
  const withoutOverlay = await page.locator('#btc-chart').screenshot();
  expect(withOverlay.equals(withoutOverlay)).toBe(false);
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Line', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '1H', exact: true }).click();
  await expect(page.getByRole('button', { name: '1H', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Episode status').selectOption('resolved');
  await expect(page.locator('#episode-list tr')).toHaveCount(1);
  await expect(page.locator('#episode-list')).toContainText('RESOLVED');
  await page.getByRole('button', { name: 'Crypto', exact: true }).click();
  await expect(page.locator('.event-card')).toHaveCount(1);
  await expect(page.locator('.event-card')).toContainText('Bitcoin & stablecoins');
  await page.getByRole('button', { name: 'All releases', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#btc-chart')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('#last-price')).toHaveText('$105.00');
  expect(errors).toEqual([]);
});

test('acknowledgement and dismissal persist through reload and filter reviewed alerts', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#pending-count')).toHaveText('4');
  await page.locator('.event-card').first().getByRole('button', { name: /^Acknowledge/ }).click();
  await expect(page.locator('#pending-count')).toHaveText('3');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.locator('.event-card')).toHaveCount(1);
  await page.locator('.event-card').first().getByRole('button', { name: /^Dismiss/ }).click();
  await expect(page.locator('#pending-count')).toHaveText('2');
  await expect(page.locator('#event-list')).toContainText('All displayed alerts have been reviewed.');
  await page.locator('#episode-list tr').first().getByRole('button', { name: /^Acknowledge/ }).click();
  await expect(page.locator('#pending-count')).toHaveText('1');
  await page.reload();
  await expect(page.locator('#pending-count')).toHaveText('1');
  await expect(page.locator('.event-card .reviewed')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /buy|sell|place order/i })).toHaveCount(0);
});

test('API outage retains evidence and hostile summaries render as text', async ({ page }) => {
  await page.route('**/api/radar', async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.events[0].summary = '<img src=x onerror="window.compromised=true">';
    await route.fulfill({ response, json: data });
  });
  await page.goto('/');
  await expect(page.locator('.event-summary').first()).toContainText('<img src=x');
  await expect(page.locator('.event-summary img')).toHaveCount(0);
  await page.unroute('**/api/radar');
  await page.route('**/api/radar', route => route.abort());
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Last snapshot retained');
  await expect(page.locator('#last-price')).toHaveText('$105.00');
  expect(await page.evaluate(() => window.compromised)).toBeUndefined();
});
