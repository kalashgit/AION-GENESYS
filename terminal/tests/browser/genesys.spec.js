import { test, expect } from '@playwright/test';

async function feed(page) {
  let stream, id = 0;
  const stamp = Math.floor(Date.now() / 15000) * 15000 - 30000;
  const send = price => stream.send(JSON.stringify({ type: 'match', product_id: 'BTC-USD', trade_id: ++id, price: String(price), size: '1', time: new Date(stamp + id).toISOString() }));
  await page.route('https://api.exchange.coinbase.com/**', route => route.fulfill({ json: [] }));
  await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com', ws => { stream = ws; ws.onMessage(() => send(100)); });
  return { change: price => send(price) };
}
const acceptedLabel = 'GENESYS / UNVERIFIED · RESEARCH ONLY';

test('browser reaches extracted Python and validates immutable evidence identity', async ({ page }) => {
  await feed(page); await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00');
  const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/genesys/review'));
  await page.locator('#genesysReview').click();
  const response = await responsePromise; expect(response.status()).toBe(200);
  const request = response.request().postDataJSON(), result = await response.json();
  expect(request.schema).toBe('OracleGenesysRequest/2'); expect(request.snapshot.data_class).toBe('BROWSER_REFERENCE');
  expect(request.snapshot.candles).toHaveLength(1);
  expect(result.request_id).toBe(request.request_id); expect(result.snapshot_revision).toBe(request.snapshot_revision);
  expect(result.research_cutoff_ms).toBe(request.snapshot.as_of_ms); expect(result.snapshot_hash).toBe(request.snapshot_hash);
  expect(result.evidence_hash).toBe(request.evidence_hash); expect(result.strategy_evaluated).toBe(false);
  await expect(page.locator('#genesysStatus')).toHaveText(acceptedLabel);
  await expect(page.locator('#genesysDetail')).toContainText('No financial strategy evaluated');
  await expect(page.locator('#genesysDetail')).toHaveAttribute('data-evidence-hash', request.evidence_hash);
});

test('worker offline leaves chart and controls usable', async ({ page }) => {
  await feed(page); await page.route('**/api/genesys/review', route => route.fulfill({ status: 503, json: { error: 'Offline' } }));
  await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00'); await page.locator('#genesysReview').click();
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / OFFLINE OR REJECTED');
  await page.locator('[data-seconds="30"]').click(); await expect(page.locator('[data-seconds="30"]')).toHaveClass('active');
  await expect(page.locator('#price')).toHaveText('$100.00');
});

for (const mutation of ['request_id', 'snapshot_hash', 'evidence_hash', 'research_cutoff_ms', 'snapshot_revision', 'schema', 'missing', 'extra']) {
  test(`rejects a response with invalid ${mutation}`, async ({ page }) => {
    await feed(page);
    await page.route('**/api/genesys/review', async route => {
      const result = await (await route.fetch()).json();
      if (mutation === 'missing') delete result.strategy_evaluated;
      else if (mutation === 'extra') result.unexpected = true;
      else if (['research_cutoff_ms', 'snapshot_revision'].includes(mutation)) result[mutation]++;
      else result[mutation] = mutation === 'schema' ? 'OracleGenesysReview/1' : '0'.repeat(64);
      await route.fulfill({ json: result });
    });
    await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00'); await page.locator('#genesysReview').click();
    await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / OFFLINE OR REJECTED');
    await expect(page.locator('#genesysDetail')).not.toHaveAttribute('data-evidence-hash');
  });
}

test('changed candle contents supersede in-flight review without changing symbol or timeframe', async ({ page }) => {
  const market = await feed(page); let release, held, delivered;
  const gate = new Promise(resolve => release = resolve);
  const ready = new Promise(resolve => held = resolve);
  const done = new Promise(resolve => delivered = resolve);
  await page.route('**/api/genesys/review', async route => {
    const result = await (await route.fetch()).json(); held(); await gate;
    await route.fulfill({ json: result }).catch(() => {}); delivered();
  });
  await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00'); await page.locator('#genesysReview').click();
  await ready; market.change(101); await expect(page.locator('#price')).toHaveText('$101.00');
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / SUPERSEDED'); release(); await done;
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator('#genesysReview')).toBeEnabled();
  await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / SUPERSEDED');
});

test('older response cannot replace a newer accepted review', async ({ page }) => {
  const market = await feed(page); let release, held, delivered, count = 0;
  const gate = new Promise(resolve => release = resolve), ready = new Promise(resolve => held = resolve);
  const done = new Promise(resolve => delivered = resolve);
  await page.route('**/api/genesys/review', async route => {
    const result = await (await route.fetch()).json();
    const old = ++count === 1;
    if (old) { held(); await gate; }
    await route.fulfill({ json: result }).catch(() => {});
    if (old) delivered();
  });
  await page.goto('/'); await expect(page.locator('#price')).toHaveText('$100.00'); await page.locator('#genesysReview').click();
  await ready; market.change(101); await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / SUPERSEDED');
  await page.locator('#genesysReview').click(); await expect(page.locator('#genesysStatus')).toHaveText(acceptedLabel);
  const id = await page.locator('#genesysDetail').getAttribute('data-request-id'); release(); await done;
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator('#genesysDetail')).toHaveAttribute('data-request-id', id);
  await expect(page.locator('#genesysStatus')).toHaveText(acceptedLabel);
  market.change(102); await expect(page.locator('#genesysStatus')).toHaveText('GENESYS / SUPERSEDED');
});
