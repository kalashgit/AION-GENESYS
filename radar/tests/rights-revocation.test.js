import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { applyRevocations, providerRights, providerStatuses } from '../provider-rights.js';
import { loadRevocations, recordRevocation, revocationRegister } from '../rights-revocation.js';
import { beaSource, fedSource, ingestOfficialItems } from '../official-intelligence.js';
import { claimVerification } from '../claim-verification.js';
import { validateGroundedNote } from '../evidence-grounding.js';
import { normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';

const at = m => new Date(Date.parse('2026-11-24T12:00:00.000Z') + m * 60_000).toISOString();
const release = (key, minutes) => ({ key, url: `https://www.federalreserve.gov/newsevents/pressreleases/${key}.htm`, title: `Board statement ${key}`, publishedAt: at(minutes), tags: [] });
test.afterEach(() => applyRevocations(new Map()));

test('revoking display hides a source; revoking retention deletes it and everything derived from it', () => {
  const db = openDatabase(':memory:');
  try {
    ingestOfficialItems(db, fedSource, [release('a', 0)], at(1));
    ingestOfficialItems(db, beaSource, [{ key: 'gdp', url: 'https://www.bea.gov/news/2026/gdp', title: 'GDP (Second Estimate)', publishedAt: at(0), facts: [], instruments: ['BTC-USD'], tags: ['macro'] }], at(1));
    const fedClaim = db.prepare("SELECT id FROM evidence WHERE kind='INTELLIGENCE_CLAIM' AND source_id='federal-reserve'").get().id;
    // A derived record from another source that cites the claim (as an OIB investigation does), and one derived from that.
    const investigation = appendEvidence(db, { kind: 'INVESTIGATION', source: 'oracle-intelligence-bureau', key: ['x'], receivedAt: at(1), processedAt: at(1),
      producerVersion: 'test/1', rightsProfile: 'oib-derived/1', lineage: [fedClaim], body: { supporting: [{ title: 'Board statement a' }] } });
    const review = appendEvidence(db, { kind: 'INVESTIGATION_REVIEW', source: 'oracle-intelligence-bureau', key: ['y'], receivedAt: at(1), processedAt: at(1),
      producerVersion: 'test/1', rightsProfile: 'oib-derived/1', lineage: [investigation], body: { status: 'ADVISORY_ONLY' } });
    const derived = 2;
    let { outcome } = recordRevocation(db, { provider: 'federal-reserve', action: 'REVOKE', purposes: ['private_display'], reason: 'Display terms withdrawn' }, at(2));
    assert.match(outcome.deletion, /NOT_REQUIRED/);
    assert.equal(claimVerification(db, at(3)).hiddenByRevocation, 1);
    assert.equal(validateGroundedNote(db, [{ text: 'Board statement a.', evidenceIds: [fedClaim] }], at(3)).rejected[0].reason, 'DISPLAY_NOT_PERMITTED');
    ({ outcome } = recordRevocation(db, { provider: 'federal-reserve', action: 'REVOKE', purposes: ['observe', 'retain', 'derive'], reason: 'Source revoked' }, at(4)));
    assert.equal(outcome.deletion, 'PURGED');
    assert.ok(outcome.purge.counts.evidence >= 1 + derived && outcome.purge.counts.events === 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE source_id='federal-reserve'").get().n, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM evidence WHERE lineage LIKE ?').get(`%${fedClaim}%`).n, 0, 'derived records are deleted too');
    assert.equal(db.prepare('SELECT count(*) AS n FROM evidence WHERE id IN (?, ?)').get(investigation, review).n, 0, 'and records derived from those');
    const kept = db.prepare("SELECT lineage FROM evidence WHERE source_id='oracle-intelligence-bureau'").all();
    assert.ok(kept.every(row => !row.lineage.includes(fedClaim)), 'what remains derives from other sources only');
    assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE source_id='federal-reserve'").get().n, 0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE source_id='bea-releases'").get().n, 1, 'other sources are untouched');
    assert.equal(claimVerification(db, at(5)).claims, 1);
    const audit = JSON.parse(db.prepare("SELECT body FROM evidence WHERE kind='RIGHTS_PURGE'").get().body);
    assert.match(audit.deletedEvidenceDigest, /^[a-f0-9]{64}$/);
    assert.equal(audit.content, 'none retained');
    assert.doesNotMatch(JSON.stringify(audit), /Board statement/, 'the audit keeps no content');
    assert.throws(() => db.prepare("DELETE FROM evidence WHERE source_id='bea-releases'").run(), /append-only/, 'append-only triggers are restored');
    assert.throws(() => db.prepare("DELETE FROM events").run(), /append-only/);
    assert.throws(() => ingestOfficialItems(db, fedSource, [release('b', 5)], at(6)), /RIGHTS_BLOCKED/, 'no further intake');
    recordRevocation(db, { provider: 'federal-reserve', action: 'RESTORE', purposes: ['private_display'] }, at(7));
    assert.equal(providerRights('federal-reserve', 'private_display').allowed, true);
    assert.equal(providerRights('federal-reserve', 'observe').allowed, false, 'observe stays revoked');
    assert.deepEqual(revocationRegister(db, at(8)).active, { 'federal-reserve': ['derive', 'observe', 'retain'] });
    assert.equal(providerStatuses().find(p => p.id === 'federal-reserve').purposes.observe, false, 'Sources shows DENY');
  } finally { db.close(); }
});

test('purging Coinbase removes its trades, bars, indexes, episodes and derived attention, and nothing else', () => {
  const db = openDatabase(':memory:');
  try {
    const epoch = Date.parse(at(0));
    for (const [id, minute, price] of [[1, 0, 100], [2, 1, 103], [3, 2, 103]]) {
      const ms = minute * 60_000 + 5_000;
      persistSentinelTrades(db, 'BTC-USD', [normalizeCoinbaseTrade({ trade_id: id, time: new Date(epoch + ms).toISOString(), price: String(price), size: '0.1', sequence: id + 9, product_id: 'BTC-USD' }, 'BTC-USD', epoch + ms + 1, 'WS_MATCHES')], epoch + ms + 2);
    }
    ingestOfficialItems(db, fedSource, [release('keep', 0)], at(1));
    assert.ok(db.prepare("SELECT count(*) AS n FROM episodes").get().n >= 1);
    const { outcome } = recordRevocation(db, { provider: 'coinbase-exchange-private', action: 'REVOKE', purposes: ['observe', 'retain', 'derive', 'private_display'] }, at(5));
    assert.equal(outcome.deletion, 'PURGED');
    for (const table of ['episodes', 'sentinel_bar_heads', 'sentinel_trade_heads', 'sentinel_developing_bars']) {
      assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, table);
    }
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE rights_profile='coinbase-founder-private-deterministic/1'").get().n, 0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM evidence WHERE source_id='federal-reserve'").get().n, 1);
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
