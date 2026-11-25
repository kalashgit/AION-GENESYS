import { test, expect } from '@playwright/test';

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['TV', { width: 1920, height: 1080 }]]) {
  test(`${name} draws a support level and Fibonacci retracement that persist after reload`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /4 closed candles/);
    await expect(page.locator('#drawing-status')).toContainText(/saved drawing|No saved drawings/);
    await page.getByRole('button', { name: 'Clear' }).click();
    const clickChart = async (fx, fy) => {
      await page.locator('#btc-chart').scrollIntoViewIfNeeded();
      const box = await page.locator('#btc-chart').boundingBox();
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    };
    await page.getByRole('button', { name: 'S/R level' }).click();
    await expect(page.getByRole('button', { name: 'S/R level' })).toHaveAttribute('aria-pressed', 'true');
    await clickChart(0.4, 0.35);
    await expect(page.locator('#drawing-status')).toContainText('1 drawing(s) saved');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /1 drawing\(s\)/);
    await page.getByRole('button', { name: 'Fibonacci' }).click();
    await clickChart(0.5, 0.25);
    await clickChart(0.5, 0.55);
    await expect(page.locator('#drawing-status')).toContainText('2 drawing(s) saved');
    await page.getByRole('button', { name: 'Trendline' }).click();
    await clickChart(0.3, 0.6);
    await clickChart(0.7, 0.3);
    await expect(page.locator('#drawing-status')).toContainText('3 drawing(s) saved');
    await page.reload();
    await expect(page.locator('#drawing-status')).toContainText('3 saved drawing(s)');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /3 drawing\(s\)/);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('#drawing-status')).toContainText('2 drawing(s) saved');
    await page.locator('#btc-chart').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    await page.keyboard.press('Home');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /Arrow keys pan/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
