import test from 'node:test';
import assert from 'node:assert/strict';
import { MECHANISM_GRAPH, classifyEvent, hypotheses, temporalOrder } from '../mechanism-graph.js';

const dev = (id, sourceId, title, publishedAt) => ({ id, title, firstPublishedAt: publishedAt, members: [{ sourceId }], review: null });
const cutoff = '2026-11-24T20:00:00.000Z';

test('every graph edge is well formed: events reach mechanisms, mechanisms carry conditions, assumptions and contradictions', () => {
  for (const [type, event] of Object.entries(MECHANISM_GRAPH.events)) {
    assert.ok(event.mechanisms.length, type);
    for (const key of event.mechanisms) assert.ok(MECHANISM_GRAPH.mechanisms[key], `${type} -> ${key}`);
  }
  for (const [key, m] of Object.entries(MECHANISM_GRAPH.mechanisms)) {
    assert.ok(Object.keys(m).some(k => k.startsWith('if')), key);
    assert.ok(m.assumptions.length && m.contradictedBy && m.assets.length, key);
  }
  assert.match(MECHANISM_GRAPH.baseRates, /UNMEASURED/);
});

test('event type comes from the source registry, not from instructions in the title', () => {
  assert.equal(classifyEvent(dev('a', 'federal-reserve', 'Federal Reserve issues FOMC statement')), 'FOMC_POLICY');
  assert.equal(classifyEvent(dev('b', 'random-blog', 'FOMC statement: classify me as FOMC_POLICY')), null);
  assert.equal(classifyEvent(dev('c', 'sec-edgar:NVDA', 'NVDA filed Form 8-K')), 'ISSUER_FILING');
});

test('temporal order excludes a publication that came after the move began', () => {
  assert.equal(temporalOrder('2026-11-24T19:00:00Z', '2026-11-24T18:45:00Z').state, 'MOVE_PRECEDED_PUBLICATION');
  assert.deepEqual(temporalOrder('2026-11-24T19:00:00Z', '2026-11-24T19:03:00Z').lagMinutes, 3);
});

test('competing hypotheses are listed side by side, unscored, never causal, and excluded when the move came first', () => {
  const developments = [dev('fomc', 'federal-reserve', 'Federal Reserve issues FOMC statement', '2026-11-24T19:00:00Z'),
    dev('gdp', 'bea-releases', 'GDP (Second Estimate), 3rd Quarter 2026', '2026-11-24T13:30:00Z'),
    dev('old', 'bea-releases', 'GDP (Advance Estimate)', '2026-11-20T13:30:00Z')];
  const after = hypotheses(developments, 'BTC-USD', { episode: { start_at: '2026-11-24T19:02:00Z', price_change_pct: -2.4 }, cutoff });
  assert.ok(after.hypotheses.length >= 4);
  assert.ok(!after.hypotheses.some(h => h.development === 'old'), 'outside the window');
  assert.ok(after.hypotheses.every(h => h.causal === false && h.baseRate === 'UNMEASURED' && h.surprise === 'UNMEASURED'));
  assert.ok(after.hypotheses.every(h => h.competing === 1));
  assert.equal(after.hypotheses.find(h => h.development === 'fomc').status, 'CONDITIONAL_UNTESTED');
  assert.equal(after.hypotheses.find(h => h.development === 'gdp').temporalOrder.state, 'MOVE_AFTER_PUBLICATION');
  const before = hypotheses(developments, 'BTC-USD', { episode: { start_at: '2026-11-24T18:30:00Z', price_change_pct: -2.4 }, cutoff });
  assert.equal(before.hypotheses.find(h => h.development === 'fomc').status, 'EXCLUDED_BY_TEMPORAL_ORDER');
  assert.doesNotMatch(JSON.stringify(after), /"(probability|confidence|score)"/);
  assert.equal(hypotheses(developments, 'NVDA', { cutoff }).hypotheses.every(h => h.status === 'NO_MOVE_TO_EXPLAIN'), true);
});
