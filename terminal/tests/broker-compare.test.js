import test from 'node:test';
import assert from 'node:assert/strict';
import { compareQuote, reconcileOpen } from '../broker-compare.js';

const now = Date.parse('2026-12-01T15:00:00Z');
const quote = (bid, ask, sec = 0, extra = {}) => ({ state: 'QUOTED', bid, ask, sourceAt: new Date(now - sec * 1000).toISOString(), ...extra });

test('eToro spread and premium against the underlying, only when the two prices are close in time', () => {
  const c = compareQuote({ broker: quote(99.9, 100.1, 2, { canOpen: true }), venue: { price: 99.95, at: new Date(now - 1000).toISOString(), basis: 'COINBASE_MID' }, nowMs: now });
  assert.equal(c.state, 'LIVE'); assert.equal(c.spreadBps, 20); assert.equal(c.premiumBps, 5); assert.equal(c.venueBasis, 'COINBASE_MID');
  assert.equal(c.canOpen, true); assert.equal(c.ageMs, 2000);
  const apart = compareQuote({ broker: quote(99.9, 100.1, 120), venue: { price: 99.95, at: new Date(now).toISOString(), basis: 'IEX_LAST' }, nowMs: now });
  assert.equal(apart.premiumBps, null); assert.match(apart.premiumNote, /120 s apart: not compared/);
});

test('eToro spread widening needs enough recent samples and 3x their median', () => {
  const samples = Array(10).fill(20);
  assert.equal(compareQuote({ broker: quote(99.5, 100.5), samples, nowMs: now }).widening, true, '100 bps vs typical 20');
  assert.equal(compareQuote({ broker: quote(99.9, 100.1), samples, nowMs: now }).widening, false);
  assert.equal(compareQuote({ broker: quote(99.5, 100.5), samples: samples.slice(0, 5), nowMs: now }).widening, false, 'too few samples');
});

test('without keys or quotes the comparison says why, never shows a price', () => {
  assert.match(compareQuote({ broker: { state: 'ETORO_CREDENTIAL_PENDING' } }).note, /genesis.sh etoro-key/);
  assert.equal(compareQuote({ broker: { state: 'NO_QUOTE' } }).state, 'NO_QUOTE');
  assert.equal(compareQuote({ broker: quote(101, 100) }).state, 'INVALID_QUOTE', 'a crossed quote is rejected');
});

test('open positions on eToro are reconciled with OPEN journal trades both ways', () => {
  const journal = [{ tradeId: 'T-1', status: 'OPEN', instrument: 'NVDA', side: 'LONG' }, { tradeId: 'T-2', status: 'OPEN', instrument: 'BTC', side: 'LONG' },
    { tradeId: 'T-3', status: 'CLOSED', instrument: 'TSLA', side: 'LONG' }];
  const positions = [{ symbol: 'NVDA', side: 'LONG', units: 2 }, { symbol: 'NVDA', side: 'LONG', units: 1 }, { symbol: 'TSLA', side: 'SHORT', units: 1 }];
  const r = reconcileOpen(journal, positions);
  assert.deepEqual(r.missingInJournal, [{ symbol: 'TSLA', side: 'SHORT', positions: 1, units: 1 }]);
  assert.deepEqual(r.notOnBroker, [{ tradeId: 'T-2', symbol: 'BTC', side: 'LONG' }]);
  assert.equal(reconcileOpen(journal, null).state, 'NO_BROKER_POSITIONS');
});
