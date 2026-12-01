import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { pressureBoard } from '../opportunities.js';

test('the pressure context carries eToro bid/ask and open eligibility for the cockpit, and says when keys are missing', () => {
  const db = openDatabase(':memory:');
  const sourceAt = new Date().toISOString();
  const broker = { snapshot: () => ({ instruments: [{ id: 100000, symbol: 'BTC', marketInstrument: 'BTC-USD',
    quote: { bid: 90_000, ask: 90_250, sourceAt, stale: false }, eligibility: { canOpen: true, canClose: true } }] }) };
  const withKeys = pressureBoard(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, broker }, Date.now());
  assert.deepEqual(withKeys.context['BTC-USD'].brokerFeasibility, { state: 'QUOTED', bid: 90_000, ask: 90_250, sourceAt, canOpen: true, canClose: true, symbol: 'BTC' });
  const noKeys = pressureBoard(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true }, Date.now());
  assert.deepEqual(noKeys.context['BTC-USD'].brokerFeasibility, { state: 'ETORO_CREDENTIAL_PENDING' });
  db.close();
});
