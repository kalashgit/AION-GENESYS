import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../migrate.js';
import { createApp } from '../server.js';
import { JOURNAL, journalSummary, journalTrades, recordTrade, scoreTrade } from '../trade-journal.js';

const at = minutes => new Date(Date.parse('2026-11-30T10:00:00Z') + minutes * 60_000).toISOString();
const open = (db, input, minute = 0, snapshot = null) => recordTrade(db, { action: 'OPEN', side: 'LONG', currency: 'USD', ...input }, { recordedAt: at(minute), genesisSnapshot: snapshot });
const close = (db, tradeId, input, minute) => recordTrade(db, { action: 'CLOSE', tradeId, costsComplete: true, ...input }, { recordedAt: at(minute) });

test('R_net follows the all-in convention: entry fees inside A, exit fees inside E, other costs subtracted once', () => {
  const db = openDatabase(':memory:');
  const t = open(db, { instrument: 'NVDA', entryPrice: 100, allocated: 1000, openedAt: at(0) });
  assert.equal(t.tradeId, 'T-20261130-001');
  const closed = close(db, t.tradeId, { exitPrice: 106, proceeds: 1058, otherCosts: 3, closedAt: at(60) }, 60);
  assert.equal(closed.rNet, 0.055, '(1058 - 3 - 1000) / 1000');
  assert.equal(closed.pnl, 55);
  assert.equal(closed.grossMove, 0.06);
  assert.equal(closed.frictionImplied, 0.005, 'gross minus net is what costs and fills took');
  assert.equal(closed.outcome, 'QUALIFYING');
  const short = scoreTrade({ status: 'CLOSED', side: 'SHORT', entryPrice: 50, exitPrice: 48, allocated: 500, proceeds: 519, otherCosts: 0, costsComplete: true,
    openedAt: at(0), closedAt: at(5), plannedStop: 49 });
  assert.equal(short.grossMove, 0.04, 'a short gains when price falls');
  assert.equal(short.rNet, 0.038);
  assert.equal(short.outcome, 'ABOVE_MINIMUM');
  assert.equal(short.stopBreached, false);
  db.close();
});

test('unknown costs are not zero: a cost-incomplete trade is shown but excluded from every rate', () => {
  const db = openDatabase(':memory:');
  const a = open(db, { instrument: 'BTC', entryPrice: 90000, allocated: 200 });
  close(db, a.tradeId, { exitPrice: 99000, proceeds: 220, costsComplete: false }, 30);
  const s = journalSummary(journalTrades(db, at(100)));
  assert.equal(s.costIncomplete, 1);
  assert.equal(s.overall.trades, 0);
  assert.match(s.observations[0], /No closed trade with complete costs/);
  db.close();
});

test('revisions are append-only: corrections and voids keep history, closed trades cannot be closed twice', () => {
  const db = openDatabase(':memory:');
  const t = open(db, { instrument: 'AAPL', entryPrice: 200, allocated: 1000, plannedStop: 195 });
  close(db, t.tradeId, { exitPrice: 190, proceeds: 948 }, 10);
  assert.throws(() => close(db, t.tradeId, { exitPrice: 190, proceeds: 948 }, 11), /already closed/);
  const corrected = recordTrade(db, { action: 'CORRECT', tradeId: t.tradeId, proceeds: 950, reason: 'statement says 950' }, { recordedAt: at(12) });
  assert.equal(corrected.revision, 3);
  assert.equal(corrected.rNet, -0.05);
  assert.equal(corrected.stopBreached, true, 'exit 190 is beyond the planned invalidation 195');
  const history = db.prepare("SELECT COUNT(*) n FROM evidence WHERE kind='FOUNDER_TRADE'").get().n;
  assert.equal(history, 3);
  recordTrade(db, { action: 'VOID', tradeId: t.tradeId, reason: 'duplicate entry' }, { recordedAt: at(13) });
  assert.throws(() => recordTrade(db, { action: 'CORRECT', tradeId: t.tradeId, proceeds: 1 }, { recordedAt: at(14) }), /void/);
  const s = journalSummary(journalTrades(db, at(20)));
  assert.equal(s.void, 1); assert.equal(s.overall.trades, 0);
  assert.equal(journalSummary(journalTrades(db, at(11))).trades[0].proceeds, 948, 'the record as known at an earlier cutoff is preserved');
  db.close();
});

test('inputs are validated and nothing is invented', () => {
  const db = openDatabase(':memory:');
  assert.throws(() => open(db, { instrument: 'NVDA', entryPrice: -1, allocated: 10 }), /entryPrice/);
  assert.throws(() => open(db, { instrument: 'NVDA', entryPrice: 1, allocated: 10, side: 'UP' }), /side/);
  assert.throws(() => open(db, { instrument: 'bad symbol!', entryPrice: 1, allocated: 10 }), /instrument/);
  assert.throws(() => open(db, { instrument: 'NVDA', entryPrice: 1, allocated: 10, openedAt: at(60 * 24) }), /future/);
  const t = open(db, { instrument: 'NVDA', entryPrice: 1, allocated: 10, openedAt: at(0) }, 5);
  assert.throws(() => close(db, t.tradeId, { exitPrice: 1, proceeds: 10, closedAt: at(-10) }, 6), /before openedAt/);
  assert.throws(() => recordTrade(db, { action: 'CLOSE', tradeId: 'T-nope' }), /Unknown tradeId/);
  assert.equal(t.genesisAtEntry.status, 'NOT_CAPTURED');
  assert.equal(t.setup, 'OTHER');
  db.close();
});

test('the summary reports rates with denominators, drawdown, discipline and the Genesis split, flagging thin samples', () => {
  const db = openDatabase(':memory:');
  const lean = { status: 'CAPTURED', stance: 'EVIDENCE_LEANS_UP', up: 5, down: 1 };
  const rows = [[1060, lean, 'BREAKOUT'], [940, lean, 'BREAKOUT'], [1020, null, 'PULLBACK'], [900, { status: 'CAPTURED', stance: 'EVIDENCE_LEANS_DOWN' }, 'NEWS']];
  rows.forEach(([proceeds, snapshot, setup], i) => {
    const t = open(db, { instrument: 'NVDA', entryPrice: 100, allocated: 1000, setup, plannedStop: 95, plannedTarget: 106 }, i * 10, snapshot);
    close(db, t.tradeId, { exitPrice: proceeds / 10, proceeds }, i * 10 + 5);
  });
  const s = journalSummary(journalTrades(db, at(100)));
  assert.equal(s.overall.trades, 4);
  assert.equal(s.overall.qualifying, 1);
  assert.equal(s.overall.thin, true);
  assert.ok(s.overall.qualifyingCi95[0] < 0.25 && s.overall.qualifyingCi95[1] > 0.25);
  assert.equal(s.aboveMinimum, 2);
  assert.equal(s.byCurrency.USD.netPnl, -80);
  assert.equal(s.byCurrency.USD.maxDrawdown, 140, 'cumulative 60, 0, 20, -80: drawdown from the 60 peak to -80');
  assert.equal(s.worstLosingStreak, 1);
  assert.equal(s.bySetup.BREAKOUT.trades, 2);
  assert.equal(s.byGenesis.WITH_GENESIS.trades, 2);
  assert.equal(s.byGenesis.AGAINST_GENESIS.trades, 1);
  assert.equal(s.byGenesis.NOT_CAPTURED.trades, 1);
  assert.equal(s.discipline.exitedBeyondPlannedStop, 2, 'exits at 94 and 90 are below the planned 95');
  assert.equal(s.discipline.reachedPlannedTarget, 1);
  assert.ok(s.observations.some(o => /With the Genesis evidence lean: 1 of 2 qualified; against it: 0 of 1 \(thin samples/.test(o)));
  assert.match(s.note, /not a forecast/);
  assert.equal(JOURNAL.targetNet, 0.05);
  db.close();
});

test('the journal API is loopback-only for writes, needs its action header and snapshots Genesis at entry', async () => {
  const { createDevelopmentMarket } = await import('../development-market.js');
  const db = openDatabase(':memory:');
  const development = createDevelopmentMarket({ clock: () => Date.now() });
  const server = createApp(db, { mode: 'DEVELOPMENT', development, fixtureMode: false, officialSources: [] });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/journal`;
    const post = (body, headers = { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' }) => fetch(base, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal((await post({ action: 'OPEN' }, { 'content-type': 'application/json' })).status, 403);
    assert.equal((await post({ action: 'OPEN', instrument: 'BTC', side: 'LONG', entryPrice: 'x', allocated: 10 })).status, 400);
    const opened = await (await post({ action: 'OPEN', instrument: 'BTC', side: 'LONG', entryPrice: 90000, allocated: 100, genesisInstrument: 'BTC-USD.SIM' })).json();
    assert.equal(opened.genesisAtEntry.status, 'CAPTURED');
    assert.match(opened.genesisAtEntry.stance, /^(EVIDENCE_LEANS_UP|EVIDENCE_LEANS_DOWN|NO_QUALIFIED_DIRECTION|ABSTAIN)$/);
    const missing = await (await post({ action: 'OPEN', instrument: 'ETH', side: 'SHORT', entryPrice: 3000, allocated: 50, genesisInstrument: 'NOPE' })).json();
    assert.equal(missing.genesisAtEntry.status, 'UNAVAILABLE');
    const summary = await (await fetch(base)).json();
    assert.equal(summary.open, 2);
  } finally { server.close(); db.close(); }
});

test('a paired phone can neither read nor write the private journal', async () => {
  const { createPairing, guardRemote } = await import('../pairing.js');
  const pairing = createPairing();
  const remote = (method, cookie) => ({ method, socket: { remoteAddress: '192.168.1.20' }, headers: { cookie } });
  const url = new URL('http://tv/api/journal');
  // Even with a valid device session the journal stays loopback-only.
  const session = { session: () => ({ deviceId: 'abc', expiresAt: Date.now() + 1000 }) };
  assert.equal(guardRemote(session, remote('GET', 'x'), url).allowed, false);
  assert.equal(guardRemote(session, remote('POST', 'x'), url).allowed, false);
  assert.equal(guardRemote(pairing, remote('GET'), url).allowed, false);
});

test('a snapshot taken before an entry or exit is linked to the journal record of the same instrument within 30 minutes', async () => {
  const { recordSnapshot, journalSnapshots, SNAPSHOT } = await import('../trade-journal.js');
  const db = openDatabase(':memory:');
  const snap = recordSnapshot(db, { instrument: 'BTC-USD', frame: 300, purpose: 'ENTRY' }, { market: { status: 'CAPTURED', last: 90000 } }, at(0));
  assert.match(snap.snapshotId, /^S-20261130100000-00001$/);
  recordSnapshot(db, { instrument: 'ETH-USD' }, {}, at(1));
  const opened = open(db, { instrument: 'BTC', entryPrice: 90000, allocated: 100 }, 5);
  assert.equal(opened.entrySnapshotId, snap.snapshotId, 'BTC matches BTC-USD; the newer ETH snapshot is another market');
  const late = open(db, { instrument: 'BTC', entryPrice: 90500, allocated: 100 }, 45);
  assert.equal(late.entrySnapshotId, null, `older than ${SNAPSHOT.linkWindowMs / 60_000} minutes`);
  const exitSnap = recordSnapshot(db, { instrument: 'BTC-USD', purpose: 'EXIT' }, {}, at(50));
  const closed = close(db, opened.tradeId, { exitPrice: 91000, proceeds: 101 }, 52);
  assert.equal(closed.exitSnapshotId, exitSnap.snapshotId);
  assert.equal(journalSnapshots(db, at(60)).length, 3);
  assert.throws(() => recordSnapshot(db, { instrument: 'bad symbol!' }), /instrument/);
  db.close();
});

test('the snapshot route is loopback-only, needs its header, and records context from Genesis views', async () => {
  const { createDevelopmentMarket } = await import('../development-market.js');
  const db = openDatabase(':memory:');
  const development = createDevelopmentMarket({ clock: () => Date.now() });
  const server = createApp(db, { mode: 'DEVELOPMENT', development, fixtureMode: false, officialSources: [] });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/journal`;
    const headers = { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' };
    assert.equal((await fetch(`${base}/snapshot`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403);
    const snap = await (await fetch(`${base}/snapshot`, { method: 'POST', headers, body: JSON.stringify({ instrument: 'BTC-USD.SIM', frame: 60, basis: 'DEVELOPMENT_SYNTHETIC', purpose: 'ENTRY' }) })).json();
    assert.equal(snap.market.status, 'CAPTURED');
    assert.ok(snap.market.last > 0);
    assert.equal(snap.genesis.status, 'CAPTURED');
    assert.ok(['EVIDENCE_LEANS_UP', 'EVIDENCE_LEANS_DOWN', 'NO_QUALIFIED_DIRECTION', 'ABSTAIN'].includes(snap.genesis.stance));
    assert.equal(snap.drawings.revision, 0);
    const summary = await (await fetch(base)).json();
    assert.equal(summary.snapshots[0].snapshotId, snap.snapshotId);
  } finally { server.close(); db.close(); }
});
