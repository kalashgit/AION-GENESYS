import { test, expect } from '@playwright/test';
import { verifyClaims } from '../../claim-verification.js';

const claimRow = (id, source, hours, body) => ({ id, source_id: source, instrument: null, published_at: new Date(Date.parse('2026-11-24T10:00:00Z') + hours * 3_600_000).toISOString(),
  first_known_at: new Date(Date.parse('2026-11-24T10:00:00Z') + hours * 3_600_000 + 1000).toISOString(), body: { eventId: id, revision: 1, instruments: [], ...body } });
const claims = verifyClaims([
  claimRow('a', 'wire-a', 0, { summary: 'Exchange halts withdrawals pending audit review', syndicationFamily: 'A' }),
  claimRow('b', 'federal-reserve', 1, { summary: 'Federal Reserve issues FOMC statement' }),
], '2026-11-24T13:00:00Z');

// Owned synthetic live-mode responses; no provider data.
const frames = [15, 60, 300, 900, 3600, 14400, 86400, 604800];
const btc = { instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', rank: 1, eligible: true, tier: 'ATTENTION', score: 0.61, phase: 'CONTINUATION', direction: 'UP',
  close: 60000, lastClosedBarAt: '2026-11-24T14:00:00.000Z', reasons: [], suppressed: [], urgentCandidate: false, catalysts: [], missing: [],
  features: { zLong: 3.1, zShort: 2.4, atr14: 50, atrExpansion: 1.5, atrPct: 0.0008, efficiency: 0.6, movePct: 0.012 }, coverage: 1,
  swings: { confirmed: { low: { price: 59800, at: 1764000000, state: 'CONFIRMED' }, high: { price: 60020, at: 1764000600, state: 'CONFIRMED' } }, tentative: {} },
  invalidation: { price: 59800, at: 1764000000, state: 'CONFIRMED' }, feasibility: { status: 'NO_EXECUTABLE_BROKER_QUOTE' }, history: [] };
const board = { model: 'sentinel-attention/1', semantics: 'ATTENTION_PRIORITY_NOT_PROBABILITY', asOf: '2026-11-24T14:00:30.000Z', computeMs: 1,
  coverage: { requested: 2, eligible: 1, ineligible: 1, stale: 0 }, qualified: 1, message: null, urgentCandidates: [],
  ranked: [btc], ineligible: [{ instrument: 'ETH-USD', eligible: false, tier: 'INELIGIBLE', reasons: ['INSUFFICIENT_COVERAGE'], barsUsed: 12, history: [] }] };
const pressure = { model: 'mtf-pressure/1', asOf: '2026-11-24T14:00:30.000Z', frames, computeMs: 1,
  rows: [{ instrument: 'BTC-USD', cells: frames.map(frame => ({ frame, state: frame >= 900 ? 'UP' : 'MIXED', symbol: frame >= 900 ? '↑' : '·', z: frame >= 900 ? 1.4 : 0.2, bars: 21 })),
    summary: { label: 'POSITIVE', up: 5, down: 0, mixed: 3, available: 8, frames: 8 } }],
  context: { 'BTC-USD': { marketPressure: { label: 'POSITIVE', up: 5, down: 0, mixed: 3, available: 8, frames: 8 }, officialInformation: { count: 0, latest: [] },
    analystOutlook: {}, socialSentiment: {}, brokerFeasibility: { state: 'ETORO_CREDENTIAL_PENDING' } } },
  tickers: [{ instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', state: 'LIVE', last: 60000, change: 0.004, lastClosedAt: '2026-11-24T14:00:00.000Z', changeSince: '2026-11-24T08:00:00.000Z' }],
  crossAsset: { method: 'test', window: 60, pairs: [{ a: 'BTC-USD', b: 'ETH-USD', rho: 0.91, samples: 60, from: '2026-11-24T13:00:00.000Z', to: '2026-11-24T14:00:00.000Z' }] } };

test('Intelligence shows a deterministic investigation with no fabricated probability or target', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/radar?*', async route => {
    const body = await (await route.fetch()).json();
    await route.fulfill({ json: { ...body, mode: 'LIVE_INTELLIGENCE', market: { provider: 'OWNED_TEST', availableInstruments: ['BTC-USD'], frames: [60], basis: 'TRADE_LAST',
      seriesQuality: 'PROVISIONAL', historicalFrames: [], technicalAnalysis: false, technicalByFrame: [], sourceId: 'owned' } } });
  });
  await page.route('**/api/opportunities', route => route.fulfill({ json: board }));
  await page.route('**/api/market/pressure', route => route.fulfill({ json: pressure }));
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.route('**/api/intelligence/brief?*', route => route.fulfill({ json: { validator: 'evidence-grounding/1', accepted: [{ text: 'Attention for BTC-USD is attention.', evidenceIds: ['a'.repeat(64)], at: '2026-11-24T14:00:00.000Z' }], rejected: [{ index: 1, reason: 'UNGROUNDED_NUMBER' }] } }));
  await page.route('**/api/intelligence/hypotheses?*', route => route.fulfill({ json: { hypotheses: [{ development: 'b', title: 'Federal Reserve issues FOMC statement', eventType: 'FOMC_POLICY',
    mechanismLabel: 'Expected policy rate and real yields', conditionalDirection: ['hawkish → down', 'dovish → up'], observedDirection: 'DOWN',
    temporalOrder: { state: 'MOVE_PRECEDED_PUBLICATION', lagMinutes: -12 }, status: 'EXCLUDED_BY_TEMPORAL_ORDER', contradictedBy: 'x', competing: 0 }],
    note: 'None is ranked, scored or called causal.', surprise: 'UNMEASURED', baseRates: 'UNMEASURED' } }));
  await page.route('**/api/intelligence/claims', route => route.fulfill({ json: claims }));
  await page.goto('/#intelligence');
  await expect(page.locator('#intel-direction')).toHaveText('Continuation · Up ↑');
  await expect(page.locator('#intel-workflow')).toContainText('ProposeNot evaluated');
  await expect(page.locator('#intel-probability')).toHaveText('Not evaluated');
  await expect(page.locator('#intel-target')).toHaveText('Not evaluated');
  await expect(page.locator('#intel-opps')).toContainText('Not evaluated');
  await expect(page.locator('.intel-direction')).not.toContainText('%');
  await expect(page.locator('#intel-pulse')).toContainText('Risk levelNot evaluated');
  await expect(page.locator('#intel-risks')).toContainText('Moves with ETH-USD (ρ 0.91): not independent evidence');
  await expect(page.locator('#intel-scenarios li')).toHaveCount(3);
  await expect(page.locator('#intel-scenarios li').first()).toContainText('60,050.00 – 60,100.00');
  await expect(page.locator('#intel-scenarios')).toContainText('Probability: not evaluated');
  await page.fill('#intel-plan input[name=entry]', '60000');
  await page.fill('#intel-plan input[name=t1]', '60300');
  await page.fill('#intel-plan input[name=stop]', '59900');
  await expect(page.locator('#intel-rr')).toHaveText('3.00 : 1 (your plan)');
  await expect(page.locator('#intel-plan-out')).toContainText('T1 60,300.00: gross +0.50% from entry');
  await page.reload();
  await expect(page.locator('#intel-plan input[name=entry]')).toHaveValue('60000');
  await expect(page.locator('#intel-rr')).toHaveText('3.00 : 1 (your plan)');
  await page.getByRole('button', { name: 'ETH-USD' }).click();
  await expect(page.locator('#intel-scenarios')).toContainText('Unavailable until the attention model');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#intel-brief li')).toHaveCount(1);
  await expect(page.locator('#intel-brief .cite')).toHaveAttribute('href', `/api/trace?evidence=${'a'.repeat(64)}`);
  await expect(page.locator('#intel-brief-note')).toContainText('1 statement(s) passed evidence-grounding/1; 1 withheld');
  await expect(page.locator('#intel-hypotheses tr')).toHaveCount(1);
  await expect(page.locator('#intel-hypotheses')).toContainText('excluded by temporal order');
  await expect(page.locator('#intel-hyp-note')).toContainText('called causal');
  await expect(page.locator('#intel-claims tr')).toHaveCount(2);
  await expect(page.locator('#intel-claims-count')).toContainText('1 confirmed · 1 tentative');
  await expect(page.locator('#intel-claims tr').first()).toContainText('macro cross asset');
  await expect(page.locator('#intel-claims')).toContainText('detected unverified');
  expect(errors).toEqual([]);
  if (process.env.GENESIS_SCREENSHOTS) await page.screenshot({ path: `${process.env.GENESIS_SCREENSHOTS}/intelligence-fixture.png` });
});
