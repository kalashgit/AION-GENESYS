import { test, expect } from '@playwright/test';

// Issue #105: owned synthetic LIVE-mode payloads (no provider data). The chart picker lists crypto and IEX equities
// in separate groups, the frame list follows the selected market, and equity labels never claim the consolidated tape.
const groups = [{ label: 'Crypto · Coinbase Exchange', instruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'] },
  { label: 'US equities · IEX via Alpaca', instruments: ['NVDA.IEX', 'SPY.IEX'] }];
const available = groups.flatMap(group => group.instruments);
const start = Math.floor(Date.parse('2026-11-25T15:00:00Z') / 1000);
const candles = Array.from({ length: 30 }, (_, i) => ({ start_ts: start + i * 60, interval_seconds: 60, open: 100 + i * 0.1, high: 100.4 + i * 0.1,
  low: 99.8 + i * 0.1, close: 100.2 + i * 0.1, volume: 50 + i, quality: 'PROVISIONAL_IEX_SINGLE_VENUE', revision: 1, session: 'REGULAR', coverage: 'CONNECTED', retained: true }));

function market(instrument, rights) {
  const equity = instrument.endsWith('.IEX');
  return equity
    ? { provider: 'ALPACA_IEX', availableInstruments: available, instrumentGroups: groups, frames: [15, 60, 300, 900, 3600, 86400], basis: 'TRADE_LAST_SINGLE_VENUE',
      seriesQuality: 'PROVISIONAL_IEX_SINGLE_VENUE', historicalFrames: [60, 300, 900, 3600, 86400], technicalAnalysis: false, technicalByFrame: [], sourceId: 'alpaca-iex:stream',
      venue: 'IEX', session: { state: 'REGULAR' }, streamPhase: 'SUBSCRIBED', rights,
      coverageNote: 'One US exchange (IEX) via Alpaca: prices and volume are a partial view of US trading, not the consolidated tape and not an eToro quote.' }
    : { provider: 'COINBASE_EXCHANGE', availableInstruments: available, instrumentGroups: groups, frames: [15, 60, 300, 900, 3600, 14400, 86400, 604800], basis: 'TRADE_LAST',
      seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: false, technicalByFrame: [], sourceId: 'coinbase-exchange-private:BTC-USD' };
}

async function routeLive(page, { rights = { observe: true, derive: true, retain: true, display: true } } = {}) {
  await page.route('**/api/radar?*', async route => {
    const params = new URL(route.request().url()).searchParams;
    const requested = params.get('instrument');
    const instrument = available.includes(requested) ? requested : 'BTC-USD';
    const equity = instrument.endsWith('.IEX');
    const seconds = Number(params.get('seconds'));
    const frames = market(instrument, rights).frames;
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, mode: 'LIVE_INTELLIGENCE', instrument, interval_seconds: frames.includes(seconds) ? seconds : 60,
      market: market(instrument, rights), candles: equity && rights.derive ? candles : equity ? [] : body.candles,
      sources: [...body.sources, { id: 'alpaca-iex:stream', name: 'Alpaca · IEX US equities', kind: 'market', status: 'ok', stale: false, phase: 'SUBSCRIBED', session: 'REGULAR' }] } });
  });
  await page.route('**/api/opportunities', route => route.fulfill({ status: 404, json: { error: 'not in test' } }));
  await page.route('**/api/market/pressure', route => route.fulfill({ status: 404, json: { error: 'not in test' } }));
}

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['TV', { width: 1920, height: 1080 }]]) {
  test(`${name}: the chart picker groups crypto and IEX equities and the frame list follows the selected market`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await routeLive(page);
    await page.setViewportSize(viewport);
    await page.goto('/');
    const picker = page.locator('#exchange-instrument');
    await expect(picker.locator('optgroup')).toHaveCount(2);
    await expect(picker.locator('optgroup[label="US equities · IEX via Alpaca"] option')).toHaveText(['NVDA · IEX', 'SPY · IEX']);
    await picker.selectOption('NVDA.IEX');
    await expect(page.locator('#chart-source')).toContainText('Alpaca · IEX single venue');
    await expect(page.locator('#chart-source')).toContainText('regular session');
    await expect(page.locator('#chart-source')).toHaveAttribute('title', /not the consolidated tape/);
    await expect(page.locator('#market-mode')).toHaveText('IEX');
    await expect(page.locator('#exchange-interval option')).toHaveText(['15s', '1m', '5m', '15m', '1h', '1d']);
    await picker.selectOption('BTC-USD');
    await expect(page.locator('#market-mode')).toHaveText('COINBASE');
    await expect(page.locator('#exchange-interval option')).toHaveText(['15s', '1m', '5m', '15m', '1h', '4h', '1d', '1w']);
    expect(errors).toEqual([]);
  });
}

test('an equity without the founder rights attestation shows why no candles exist instead of an empty chart', async ({ page }) => {
  await routeLive(page, { rights: { observe: true, derive: false, retain: false, display: true } });
  await page.goto('/');
  await page.locator('#exchange-instrument').selectOption('SPY.IEX');
  await expect(page.locator('#chart-empty')).toBeVisible();
  await expect(page.locator('#chart-empty-detail')).toContainText('founder rights attestation');
});
