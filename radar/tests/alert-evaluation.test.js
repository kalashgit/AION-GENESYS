// The alert-quality harness: label guardrails, matching windows, duplicates, false attention, matched burden, the difference interval and
// extraction of first detections from the evidence store. Owned synthetic labels and alerts; nothing here is a result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { PROTOCOL_DEFAULTS as P, alertsFromEvidence, capBurden, compareArms, differenceInterval, evaluate, validateLabels } from '../alert-evaluation.js';

const T0 = Date.parse('2026-12-01T00:00:00Z'), MIN = 60_000;
const labelsOf = (events, extra = {}) => ({ protocol: P.version, reviewer: 'A. Reviewer', frozenAt: '2026-11-30T00:00:00Z',
  window: { fromMs: T0, toMs: T0 + 24 * 3_600_000 }, events, ...extra });
const event = (id, minute, instrument = 'BTC-USD') => ({ id, instrument, onsetMs: T0 + minute * MIN });
const alert = (minute, instrument = 'BTC-USD') => ({ instrument, timeMs: T0 + minute * MIN, kind: 'EPISODE_FIRST_DETECTION' });

test('labels must name an independent reviewer, a freeze time before the window and valid events', () => {
  assert.equal(validateLabels(labelsOf([event('e1', 60)])).ok, true);
  for (const bad of ['claude', 'Codex', 'agent', '', undefined]) assert.ok(validateLabels(labelsOf([event('e1', 60)], { reviewer: bad })).problems.includes('REVIEWER_NOT_INDEPENDENT_HUMAN'), String(bad));
  assert.ok(validateLabels(labelsOf([event('e1', 60)], { frozenAt: '2026-12-01T06:00:00Z' })).problems.includes('LABELS_FROZEN_AFTER_WINDOW_START'));
  assert.ok(validateLabels(labelsOf([event('e1', 60), event('e1', 90)])).problems.some(p => p.startsWith('EVENT_ID_INVALID')));
  assert.ok(validateLabels(labelsOf([event('late', 24 * 60 + 5)])).problems.some(p => p.startsWith('EVENT_OUTSIDE_WINDOW')));
  assert.equal(evaluate(labelsOf([event('e1', 60)], { reviewer: 'claude' }), []).status, 'LABELS_REJECTED');
});

test('matching: window edges, instrument, nearest event, duplicates, false attention and delay', () => {
  const labels = labelsOf([event('a', 100), event('b', 200), event('c', 300, 'ETH-USD')]);
  const alerts = [alert(95), alert(94.9), alert(110), alert(231), alert(230), alert(500), alert(300, 'SOL-USD')];
  const r = evaluate(labels, alerts, { ...P, minEvents: 1 });
  assert.equal(r.events, 3);
  assert.equal(r.detected, 2, 'a (95 and 110) and b (230) are detected; c has no ETH alert');
  assert.equal(r.missed, 1);
  assert.equal(r.duplicateAlerts, 1, 'the second alert for event a');
  assert.equal(r.unmatchedAlerts, 4, '94.9 (too early), 231 (too late), 500 and the SOL alert');
  assert.equal(r.alerts, 7);
  assert.equal(r.medianDetectionDelayMs, 30 * MIN, 'delays are -5 and +30 minutes; the upper median of two');
  assert.equal(r.recall, Number((2 / 3).toFixed(4)));
  assert.ok(r.recallCi95[0] < r.recall && r.recall < r.recallCi95[1]);
  assert.match(r.note, /Not a pass/);
  assert.equal(evaluate(labels, alerts).status, 'INCONCLUSIVE_SAMPLE', `fewer than ${P.minEvents} events is inconclusive`);
});

test('matched burden is an outcome-blind cap per instrument per day', () => {
  const alerts = Array.from({ length: 10 }, (_, i) => alert(i * 10));
  const { kept, dropped } = capBurden([...alerts, alert(24 * 60 + 5)], 6);
  assert.equal(kept.length, 7);
  assert.equal(dropped.length, 4);
  assert.deepEqual(kept.slice(0, 6).map(a => a.timeMs), alerts.slice(0, 6).map(a => a.timeMs), 'the first alerts of the day are kept, in arrival order');
});

test('difference interval and arm comparison: non-inferiority needs the lower bound above minus the margin', () => {
  const [lo, hi] = differenceInterval(40, 50, 35, 50);
  assert.ok(lo < 0.1 && hi > 0.1 && lo > -0.15, `[${lo}, ${hi}]`);
  const events = Array.from({ length: 40 }, (_, i) => event(`e${i}`, i * 30));
  const labels = labelsOf(events);
  const armA = events.map(e => alert((e.onsetMs - T0) / MIN + 2));
  const armB = events.slice(0, 20).map(e => alert((e.onsetMs - T0) / MIN + 2));
  const result = compareArms(labels, armA, armB, { ...P, burdenCapPerInstrumentDay: 100 });
  assert.equal(result.A.recall, 1);
  assert.equal(result.B.recall, 0.5);
  assert.equal(result.nonInferior, true, 'A is far above B');
  const reverse = compareArms(labels, armB, armA, { ...P, burdenCapPerInstrumentDay: 100 });
  assert.equal(reverse.nonInferior, false);
  assert.equal(reverse.verdict, 'NOT_SHOWN_NON_INFERIOR');
  assert.match(result.verdict, /not a pass/);
  assert.equal(compareArms(labelsOf([event('e', 1)], { reviewer: 'bot' }), [], []).status, 'LABELS_REJECTED');
});

test('alerts come from the evidence store: one first detection per episode and only urgent attention interruptions', () => {
  const db = openDatabase(':memory:');
  const at = minute => new Date(T0 + minute * MIN).toISOString();
  const add = (kind, key, minute, body, instrument = 'BTC-USD') => appendEvidence(db, { kind, source: 'test', key, instrument, receivedAt: at(minute), processedAt: at(minute),
    producerVersion: 'test', rightsProfile: 'owned-synthetic/1', body });
  add('EPISODE_REVISION', ['ep1', 1], 10, { episodeId: 'ep1', revision: 1 });
  add('EPISODE_REVISION', ['ep1', 2], 12, { episodeId: 'ep1', revision: 2 });
  add('EPISODE_REVISION', ['ep2', 1], 40, { episodeId: 'ep2', revision: 1 }, 'ETH-USD');
  add('ATTENTION_STATE', ['BTC-USD', 1], 15, { interrupt: 1 });
  add('ATTENTION_STATE', ['BTC-USD', 2], 16, { interrupt: 0 });
  const alerts = alertsFromEvidence(db, { fromMs: T0, toMs: T0 + 60 * MIN });
  assert.deepEqual(alerts.map(a => [a.kind, a.instrument, (a.timeMs - T0) / MIN]).sort((x, y) => x[2] - y[2]),
    [['EPISODE_FIRST_DETECTION', 'BTC-USD', 10], ['URGENT_ATTENTION', 'BTC-USD', 15], ['EPISODE_FIRST_DETECTION', 'ETH-USD', 40]]);
  const later = alertsFromEvidence(db, { fromMs: T0 + 20 * MIN, toMs: T0 + 25 * MIN, kinds: ['EPISODE_FIRST_DETECTION'] });
  assert.deepEqual(later.map(a => a.episodeId), ['ep2'], 'ep1 was detected before the window; ep2 falls inside the window plus the 30 minute matching grace');
  assert.equal(alertsFromEvidence(db, { fromMs: T0 + 20 * MIN, toMs: T0 + 25 * MIN, kinds: ['URGENT_ATTENTION'] }).length, 0);
  db.close();
});
