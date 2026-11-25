import { test, expect } from '@playwright/test';

const keys = ['.topbar', '.watch-strip', '.rail', '#chart-panel', '#btc-chart', '#dossier-panel', '#cross-asset-panel', '#calendar-panel', '#flows-panel', '#events', '.statusbar'];

async function inventory(page) {
  return page.evaluate(selectors => {
    const visible = [...document.querySelectorAll('body *')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    return {
      count: visible.length,
      text: document.querySelector('.app-shell').innerText.replace(/\d{2}:\d{2}:\d{2} UTC/g, 'CLOCK').replace(/Theme: \w+/g, 'THEME'),
      rects: Object.fromEntries(selectors.map(selector => { const r = document.querySelector(selector).getBoundingClientRect(); return [selector, [r.x, r.y, r.width, r.height]]; })),
      canvas: getComputedStyle(document.body).backgroundColor,
    };
  }, keys);
}

for (const [name, viewport] of [['master', { width: 1536, height: 864 }], ['TV', { width: 1920, height: 1080 }], ['phone', { width: 390, height: 844 }]]) {
  test(`${name}: light and dark themes share identical layout, inventory and text`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/#radar');
    await expect(page.locator('#btc-chart')).toHaveAttribute('aria-label', /4 closed candles/);
    await page.waitForTimeout(300);
    const light = await inventory(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(300);
    const dark = await inventory(page);
    expect(dark.canvas).not.toBe(light.canvas);
    expect(dark.count).toBe(light.count);
    expect(dark.text).toBe(light.text);
    for (const key of keys) dark.rects[key].forEach((value, index) => expect(Math.abs(value - light.rects[key][index]), `${key}[${index}]`).toBeLessThanOrEqual(1));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.GENESIS_SCREENSHOTS) {
      await page.emulateMedia({ colorScheme: 'light' }); await page.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/shell-${name}-light.png` });
      await page.emulateMedia({ colorScheme: 'dark' }); await page.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/shell-${name}-dark.png` });
    }
  });
}

test('routes show one page at a time, move the shared chart and keep explicit preferences', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto('/');
  for (const route of ['charts', 'intelligence', 'portfolio', 'strategies', 'sources', 'alerts', 'calendar', 'settings', 'radar']) {
    await page.goto(`/#${route}`);
    await expect(page.locator(`[data-page="${route}"]`)).toBeVisible();
    await expect(page.locator('[data-page]:visible')).toHaveCount(1);
  }
  await page.getByRole('navigation', { name: 'Terminal pages' }).getByRole('link', { name: 'Charts' }).click();
  await expect(page.locator('#chart-slot-charts #chart-panel')).toHaveCount(1);
  await expect(page.locator('#chart-rail button')).toHaveCount(8);
  await page.locator('#chart-rail [data-tool="level"]').click();
  await expect(page.getByRole('button', { name: 'S/R level' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#portfolio');
  await expect(page.locator('#broker-disconnected')).toContainText('unknown, not zero');
  await page.goto('/#radar');
  await expect(page.locator('#chart-slot-radar #chart-panel')).toHaveCount(1);
  await page.getByRole('button', { name: /Theme:/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.overlay-toggles .unavailable').first()).toHaveAttribute('title', /Unavailable/);
  expect(errors).toEqual([]);
});

test('Sources shows the registry, purpose-specific rights and the twenty technology roles', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto('/#sources');
  await expect(page.locator('#sources-summary')).toContainText('Configured sources');
  await expect(page.locator('#source-registry tr').first()).toBeVisible();
  await page.locator('#source-registry .link-button').first().click();
  await expect(page.locator('#source-inspector')).toContainText('Identifier');
  await page.getByRole('button', { name: 'Rights' }).click();
  await expect(page.locator('#rights-table tr').first()).toBeVisible();
  const brokerWrites = await page.locator('#rights-table tr td:nth-child(11)').allTextContents();
  expect(brokerWrites.length).toBeGreaterThan(0);
  expect(brokerWrites.every(value => value === 'DENY')).toBe(true);
  const control = page.locator('#rights-table tr td:last-child button').first();
  await expect(control).toHaveText('Revoke');
  await control.click();
  await expect(control).toHaveText('Confirm revoke + delete data');
  await expect(page.locator('#rights-note')).toContainText('deletes the source');
  await page.getByRole('button', { name: 'Technology' }).click();
  await expect(page.locator('#tech-table tr')).toHaveCount(20);
  await expect(page.locator('#tech-note')).toContainText('not an active package');
  await expect(page.locator('#tech-counts')).toContainText('Active product packages');
  await expect(page.locator('#tech-counts')).toContainText('Awaiting founder disposition');
  const techRow = gate => page.locator('#tech-table tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${gate}$`) }) });
  await expect(techRow('T18')).toContainText('Founder disposition required');
  await expect(techRow('T01')).toContainText('active product package');
  await expect(techRow('T20')).not.toContainText('active product package');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('Strategies shows only recorded historical evidence and keeps research actions disabled', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.goto('/#strategies');
  await expect(page.locator('#library-list li')).toHaveCount(10);
  await expect(page.locator('#record-title')).toHaveText('Binance Vision personal historical replay');
  await expect(page.locator('#record-status')).toHaveText('Negative result');
  await page.getByRole('button', { name: 'Metrics' }).click();
  await expect(page.locator('#record-body')).toContainText('−5.910440%');
  await page.getByRole('button', { name: /Rights-aware historical evaluation path/ }).click();
  await expect(page.locator('#record-body')).toContainText('No verified metric is recorded');
  await expect(page.getByRole('button', { name: 'New research' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Import' })).toBeDisabled();
  const text = await page.locator('[data-page="strategies"]').innerText();
  for (const banned of ['Validated', 'Production Ready', 'Win Rate', 'Sharpe']) expect(text).not.toContain(banned);
  expect(errors).toEqual([]);
});
