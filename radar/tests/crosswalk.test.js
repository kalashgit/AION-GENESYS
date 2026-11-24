import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditCrosswalk } from '../../scripts/mvp-crosswalk.mjs';

const load = path => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const crosswalk = load('docs/omega/MVP-CROSSWALK.json');
const baseline = load('docs/omega/MVP-GATE-BASELINE.json');

test('the crosswalk covers all 47 frozen gates and reports no unreviewed passes', () => {
  const report = auditCrosswalk(crosswalk, baseline);
  assert.deepEqual(report.errors, []);
  assert.equal(report.gates, 47);
  assert.deepEqual(Object.values(report.objective).map(item => item.gates), [20, 6, 21]);
  assert.equal(report.P + report.X + report.remaining, 47);
  assert.equal(report.P, 0, 'no subrequirement has an independent non-agent review yet');
  assert.ok(report.unresolvedOriginalSections > 0, 'original section locators remain pending restored attachments');
});

test('the audit rejects self-approval, live claims from fixtures and denominator shrinkage', () => {
  const clone = () => structuredClone(crosswalk);
  const selfApproved = clone();
  selfApproved.rows[0].review = { reviewer: 'Claude Code', decision: 'ACCEPTED' };
  assert.ok(auditCrosswalk(selfApproved, baseline).errors.some(error => /agent as its independent reviewer/.test(error)));
  const fixtureLive = clone();
  const row = fixtureLive.rows.find(item => item.status === 'TESTED_CONTROLLED');
  row.status = 'VERIFIED_LIVE';
  assert.ok(auditCrosswalk(fixtureLive, baseline).errors.some(error => /non-live evidence/.test(error)));
  const liveOnly = clone();
  const blocked = liveOnly.rows.find(item => item.id === 'B02.01');
  blocked.status = 'TESTED_CONTROLLED';
  assert.ok(auditCrosswalk(liveOnly, baseline).errors.some(error => /live-only/.test(error)));
  const shrunk = clone();
  shrunk.rows = shrunk.rows.filter(item => item.gate !== 'S09');
  assert.ok(auditCrosswalk(shrunk, baseline).errors.includes('Gate S09 has no subrequirements'));
  const unnamed = clone();
  unnamed.rows.find(item => item.status === 'BLOCKED').blocker = null;
  assert.ok(auditCrosswalk(unnamed, baseline).errors.some(error => /without a named blocker/.test(error)));
});

test('a gate passes only when every row is verified at its strongest tier and independently accepted', () => {
  const clone = structuredClone(crosswalk);
  for (const row of clone.rows.filter(item => item.gate === 'S04')) {
    row.status = 'TESTED_CONTROLLED';
    row.required_evidence = ['controlled'];
    row.evidence = { basis: 'REPRODUCED_CONTROLLED', pointer: 'fixture' };
    row.review = { reviewer: 'Founder', decision: 'ACCEPTED' };
  }
  assert.equal(auditCrosswalk(clone, baseline).P, 1);
  clone.rows.find(item => item.gate === 'S04').required_evidence = ['controlled', 'live'];
  assert.equal(auditCrosswalk(clone, baseline).P, 0, 'controlled evidence cannot close a live-tier row');
});

test('the Sources technology projection lists all twenty roles from the crosswalk without upgrading any status', async () => {
  const { technologyStatus } = await import('../technology-status.js');
  const status = technologyStatus();
  assert.equal(status.technologies.length, 20);
  for (const item of status.technologies) {
    const row = crosswalk.rows.find(entry => entry.id === `${item.gate}.01`);
    assert.equal(item.status, row.status, item.gate);
  }
  assert.equal(Object.values(status.counts).reduce((a, b) => a + b, 0), 20);
  assert.match(status.note, /not an active package/);
});

test('the research library only uses approved historical statuses and never shows uncited metrics', async () => {
  const { researchLibrary } = await import('../research-library.js');
  const library = researchLibrary();
  assert.equal(library.records.length, 10);
  assert.match(library.freeze, /FEAT02 is frozen/);
  for (const record of library.records) {
    assert.ok(!/VALIDATED|PRODUCTION/i.test(record.status), record.id);
    if (record.metrics.length) assert.ok(record.metricSource, record.id);
    assert.ok(record.document.startsWith('docs/'), record.id);
  }
  const { readFileSync, existsSync } = await import('node:fs');
  for (const record of library.records) assert.ok(existsSync(new URL(`../../${record.document}`, import.meta.url)), `${record.document} exists`);
  assert.ok(readFileSync(new URL('../../docs/PR11-STRATEGY-ITERATION-VERIFICATION.md', import.meta.url), 'utf8').includes('-5.910440% → -5.910440%'));
});
