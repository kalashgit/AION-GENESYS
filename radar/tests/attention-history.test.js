import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { ATTENTION_HISTORY, attentionHistory, recordAttention } from '../attention-history.js';

const item = (tier, extra = {}) => ({ instrument: 'BTC-USD', tier, eligible: tier !== 'INELIGIBLE', phase: tier === 'ATTENTION' ? 'CONTINUATION' : 'QUIET',
  direction: tier === 'ATTENTION' ? 'UP' : 'NONE', score: tier === 'ATTENTION' ? 0.6 : 0.1, urgentCandidate: false, suppressed: [], reasons: [], ...extra });
const board = (...items) => ({ model: 'sentinel-attention/1', ranked: items.filter(i => i.tier !== 'INELIGIBLE'), ineligible: items.filter(i => i.tier === 'INELIGIBLE') });
const t = minutes => new Date(Date.parse('2026-11-24T12:00:00Z') + minutes * 60_000).toISOString();

test('first detection is immutable within a run; deterioration and re-detection are explicit new revisions', () => {
  const db = openDatabase(':memory:');
  try {
    assert.equal(recordAttention(db, board(item('OBSERVE')), t(0))[0].change, 'INITIAL_STATE');
    assert.deepEqual(recordAttention(db, board(item('OBSERVE')), t(1)), [], 'an unchanged state appends nothing');
    const first = recordAttention(db, board(item('ATTENTION')), t(2))[0];
    assert.equal(first.change, 'FIRST_DETECTION');
    assert.equal(first.firstDetectedAt, t(2));
    const phase = recordAttention(db, board(item('ATTENTION', { phase: 'PULLBACK' })), t(5))[0];
    assert.equal(phase.change, 'STATE_CHANGE');
    assert.equal(phase.firstDetectedAt, t(2), 'later evidence cannot move the first detection');
    const worse = recordAttention(db, board(item('OBSERVE')), t(9))[0];
    assert.equal(worse.change, 'DETERIORATION');
    assert.equal(worse.lastDetectionAt, t(2));
    assert.equal(worse.firstDetectedAt, null);
    const again = recordAttention(db, board(item('ATTENTION')), t(20))[0];
    assert.equal(again.change, 'RE_DETECTION');
    assert.equal(again.firstDetectedAt, t(20));
    assert.equal(again.lastDetectionAt, t(2));
    const gone = recordAttention(db, board(item('INELIGIBLE', { reasons: ['STALE_BARS'] })), t(21))[0];
    assert.equal(gone.change, 'INELIGIBLE_AFTER_DETECTION');
    const history = attentionHistory(db, 'BTC-USD', t(30));
    assert.deepEqual(history.map(row => row.revision), [6, 5, 4, 3, 2, 1]);
    assert.deepEqual(attentionHistory(db, 'BTC-USD', t(6)).map(row => row.revision), [3, 2, 1], 'as-of reads never see later revisions');
    const rows = db.prepare('SELECT lineage, rights_profile FROM evidence WHERE kind=? ORDER BY rowid').all(ATTENTION_HISTORY.kind);
    assert.equal(rows.length, 6);
    assert.ok(rows.slice(1).every(row => JSON.parse(row.lineage).length === 1));
    assert.ok(rows.every(row => row.rights_profile === ATTENTION_HISTORY.rightsProfile));
    assert.throws(() => db.prepare("UPDATE evidence SET body='{}' WHERE kind=?").run(ATTENTION_HISTORY.kind));
  } finally { db.close(); }
});

test('repeat urgent interruptions for one instrument are capped and the suppression is preserved', () => {
  const db = openDatabase(':memory:');
  try {
    const urgent = (phase, minutes) => recordAttention(db, board(item('ATTENTION', { urgentCandidate: true, phase })), t(minutes))[0];
    const first = urgent('CONTINUATION', 0);
    assert.equal(first.interrupt, true);
    recordAttention(db, board(item('OBSERVE')), t(5));
    const repeat = urgent('INITIAL_MOMENTUM', 10);
    assert.equal(repeat.interrupt, false);
    assert.ok(repeat.suppressed.includes('REPEAT_INTERRUPTION_CAP'));
    recordAttention(db, board(item('OBSERVE')), t(20));
    const later = urgent('CONTINUATION', 40);
    assert.equal(later.interrupt, true, 'the cap expires after 30 minutes');
    assert.equal(urgent('PULLBACK', 41).interrupt, false, 'a still-urgent state change does not interrupt again');
  } finally { db.close(); }
});

test('the live board exposes as-of attention history beside each instrument', async () => {
  const { opportunityBoard } = await import('../opportunities.js');
  const db = openDatabase(':memory:');
  try {
    recordAttention(db, board(item('OBSERVE')), t(0));
    const live = opportunityBoard(db, { coinbaseLive: true }, Date.parse(t(1)));
    const btc = [...live.ranked, ...live.ineligible].find(entry => entry.instrument === 'BTC-USD');
    assert.equal(btc.history.length, 1);
    assert.equal(btc.history[0].change, 'INITIAL_STATE');
    assert.equal(opportunityBoard(db, { coinbaseLive: true }, Date.parse(t(0)) - 1).ineligible.find(entry => entry.instrument === 'BTC-USD').history.length, 0);
  } finally { db.close(); }
});

test('the recorder worker appends on change and stops promptly on abort', async () => {
  const { runAttentionRecorder } = await import('../attention-history.js');
  const db = openDatabase(':memory:');
  const controller = new AbortController();
  let calls = 0;
  const run = runAttentionRecorder(db, () => { calls += 1; if (calls === 2) controller.abort(); return board(item(calls === 1 ? 'OBSERVE' : 'ATTENTION')); },
    controller.signal, { intervalMs: 5, clock: () => Date.parse(t(calls)) });
  await run;
  assert.equal(calls, 2);
  assert.ok(db.prepare('SELECT count(*) AS n FROM evidence WHERE kind=?').get(ATTENTION_HISTORY.kind).n >= 1);
  db.close();
});
