import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { GENESIS_MEMORY, latestMemory, memoryHistory, recordInvestigation } from '../genesis-memory.js';

const base = (stance, up, down, extra = {}) => ({ model: 'genesis-synthesis/1', instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', stance, stanceReason: 'test',
  counts: { up, down, notAssessed: 0 }, conclusion: `stance ${stance}`, evidence: [], counterevidence: [], news: [],
  conditions: { confirmation: [{ text: '5m close above 100' }], invalidation: [{ text: '5m close below 95' }] }, ...extra });

test('memory records only changes, under the market source rights profile, with an increasing revision', () => {
  const db = openDatabase(':memory:');
  try {
    assert.ok(recordInvestigation(db, base('EVIDENCE_LEANS_UP', 4, 1), '2026-11-26T10:00:00.000Z'));
    assert.equal(recordInvestigation(db, base('EVIDENCE_LEANS_UP', 4, 1), '2026-11-26T10:05:00.000Z'), null, 'unchanged stance and conditions are not re-recorded');
    assert.ok(recordInvestigation(db, base('NO_QUALIFIED_DIRECTION', 3, 3), '2026-11-26T10:10:00.000Z'));
    const latest = latestMemory(db, 'BTC-USD', '2026-11-26T11:00:00.000Z');
    assert.equal(latest.revision, 2);
    assert.equal(latest.change, 'STANCE_CHANGE');
    assert.equal(latest.previousStance, 'EVIDENCE_LEANS_UP');
    const row = db.prepare('SELECT rights_profile, source_id FROM evidence WHERE kind=?').all(GENESIS_MEMORY.kind);
    assert.ok(row.every(r => r.rights_profile === 'coinbase-founder-private-deterministic/1' && r.source_id === 'genesis-synthesis'));
    const history = memoryHistory(db, 'BTC-USD', '2026-11-26T11:00:00.000Z');
    assert.deepEqual(history.entries.map(e => e.stance), ['NO_QUALIFIED_DIRECTION', 'EVIDENCE_LEANS_UP']);
    assert.throws(() => memoryHistory(db, 'bad name', '2026-11-26T11:00:00.000Z'), TypeError);
  } finally { db.close(); }
});

test('memory cites only evidence that exists and was known at recording time; unknown bases are not recorded', () => {
  const db = openDatabase(':memory:');
  try {
    const inv = base('EVIDENCE_LEANS_UP', 4, 1, { evidence: [{ lineage: { evidenceIds: ['missing-id'] } }] });
    const id = recordInvestigation(db, inv, '2026-11-26T10:00:00.000Z');
    assert.deepEqual(JSON.parse(db.prepare('SELECT lineage FROM evidence WHERE id=?').get(id).lineage), []);
    assert.equal(recordInvestigation(db, { ...inv, basis: 'UNKNOWN_BASIS', instrument: 'ETH-USD' }, '2026-11-26T10:00:00.000Z'), null);
  } finally { db.close(); }
});
