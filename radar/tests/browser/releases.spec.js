import { test, expect } from '@playwright/test';

// Owned synthetic fixture adjusted in flight: one release received promptly, one received an hour late.
test('chart marks official releases at publication time and flags late intake', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    const template = body.events[0];
    const at = seconds => new Date(seconds * 1000).toISOString();
    const second = body.candles[1].start_ts + 30, third = body.candles[2].start_ts + 30;
    const events = [
      { ...template, id: 'owned-prompt', row_id: 'owned-prompt-1', published_at: at(second), recorded_at: at(second + 20) },
      { ...template, id: 'owned-late', row_id: 'owned-late-1', published_at: at(third), recorded_at: at(third + 3600) },
    ];
    await route.fulfill({ json: { ...body, events } });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /2 official release marker\(s\) in view, 1 late intake/);
  expect(errors).toEqual([]);
});
