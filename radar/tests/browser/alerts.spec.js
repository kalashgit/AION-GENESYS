import { test, expect } from '@playwright/test';

test('alert inbox acknowledges through receipts and the calendar lists official releases with time zones', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto('/#alerts');
  await expect(page.locator('#alert-list .alert-item').first()).toBeVisible();
  await expect(page.locator('#alert-list')).toContainText('Sentinel episode');
  await expect(page.locator('#alert-list')).toContainText('Observational');
  const unread = Number((await page.locator('#alert-unread').textContent()).split(' ')[0]);
  expect(unread).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Urgent' }).click();
  await expect(page.locator('#alert-list')).toContainText('No urgent alerts.');
  await page.getByRole('button', { name: 'All', exact: true }).first().click();
  await page.locator('#alert-list .alert-item.unread .button').first().click();
  await expect(page.locator('#alert-unread')).toHaveText(`${unread - 1} unread`);
  await page.goto('/#calendar');
  await expect(page.locator('#calendar-page-status')).toContainText('Fixture mode');
  await expect(page.locator('#calendar-timeline .timeline-item').first()).toContainText('UTC');
  await page.selectOption('#calendar-tz', 'local');
  await expect(page.locator('#calendar-timeline .timeline-item').first()).toContainText('local');
  expect(errors).toEqual([]);
});
