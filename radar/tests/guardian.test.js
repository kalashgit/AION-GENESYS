// Guardian v2 folded into the one terminal: earnings-gap estimate from SEC filings, and the founder's pre-trade check
// recorded with each journal entry (Critical Review of Original Guardian Concept; no separate project, no order path).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { CADENCE, earningsCadence, earningsOutlook, recordEarningsCadence } from '../earnings-cadence.js';
import { secSources } from '../official-intelligence.js';
import { pollIntelligence } from '../live-intelligence.js';
import { gateAtEntry, journalSummary, journalTrades, recordTrade } from '../trade-journal.js';

const DAY = 86_400_000;
const filing = (n, form, at, items = []) => ({ accession: `0001045810-26-${String(n).padStart(6, '0')}`, form, publishedAtMs: Date.parse(at), items });
// Quarterly Item 2.02 releases ~91 days apart, an 8-K/A and a same-week duplicate that must not shorten the cadence.
const history = [
  filing(1, '8-K', '2025-11-19T21:20:00Z', ['2.02', '9.01']),
  filing(2, '8-K', '2026-02-25T21:20:00Z', ['2.02', '9.01']),
  filing(3, '8-K', '2026-02-27T13:00:00Z', ['2.02']), // follow-up two days later: the same release
  filing(4, '8-K', '2026-05-28T20:30:00Z', ['2.02']),
  filing(5, '8-K/A', '2026-06-02T20:30:00Z', ['2.02']),
  filing(6, '8-K', '2026-07-01T20:30:00Z', ['5.02']), // not an earnings release
  filing(7, '8-K', '2026-08-27T20:30:00Z', ['2.02', '9.01']),
  filing(8, '10-Q', '2026-08-27T21:00:00Z'),
  filing(9, '8-K', '2026-11-19T21:25:00Z', ['2.02', '9.01']),
];

test('cadence: last Item 2.02 release plus the min/max of recent quarterly gaps; duplicates, amendments and other items ignored', () => {
  const c = earningsCadence(history, 'NVDA');
  assert.equal(c.state, 'ESTIMATED');
  assert.deepEqual(c.releases.map(r => r.at.slice(0, 10)), ['2025-11-19', '2026-02-25', '2026-05-28', '2026-08-27', '2026-11-19']);
  assert.deepEqual(c.gapsDays, [98, 92, 91, 84]);
  assert.equal(c.basisGaps, 4);
  assert.equal(c.window.earliestAt.slice(0, 10), '2027-02-11', '84 days after 19 Nov');
  assert.equal(c.window.latestAt.slice(0, 10), '2027-02-25', '98 days after 19 Nov');
  assert.equal(earningsCadence(history.slice(0, 2), 'NVDA').state, 'IRREGULAR', 'one gap is not a cadence');
  assert.equal(earningsCadence([], 'NVDA').state, 'NO_RELEASE_ON_RECORD');
  // A 30-day gap (not quarter-like) is shown but not used for the window.
  const odd = earningsCadence([filing(1, '8-K', '2026-01-01T00:00:00Z', ['2.02']), filing(2, '8-K', '2026-01-31T00:00:00Z', ['2.02']),
    filing(3, '8-K', '2026-05-01T00:00:00Z', ['2.02'])], 'X');
  assert.deepEqual(odd.gapsDays, [30, 90]); assert.equal(odd.basisGaps, 1); assert.equal(odd.state, 'IRREGULAR');
});

test('outlook: upcoming, in window, overdue; recorded once per latest release; never before it was known', () => {
  const db = openDatabase(':memory:');
  try {
    const source = { id: 'sec-edgar:NVDA', rightsProfile: 'sec-public-submissions-metadata/1' };
    const recordedAt = '2026-12-03T10:00:00.000Z';
    assert.equal(recordEarningsCadence(db, source, earningsCadence(history, 'NVDA'), recordedAt), 1);
    assert.equal(recordEarningsCadence(db, source, earningsCadence(history, 'NVDA'), '2026-12-03T10:02:00.000Z'), 0, 'same last release: nothing new');
    const body = JSON.parse(db.prepare('SELECT body FROM evidence WHERE kind = ?').get(CADENCE.kind).body);
    assert.equal(body.semantics, 'ESTIMATE_FROM_FILING_HISTORY_NOT_A_CALENDAR'); assert.equal(body.training_eligible, false);
    const at = iso => Date.parse(iso);
    assert.equal(earningsOutlook(db, 'NVDA.IEX', at('2026-12-03T09:59:00Z')).state, 'NOT_KNOWN', 'not known before it was recorded');
    const upcoming = earningsOutlook(db, 'NVDA.IEX', at('2026-12-05T00:00:00Z'));
    assert.equal(upcoming.state, 'UPCOMING'); assert.equal(Math.round(upcoming.daysToEarliest), 69); assert.match(upcoming.note, /not a calendar/);
    assert.equal(earningsOutlook(db, 'NVDA', at('2027-02-15T00:00:00Z')).state, 'IN_WINDOW');
    const overdue = earningsOutlook(db, 'NVDA', at('2027-03-01T00:00:00Z'));
    assert.equal(overdue.state, 'OVERDUE'); assert.ok(overdue.daysToLatest < 0);
    assert.equal(earningsOutlook(db, 'BTC-USD', at('2026-12-05T00:00:00Z')).state, 'NOT_KNOWN');
  } finally { db.close(); }
});

test('the SEC poll records the cadence from the whole filing list in the same transaction as the filings', async () => {
  const db = openDatabase(':memory:');
  try {
    const [nvda] = secSources('ops@example.com');
    const rows = [...history.filter(f => !f.form.endsWith('/A')).map(f => f), ...Array.from({ length: 70 }, (_, i) => filing(100 + i, '4', `2026-11-${String(20 + (i % 10)).padStart(2, '0')}T12:00:00Z`))];
    const payload = { cik: 1045810, filings: { recent: {
      accessionNumber: rows.map(r => r.accession), form: rows.map(r => r.form), acceptanceDateTime: rows.map(r => new Date(r.publishedAtMs).toISOString()),
      reportDate: rows.map(() => '2026-10-31'), primaryDocument: rows.map(r => (r.form === '4' ? 'xslF345X05/form4.xml' : 'doc.htm')), items: rows.map(r => r.items.join(',')),
    } } };
    const received = Date.parse('2026-12-03T10:00:00Z');
    await pollIntelligence(db, nvda, { clock: () => received, fetchImpl: async () => new Response(JSON.stringify(payload)) });
    assert.equal(db.prepare('SELECT status FROM source_polls').get().status, 'ok');
    const outlook = earningsOutlook(db, 'NVDA', received + DAY);
    assert.equal(outlook.state, 'UPCOMING', 'the releases came from beyond the 60 newest filings (70 Form 4s are newer)');
    assert.equal(outlook.basisGaps, 4);
  } finally { db.close(); }
});

const at = minutes => new Date(Date.parse('2026-11-30T10:00:00Z') + minutes * 60_000).toISOString();
const gate = (fail, unknown, extra = {}) => ({ model: 'genesis-pretrade-gate/1', pass: 11 - fail - unknown, fail, unknown,
  failed: ['gap', 'related', 'spread'].slice(0, fail), open: ['overnight', 'stopside', 'volume'].slice(0, unknown), ...extra });

test('journal: the pre-trade check is kept as reported at entry; malformed snapshots are NOT_CAPTURED', () => {
  assert.equal(gateAtEntry(gate(1, 1)).status, 'REPORTED_BY_COCKPIT');
  assert.deepEqual(gateAtEntry(gate(1, 1)).failed, ['gap']);
  for (const bad of [null, 'x', { ...gate(1, 1), model: 'other' }, gate(1, 1, { failed: [] }), gate(0, 1, { open: ['a b'] }), gate(0, 0, { pass: -1 }),
    gate(1, 0, { failed: ['<script>'] })]) assert.equal(gateAtEntry(bad).status, 'NOT_CAPTURED');
});

test('journal summary: outcomes grouped by the check state at entry, with thin-sample wording', () => {
  const db = openDatabase(':memory:');
  try {
    const trades = [[gate(0, 0), 107], [gate(0, 0), 96], [gate(1, 0), 103], [gate(0, 2), 108], [undefined, 101]];
    trades.forEach(([g, proceeds], i) => {
      const t = recordTrade(db, { action: 'OPEN', instrument: 'NVDA', side: 'LONG', currency: 'USD', entryPrice: 100, allocated: 100, gateAtEntry: g }, { recordedAt: at(i * 10) });
      recordTrade(db, { action: 'CLOSE', tradeId: t.tradeId, exitPrice: proceeds, proceeds, costsComplete: true }, { recordedAt: at(i * 10 + 5) });
    });
    const s = journalSummary(journalTrades(db));
    assert.equal(s.byGate.ALL_PASSED.trades, 2); assert.equal(s.byGate.ALL_PASSED.qualifying, 1);
    assert.equal(s.byGate.CHECK_FAILED.trades, 1); assert.equal(s.byGate.CHECKS_OPEN.trades, 1); assert.equal(s.byGate.NOT_CAPTURED.trades, 1);
    assert.ok(s.observations.includes('Opened with a failed check: 0 of 1 qualified; with none failed: 2 of 3 (thin samples: not yet a difference).'));
    assert.equal(s.trades.find(t => t.gateAtEntry?.fail === 1).gateAtEntry.failed[0], 'gap');
  } finally { db.close(); }
});
