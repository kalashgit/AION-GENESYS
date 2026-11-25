import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { applyRevocations, providerRights, providerStatuses } from '../provider-rights.js';
import { loadRevocations, recordRevocation, revocationRegister } from '../rights-revocation.js';
import { fedSource, ingestOfficialItems } from '../official-intelligence.js';
import { claimVerification } from '../claim-verification.js';
import { validateGroundedNote } from '../evidence-grounding.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const at = m => new Date(Date.parse('2026-11-24T12:00:00.000Z') + m * 60_000).toISOString();
const release = (key, minutes) => ({ key, url: `https://www.federalreserve.gov/newsevents/pressreleases/${key}.htm`, title: `Board statement ${key}`, publishedAt: at(minutes), tags: [] });
test.afterEach(() => applyRevocations(new Map()));

test('revoking a provider blocks intake, hides its claims and statements, and restoring re-enables only what was restored', () => {
  const db = openDatabase(':memory:');
  try {
    ingestOfficialItems(db, fedSource, [release('a', 0)], at(1));
    const claimId = db.prepare("SELECT id FROM evidence WHERE kind='INTELLIGENCE_CLAIM'").get().id;
    const { outcome } = recordRevocation(db, { provider: 'federal-reserve', action: 'REVOKE', purposes: ['observe', 'retain', 'derive', 'private_display'], reason: 'Terms withdrawn' }, at(2));
    assert.equal(outcome.processing, 'BLOCKED_FROM_NEXT_RIGHTS_CHECK');
    assert.equal(outcome.display, 'HIDDEN_FROM_TERMINAL_VIEWS');
    assert.match(outcome.deletion, /NOT_PERFORMED/);
    assert.ok(outcome.retainedRecords >= 1);
    assert.equal(providerRights('federal-reserve', 'derive').allowed, false);
    assert.equal(providerRights('federal-reserve', 'derive').revoked, true);
    assert.throws(() => ingestOfficialItems(db, fedSource, [release('b', 2)], at(3)), /RIGHTS_BLOCKED/, 'no further processing');
    const claims = claimVerification(db, at(3));
    assert.equal(claims.claims, 0);
    assert.equal(claims.hiddenByRevocation, 1);
    assert.equal(validateGroundedNote(db, [{ text: 'Board statement a.', evidenceIds: [claimId] }], at(3)).rejected[0].reason, 'DISPLAY_NOT_PERMITTED');
    assert.equal(providerStatuses().find(p => p.id === 'federal-reserve').purposes.private_display, false, 'Sources shows DENY');
    recordRevocation(db, { provider: 'federal-reserve', action: 'RESTORE', purposes: ['private_display'] }, at(4));
    assert.equal(providerRights('federal-reserve', 'private_display').allowed, true);
    assert.equal(providerRights('federal-reserve', 'observe').allowed, false, 'observe stays revoked');
    assert.deepEqual(revocationRegister(db, at(5)).active, { 'federal-reserve': ['derive', 'observe', 'retain'] });
    assert.deepEqual(revocationRegister(db, at(2.5)).active['federal-reserve'], ['derive', 'observe', 'private_display', 'retain'], 'as-of replay');
    assert.throws(() => db.prepare("DELETE FROM evidence WHERE kind='RIGHTS_REVOCATION'").run(), /append-only/);
  } finally { db.close(); }
});

test('revocations survive a restart by replay and stop Coinbase bar processing', () => {
  const db = openDatabase(':memory:');
  try {
    recordRevocation(db, { provider: 'coinbase-exchange-private', action: 'REVOKE', purposes: ['observe'] }, at(0));
    applyRevocations(new Map());
    assert.equal(providerRights('coinbase-exchange-private', 'observe', 'BTC-USD').allowed, true, 'simulated restart cleared memory');
    loadRevocations(db, at(1));
    assert.equal(providerRights('coinbase-exchange-private', 'observe', 'BTC-USD').allowed, false, 'replayed from the register');
    const trade = normalizeCoinbaseTrade({ trade_id: 1, time: at(1), price: '100', size: '0.1', sequence: 2, product_id: 'BTC-USD' }, 'BTC-USD', Date.parse(at(1)) + 1, 'WS_MATCHES');
    assert.equal(persistSentinelTrades(db, 'BTC-USD', [trade], Date.parse(at(1)) + 2), 0, 'no trade is processed under revocation');
  } finally { db.close(); }
});

test('revocation input is validated', () => {
  const db = openDatabase(':memory:');
  try {
    for (const bad of [{ provider: 'nobody', action: 'REVOKE', purposes: ['observe'] }, { provider: 'federal-reserve', action: 'DELETE', purposes: ['observe'] },
      { provider: 'federal-reserve', action: 'REVOKE', purposes: [] }, { provider: 'federal-reserve', action: 'REVOKE', purposes: ['teleport'] }]) {
      assert.throws(() => recordRevocation(db, bad, at(0)), /Invalid revocation/);
    }
  } finally { db.close(); }
});
