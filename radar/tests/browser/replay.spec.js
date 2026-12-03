import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGenesisDatabase } from '../../fixture.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../../sentinel-live.js';
import { appendRecord } from '../../store.js';

// Sweep 9: the REPLAY process over an owned LIVE-format store (synthetic test trades written through the live persistence
// path; not provider data). Labelled REPLAY, read-only, and nothing after the replayed moment reaches the page.
const HOST = 'http://127.0.0.1:8793';
const start = Date.parse('2026-11-24T10:00:00Z');
let directory, child;

function seed(path) {
  const db = openGenesisDatabase(path, 'LIVE');
  try {
    for (let i = 0; i < 540; i += 1) { // one trade every 20 s for 3 hours
      const ms = start + i * 20_000;
      const price = (100_000 + 40 * Math.sin(i / 9) + i * 0.8).toFixed(2);
      const trade = normalizeCoinbaseTrade({ trade_id: i + 1, time: new Date(ms).toISOString(), price, size: '0.002', sequence: i + 1000, product_id: 'BTC-USD' },
        'BTC-USD', ms + 50, 'WS_MATCHES');
      persistSentinelTrades(db, 'BTC-USD', [trade], ms + 51);
      // The live stream records a health poll per product; staleness in a replay reads these as they were recorded.
      if (i % 3 === 0) db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES ('coinbase-exchange-private:BTC-USD', ?, 'ok', ?, 3)")
        .run(new Date(ms + 60).toISOString(), new Date(ms).toISOString());
    }
    const release = (id, summary, iso) => appendRecord(db, 'events', { row_id: `${id}:1`, id, revision: 1, recorded_at: iso, published_at: iso, status: 'verified',
      source_id: 'federal-reserve', source_item_id: id, summary, url: `https://www.federalreserve.gov/${id.slice(0, 8)}.htm`, instrument_tags: '[]', content_hash: id, outbox: 0 });
    release('a'.repeat(64), 'Release A (recorded 10:30)', '2026-11-24T10:30:00.000Z');
    release('b'.repeat(64), 'Release B (recorded 12:30)', '2026-11-24T12:30:00.000Z');
  } finally { db.close(); }
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), 'genesis-replay-browser-'));
  const path = join(directory, 'live.sqlite');
  seed(path);
  child = spawn(process.execPath, ['scripts/replay-radar.js'], {
    env: { ...process.env, GENESIS_DB: path, GENESIS_REPLAY_PORT: '8793', GENESIS_REPLAY_FROM: '2026-11-24T11:00:00Z' }, stdio: 'ignore' });
  await expect.poll(async () => {
    try { return (await (await fetch(`${HOST}/api/health`, { signal: AbortSignal.timeout(500) })).json()).mode; } catch { return 'WAITING'; }
  }, { timeout: 20_000 }).toBe('REPLAY');
});

test.afterAll(async () => {
  if (child && child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGTERM'); await exited; }
  rmSync(directory, { recursive: true, force: true });
});

const asOf = page => page.locator('#replay-asof');
async function seek(page, value) {
  await page.locator('#replay-seek input[name="at"]').fill(value);
  await page.getByRole('button', { name: 'Go' }).click();
}

for (const [name, viewport] of [['TV', { width: 1920, height: 1080 }], ['phone', { width: 390, height: 844 }]]) {
  test(`${name}: REPLAY is labelled, steps and seeks, and never shows what was recorded later`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.goto(`${HOST}/`);
    await seek(page, '2026-11-24T11:00');
    await expect(asOf(page)).toHaveText('2026-11-24 11:00:00 UTC');
    await expect(page.locator('.replay-mark')).toHaveText('REPLAY');
    await expect(page).toHaveTitle(/Genesis REPLAY/);
    await expect(page.locator('#replay-basis')).toHaveText('REPLAY · COINBASE_TRADE_LAST');
    await expect(page.locator('#replay-chart-title')).toHaveText('BTC-USD · 1m');
    await expect(page.locator('#replay-tickers')).toContainText('BTC-USD');
    await expect(page.locator('#replay-tickers')).toContainText('replay');
    await expect(page.locator('#replay-tickers')).not.toContainText('live');
    await expect(page.locator('#replay-releases li')).toHaveCount(1);
    await expect(page.locator('#replay-releases')).toContainText('Release A');
    await expect(page.locator('#replay-not')).toContainText('Not replayed: order flow and quotes');
    // Step forward one hour: still before Release B (12:30).
    await page.getByRole('button', { name: 'Forward one hour' }).click();
    await expect(asOf(page)).toHaveText('2026-11-24 12:00:00 UTC');
    await expect(page.locator('#replay-releases li')).toHaveCount(1);
    await seek(page, '2026-11-24T12:45');
    await expect(asOf(page)).toHaveText('2026-11-24 12:45:00 UTC');
    await expect(page.locator('#replay-releases li')).toHaveCount(2);
    if (process.env.GENESIS_SCREENSHOTS) await page.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/replay-${name}.png`, fullPage: true });
    // The server view at this moment holds no bar that closed after it.
    const view = await (await fetch(`${HOST}/api/replay/view?instrument=BTC-USD&seconds=300`)).json();
    expect(view.mode).toBe('REPLAY');
    expect(view.chart.bars.length).toBeGreaterThan(20);
    for (const bar of view.chart.bars) expect((bar.start_ts + bar.interval_seconds) * 1000).toBeLessThanOrEqual(view.atMs);
    // At exactly 12:45:00.000 the 12:40 bar is not yet closed: the trade that closed it was received 50 ms later.
    expect(view.chart.bars.at(-1).start_ts * 1000).toBe(Date.parse('2026-11-24T12:35:00Z'));
    // Play advances the moment; pause holds it.
    await page.locator('#replay-speed').selectOption('900');
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.locator('#replay-state')).toHaveText('Playing 900×');
    await expect.poll(async () => (await asOf(page).textContent()) !== '2026-11-24 12:45:00 UTC', { timeout: 10_000 }).toBe(true);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.locator('#replay-state')).toHaveText('Paused');
    const held = await asOf(page).textContent();
    await page.waitForTimeout(2500);
    await expect(asOf(page)).toHaveText(held);
    if (name === 'phone') expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('REPLAY serves only its own page and routes; the live runtime does not serve the replay page', async () => {
  expect((await fetch(`${HOST}/radar.html`)).status).toBe(404);
  expect((await fetch(`${HOST}/api/radar`)).status).toBe(404);
  expect((await fetch(`${HOST}/api/journal`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' }, body: '{}' })).status).toBe(404);
  expect((await fetch('http://127.0.0.1:8789/replay.html')).status).toBe(404);
});
