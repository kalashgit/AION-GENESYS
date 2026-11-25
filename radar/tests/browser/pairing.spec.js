import { test, expect } from '@playwright/test';

test('the TV starts a single-use pairing link, lists devices and the phone controls stay hidden locally', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/#settings');
  await expect(page.locator('#pair-tv')).toBeVisible();
  await expect(page.locator('#pair-remote')).toBeHidden();
  await page.locator('#pair-start').click();
  await expect(page.locator('#pair-link')).toHaveText(/^http:\/\/127\.0\.0\.1:\d+\/#pair=[A-Za-z0-9_-]{43}$/);
  await expect(page.locator('#pair-status')).toContainText(/Link expires in \d+s · single use/);
  await expect(page.locator('#pair-qr-note')).toContainText('Phone access is off');
  await expect(page.locator('#pair-pin')).toHaveText(/^\d{3} \d{3}$/);
  await expect(page.locator('#pair-enter')).toBeHidden();
  const link = await page.locator('#pair-link').textContent();
  await page.goto(link.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''));
  await expect(page.locator('#pair-devices li').first()).toContainText(/ · active · paired/);
  await expect(page).toHaveURL(/#settings$/);
  await page.locator('#pair-devices button', { hasText: 'Revoke' }).click();
  await expect(page.locator('#pair-devices li').first()).toContainText(/ · revoked · /);
  expect(errors).toEqual([]);
});
