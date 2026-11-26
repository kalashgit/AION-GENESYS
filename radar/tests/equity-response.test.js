// I05 news-to-market on IEX equities (issue #105): a fresh release opens observation windows for the configured index ETFs
// or issuer stock, and settlement measures the response on stored 15-second bars known by the deadline, never attributing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { applyAttestations } from '../provider-rights.js';
import { equityObservationTargets, requestMarketObservation, settleMarketObservations } from '../live-investigations.js';

const iso = ms => new Date(ms).toISOString();
const equity = { symbols: ['NVDA', 'AAPL', 'TSLA', 'SPY', 'QQQ'] };
test.afterEach(() => applyAttestations(new Map()));

test('targets: macro releases watch the index ETFs, issuer releases the stock, only among configured symbols', () => {
  assert.deepEqual(equityObservationTargets('FOMC statement: federal funds rate maintained', ['BTC-USD', 'ETH-USD'], equity), ['SPY.IEX', 'QQQ.IEX']);
  assert.deepEqual(equityObservationTargets('Consumer Price Index for October', [], equity), ['SPY.IEX', 'QQQ.IEX']);
  assert.deepEqual(equityObservationTargets('NVIDIA 10-Q filed', ['NVDA'], equity), ['NVDA.IEX']);
  assert.deepEqual(equityObservationTargets('NVIDIA 10-Q filed', ['NVDA'], { symbols: ['SPY'] }), [], 'not configured: not watched');
  assert.deepEqual(equityObservationTargets('FOMC statement', [], null), [], 'no equity runtime: nothing added');
  assert.deepEqual(equityObservationTargets('Weekly bulletin', [], equity), []);
});

// A claim, an observation request for SPY.IEX and 15 s bars around it; `bars` maps seconds-from-receipt to close.
function setup({ receipt, bars, revisedAfterDeadline = null }) {
  const db = openDatabase(':memory:');
  const claimId = appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'federal-reserve', key: ['fomc', 1], publishedAt: iso(receipt - 5000),
    eventAt: iso(receipt - 5000), receivedAt: iso(receipt), processedAt: iso(receipt), producerVersion: 'test', rightsProfile: 'oib-official-metadata/1',
    body: { summary: 'FOMC statement' } });
  requestMarketObservation(db, { caseId: 'case-1', claimId, instruments: ['SPY.IEX'], publishedAt: iso(receipt - 5000), receiptAt: iso(receipt), revision: 1 });
  const barAt = (startMs, close, revision, knownMs, extra = {}) => appendEvidence(db, { kind: 'BAR_REVISION', source: 'alpaca-iex',
    key: ['SPY.IEX', 15, startMs, revision], instrument: 'SPY.IEX', eventAt: iso(startMs), receivedAt: iso(knownMs), processedAt: iso(knownMs),
    producerVersion: 'genesis-equity-bars/1', rightsProfile: 'alpaca-iex-personal/1',
    body: { start_ts: startMs / 1000, interval_seconds: 15, open: close, high: close, low: close, close, session: 'REGULAR', coverage: 'CONNECTED',
      unresolvedCorrections: 0, revision, ...extra } });
  const anchor = Math.floor(receipt / 15_000) * 15_000;
  for (const [offset, close, extra] of bars) barAt(anchor + offset * 1000, close, 1, anchor + offset * 1000 + 17_000, extra);
  if (revisedAfterDeadline) barAt(anchor + revisedAfterDeadline.offset * 1000, revisedAfterDeadline.close, 2, receipt + 6 * 60_000);
  return { db, deadline: receipt + 5 * 60_000 };
}
const response = db => {
  const row = db.prepare("SELECT body FROM evidence WHERE kind='MARKET_RESPONSE' AND instrument='SPY.IEX'").get();
  return row && JSON.parse(row.body);
};
const steady = (from, to, closeAt) => Array.from({ length: (to - from) / 15 + 1 }, (_, i) => [from + i * 15, closeAt(from + i * 15)]);

test('a regular-session release: response from the last bar before receipt to the last bar closed by the deadline', () => {
  applyAttestations(new Map([['alpaca-iex', new Set(['retain', 'derive'])]]));
  const receipt = Date.parse('2026-11-25T19:00:05Z'); // 14:00:05 ET Wednesday
  const { db, deadline } = setup({ receipt, bars: steady(-120, 300, s => (s < 0 ? 600 : 600 + s / 100)),
    revisedAfterDeadline: { offset: 285, close: 700 } });
  settleMarketObservations(db, deadline, false, false, equity);
  const body = response(db);
  assert.equal(body.basis, 'ALPACA_IEX_TRADE_LAST');
  assert.equal(body.state, 'OBSERVED_PROVISIONAL_RESPONSE');
  assert.equal(body.attribution, 'ABSTAIN');
  // Baseline: bar -15 s (closed before receipt), 600. End: bar +285 s (closed at +300 s, before the deadline at receipt + 300 s).
  assert.ok(Math.abs(body.observed - 100 * (602.85 / 600 - 1)) < 1e-9, 'the revision stored after the deadline is not used');
  assert.equal(body.firstSampleAt, iso(Math.floor(receipt / 15_000) * 15_000 - 15_000));
  db.close();
});

test('holes, gap-flagged bars, a closed session or no equity runtime are reported, not measured', () => {
  applyAttestations(new Map([['alpaca-iex', new Set(['retain', 'derive'])]]));
  const receipt = Date.parse('2026-11-25T19:00:05Z');
  const hole = setup({ receipt, bars: steady(-120, 300, () => 600).filter(([s]) => s < 60 || s > 180) });
  settleMarketObservations(hole.db, hole.deadline, false, false, equity);
  assert.equal(response(hole.db).state, 'INSUFFICIENT_COVERAGE');
  hole.db.close();

  const flagged = setup({ receipt, bars: steady(-120, 300, () => 600).map(([s, c]) => [s, c, s === 120 ? { coverage: 'GAP_IN_BUCKET' } : {}]) });
  settleMarketObservations(flagged.db, flagged.deadline, false, false, equity);
  assert.equal(response(flagged.db).state, 'INSUFFICIENT_COVERAGE');
  flagged.db.close();

  const early = Date.parse('2026-11-25T13:30:05Z'); // 08:30 ET: before the regular session (a typical BLS release time)
  const closed = setup({ receipt: early, bars: [] });
  settleMarketObservations(closed.db, closed.deadline, false, false, equity);
  assert.equal(response(closed.db).state, 'SESSION_CLOSED');
  closed.db.close();

  const off = setup({ receipt, bars: steady(-120, 300, () => 600) });
  settleMarketObservations(off.db, off.deadline, false, false, null);
  assert.equal(response(off.db).state, 'MARKET_UNAVAILABLE');
  off.db.close();
});

test('without the founder attestation the equity basis is not used (rights fail closed)', () => {
  const receipt = Date.parse('2026-11-25T19:00:05Z');
  const { db, deadline } = setup({ receipt, bars: steady(-120, 300, () => 600) });
  settleMarketObservations(db, deadline, false, false, equity);
  assert.equal(response(db).state, 'MARKET_UNAVAILABLE');
  db.close();
});
