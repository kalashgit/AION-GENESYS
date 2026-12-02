import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSecSubmissions } from '../sec-submissions.js';
import { SEC_LABELS_FROM_MS, secItem } from '../official-intelligence.js';

const identity = { cik: '0001045810', instrument: 'NVDA' };
const recent = rows => ({ cik: 1045810, filings: { recent: Object.fromEntries(['accessionNumber', 'form', 'acceptanceDateTime', 'reportDate', 'primaryDocument', 'items']
  .map(k => [k, rows.map(r => r[k])])) } });
const row = (n, form, at, doc, items = '') => ({ accessionNumber: `0001045810-26-0000${n}`, form, acceptanceDateTime: at, reportDate: '2026-11-30', primaryDocument: doc, items });
const NOW = Date.parse('2026-12-05T00:00:00Z');

test('insider Form 4 filings are read only when asked, with their XML document; a bad insider row is skipped alone', () => {
  const payload = recent([
    row(11, '8-K', '2026-12-03T21:05:00.000Z', 'nvda-8k.htm', '2.02,9.01'),
    row(12, '4', '2026-12-04T22:00:00.000Z', 'xslF345X05/wk-form4_1.xml'),
    row(13, '4', '2026-12-04T22:01:00.000Z', '../etc/passwd.xml'),
    row(14, '10-Q', '2026-11-20T21:00:00.000Z', 'nvda-10q.htm'),
  ]);
  assert.deepEqual(parseSecSubmissions(payload, identity, NOW).map(f => f.form), ['8-K', '10-Q'], 'not asked: no insider rows');
  const all = parseSecSubmissions(payload, identity, NOW, { insider: true });
  assert.deepEqual(all.map(f => f.form), ['8-K', '4', '10-Q'], 'the ".." row is skipped, the rest kept');
  assert.deepEqual(all[0].items, ['2.02', '9.01']);
});

test('titles: Form 4 as an insider report, Item 2.02 as an earnings release only from the label date; earlier filings unchanged', () => {
  const f = (form, ms, items = []) => ({ accession: '0001045810-26-000011', form, publishedAtMs: ms, documentName: 'x.htm', items });
  const after = secItem(identity, f('8-K', SEC_LABELS_FROM_MS + 1, ['2.02']));
  assert.equal(after.title, 'NVDA filed Form 8-K: results of operations (Item 2.02, earnings release)');
  assert.ok(after.tags.includes('earnings'));
  const before = secItem(identity, f('8-K', SEC_LABELS_FROM_MS - 1, ['2.02']));
  assert.equal(before.title, 'NVDA filed Form 8-K', 'no retroactive revision of a stored filing');
  assert.deepEqual(before.tags, ['filing', 'NVDA']);
  const insider = secItem(identity, f('4', SEC_LABELS_FROM_MS - 1));
  assert.equal(insider.title, 'NVDA insider transaction report (Form 4); details in the filing');
  assert.ok(insider.tags.includes('insider'));
});
