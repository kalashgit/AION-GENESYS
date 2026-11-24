import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { parseCompanyFundamentals } from '../company-fundamentals.js';

const python = new URL('../../.local/financetoolkit/bin/python', import.meta.url).pathname;
const script = new URL('../../scripts/financetoolkit_parity.py', import.meta.url).pathname;
const identity = { cik: '0001045810', instrument: 'NVDA' };
const quarterly = { end: '2026-09-30', form: '10-Q', filed: '2026-11-17', accn: '0001045810-26-000002' };
const annual = { start: '2025-01-01', end: '2025-12-31', form: '10-K', filed: '2026-01-25', accn: '0001045810-26-000001' };
const payload = (assets, liabilities, income, revenue) => ({ cik: 1045810, facts: { 'us-gaap': {
  AssetsCurrent: { units: { USD: [{ ...quarterly, val: assets }] } }, LiabilitiesCurrent: { units: { USD: [{ ...quarterly, val: liabilities }] } },
  NetIncomeLoss: { units: { USD: [{ ...annual, val: income }] } }, Revenues: { units: { USD: [{ ...annual, val: revenue }] } } } } });

test('native matched-filing ratios equal FinanceToolkit 2.3.5 model functions on identical facts', { skip: !existsSync(python) && 'isolated FinanceToolkit venv not installed' }, () => {
  const cases = [[100, 25, 20, 200], [80_126_000_000, 18_047_000_000, 72_880_000_000, 130_497_000_000], [1.5, 3, -7.25, 29], [7, 3, 1, 3]];
  const pairs = cases.flatMap(values => {
    const parsed = parseCompanyFundamentals(payload(...values), identity, Date.parse('2026-11-24T12:00:00Z'));
    return ['currentRatio', 'annualNetMargin'].map(metric => ({ metric, numerator: parsed[metric].numerator.value, denominator: parsed[metric].denominator.value, native: parsed[metric].ratio }));
  });
  const run = spawnSync(python, ['-I', script], { input: JSON.stringify(pairs), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const { financetoolkit, results } = JSON.parse(run.stdout);
  assert.equal(financetoolkit, '2.3.5');
  pairs.forEach((pair, index) => assert.equal(results[index], pair.native, `${pair.metric} ${pair.numerator}/${pair.denominator}`));
  const missing = parseCompanyFundamentals({ cik: 1045810, facts: { 'us-gaap': { AssetsCurrent: { units: { USD: [{ ...quarterly, val: 5 }] } } } } }, identity, Date.parse('2026-11-24T12:00:00Z'));
  assert.equal(missing.currentRatio, null, 'a missing denominator yields no ratio rather than a guess');
});
