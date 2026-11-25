import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { chartDrawings, setChartDrawings } from '../chart-drawings.js';
import { FIB_RATIOS, clampOffset, fibLevels, priceAtY, validDrawing, visibleBars, zoomRange, MAX_RANGE, MIN_RANGE } from '../../terminal/chart-geometry.js';

const bars = Array.from({ length: 100 }, (_, i) => ({ start_ts: 1_000_000 + i * 60, open: 1, high: 2, low: 0.5, close: 1.5 }));

test('Fibonacci retracement runs from the second anchor back to the first with standard ratios', () => {
  const levels = fibLevels(100, 200);
  assert.deepEqual(levels.map(level => level.ratio), FIB_RATIOS);
  assert.equal(levels[0].price, 200);
  assert.equal(levels.at(-1).price, 100);
  assert.equal(levels.find(level => level.ratio === 0.5).price, 150);
  assert.ok(Math.abs(levels.find(level => level.ratio === 0.618).price - 138.2) < 1e-9);
  const down = fibLevels(200, 100);
  assert.ok(Math.abs(down.find(level => level.ratio === 0.382).price - 138.2) < 1e-9, 'a downswing retraces upward');
});

test('zoom and pan stay bounded and never produce an empty view', () => {
  assert.equal(zoomRange(180, 1), 225);
  assert.equal(zoomRange(180, -1), 144);
  assert.equal(zoomRange(MIN_RANGE, -1), MIN_RANGE);
  assert.equal(zoomRange(MAX_RANGE, 1), MAX_RANGE);
  assert.equal(zoomRange(11, -1), MIN_RANGE);
  assert.equal(clampOffset(-4, 100), 0);
  assert.equal(clampOffset(500, 100), 95);
  assert.equal(clampOffset(3, 2), 0);
  const latest = visibleBars(bars, 30, 60, 0);
  assert.equal(latest.length, 30);
  assert.equal(latest.at(-1).start_ts, bars.at(-1).start_ts);
  const panned = visibleBars(bars, 30, 60, 20);
  assert.equal(panned.at(-1).start_ts, bars[79].start_ts);
  assert.equal(panned.length, 30);
  assert.equal(visibleBars(bars, 30, 60, 10_000).length, 5);
  assert.deepEqual(visibleBars([], 30, 60, 0), []);
});

test('screen-to-price inversion matches the chart scale at both edges', () => {
  const g = { top: 20, bottom: 220, floor: 100, ceiling: 300 };
  assert.equal(priceAtY(20, g), 300);
  assert.equal(priceAtY(220, g), 100);
  assert.equal(priceAtY(120, g), 200);
});

test('drawings validate geometry and persist as append-only revisions per instrument and basis', () => {
  const db = openDatabase(':memory:');
  try {
    assert.ok(validDrawing({ type: 'LEVEL', price: 95_000 }));
    assert.ok(!validDrawing({ type: 'LEVEL', price: -1 }));
    assert.ok(!validDrawing({ type: 'FIB', from: 5, to: 5 }));
    assert.ok(!validDrawing({ type: 'TRENDLINE', price: 1 }));
    const key = { instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST' };
    assert.deepEqual(chartDrawings(db, key).drawings, []);
    const first = setChartDrawings(db, { ...key, drawings: [{ type: 'LEVEL', price: 95_000, note: 'dropped' }] }, '2026-11-24T12:00:00.000Z');
    assert.equal(first.revision, 1);
    assert.deepEqual(first.drawings, [{ type: 'LEVEL', price: 95_000 }]);
    const same = setChartDrawings(db, { ...key, drawings: [{ type: 'LEVEL', price: 95_000 }] }, '2026-11-24T12:01:00.000Z');
    assert.equal(same.revision, 1, 'an identical save appends nothing');
    const second = setChartDrawings(db, { ...key, drawings: [{ type: 'LEVEL', price: 95_000 }, { type: 'FIB', from: 90_000, to: 97_000 }] }, '2026-11-24T12:02:00.000Z');
    assert.equal(second.revision, 2);
    assert.equal(chartDrawings(db, key, '2026-11-24T12:01:30.000Z').revision, 1, 'earlier cutoff sees the earlier revision');
    assert.deepEqual(chartDrawings(db, { instrument: 'BTC-USD', basis: 'ETORO_BID' }).drawings, [], 'price bases never share drawings');
    const rows = db.prepare("SELECT lineage FROM evidence WHERE kind='CHART_DRAWINGS' ORDER BY rowid").all();
    assert.equal(rows.length, 2);
    assert.equal(JSON.parse(rows[1].lineage).length, 1);
    assert.throws(() => setChartDrawings(db, { ...key, drawings: Array(25).fill({ type: 'LEVEL', price: 1 }) }), TypeError);
    assert.throws(() => setChartDrawings(db, { instrument: 'btc usd; drop', basis: 'COINBASE_TRADE_LAST', drawings: [] }), TypeError);
    assert.throws(() => setChartDrawings(db, { ...key, basis: 'ANY', drawings: [] }), TypeError);
  } finally { db.close(); }
});

test('the drawing route requires the JSON action header, bounds the body and rejects invalid input', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/chart/drawings`;
  const post = (body, headers = { 'Content-Type': 'application/json', 'X-Radar-Action': 'chart-drawings' }) =>
    fetch(base, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  try {
    const input = { instrument: 'BTC-USD', basis: 'SYNTHETIC', drawings: [{ type: 'FIB', from: 1, to: 2 }] };
    assert.equal((await post(input, { 'Content-Type': 'application/json' })).status, 403);
    assert.equal((await post(input, { 'Content-Type': 'text/plain', 'X-Radar-Action': 'chart-drawings' })).status, 403);
    assert.equal((await post('{')).status, 400);
    assert.equal((await post({ ...input, drawings: [{ type: 'LEVEL', price: 'x' }] })).status, 400);
    assert.equal((await post({ ...input, pad: 'x'.repeat(5000) })).status, 413);
    const saved = await (await post(input)).json();
    assert.equal(saved.revision, 1);
    const read = await (await fetch(`${base}?instrument=BTC-USD&basis=SYNTHETIC`)).json();
    assert.deepEqual(read.drawings, input.drawings);
    assert.equal((await fetch(`${base}?instrument=BTC-USD&basis=NOPE`)).status, 400);
  } finally { server.close(); db.close(); }
});

test('release markers sit at publication time, keep the latest revision and flag late intake', async () => {
  const { releaseMarkers, LATE_INTAKE_SECONDS } = await import('../../terminal/chart-geometry.js');
  const at = iso => Date.parse(iso) / 1000;
  const row = (id, revision, published, recorded, extra = {}) => ({ id, revision, published_at: published, recorded_at: recorded,
    source_id: 'federal-reserve', summary: `release ${id}`, status: 'unverified', rights_tag: { display: true }, ...extra });
  const events = [
    row('a', 1, '2026-11-24T12:00:00Z', '2026-11-24T12:00:30Z'),
    row('a', 2, '2026-11-24T12:00:00Z', '2026-11-24T12:20:00Z', { summary: 'corrected' }),
    row('b', 1, '2026-11-24T12:05:00Z', '2026-11-24T12:05:10Z', { source_id: 'ecb-releases' }),
    row('c', 1, '2026-11-24T11:00:00Z', '2026-11-24T11:00:10Z'),
    row('d', 1, '2026-11-24T12:06:00Z', '2026-11-24T12:06:10Z', { rights_tag: { display: false } }),
  ];
  const markers = releaseMarkers(events, at('2026-11-24T11:30:00Z'), at('2026-11-24T12:30:00Z'));
  assert.deepEqual(markers.map(marker => [marker.id, marker.code, marker.late]), [['a', 'FED', true], ['b', 'ECB', false]]);
  assert.equal(markers[0].title, 'corrected', 'the latest revision is shown');
  assert.equal(markers[0].atSec, at('2026-11-24T12:00:00Z'), 'position stays at publication time');
  assert.equal(LATE_INTAKE_SECONDS, 300);
  assert.deepEqual(releaseMarkers(null, 0, 1), []);
});

test('trendlines need two distinct times and positive prices, persist exactly and map x back to time', async () => {
  const { validDrawing, timeAtX } = await import('../../terminal/chart-geometry.js');
  const { openDatabase } = await import('../migrate.js');
  const { chartDrawings, setChartDrawings } = await import('../chart-drawings.js');
  const trend = { type: 'TREND', t1: 1_764_000_000, p1: 95_000, t2: 1_764_003_600, p2: 96_500 };
  assert.ok(validDrawing(trend));
  assert.ok(!validDrawing({ ...trend, t2: trend.t1 }), 'a vertical trendline is refused');
  assert.ok(!validDrawing({ ...trend, t1: 12 }), 'a time outside the plausible range is refused');
  assert.ok(!validDrawing({ ...trend, p2: 0 }));
  const g = { left: 10, plotWidth: 1000, span: 3600, firstTime: 1_764_000_060, interval: 60 };
  assert.equal(timeAtX(10 + 1000 * (30 / 3600), g), 1_764_000_060);
  const db = openDatabase(':memory:');
  try {
    setChartDrawings(db, { instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST', drawings: [{ ...trend, extra: 'dropped' }] }, '2026-11-25T08:00:00.000Z');
    assert.deepEqual(chartDrawings(db, { instrument: 'BTC-USD', basis: 'COINBASE_TRADE_LAST' }, '2026-11-25T08:00:01.000Z').drawings, [trend]);
  } finally { db.close(); }
});
