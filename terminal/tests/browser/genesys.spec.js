import { test, expect } from '@playwright/test';

async function feed(page) {
  await page.route('https://api.exchange.coinbase.com/**', route => route.fulfill({ json: [] }));
  await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com', ws => ws.onMessage(() => {
    const time = new Date(Date.now() - 30000).toISOString();
    ws.send(JSON.stringify({ type: 'match', product_id: 'BTC-USD', trade_id: 1, price: '100', size: '1', time }));
  }));
}

test('terminal sends a bounded completed-bar snapshot and displays research-only review', async ({ page }) => {
  await feed(page);
  await page.route('**/api/genesys/review', async route => {
    const body = route.request().postDataJSON();
    expect(body.provider).toBe('COINBASE_EXCHANGE'); expect(body.data_class).toBe('BROWSER_REFERENCE');
    expect(body.candles).toHaveLength(1);
    expect(body.candles[0].open_time_ms + body.timeframe_seconds * 1000).toBeLessThanOrEqual(body.as_of_ms);
    await route.fulfill({ json: { schema: 'OracleGenesysReview/1', action: 'NO_TRADE', model_inference: false,
      symbol: body.symbol, candles_reviewed: 1, missing_buckets: 0, evidence_state: 'unverified' } });
  });
  await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00');
  await page.locator('#genesysReview').click();
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / RESEARCH ONLY');
  await expect(page.locator('#genesysDetail')).toContainText('NO TRADE');
});

test('research outage leaves chart and controls usable', async ({ page }) => {
  await feed(page); await page.route('**/api/genesys/review', route => route.fulfill({ status: 503, json: { error: 'Offline' } }));
  await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00');
  await page.locator('#genesysReview').click();
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / OFFLINE');
  await page.locator('[data-seconds="30"]').click(); await expect(page.locator('[data-seconds="30"]')).toHaveClass('active');
  await expect(page.locator('#price')).toHaveText('$100.00');
});

test('browser reaches the actual extracted Genesys Python core through the local adapter', async ({ page }) => {
  await feed(page); await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00');
  const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/genesys/review'));
  await page.locator('#genesysReview').click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const review = await response.json();
  expect(review.source_commit).toBe('9606d722eeb9dedf042a7751b381896c4091c6dd');
  expect(review.evidence_state).toBe('unverified'); expect(review.training_eligible).toBe(false);
  expect(review.snapshot_hash).toMatch(/^[a-f0-9]{64}$/);
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / RESEARCH ONLY');
});
