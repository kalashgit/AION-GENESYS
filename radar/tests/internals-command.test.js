import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROBE_STEPS, plan } from '../../scripts/internals.mjs';

const probe = (symbols, verdict = 'EXPAND_OK') => ({ verdict, measured: { symbols } });

test('the internals command follows the probe steps: 5 -> 10 -> 20, each after a passing probe at the current size', () => {
  assert.equal(plan('macro', '', null).ok, false, 'no probe yet');
  assert.match(plan('macro', '', null).message, /no resource probe has been run yet/);
  const macro = plan('macro', '', probe(5));
  assert.equal(macro.ok, true);
  assert.deepEqual(macro.target, ['NVDA', 'AAPL', 'TSLA', 'SPY', 'QQQ', 'UUP', 'IEF', 'VIXY', 'GLD', 'XLK']);
  assert.equal(plan('sectors', '', probe(5)).ok, false, '5 -> 20 skips a step');
  assert.match(plan('sectors', macro.target.join(','), probe(5)).message, /measured 5 symbols, not the current 10/);
  assert.equal(plan('sectors', macro.target.join(','), probe(10, 'HOLD')).ok, false);
  const sectors = plan('sectors', macro.target.join(','), probe(10));
  assert.equal(sectors.ok, true); assert.equal(sectors.target.length, 20);
  assert.equal(plan('off', sectors.target.join(','), null).target.length, 5, 'shrinking never needs a probe');
  assert.equal(plan('status', sectors.target.join(','), null).tier, 'sectors');
  const forced = plan('sectors', '', null, { force: true });
  assert.equal(forced.ok, true); assert.match(forced.message, /Forced by you/);
  assert.equal(plan('macro', 'NVDA,AAPL,TSLA,SPY,QQQ,MSFT,AMZN,GOOGL', probe(8)).target.length, 13, 'a custom base keeps its own symbols');
  assert.equal(plan('macro', 'NVDA,AAPL,TSLA,SPY,QQQ,MSFT,AMZN,GOOGL', probe(8)).ok, false, '13 is beyond the next step (10)');
});

test('the command uses the same steps as the resource probe', () => {
  const text = readFileSync(new URL('../../scripts/alpaca-resource-probe.mjs', import.meta.url), 'utf8');
  const steps = JSON.parse(`[${/steps:\s*\[([^\]]+)\]/.exec(text)[1]}]`);
  assert.deepEqual([...PROBE_STEPS], steps);
});
