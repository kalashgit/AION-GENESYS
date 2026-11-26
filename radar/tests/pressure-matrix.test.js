import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PRESSURE_MODEL, buildPressureMatrix, pressureCell, pressureSummary } from '../pressure-matrix.js';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { coinbaseSourceId, normalizeCoinbaseTrade, persistSentinelTrades } from '../sentinel-live.js';
import { pressureBoard } from '../opportunities.js';

const T0 = 1_764_000_000;
function bars(returns, seconds = 60, quality = 'PROVISIONAL_CONTIGUOUS_IDS') {
  let close = 100;
  return returns.map((r, i) => { const open = close; close *= Math.exp(r); return { start_ts: T0 + i * seconds, interval_seconds: seconds, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 1, quality }; });
}
const alternating = (n, a, b) => Array.from({ length: n }, (_, i) => (i % 2 ? a : b));
const asOf = (series, seconds = 60) => (series.at(-1).start_ts + seconds) * 1000 + 1000;

test('cells classify the closed-bar drift statistic into frozen ordinal classes', () => {
  assert.equal(PRESSURE_MODEL.version, 'mtf-pressure/1');
  assert.equal(PRESSURE_MODEL.semantics, 'ORDINAL_DESCRIPTIVE_NOT_CALIBRATED');
  const strongUp = bars(alternating(21, 0.002, 0.0005));
  const cell = pressureCell(strongUp, 60, asOf(strongUp));
  assert.equal(cell.state, 'STRONG_UP');
  assert.equal(cell.symbol, '↑↑');
  assert.ok(cell.z >= 2);
  const down = bars(alternating(21, -0.002, -0.0005));
  assert.equal(pressureCell(down, 60, asOf(down)).state, 'STRONG_DOWN');
  const flat = bars(alternating(21, 0.001, -0.001));
  assert.equal(pressureCell(flat, 60, asOf(flat)).state, 'MIXED');
  // Mild positive drift relative to noise lands in the single-arrow class.
  const mild = bars(alternating(21, 0.0013, -0.0007));
  const mildCell = pressureCell(mild, 60, asOf(mild));
  assert.ok(mildCell.z >= 1 && mildCell.z < 2, `z=${mildCell.z}`);
  assert.equal(mildCell.state, 'UP');
});

test('missing, warming, stale, gapped and flat inputs are unavailable rather than imputed', () => {
  assert.equal(pressureCell([], 60, T0 * 1000).reason, 'NO_CLOSED_BARS');
  const short = bars(alternating(10, 0.001, 0.002));
  const warm = pressureCell(short, 60, asOf(short));
  assert.equal(warm.state, 'WARMUP');
  assert.equal(warm.needed, 21);
  const series = bars(alternating(21, 0.002, 0.0005));
  assert.equal(pressureCell(series, 60, asOf(series) + 10 * 60_000).reason, 'STALE');
  assert.equal(pressureCell(bars(alternating(21, 0.002, 0.0005), 60, 'PROVISIONAL_ID_GAP'), 60, asOf(series)).reason, 'ID_GAPS');
  assert.equal(pressureCell(bars(Array(21).fill(0)), 60, asOf(series)).reason, 'ZERO_VARIANCE');
  const holes = series.filter((_, i) => i % 4 !== 1);
  assert.equal(pressureCell(holes, 60, asOf(series)).state, 'WARMUP');
});

test('cells are causal: a bar closing after the cutoff cannot change the class', () => {
  const series = bars([...alternating(21, 0.002, 0.0005), -0.2]);
  const cutoff = (series.at(-2).start_ts + 60) * 1000;
  assert.deepEqual(pressureCell(series, 60, cutoff), pressureCell(series.slice(0, -1), 60, cutoff));
});

test('summaries count agreeing frames over available evidence only', () => {
  assert.deepEqual(pressureSummary([{ state: 'UP' }, { state: 'STRONG_UP' }, { state: 'MIXED' }, { state: 'WARMUP' }]),
    { label: 'POSITIVE', up: 2, down: 0, mixed: 1, available: 3, frames: 4 });
  assert.equal(pressureSummary([{ state: 'UP' }, { state: 'DOWN' }]).label, 'MIXED');
  assert.equal(pressureSummary([{ state: 'UNAVAILABLE' }]).label, 'UNAVAILABLE');
  const matrix = buildPressureMatrix([{ instrument: 'NVDA', unavailableReason: 'ETORO_CREDENTIAL_PENDING' },
    { instrument: 'X', sourceStale: true, barsByFrame: {} }], T0 * 1000);
  assert.ok(matrix.rows[0].cells.every(cell => cell.reason === 'ETORO_CREDENTIAL_PENDING' && cell.symbol === '—'));
  assert.ok(matrix.rows[1].cells.every(cell => cell.reason === 'SOURCE_STALE'));
  assert.equal(matrix.rows[0].cells.length, 8);
});

test('the live route builds rows from retained Sentinel bars and keeps unconnected sources explicit', async () => {
  const db = openDatabase(':memory:');
  const epoch = Date.parse('2026-11-24T12:00:00Z');
  let id = 1;
  for (let minute = 0; minute < 30; minute += 1) {
    const batch = [5_000, 35_000].map(offset => {
      const ms = minute * 60_000 + offset;
      const price = (90_000 * Math.exp(0.0008 * minute + (offset > 10_000 ? 0.0002 : -0.0002) * (minute % 2 ? 1 : -1))).toFixed(2);
      const raw = { trade_id: id, time: new Date(epoch + ms).toISOString(), price, size: '0.01', sequence: id + 10, product_id: 'BTC-USD' };
      id += 1;
      return normalizeCoinbaseTrade(raw, 'BTC-USD', epoch + ms + 5, 'WS_MATCHES');
    });
    persistSentinelTrades(db, 'BTC-USD', batch, batch[1].receivedMs + 1);
    db.prepare("INSERT INTO source_polls(source_id, recorded_at, status, data_at, inserted_count) VALUES (?, ?, 'ok', ?, 2)")
      .run(`${coinbaseSourceId}:BTC-USD`, new Date(epoch + minute * 60_000 + 50_000).toISOString(), new Date(epoch + minute * 60_000).toISOString());
  }
  const now = epoch + 30 * 60_000 + 20_000;
  const board = pressureBoard(db, {}, now);
  const btc = board.rows.find(row => row.instrument === 'BTC-USD');
  const minute = btc.cells.find(cell => cell.frame === 60);
  assert.ok(['STRONG_UP', 'UP'].includes(minute.state), JSON.stringify(minute));
  assert.equal(btc.cells.find(cell => cell.frame === 3600).reason, 'NO_CLOSED_BARS', 'no hourly bar has closed after 30 minutes');
  assert.ok(board.rows.find(row => row.instrument === 'ETH-USD').cells.every(cell => cell.reason === 'SOURCE_STALE'));
  assert.ok(board.rows.find(row => row.instrument === 'NVDA').cells.every(cell => cell.reason === 'ETORO_CREDENTIAL_PENDING'));
  assert.equal(board.context['BTC-USD'].analystOutlook.state, 'SOURCE_NOT_CONNECTED');
  assert.equal(board.context['BTC-USD'].socialSentiment.state, 'SOURCE_NOT_CONNECTED');
  assert.equal(board.context['BTC-USD'].officialInformation.attribution, 'ABSTAIN');
  assert.equal(board.context['BTC-USD'].brokerFeasibility.state, 'ETORO_CREDENTIAL_PENDING');
  const live = createApp(db, { mode: 'LIVE_INTELLIGENCE', coinbaseLive: true, fixtureMode: false, officialSources: [] });
  const synthetic = createApp(db, { mode: 'SYNTHETIC', fixtureMode: true, officialSources: [] });
  for (const server of [live, synthetic]) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); }
  try {
    const response = await fetch(`http://127.0.0.1:${live.address().port}/api/market/pressure`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).rows.length, 7);
    assert.equal((await fetch(`http://127.0.0.1:${synthetic.address().port}/api/market/pressure`)).status, 404);
  } finally { for (const server of [live, synthetic]) server.close(); db.close(); }
});

test('cross-asset correlation uses only aligned contiguous closed returns and abstains on short or flat samples', async () => {
  const { crossAssetCorrelation } = await import('../opportunities.js');
  const series = (n, f, start = T0) => { let close = 100; return Array.from({ length: n }, (_, i) => { close *= Math.exp(f(i)); return { start_ts: start + i * 60, close }; }); };
  const wave = i => 0.001 * Math.sin(i * 1.3);
  const result = crossAssetCorrelation({ A: series(61, wave), B: series(61, i => 2 * wave(i)), C: series(61, i => -wave(i)), D: series(10, wave) });
  const pair = (a, b) => result.pairs.find(item => item.a === a && item.b === b);
  assert.equal(pair('A', 'B').rho, 1);
  assert.equal(pair('A', 'C').rho, -1);
  assert.equal(pair('A', 'B').samples, 60);
  assert.equal(pair('A', 'D').rho, null);
  assert.equal(pair('A', 'D').reason, 'NEED_30_ALIGNED_RETURNS');
  assert.equal(result.semantics, 'MEASURED_CO_MOVEMENT_NOT_CAUSAL');
  const shifted = crossAssetCorrelation({ A: series(61, wave), B: series(61, wave, T0 + 30) });
  assert.equal(shifted.pairs[0].samples, 0, 'misaligned bars never pair');
  const lastClose = (T0 + 61 * 60) * 1000; // the 61st bar starts at T0 + 60 min and closes one minute later
  assert.equal(crossAssetCorrelation({ A: series(61, wave), B: series(61, wave) }, { nowMs: lastClose + 60_000 }).pairs[0].rho, 1, 'a recent window is measured');
  const stale = crossAssetCorrelation({ A: series(61, wave), B: series(61, wave) }, { nowMs: lastClose + 6 * 60_000 }).pairs[0];
  assert.equal(stale.rho, null, 'a window that ended before an outage is not shown as current');
  assert.equal(stale.reason, 'STALE_WINDOW');
  const before = series(61, wave), after = series(10, wave, T0 + 600 * 60);
  const gapped = crossAssetCorrelation({ A: [...before, ...after], B: [...before, ...after] }, { nowMs: (T0 + 611 * 60) * 1000 }).pairs[0];
  assert.equal(gapped.rho, null, 'a 60-sample window cannot reach back across a gap');
  assert.equal(gapped.reason, 'NEED_30_ALIGNED_RETURNS');
  assert.equal(gapped.samples, 9);
  const flat = crossAssetCorrelation({ A: series(61, () => 0), B: series(61, wave) });
  assert.equal(flat.pairs[0].reason, 'ZERO_VARIANCE');
  // Beta, Fisher interval and lead-lag on the same aligned returns.
  assert.equal(pair('A', 'B').betaAonB, 0.5, 'A moves half as much as B');
  assert.deepEqual(pair('A', 'B').ci95, [1, 1]);
  const noise = i => 0.001 * Math.sin(i * 2.7 + 0.4) + 0.0004 * Math.cos(i * 5.1);
  const leader = crossAssetCorrelation({ A: series(61, noise), B: series(61, i => noise(i - 2)) }).pairs[0];
  assert.equal(leader.leadLag.lag, 2, 'A at t matches B at t + 2 minutes');
  assert.ok(leader.leadLag.rho > 0.95 && leader.leadLag.samples >= 30);
  assert.ok(leader.ci95[0] <= leader.rho && leader.rho <= leader.ci95[1]);
});
