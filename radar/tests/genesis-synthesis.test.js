import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHESIS_MODEL, synthesizeInvestigation } from '../genesis-synthesis.js';

// Owned synthetic bars only. A smooth trend with shallow pullbacks on every frame, so each engine has real input.
const NOW = Date.parse('2026-11-26T12:00:00Z');
function trend(frame, slope, count = 120, end = NOW) {
  const start = Math.floor(end / 1000) - (count + 1) * frame;
  let close = 100;
  return Array.from({ length: count }, (_, i) => {
    const open = close;
    close = open * (1 + slope + 0.004 * Math.sin(i / 2.3));
    return { start_ts: start + i * frame, interval_seconds: frame, open, close, high: Math.max(open, close) * 1.001, low: Math.min(open, close) * 0.999, volume: 10 + (i % 7) };
  });
}
const frames = slope => Object.fromEntries(SYNTHESIS_MODEL.frames.map(frame => [frame, trend(frame, slope)]));
const base = slope => ({ instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', nowMs: NOW, barsByFrame: frames(slope) });

test('a persistent uptrend on every frame leans up; the stance is a count with a cited lineage, never a probability', () => {
  const result = synthesizeInvestigation(base(0.002));
  assert.equal(result.stance, 'EVIDENCE_LEANS_UP', result.conclusion);
  assert.ok(result.counts.up >= SYNTHESIS_MODEL.leanMinimum && result.counts.up - result.counts.down >= SYNTHESIS_MODEL.leanMargin);
  assert.equal(result.multiTimeframe.alignment, 'ALIGNED_UP');
  for (const item of result.evidence) assert.ok(item.lineage?.basis, `${item.id} names its basis`);
  const trendItem = result.evidence.find(item => item.id === 'TREND_3600');
  assert.equal(trendItem.lineage.frame, 3600);
  assert.equal(trendItem.lineage.bars, 120);
  assert.doesNotMatch(result.conclusion, /probab\w*\s*\d|%|expected return|win rate/i);
  assert.match(result.conclusion, /not a probability, forecast or instruction/);
});

test('a downtrend leans down; mixed frames give no qualified direction', () => {
  assert.equal(synthesizeInvestigation(base(-0.002)).stance, 'EVIDENCE_LEANS_DOWN');
  const mixed = { ...base(0.002), barsByFrame: { ...frames(0.002), 900: trend(900, -0.002), 3600: trend(3600, -0.002) } };
  assert.equal(synthesizeInvestigation(mixed).stance, 'NO_QUALIFIED_DIRECTION');
});

test('Genesis abstains on stale, unauthorised, closed-session or insufficient data', () => {
  assert.equal(synthesizeInvestigation({ ...base(0.002), sourceStale: true }).stance, 'ABSTAIN');
  assert.equal(synthesizeInvestigation({ ...base(0.002), rightsAllowed: false }).stance, 'ABSTAIN');
  assert.equal(synthesizeInvestigation({ ...base(0.002), sessionState: 'CLOSED' }).stance, 'ABSTAIN');
  const thin = synthesizeInvestigation({ ...base(0.002), barsByFrame: { 300: trend(300, 0.002, 30) } });
  assert.equal(thin.stance, 'ABSTAIN');
  assert.match(thin.stanceReason, /PRIMARY_FRAME_NEEDS_52_BARS \(30\)/);
  assert.match(thin.conclusion, /Genesis abstains on BTC-USD/);
});

test('freshness marks frames whose last closed bar is older than three intervals', () => {
  const late = { ...base(0.002), nowMs: NOW + 3 * 3_600_000 };
  const result = synthesizeInvestigation(late);
  assert.equal(result.freshness.find(f => f.frame === 60).state, 'STALE');
  assert.equal(synthesizeInvestigation(base(0.002)).freshness.find(f => f.frame === 3600).state, 'FRESH');
});

test('recorded attention, counterevidence, pressure, cross-asset and official developments join with their own basis', () => {
  const result = synthesizeInvestigation({ ...base(0.002),
    attention: { eligible: true, direction: 'UP', phase: 'INITIAL_MOMENTUM', tier: 'URGENT', score: 1.7,
      counterevidence: { items: [{ code: 'OVERHEAD_RESISTANCE', detail: '2-touch level 104.2 within 0.5 ATR' }] } },
    pressureRow: { summary: { label: 'POSITIVE', up: 4, down: 1, available: 6 } },
    crossAsset: { pairs: [{ a: 'BTC-USD', b: 'ETH-USD', rho: 0.82, samples: 60, ci95: [0.71, 0.89], betaAonB: 0.7, leadLag: { lag: 0, rho: 0.82, samples: 60 } },
      { a: 'BTC-USD', b: 'SOL-USD', rho: 0.25, samples: 60 }, { a: 'BTC-USD', b: 'XRP-USD', rho: 0.1, samples: 60 }] },
    developments: [{ title: 'FOMC statement', lifecycle: 'CONFIRMED', status: 'CONFIRMED', basis: 'OFFICIAL_DOCUMENT', scope: 'MACRO_CROSS_ASSET',
      members: [{ id: 'ev-1', firstKnownAt: '2026-11-26T11:00:00Z' }] }],
    calendar: { publisher: 'BLS', events: [{ title: 'Employment Situation', scheduledAt: '2026-11-27T13:30:00Z' }, { title: 'Far release', scheduledAt: '2026-12-20T13:30:00Z' }] } });
  assert.ok(result.evidence.some(item => item.id === 'ATTENTION' && item.lineage.basis === 'COMPUTED_LIVE'));
  assert.ok(result.counterevidence.some(item => item.id === 'COUNTER_OVERHEAD_RESISTANCE' && item.side === 'DOWN'));
  assert.ok(result.evidence.some(item => item.id === 'PRESSURE' && /4 of 6 frames up/.test(item.text)));
  assert.deepEqual(result.crossAsset.map(pair => [pair.other, pair.strength]), [['ETH-USD', 'STRONG'], ['SOL-USD', 'WEAK']], 'negligible co-movement is omitted, weak is labelled');
  assert.equal(result.news[0].attribution, 'NO_MARKET_EFFECT_ATTRIBUTED');
  assert.deepEqual(result.news[0].evidenceIds, ['ev-1']);
  assert.deepEqual(result.upcoming.map(event => event.title), ['Employment Situation'], 'only releases within 48 hours');
});

test('deterministic: the same inputs give the same investigation', () => {
  assert.deepEqual(synthesizeInvestigation(base(0.002)), synthesizeInvestigation(base(0.002)));
});
