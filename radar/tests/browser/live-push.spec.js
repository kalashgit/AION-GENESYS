import { test, expect } from '@playwright/test';

// Owned synthetic bars and a scripted server-sent event: the Terminal's live-push path, not market evidence.
const T0 = 1_764_000_000;
const candles = Array.from({ length: 60 }, (_, i) => {
  const c = 100 + Math.sin(i / 5);
  return { start_ts: T0 + i * 60, interval_seconds: 60, open: c - 0.1, high: c + 0.3, low: c - 0.3, close: c, volume: 4, quality: 'PROVISIONAL', revision: 1 };
});
const last = candles.at(-1).start_ts;

test('a pushed stored trade updates the price at once and a closed bar refreshes the chart before the 15 s poll', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let radarCalls = 0;
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    radarCalls += 1;
    await route.fulfill({ json: { ...body, mode: 'LIVE_INTELLIGENCE', candles, instrument: 'BTC-USD', interval_seconds: 60,
      market: { technicalByFrame: [], provider: 'COINBASE_EXCHANGE', availableInstruments: ['BTC-USD'], frames: [60], basis: 'TRADE_LAST',
        seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: false } } });
  });
  // A trade three bars after the newest candle: its price is shown, and the bar in between has closed.
  const event = { venue: 'COINBASE', instrument: 'BTC-USD', price: 123.45, eventMs: (last + 180) * 1000, receivedMs: Date.now(), persistedMs: Date.now(), sentMs: Date.now(), count: 2 };
  await page.route('**/api/stream', route => route.fulfill({ status: 200, headers: { 'Content-Type': 'text/event-stream' },
    body: `retry: 60000\n\nevent: trades\ndata: ${JSON.stringify(event)}\n\n` }));
  await page.goto('/#charts');
  await expect(page.locator('#last-price')).toHaveText('$123.45');
  await expect(page.locator('#last-price-label')).toHaveText('Last trade · pushed when stored');
  const before = radarCalls;
  await expect.poll(() => radarCalls, { timeout: 8000 }).toBeGreaterThan(before); // well before the 15 s poll
  await expect(page.locator('#last-price')).toHaveText('$123.45'); // the refresh keeps the newer pushed price, no flicker back
  expect(errors).toEqual([]);
});
