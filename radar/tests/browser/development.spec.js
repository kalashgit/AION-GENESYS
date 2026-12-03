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
    await expect(page.locator('#exchange-instrument optgroup')).toHaveCount(3);
    await expect(page.locator('#exchange-instrument optgroup').nth(2)).toHaveAttribute('label', 'Macro & sector ETF proxies · DEVELOPMENT synthetic');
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

test('cockpit bottom bar: position size from your own inputs, one plan with Intelligence, tilt guard and snapshot key', async ({ page, request }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await page.locator('#exchange-instrument').selectOption('SOL-USD.SIM');
  await expect(page.locator('#calculator-asset')).toContainText('SOL-USD.SIM');
  await expect(page.locator('#calc-out')).toContainText('Nothing is assumed');
  const calc = page.locator('#calc-form');
  await calc.locator('[name=equity]').fill('10000'); await calc.locator('[name=riskPct]').fill('1');
  await calc.locator('[name=entry]').fill('100'); await calc.locator('[name=stop]').fill('98'); await calc.locator('[name=target]').fill('106');
  await expect(page.locator('#calc-out')).toContainText('Long · risk 100 · stop 2.00% · exposure 5,000');
  await expect(page.locator('#calc-out')).toContainText('Cash in: X1 5,000 · X2 2,500 · X5 1,000 · X10 500');
  await expect(page.locator('#calc-out')).toContainText('R:R 3.00 : 1');
  await expect(page.locator('#calc-out')).toContainText('not a guaranteed fill');
  // The same per-asset plan is on the Intelligence page.
  await page.goto(`${DEV}/#intelligence`);
  await expect(page.locator('#intel-plan [name=entry]')).toHaveValue('100');
  await expect(page.locator('#intel-plan [name=t1]')).toHaveValue('106');
  await expect(page.locator('#intel-plan [name=stop]')).toHaveValue('98');
  // Tilt guard: a trade today and a limit of one trade a day turns it red, with a risk alert in the corner.
  const opened = await (await request.post(`${DEV}/api/journal`, { headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' },
    data: { action: 'OPEN', instrument: 'ETH', side: 'LONG', entryPrice: 4000, allocated: 200 } })).json();
  expect(opened.tradeId).toMatch(/^T-\d{8}-\d{3}$/);
  await page.goto(`${DEV}/#radar`);
  await page.locator('#tilt-limits summary').click();
  await page.locator('#tilt-form [name=maxTrades]').fill('1');
  await expect(page.locator('#tilt-status')).toHaveText('Limit reached');
  await expect(page.locator('#alert-zone-risk')).toContainText('trades a day (your own limit)');
  await page.locator('#tilt-form [name=maxTrades]').fill('');
  await expect(page.locator('#alert-zone-risk')).toBeHidden();
  // Snapshot key: saved on the TV and linked to the next journal record of that instrument.
  await page.locator('#snapshot-button').click();
  await expect(page.locator('#snapshot-status')).toContainText(/^Snapshot S-\d{14}-\d{5} saved/);
  const snapshotId = (await page.locator('#snapshot-status').textContent()).match(/S-\d{14}-\d{5}/)[0];
  const linked = await (await request.post(`${DEV}/api/journal`, { headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' },
    data: { action: 'OPEN', instrument: 'SOL', side: 'LONG', entryPrice: 100, allocated: 100 } })).json();
  expect(linked.entrySnapshotId).toBe(snapshotId);
  expect(errors).toEqual([]);
});

test('cockpit tape: aggressor-coloured prints, spread, CVD, a large filter with your own threshold, hidden in the News preset', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await expect(page.locator('#tape-list li').first()).toBeVisible();
  await expect(page.locator('#spread-badge')).toHaveText(/^Spread \d+\.\d{2} bps/);
  await expect(page.locator('#tape-note')).toContainText('DEVELOPMENT: synthetic prints, not market data');
  await expect(page.locator('#tape-meta')).toContainText(/CVD [+−]?\d/);
  expect(await page.locator('#cvd-chart rect').count()).toBeGreaterThan(10);
  expect(await page.locator('#tape-list li.tape-buy, #tape-list li.tape-sell').count()).toBeGreaterThan(0);
  await page.locator('#tape-min').fill('20000');
  await page.locator('#tape-filter [data-tape="large"]').click();
  await expect(page.locator('#tape-note')).toContainText('Large: your $20.0k');
  await expect(page.locator('#tape-list li:not(.large)')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#tape-min')).toHaveValue('20000');
  await page.locator('body').press('3');
  await expect(page.locator('#tape-panel')).toBeHidden();
  await page.locator('body').press('1');
  await expect(page.locator('#tape-panel')).toBeVisible();
  expect(errors).toEqual([]);
});

test('cockpit internals: macro proxies say what they stand in for, the sector heatmap compares with SPY, the strip keeps tradeable markets', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await page.locator('body').press('2');
  await expect(page.locator('#macro-rows .macro-row')).toHaveCount(4);
  await expect(page.locator('#macro-rows')).toContainText('Dollar');
  await expect(page.locator('#macro-rows')).toContainText('UUP proxy');
  await expect(page.locator('#macro-rows')).toContainText('price: up = yields down');
  await expect(page.locator('#macro-note')).toContainText('not the indices');
  await expect(page.locator('#sector-grid .sector-tile')).toHaveCount(11);
  await expect(page.locator('#sector-grid')).toContainText('Technology');
  await expect(page.locator('#sector-grid')).toContainText('vs SPY');
  expect(await page.locator('#market-strip .strip-row').count()).toBe(8);
  await expect(page.locator('#market-strip')).not.toContainText('UUP');
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
  await page.locator('body').press('1');
  expect(errors).toEqual([]);
});

test('sweep 4 without keys: the cockpit, calculator and journal say the eToro keys are not added, and show no broker price', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await expect(page.locator('#etoro-line')).toHaveText('eToro read-only keys not added yet (genesis.sh etoro-key).');
  await expect(page.locator('#calc-use-etoro')).toBeHidden();
  const calc = page.locator('#calc-form');
  await calc.locator('[name=equity]').fill('5000'); await calc.locator('[name=riskPct]').fill('1');
  await calc.locator('[name=entry]').fill('100'); await calc.locator('[name=stop]').fill('99');
  await expect(page.locator('#calc-out')).toContainText('eToro: keys not added, so eligibility and costs are unknown');
  await page.goto(`${DEV}/#portfolio`);
  await expect(page.locator('#journal-reconcile')).toContainText('eToro keys not added');
});

test('voice: a Siri-style command with a voice token changes the TV view within seconds', async ({ page, request }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#radar`);
  await expect(page.locator('#market-strip .strip-row').first()).toBeVisible();
  const device = await (await request.post(`${DEV}/api/voice/devices`, { headers: { 'content-type': 'application/json', 'x-radar-action': 'voice-device' },
    data: { name: `browser-test-${Date.now() % 100000}` } })).json();
  expect(device.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const said = await (await request.post(`${DEV}/api/voice/command`, { headers: { 'content-type': 'application/json', authorization: `Bearer ${device.token}` },
    data: { text: 'show solana, news layout' } })).json();
  expect(said.said).toBe('Showing Solana, news layout.');
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'news', { timeout: 6000 });
  await expect(page.locator('#calculator-asset')).toContainText('SOL-USD.SIM', { timeout: 6000 });
  // The TV reports what it shows on its next 1.5 s check-in; the status then names that market.
  await expect.poll(async () => (await (await request.get(`${DEV}/api/voice/status`, { headers: { authorization: `Bearer ${device.token}` } })).json()).said,
    { timeout: 6000 }).toMatch(/^Solana [\d,.]+/);
  await request.post(`${DEV}/api/voice/command`, { headers: { 'content-type': 'application/json', authorization: `Bearer ${device.token}` }, data: { text: 'execution' } });
  await expect(page.locator('#cockpit')).toHaveAttribute('data-workspace', 'execution', { timeout: 6000 });
  await request.post(`${DEV}/api/voice/devices/revoke`, { headers: { 'content-type': 'application/json', 'x-radar-action': 'voice-device' }, data: { id: device.id } });
  expect((await request.post(`${DEV}/api/voice/command`, { headers: { 'content-type': 'application/json', authorization: `Bearer ${device.token}` }, data: { text: 'show bitcoin' } })).status()).toBe(401);
  expect(errors).toEqual([]);
});

test('pre-trade check: your own rules, failed first, nothing passes without a threshold, synthetic never counts as live', async ({ page, request }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  // Guardian: an ETH trade already open in the journal is an overlap (counted once, however many earlier tests opened).
  await request.post(`${DEV}/api/journal`, { headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' },
    data: { action: 'OPEN', instrument: 'ETH', side: 'LONG', entryPrice: 4000, allocated: 200 } });
  await page.goto(`${DEV}/#radar`);
  await page.locator('#exchange-instrument').selectOption('ETH-USD.SIM');
  await expect(page.locator('#gate-asset')).toContainText('ETH-USD.SIM');
  await expect(page.locator('#gate-rows li').first()).toContainText('FAIL');
  await expect(page.locator('#gate-rows')).toContainText('Enter entry, invalidation and target.');
  const calc = page.locator('#calc-form');
  await calc.locator('[name=entry]').fill('100'); await calc.locator('[name=stop]').fill('98'); await calc.locator('[name=target]').fill('103');
  await page.locator('#gate-rules summary').click();
  const rules = page.locator('#gate-form');
  await expect(rules.locator('[name=netTargetPct]')).toHaveValue('5');
  await rules.locator('[name=minRR]').fill('2');
  await expect(page.locator('#gate-status')).toHaveText(/^2 checks failed$/);
  await expect(page.locator('#gate-rows li').first()).toHaveClass(/alert/);
  await expect(page.locator('#gate-rows li').first()).toContainText('R:R 1.50 vs your 2');
  await expect(page.locator('#gate-rows li').nth(1)).toContainText('1 open (journal)');
  await expect(page.locator('#gate-rows')).toContainText('Synthetic development market, not live.');
  // Guardian rows: a stop far below the synthetic ETH bid passes; crypto has no session gap; related exposure needs your limit.
  await expect(page.locator('#gate-rows li', { hasText: 'Invalidation outside the bid/ask' })).toHaveClass(/pass/);
  await expect(page.locator('#gate-rows li', { hasText: 'Gap risk before your stop' })).toHaveClass(/pass/);
  await expect(page.locator('#gate-rows li', { hasText: 'Related open exposure' })).toContainText('set your limit');
  await rules.locator('[name=maxRelated]').fill('0');
  await expect(page.locator('#gate-rows li', { hasText: 'Related open exposure' })).not.toContainText('set your limit');
  await rules.locator('[name=minRR]').fill('1');
  await expect(page.locator('#gate-status')).toHaveText(/^1 check failed$/);
  await expect(page.locator('#gate-note')).toContainText('not advice');
  expect(errors).toEqual([]);
});

test('sweep 8: the Sources coverage map lists every Master Codex source with a decision, and Intelligence shows news mentions honestly', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DEV}/#sources`);
  await page.locator('#registry-tabs button[data-tab="coverage"]').click();
  await expect(page.locator('#coverage-table tr')).toHaveCount(39);
  await expect(page.locator('#coverage-table')).toContainText('GDELT DOC 2.0 news mentions');
  await expect(page.locator('#coverage-table')).toContainText('Bank of Japan releases');
  await expect(page.locator('#coverage-table tr', { hasText: 'yfinance' })).toContainText('excluded');
  await expect(page.locator('#coverage-table tr', { hasText: 'FinGPT' })).toContainText('held');
  await expect(page.locator('#coverage-layers')).toContainText('Macro & central banks');
  await expect(page.locator('#coverage-actions')).toContainText('FRED');
  await expect(page.locator('#coverage-note')).toContainText('Connected means wired, not verified');
  await page.goto(`${DEV}/#intelligence`);
  await expect(page.locator('#intel-news-title')).toContainText('In the news');
  // DEVELOPMENT has no network sources: the panel says so instead of inventing headlines.
  await expect(page.locator('#intel-news-pace')).toContainText('not been polled');
  await expect(page.locator('#intel-news li')).toHaveText(['No recorded headlines for this market.']);
  await expect(page.locator('#intel-news-note')).toContainText('GDELT Project');
  expect(errors).toEqual([]);
});
