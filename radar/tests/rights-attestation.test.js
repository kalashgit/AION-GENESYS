import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { applyAttestations, applyRevocations, providerRights, providerStatuses } from '../provider-rights.js';
import { loadAttestations, recordAttestation } from '../rights-attestation.js';
import { recordRevocation } from '../rights-revocation.js';

const at = m => new Date(Date.parse('2026-11-25T12:00:00Z') + m * 60_000).toISOString();
const statement = 'Founder: local retention and deterministic bars of my Alpaca IEX data for my private display are within my personal non-commercial use.';
test.afterEach(() => { applyAttestations(new Map()); applyRevocations(new Map()); });

test('Alpaca IEX: observe and private display follow the published terms; retain and derive stay closed until the founder attests', () => {
  assert.equal(providerRights('alpaca-iex', 'observe', 'NVDA.IEX').allowed, true);
  assert.equal(providerRights('alpaca-iex', 'private_display', 'NVDA.IEX').allowed, true);
  assert.equal(providerRights('alpaca-iex', 'retain', 'NVDA.IEX').allowed, false, 'UNKNOWN fails closed');
  assert.equal(providerRights('alpaca-iex', 'derive', 'NVDA.IEX').allowed, false);
  assert.equal(providerRights('alpaca-iex', 'observe', 'NVDA').allowed, false, 'only provider-qualified venue instruments');
  assert.equal(providerRights('alpaca-iex', 'observe', 'BTC-USD').allowed, false);
  for (const purpose of ['ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write']) {
    assert.equal(providerRights('alpaca-iex', purpose, 'NVDA.IEX').allowed, false, purpose);
  }
  assert.equal(providerRights('alpaca-iex', 'export', 'NVDA.IEX').allowed, false, 'export to the founder\'s own Langfuse project is denied until attested');
  assert.deepEqual(providerStatuses().find(p => p.id === 'alpaca-iex').attestable, ['retain', 'derive', 'export']);
  assert.deepEqual(providerStatuses().find(p => p.id === 'coinbase-exchange-private').attestable, ['export']);
  assert.deepEqual(providerStatuses().find(p => p.id === 'etoro').attestable, [], 'eToro quotes and account data are never exportable');
});

test('an attestation opens only attestable purposes, survives restart by replay, and a revocation withdraws it', () => {
  const db = openDatabase(':memory:');
  try {
    assert.throws(() => recordAttestation(db, { provider: 'alpaca-iex', purposes: ['redistribute'], statement }, at(0)), /Invalid attestation/, 'restricted purposes cannot be attested');
    assert.throws(() => recordAttestation(db, { provider: 'coinbase-exchange-private', purposes: ['retain'], statement }, at(0)), /Invalid attestation/, 'only FOUNDER_ATTESTATION purposes');
    assert.throws(() => recordAttestation(db, { provider: 'alpaca-iex', purposes: ['retain'], statement: 'ok' }, at(0)), /Invalid attestation/, 'a statement is required');
    recordAttestation(db, { provider: 'alpaca-iex', purposes: ['retain', 'derive'], statement }, at(1));
    assert.equal(providerRights('alpaca-iex', 'retain', 'NVDA.IEX').allowed, true);
    applyAttestations(new Map());
    assert.equal(providerRights('alpaca-iex', 'retain', 'NVDA.IEX').allowed, false, 'simulated restart');
    loadAttestations(db, at(2));
    assert.equal(providerRights('alpaca-iex', 'derive', 'NVDA.IEX').allowed, true, 'replayed from the register');
    assert.equal(loadAttestations(db, at(0.5)).get('alpaca-iex'), undefined, 'as-of replay');
    recordRevocation(db, { provider: 'alpaca-iex', action: 'REVOKE', purposes: ['derive'] }, at(3));
    assert.equal(providerRights('alpaca-iex', 'derive', 'NVDA.IEX').allowed, false, 'revocation withdraws the attestation');
    assert.equal(providerRights('alpaca-iex', 'retain', 'NVDA.IEX').allowed, true);
    assert.throws(() => db.prepare("DELETE FROM evidence WHERE kind='RIGHTS_ATTESTATION'").run(), /append-only/);
  } finally { db.close(); }
});
