import test from 'node:test';
import assert from 'node:assert/strict';
import { etoroFixtureInstrument, normalizeEToroFixture } from '../etoro-rates.js';

test('eToro quote contract preserves identity, time, distinct bid/ask and unknown account costs', () => {
  const now = Date.parse('2026-01-01T00:04:00.000Z');
  const rate = { instrumentID: etoroFixtureInstrument.providerInstrumentId, bid: 102, ask: 103,
    date: new Date(now - 500).toISOString(), lastExecution: 101 };
  const check = r => normalizeEToroFixture({ rates: [r] }, etoroFixtureInstrument, now);
  const quote = check(rate);
  assert.equal(quote.priceBasis, 'BROKER_BID_ASK');
  assert.equal(quote.mode, 'SYNTHETIC');
  assert.equal(quote.bid, 102);
  assert.equal(quote.ask, 103);
  assert.equal(quote.eventAtMs, now - 500);
  assert.equal(quote.accountCosts, null);
  assert.equal(quote.executionAuthority, 'NONE');
  assert.throws(() => check({ ...rate, instrumentID: 1 }), /IDENTITY_MISMATCH/);
  assert.throws(() => check({ ...rate, ask: 101 }), /BID_ASK_INVALID/);
  assert.throws(() => check({ instrumentID: rate.instrumentID, lastExecution: 103 }), /BID_ASK_INVALID/);
  assert.throws(() => check({ ...rate, date: '2026-01-01T00:04:00' }), /SOURCE_TIMESTAMP/);
  assert.throws(() => check({ ...rate, date: new Date(now + 1).toISOString() }), /INVALID_OR_STALE/);
  assert.throws(() => check({ ...rate, date: new Date(now - 5001).toISOString() }), /INVALID_OR_STALE/);
  assert.throws(() => normalizeEToroFixture({ rates: [rate] }, { ...etoroFixtureInstrument }, now), /IDENTITY_UNVERIFIED/);
});
