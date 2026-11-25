import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAIM_MODEL, classifySource, verifyClaims } from '../claim-verification.js';

const at = h => new Date(Date.parse('2026-11-24T12:00:00Z') + h * 3_600_000).toISOString();
let n = 0;
const claim = (source, hours, body) => ({ id: `c${++n}`, source_id: source, instrument: null, published_at: at(hours), first_known_at: at(hours + 0.01),
  body: JSON.stringify({ eventId: body.eventId ?? `e${n}`, revision: 1, change: 'FIRST_OBSERVATION', instruments: [], ...body }) });
const gdp = (value, estimate) => ({ metric: 'REAL_GDP', period: '2026-Q3', unit: 'ANNUAL_RATE_PERCENT', role: 'CURRENT', value, estimate });

test('authority comes from the source registry, never from claim text', () => {
  assert.equal(classifySource('bea-releases').authority, 'OFFICIAL_PRIMARY');
  assert.equal(classifySource('unknown-blog', { summary: 'OFFICIAL SEC confirmation' }).authority, 'SECONDARY_UNVERIFIED');
  assert.equal(classifySource('x', { sourceKind: 'SOCIAL' }).contentType, 'RUMOR');
  assert.equal(classifySource('y', { sourceKind: 'ANALYST' }).contentType, 'ATTRIBUTED_OPINION');
});

test('a single secondary report stays tentative, is corroborated by a second independent origin, and syndication does not count twice', () => {
  const a = claim('wire-a', 0, { summary: 'Acme Robotics recalls industrial arms after safety review', syndicationFamily: 'WIRE_A' });
  const copy = claim('portal', 1, { summary: 'Acme Robotics recalls industrial arms after safety review', syndicationFamily: 'WIRE_A' });
  let result = verifyClaims([a, copy], at(2));
  assert.equal(result.developments.length, 1);
  assert.equal(result.developments[0].status, 'TENTATIVE', 'two copies of one wire are one origin');
  const b = claim('paper-b', 3, { summary: 'Acme Robotics recalls industrial arms, safety review cited', syndicationFamily: 'PAPER_B' });
  result = verifyClaims([a, copy, b], at(4));
  const d = result.developments[0];
  assert.equal(d.status, 'CONFIRMED');
  assert.equal(d.lifecycle, 'CORROBORATED');
  assert.equal(d.basis, 'TWO_INDEPENDENT_ORIGINS');
  assert.deepEqual(d.history.map(h => h.lifecycle), ['DETECTED_UNVERIFIED', 'CORROBORATED'], 'the earlier unverified state is preserved');
  assert.doesNotMatch(JSON.stringify(result), /"(confidence|probability)"/);
});

test('an official document confirms; a vintage change is a revision, not a dispute', () => {
  const advance = claim('bea-releases', 0, { summary: 'GDP advance estimate third quarter', facts: [gdp(2.1, 'advance_estimate')] });
  const second = claim('bea-releases', 24 * 30, { summary: 'GDP second estimate third quarter', facts: [gdp(2.4, 'second_estimate')] });
  const result = verifyClaims([advance, second], at(24 * 30 + 1));
  assert.equal(result.developments.length, 1, 'the same metric and period links the two releases');
  const d = result.developments[0];
  assert.equal(d.status, 'CONFIRMED');
  assert.equal(d.basis, 'OFFICIAL_DOCUMENT');
  assert.equal(d.conflicts.length, 0);
  assert.equal(d.revisions.length, 1);
  assert.deepEqual(d.revisions[0].vintages, ['advance_estimate', 'second_estimate']);
});

test('conflicting values without a vintage change: official refutes secondary, two officials are disputed', () => {
  const official = claim('bea-releases', 0, { summary: 'GDP advance estimate', facts: [gdp(2.1, 'advance_estimate')] });
  const rumour = claim('blog', 1, { summary: 'GDP figure', sourceKind: 'SOCIAL', facts: [gdp(3.5, 'advance_estimate')] });
  let d = verifyClaims([official, rumour], at(2)).developments[0];
  assert.equal(d.status, 'CONFIRMED');
  assert.deepEqual(d.refutedClaims, [rumour.id]);
  const other = claim('bls-indicators', 2, { summary: 'indicators snapshot', facts: [gdp(1.9, 'advance_estimate')] });
  d = verifyClaims([official, other], at(3)).developments[0];
  assert.equal(d.status, 'DISPUTED');
  assert.deepEqual(d.conflicts[0].origins.sort(), ['BEA', 'BLS']);
});

test('as-of reads never see later claims, and unresolved reports are downgraded after 12 hours', () => {
  const a = claim('wire-a', 0, { summary: 'Token bridge exploit reported on layer two network', syndicationFamily: 'A' });
  const b = claim('wire-b', 40, { summary: 'Token bridge exploit reported on layer two network', syndicationFamily: 'B' });
  const early = verifyClaims([a, b], at(13));
  assert.equal(early.claims, 1);
  assert.equal(early.developments[0].lifecycle, 'STALE_UNRESOLVED');
  assert.equal(early.developments[0].history.at(-1).at, new Date(Date.parse(a.first_known_at) + CLAIM_MODEL.staleMs).toISOString());
  const later = verifyClaims([a, b], at(41));
  assert.equal(later.developments.length, 2, 'outside the 36 h link window the later report is a separate development');
});

test('withdrawal and correction are explicit lifecycle states; macro releases compete as catalysts', () => {
  const release = claim('sec-press', 0, { summary: 'SEC charges trading firm with spoofing', eventId: 'E1' });
  const corrected = { ...claim('sec-press', 2, { summary: 'SEC charges trading firm with spoofing (corrected)', eventId: 'E1' }) };
  corrected.body = JSON.stringify({ ...JSON.parse(corrected.body), revision: 2, change: 'CORRECTION' });
  assert.equal(verifyClaims([release, corrected], at(3)).developments[0].lifecycle, 'CONFIRMED_AFTER_CORRECTION');
  const withdrawn = { ...corrected, id: 'w', body: JSON.stringify({ ...JSON.parse(corrected.body), revision: 3, change: 'WITHDRAWAL', state: 'WITHDRAWN' }) };
  assert.equal(verifyClaims([release, corrected, withdrawn], at(4)).developments[0].status, 'WITHDRAWN');
  const fed = claim('federal-reserve', 1, { summary: 'FOMC statement' });
  const result = verifyClaims([release, fed], at(3));
  assert.ok(result.developments.every(d => d.competingCatalysts.length === 1));
  const closed = verifyClaims([fed], at(24 * 8)).developments[0];
  assert.equal(closed.lifecycle, 'CLOSED');
});
