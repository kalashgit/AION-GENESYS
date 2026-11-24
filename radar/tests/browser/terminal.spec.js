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
    await expect(page.getByRole('navigation', { name: 'Terminal pages' }).getByRole('link', { name: 'Radar' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#chart-panel')).toBeVisible();
    await expect(page.locator('#dossier-panel')).toBeVisible();
    await expect(page.locator('#events')).toBeVisible();
    await expect(page.locator('#flows-panel')).toContainText('Not connected');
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

test('production process can restart without losing an acknowledged event or duplicating evidence', async ({ page }) => {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = mkdtempSync(join(tmpdir(), 'genesis-runtime-restart-'));
  const host = 'http://127.0.0.1:8790';
  let child;
  async function start() {
    child = spawn(process.execPath, ['scripts/unified-radar.js'], {
      env: { ...process.env, GENESIS_PORT: '8790', GENESIS_DB: join(directory, 'owned.sqlite') },
    });
    await expect.poll(async () => {
      try {
        const response = await fetch(host + '/api/health', { signal: AbortSignal.timeout(500) });
        return (await response.json()).genesis_review;
      } catch { return 'WAITING'; }
    }).toBe('READY');
  }
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill('SIGTERM');
    const [code, signal] = await exited;
    expect([code, signal]).toEqual([0, null]);
  }
  try {
    await start();
    const before = await (await fetch(host + '/api/radar')).json();
    await page.goto(host);
    await expect(page.locator('#last-price')).toHaveText('$105.00');
    await page.locator('.event-card').first().getByRole('button', { name: /^Acknowledge/ }).click();
    await expect(page.locator('#pending-count')).toHaveText(String(before.counts.pending - 1));
    await stop();
    await start();
    await page.reload();
    await expect(page.locator('.event-card').first().locator('.reviewed')).toHaveText('✓ Reviewed');
    const after = await (await fetch(host + '/api/radar')).json();
    expect(after.genesisReviews).toEqual(before.genesisReviews);
    expect(after.investigations).toEqual(before.investigations);
    expect(after.sentinel).toEqual(before.sentinel);
    expect((await fetch(host + '/api/orders', { method: 'POST' })).status).toBe(404);
  } finally {
    await stop();
    rmSync(directory, { recursive: true, force: true });
  }
});
