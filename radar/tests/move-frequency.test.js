import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { MOVE_FREQUENCY, moveFrequency, moveFrequencyReport } from '../move-frequency.js';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';

const H = 3_600_000;
// Hourly bars, flat at 100 except a scripted high/low per bar.
function hourly(count, shape = () => ({}), start = Date.parse('2026-10-01T00:00:00Z') / 1000) {
  return Array.from({ length: count }, (_, i) => ({ start_ts: start + i * 3600, interval_seconds: 3600, open: 100, close: 100, high: 100.5, low: 99.5, ...shape(i) }));
}

test('touch counting uses non-overlapping windows from a bar close and never counts an incomplete horizon', () => {
  // 4h windows on hourly bars: start at bar 0 close, cover bars 1-4, next window starts at bar 5.
  const bars = hourly(30, i => (i === 3 ? { high: 106 } : i === 13 ? { high: 104 } : {}));
  const row = moveFrequency(bars, { movePct: 5, side: 'LONG', horizonMs: 4 * H });
  // starts at 0,5,10,15,20 (complete: start 25 needs bars 26-29 -> complete; start 30 none). 25+4=29 is the last bar.
  assert.equal(row.windows, 6);
  assert.equal(row.touched, 1, 'only the +6% bar reaches +5%; +4% does not');
  assert.equal(row.status, 'INSUFFICIENT_SAMPLE', `${row.windows} windows is below the minimum sample of ${MOVE_FREQUENCY.minSample}`);
  assert.equal(row.pending, 0);
  const short = moveFrequency(hourly(30, i => (i === 2 ? { low: 94 } : {})), { movePct: 5, side: 'SHORT', horizonMs: 4 * H });
  assert.equal(short.touched, 1, 'a short move is measured on lows');
  const cut = moveFrequency(hourly(7), { movePct: 1, side: 'LONG', horizonMs: 4 * H });
  assert.equal(cut.windows, 1); assert.equal(cut.pending, 1, 'the second window (bars 6-10) is not complete and is not counted');
});

test('a 24/7 coverage gap skips the window instead of bridging it; a session venue keeps the next session', () => {
  const bars = hourly(30).filter((_, i) => i !== 2); // bar 2 missing
  const crypto = moveFrequency(bars, { movePct: 5, side: 'LONG', horizonMs: 4 * H });
  assert.equal(crypto.skippedGaps, 1);
  const equity = moveFrequency(bars, { movePct: 5, side: 'LONG', horizonMs: 4 * H, sessionGaps: true });
  assert.equal(equity.skippedGaps, 0);
  assert.ok(equity.windows >= crypto.windows);
});

test('with an invalidation level the first touch decides; a bar touching both is ambiguous and credited to neither', () => {
  const bars = hourly(40, i => (i === 1 ? { high: 103 } : i === 7 ? { low: 97.5 } : i === 11 ? { high: 103, low: 97 } : {}));
  const row = moveFrequency(bars, { movePct: 2, side: 'LONG', adversePct: 2, horizonMs: 4 * H });
  assert.equal(row.order.TARGET_FIRST, 1);
  assert.equal(row.order.STOP_FIRST, 1);
  assert.equal(row.order.AMBIGUOUS, 1);
  assert.equal(row.order.decided, 2);
  assert.equal(row.order.targetFirstRate, 0.5);
  assert.ok(row.order.NEITHER > 0);
});

test('every rate carries its sample and a Wilson interval; the report picks the finest frame that fills the sample', () => {
  const bars = hourly(24 * 40, i => (i % 8 === 2 ? { high: 103 } : {}));
  const report = moveFrequencyReport({ 3600: bars }, { movePct: 2, side: 'LONG', basis: 'TEST' });
  const fourHour = report.horizons.find(row => row.label === '4h');
  assert.equal(fourHour.frame, 3600);
  assert.equal(fourHour.status, 'OK');
  assert.ok(fourHour.ci95[0] <= fourHour.rate && fourHour.rate <= fourHour.ci95[1]);
  const week = report.horizons.find(row => row.label === '1w');
  assert.equal(week.status, 'INSUFFICIENT_SAMPLE', 'forty days hold only five weekly windows');
  assert.match(report.note, /not the chance this trade works/);
  assert.equal(report.status, 'OK');
  assert.equal(moveFrequencyReport({}, { movePct: 5, side: 'LONG' }).status, 'INSUFFICIENT_HISTORY');
});

test('inputs are validated: no negative or absurd moves, no unknown side, mixed frames refused', () => {
  assert.throws(() => moveFrequency([], { movePct: 0, side: 'LONG', horizonMs: H }), RangeError);
  assert.throws(() => moveFrequency([], { movePct: 500, side: 'LONG', horizonMs: H }), RangeError);
  assert.throws(() => moveFrequency([], { movePct: 5, side: 'UP', horizonMs: H }), TypeError);
  const mixed = [...hourly(3), { start_ts: hourly(4).at(-1).start_ts, interval_seconds: 900, open: 1, high: 1, low: 1, close: 1 }];
  assert.equal(moveFrequency(mixed, { movePct: 5, side: 'LONG', horizonMs: H }).status, 'MIXED_FRAMES');
});

test('the route serves the check in development mode, validates parameters and is absent in fixture mode', async () => {
  const { createDevelopmentMarket } = await import('../development-market.js');
  const db = openDatabase(':memory:');
  const development = createDevelopmentMarket({ clock: () => Date.parse('2026-11-24T12:00:00Z') });
  const dev = createApp(db, { mode: 'DEVELOPMENT', development, fixtureMode: false, officialSources: [] });
  const fixture = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  for (const server of [dev, fixture]) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); }
  try {
    const instrument = development.instruments[0];
    const base = `http://127.0.0.1:${dev.address().port}/api/genesis/move-frequency`;
    const response = await fetch(`${base}?instrument=${instrument}&movePct=1.5&side=LONG&adversePct=1`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.model, MOVE_FREQUENCY.version);
    assert.equal(body.mode, 'DEVELOPMENT_SYNTHETIC');
    assert.equal(body.horizons.length, MOVE_FREQUENCY.horizons.length);
    assert.equal((await fetch(`${base}?instrument=${instrument}&side=LONG`)).status, 400, 'movePct is required');
    assert.equal((await fetch(`${base}?instrument=${instrument}&movePct=5&side=SIDEWAYS`)).status, 400);
    assert.equal((await fetch(`${base}?instrument=NOPE&movePct=5&side=LONG`)).status, 400);
    assert.equal((await fetch(`http://127.0.0.1:${fixture.address().port}/api/genesis/move-frequency?instrument=BTC-USD&movePct=5&side=LONG`)).status, 404);
  } finally { for (const server of [dev, fixture]) server.close(); db.close(); }
});
