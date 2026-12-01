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

test('Intelligence renders the Genesis synthesis as an evidence count with conditions, never a probability', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await page.locator('#exchange-instrument').selectOption('ETH-USD.SIM');
  await page.goto(`${DEV}/#intelligence`);
  await expect(page.locator('#intel-direction')).toHaveText(/^(Evidence leans up ↑|Evidence leans down ↓|No qualified direction|Genesis abstains)$/);
  await expect(page.locator('#intel-probability')).toHaveText('Not evaluated (no calibration)');
  await expect(page.locator('#intel-target')).toHaveText(/^\d+ up · \d+ down$/);
  await expect(page.locator('#intel-summary')).toContainText('not a probability, forecast or instruction');
  await expect(page.locator('#intel-pulse')).toContainText('Trend 1h');
  await expect(page.locator('#intel-pulse')).toContainText('Regime (5m)');
  await expect(page.locator('#intel-history-basis')).toContainText(/closed 5m bars · an outcome counts when price reaches \+1 ATR/);
  await expect(page.locator('#intel-history li').first()).toBeVisible();
  await expect(page.locator('#intel-drivers li').first()).toHaveAttribute('title', /genesis-|sentinel-|pressure|attention/);
  await expect(page.locator('#intel-memory li').first()).toContainText(/UTC · (Evidence leans|No qualified direction|Genesis abstains)/);
  // Hurdle reality check: with no plan it measures a 5% move; with a plan it uses the plan's own target and invalidation.
  await expect(page.locator('#intel-reality')).toContainText(/4h: (touched \+5\.00% in \d+ of \d+ windows|no complete window)/);
  await expect(page.locator('#intel-reality')).toContainText('not the chance this trade works');
  await expect(page.locator('#intel-reality-basis')).toHaveText('(GENESIS_DEVELOPMENT_SYNTHETIC, synthetic)');
  const plan = page.locator('#intel-plan');
  await plan.locator('[name=entry]').fill('100'); await plan.locator('[name=t1]').fill('102'); await plan.locator('[name=stop]').fill('99');
  await expect(page.locator('#intel-reality')).toContainText(/touched \+2\.00% in \d+ of \d+ windows/);
  await expect(page.locator('#intel-reality')).toContainText('reached before invalidation');
  expect(errors).toEqual([]);
});

test('Charts offers formation, VWAP and liquidity overlays with an engine-backed VWAP in DEVELOPMENT', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#charts`);
  for (const overlay of ['formations', 'vwap', 'liquidity']) await expect(page.locator(`[data-overlay="${overlay}"]`)).toHaveCount(1);
  await page.locator('[data-overlay="vwap"]').check();
  await expect(page.locator('#vwap-toggle')).toHaveAttribute('title', /^VWAP: (UTC-day|NYSE)/);
  await expect(page.locator('#vwap-toggle')).not.toHaveClass(/unavailable/);
});

test('Portfolio keeps a private trade journal scored against +5% net on allocated capital', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#portfolio`);
  await expect(page.locator('#journal-status')).toHaveText(/\d+ closed · \d+ open/);
  await page.locator('#journal-record summary').click();
  const entry = page.locator('#journal-open');
  await entry.locator('[name=instrument]').fill('SOL');
  await entry.locator('[name=entryPrice]').fill('200');
  await entry.locator('[name=allocated]').fill('500');
  await entry.locator('[name=setup]').selectOption('PULLBACK');
  await entry.locator('button').click();
  await expect(page.locator('#journal-form-status')).toHaveText(/^Recorded T-\d{8}-\d{3} \(revision 1\)\.$/);
  const id = (await page.locator('#journal-form-status').textContent()).match(/T-\d{8}-\d{3}/)[0];
  const exit = page.locator('#journal-close');
  await exit.locator('[name=tradeId]').selectOption(id);
  await exit.locator('[name=exitPrice]').fill('212');
  await exit.locator('[name=proceeds]').fill('528');
  await exit.locator('[name=costsComplete]').check();
  await exit.locator('button').click();
  await expect(page.locator('#journal-trades')).toContainText(`${id}`);
  await expect(page.locator('#journal-trades tr', { hasText: id })).toContainText('+5.60%');
  await expect(page.locator('#journal-trades tr', { hasText: id })).toContainText('Reached +5% net');
  await expect(page.locator('#journal-groups')).toContainText('Setup: PULLBACK');
  await expect(page.locator('#journal-panel .panel-note')).toContainText('never sent to a phone');
  expect(errors).toEqual([]);
});

test('TV: the Radar cockpit fits one screen in true black, with sessions, countdown, strip, regime and presets', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${DEV}/#radar`);
  await expect(page.locator('#market-strip .strip-row').first()).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  const fit = await page.evaluate(() => ({ h: document.documentElement.scrollHeight - innerHeight, w: document.documentElement.scrollWidth - innerWidth,
    chart: document.querySelector('#btc-chart').getBoundingClientRect().height }));
  expect(fit.h, 'no vertical page scroll on the TV').toBeLessThanOrEqual(1);
  expect(fit.w, 'no horizontal page scroll').toBeLessThanOrEqual(1);
  expect(fit.chart, 'the chart keeps the height').toBeGreaterThanOrEqual(380);
  for (const id of ['#session-pills', '#regime-panel', '#strip-panel', '#chart-panel', '#calendar-panel', '#events', '#dossier-panel', '#workspace-presets']) {
    await expect(page.locator(id)).toBeInViewport();
  }
  await expect(page.locator('#session-pills li')).toHaveCount(5);
  await expect(page.locator('#session-pills')).toContainText('New York');
  await expect(page.locator('#session-pills')).toContainText('Crypto 24/7');
  await expect(page.locator('#countdown-time')).toHaveText(/^(\d+d )?\d\d:\d\d:\d\d$/);
  await expect(page.locator('#countdown-label')).toContainText(/FOMC statement|UTC/);
  await expect(page.locator('#regime-badge')).toHaveText(/^(Bull trend|Bear trend|High volatility|Crash|Consolidation|Transition|Warming up)$/);
  await expect(page.locator('#regime-note')).toContainText('not a confidence score');
  await expect(page.locator('#regime-asset')).toContainText('.SIM', { timeout: 10_000 });
  await expect(page.locator('.watch-strip')).toBeHidden();
  // Presets: keys 1-3, remembered after a reload.
  await page.locator('body').press('2');
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'macro');
  await page.locator('body').press('3');
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'news');
  await page.reload();
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'news');
  await expect(page.locator('#workspace-presets [data-workspace="news"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#workspace-presets [data-workspace="execution"]').click();
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'execution');
  await page.locator('#alert-sound').click();
  await expect(page.locator('#alert-sound')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#alert-sound').click();
  await expect(page.locator('#alert-zone-system')).toBeHidden();
  expect(errors).toEqual([]);
});

test('phone: the cockpit stacks into one column without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${DEV}/#radar`);
  await expect(page.locator('#market-strip .strip-row').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const order = await page.evaluate(() => ['#cockpit-bar', '#chart-panel', '#dossier-panel', '#regime-panel', '#calendar-panel'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top)));
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});
