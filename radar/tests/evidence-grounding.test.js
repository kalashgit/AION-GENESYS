import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { appendEvidence } from '../evidence.js';
import { validateGroundedNote } from '../evidence-grounding.js';
import { intelligenceBrief } from '../intelligence-brief.js';
import { recordAttention } from '../attention-history.js';

const cutoff = '2026-11-24T12:30:00.000Z';
function seed(db) {
  const claim = appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'bea-releases', key: ['gdp'], publishedAt: '2026-11-24T12:00:00.000Z', receivedAt: '2026-11-24T12:00:05.000Z',
    processedAt: '2026-11-24T12:00:05.000Z', producerVersion: 'test/1', rightsProfile: 'bea-public-release-facts/2',
    body: { eventId: 'gdp', revision: 1, summary: 'GDP second estimate, 3rd quarter 2026', facts: [{ metric: 'REAL_GDP', period: '2026-Q3', role: 'CURRENT', value: 2.4 }], instruments: [] } });
  const late = appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'bea-releases', key: ['late'], publishedAt: '2026-11-24T13:00:00.000Z', receivedAt: '2026-11-24T13:00:05.000Z',
    processedAt: '2026-11-24T13:00:05.000Z', producerVersion: 'test/1', rightsProfile: 'bea-public-release-facts/2', body: { eventId: 'late', summary: 'Later', instruments: [] } });
  const hidden = appendEvidence(db, { kind: 'INTELLIGENCE_CLAIM', source: 'mystery', key: ['m'], publishedAt: '2026-11-24T12:00:00.000Z', receivedAt: '2026-11-24T12:00:05.000Z',
    processedAt: '2026-11-24T12:00:05.000Z', producerVersion: 'test/1', rightsProfile: 'unknown-profile/1', body: { summary: 'x' } });
  return { claim, late, hidden };
}

test('the grounding gate rejects invented, future, rights-restricted, ungrounded and forecast statements', () => {
  const db = openDatabase(':memory:');
  try {
    const { claim, late, hidden } = seed(db);
    const { accepted, rejected } = validateGroundedNote(db, [
      { text: 'BEA reported real GDP of 2.4 for the 3rd quarter.', evidenceIds: [claim] },
      { text: 'BEA reported real GDP of 2.5.', evidenceIds: [claim] },
      { text: 'Invented source.', evidenceIds: ['f'.repeat(64)] },
      { text: 'Later release.', evidenceIds: [late] },
      { text: 'Restricted.', evidenceIds: [hidden] },
      { text: 'GDP growth will rise next quarter.', evidenceIds: [claim] },
      { text: 'Released at 12:00.', evidenceIds: [claim] },
      { text: 'No citation.', evidenceIds: [] },
    ], cutoff);
    assert.deepEqual(accepted.map(a => a.text), ['BEA reported real GDP of 2.4 for the 3rd quarter.']);
    assert.deepEqual(rejected.map(r => r.reason), ['UNGROUNDED_NUMBER', 'UNKNOWN_EVIDENCE', 'EVIDENCE_AFTER_CUTOFF', 'DISPLAY_NOT_PERMITTED', 'FORECAST_LANGUAGE', 'TIME_IN_PROSE', 'MISSING_OR_MALFORMED_CITATION']);
  } finally { db.close(); }
});

test('the served brief only contains statements that passed the gate, each with citations', () => {
  const db = openDatabase(':memory:');
  try {
    seed(db);
    recordAttention(db, { model: 'sentinel-attention/1', ranked: [{ instrument: 'BTC-USD', tier: 'ATTENTION', eligible: true, phase: 'CONTINUATION', direction: 'UP', score: 0.612, urgentCandidate: false, reasons: [], suppressed: [] }], ineligible: [] }, '2026-11-24T12:10:00.000Z');
    const brief = intelligenceBrief(db, 'BTC-USD', cutoff);
    assert.equal(brief.modelInvoked, false);
    assert.equal(brief.rejected.length, 0, JSON.stringify(brief.rejected));
    assert.ok(brief.accepted.some(s => /score 0\.612/.test(s.text)));
    assert.ok(brief.accepted.some(s => /BEA published/.test(s.text) && /No market effect is attributed/.test(s.text)));
    assert.ok(brief.accepted.every(s => s.evidenceIds.length > 0 && s.at <= cutoff));
    assert.ok(!brief.accepted.some(s => /Later/.test(s.text)), 'evidence after the cutoff never enters the brief');
    assert.throws(() => intelligenceBrief(db, "BTC'; DROP", cutoff), /Invalid instrument/);
  } finally { db.close(); }
});
