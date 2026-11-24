import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const register = JSON.parse(readFileSync(new URL('docs/omega/technology-register.json', root), 'utf8'));
const FIELDS = ['source', 'upstreamRevision', 'licence', 'purpose', 'status', 'category', 'decision', 'integrationPath', 'evidence',
  'benchmarkOrNegativeResult', 'testReceipt', 'limitation', 'owner', 'rollback', 'nextAction', 'founderApprovalRequired'];
const VOCAB = ['DISCOVERED', 'APPROVED', 'STAGED', 'TESTED', 'CONNECTED', 'DEFERRED', 'REJECTED', 'BLOCKED'];
const gates = Array.from({ length: 20 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);

test('the technology register holds every T21 field for each of the twenty technologies', () => {
  assert.deepEqual(register.technologies.map(item => item.gate), gates);
  assert.deepEqual(register.statusVocabulary, VOCAB);
  for (const item of register.technologies) {
    for (const field of FIELDS) {
      assert.ok(field in item, `${item.gate} lacks ${field}`);
      if (typeof item[field] === 'string') assert.ok(item[field].trim().length > 0, `${item.gate} ${field} is empty`);
    }
    assert.ok(VOCAB.includes(item.status), `${item.gate} status ${item.status}`);
    assert.ok(item.evidence.length > 0, `${item.gate} has no evidence file`);
    for (const path of item.evidence) assert.ok(existsSync(new URL(path, root)), `${item.gate} evidence ${path} exists`);
    for (const receipt of item.testReceipt) assert.ok(existsSync(new URL(receipt.split(' ')[0], root)), `${item.gate} receipt ${receipt} exists`);
  }
});

test('CONNECTED is reserved for active product packages with a Terminal path, and held roles never claim to run', () => {
  for (const item of register.technologies) {
    if (item.status === 'CONNECTED') {
      assert.equal(item.category, 'ACTIVE_PRODUCT_PACKAGE', item.gate);
      assert.match(item.integrationPath, /radar\/|terminal\//, `${item.gate} reaches the Terminal`);
      assert.ok(item.testReceipt.length > 0, item.gate);
    }
    if (['HELD_REFERENCE', 'BLOCKED', 'EVALUATED_NOT_ADOPTED'].includes(item.category)) assert.notEqual(item.status, 'CONNECTED', item.gate);
    if (item.category === 'BLOCKED') assert.equal(item.status, 'BLOCKED', item.gate);
    if (item.category === 'HELD_REFERENCE') assert.equal(item.founderApprovalRequired, true, `${item.gate} held roles need a founder disposition`);
    if (item.status === 'BLOCKED') assert.match(item.nextAction, /Founder/, `${item.gate} names the founder action`);
  }
});

test('the separate counts are recomputed from the records and never merge categories', () => {
  const by = category => register.technologies.filter(item => item.category === category).length;
  const counts = register.counts;
  assert.equal(counts.recordedDecisions, 20);
  assert.equal(counts.activeProductPackages, by('ACTIVE_PRODUCT_PACKAGE'));
  assert.equal(counts.referenceInvariantsVerified, by('REFERENCE_INVARIANTS_VERIFIED'));
  assert.equal(counts.isolatedResearchTooling, by('ISOLATED_RESEARCH_TOOLING'));
  assert.equal(counts.evaluatedNotAdopted, by('EVALUATED_NOT_ADOPTED'));
  assert.equal(counts.heldReference, by('HELD_REFERENCE'));
  assert.equal(counts.blocked, by('BLOCKED'));
  assert.equal(counts.resolvedPendingIndependentReview + counts.awaitingFounderDisposition + counts.blockedOnExternalDependency, 20);
  assert.match(register.note, /not founder approval/);
});

test('licence-restricted and frozen-research candidates stay inactive', () => {
  const item = gate => register.technologies.find(entry => entry.gate === gate);
  for (const gate of ['T09', 'T11', 'T18', 'T19', 'T20']) assert.notEqual(item(gate).status, 'CONNECTED', gate);
  assert.match(item('T18').licence, /GPL-3\.0/);
  assert.match(item('T19').licence, /AGPL-3\.0/);
  assert.match(item('T20').licence, /Commons Clause/);
  assert.match(item('T09').decision, /no backtests under FEAT02/);
  const t15 = JSON.parse(readFileSync(new URL('docs/omega/benchmarks/t15-repo-radar-evaluation.json', root), 'utf8'));
  assert.deepEqual(t15.registerNeeds, { exactUpstreamCommit: false, licenceFileHash: false });
  assert.equal(t15.decision, 'NOT_ADOPTED');
});
