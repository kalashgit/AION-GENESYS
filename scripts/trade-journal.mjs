#!/usr/bin/env node
// Founder trade journal from the terminal (Termius over SSH to the TV): talks only to the local Genesis on 127.0.0.1.
// Usage: node scripts/trade-journal.mjs [summary|open|close|void|list]
import { createInterface } from 'node:readline/promises';

const base = `http://127.0.0.1:${process.env.GENESIS_PORT || 8814}/api/journal`;
const GENESIS = { BTC: 'BTC-USD', ETH: 'ETH-USD', SOL: 'SOL-USD', NVDA: 'NVDA.IEX', AAPL: 'AAPL.IEX', TSLA: 'TSLA.IEX', SPY: 'SPY.IEX', QQQ: 'QQQ.IEX' };
const pct = v => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`);
// Lines are read from one iterator so typed, pasted or piped answers are never dropped between questions.
const rl = createInterface({ input: process.stdin, terminal: false });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q, fallback = '') => {
  process.stdout.write(`${q}${fallback ? ` [${fallback}]` : ''}: `);
  const next = await lines.next();
  if (next.done) throw new Error('input ended before every answer was given');
  return next.value.trim() || fallback;
};

async function get() {
  const response = await fetch(base, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Genesis answered ${response.status}`);
  return response.json();
}
async function post(body) {
  const response = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'trade-journal' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? `Genesis answered ${response.status}`);
  return result;
}
function show(s) {
  console.log(`Closed ${s.closed} · open ${s.open} · costs not confirmed ${s.costIncomplete}`);
  for (const o of s.observations) console.log(`- ${o}`);
  for (const [c, v] of Object.entries(s.byCurrency)) console.log(`Net P&L ${c}: ${v.netPnl} (max drawdown ${v.maxDrawdown})`);
  const groups = [['Setup', s.bySetup], ['Genesis', s.byGenesis], ['Side', s.bySide]];
  for (const [label, map] of groups) for (const [k, g] of Object.entries(map)) console.log(`  ${label} ${k}: ${g.qualifying}/${g.trades} reached +5% net, median ${pct(g.medianRNet)}${g.thin ? ' (thin)' : ''}`);
}
const list = s => { for (const t of s.trades.slice(0, 20)) console.log(`${t.tradeId}  ${t.status.padEnd(6)} ${t.instrument.padEnd(6)} ${t.side.padEnd(5)} ${t.setup.padEnd(9)} entry ${t.entryPrice}  net ${pct(t.rNet)}  ${t.outcome}`); };

try {
  const command = process.argv[2] ?? 'summary';
  if (command === 'summary') show(await get());
  else if (command === 'list') list(await get());
  else if (command === 'open') {
    const instrument = (await ask('Instrument (e.g. NVDA, BTC)')).toUpperCase();
    const side = (await ask('Side LONG or SHORT', 'LONG')).toUpperCase();
    const entryPrice = await ask('Entry price');
    const allocated = await ask('Allocated cash INCLUDING entry fees');
    const currency = (await ask('Currency', 'USD')).toUpperCase();
    const setup = (await ask('Setup BREAKOUT/PULLBACK/REVERSAL/MOMENTUM/NEWS/RANGE/OTHER', 'OTHER')).toUpperCase();
    const plannedTarget = await ask('Planned target price (blank if none)');
    const plannedStop = await ask('Planned invalidation price (blank if none)');
    const note = await ask('Why this trade (short)');
    const r = await post({ action: 'OPEN', instrument, side, entryPrice, allocated, currency, setup, plannedTarget, plannedStop, note, genesisInstrument: GENESIS[instrument] ?? '' });
    console.log(`Recorded ${r.tradeId}. Genesis at entry: ${r.genesisAtEntry.status === 'CAPTURED' ? `${r.genesisAtEntry.stance} (${r.genesisAtEntry.up} up, ${r.genesisAtEntry.down} down)` : 'not captured'}`);
  } else if (command === 'close') {
    const s = await get();
    const open = s.trades.filter(t => t.status === 'OPEN');
    if (!open.length) { console.log('No open trades.'); process.exit(0); }
    open.forEach(t => console.log(`${t.tradeId}  ${t.instrument} ${t.side} @ ${t.entryPrice}, allocated ${t.allocated} ${t.currency}`));
    const tradeId = await ask('Trade id', open[0].tradeId);
    const exitPrice = await ask('Exit price');
    const proceeds = await ask('Cash returned AFTER exit fees');
    const otherCosts = await ask('Other costs not in that figure (overnight, FX)', '0');
    const costsComplete = /^y/i.test(await ask('Are all costs included? y/n', 'n'));
    const lesson = await ask('Lesson (short)');
    const r = await post({ action: 'CLOSE', tradeId, exitPrice, proceeds, otherCosts, costsComplete, lesson });
    console.log(`Recorded ${r.tradeId}: net ${pct(r.rNet)} on allocated (${r.outcome})`);
  } else if (command === 'void') {
    const tradeId = await ask('Trade id to void');
    const reason = await ask('Reason');
    await post({ action: 'VOID', tradeId, reason });
    console.log(`Voided ${tradeId}; its history is kept.`);
  } else console.log('Usage: genesis.sh trade [summary|list|open|close|void]');
} catch (error) {
  console.log(`Not recorded: ${error.message}. Is Genesis running? (genesis.sh status)`);
  process.exitCode = 1;
} finally { rl.close(); }
