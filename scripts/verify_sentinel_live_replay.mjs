import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { evidenceId } from '../radar/evidence.js';
import { openDatabase } from '../radar/migrate.js';
import { verifyMarketReceiptChain } from '../radar/market-receipt-chain.js';
import { providerRights } from '../radar/provider-rights.js';
import {
  coinbaseSourceId, compactBarPolicy, normalizeCoinbaseTrade, persistSentinelTrades, verifySentinelBarWindow,
} from '../radar/sentinel-live.js';

const [path, instrument, maximum = '25000'] = process.argv.slice(2);
const limit = Number(maximum);
const profile = 'coinbase-founder-private-deterministic/1';

function assertReplayInput() {
  if (!path || !Number.isSafeInteger(limit) || limit < 100 || limit > 25_000 ||
      !['retain', 'derive'].every(purpose => providerRights(coinbaseSourceId, purpose, instrument).allowed)) {
    throw new Error('Use a private live evidence path, authorized instrument and receipt limit from 100 to 25000');
  }
}

function tradeFromReceipt(row) {
  const t = JSON.parse(row.body);
  const receivedMs = Date.parse(row.received_at);
  const trade = normalizeCoinbaseTrade({
    time: t.sourceTime, trade_id: t.id, sequence: t.sequence, product_id: t.product, price: t.price, size: t.size,
  }, instrument, receivedMs, t.channel);
  if (!trade || row.rights_profile !== profile || t.product !== instrument ||
      row.id !== evidenceId('MARKET_OBSERVATION', coinbaseSourceId, [instrument, trade.id])) {
    throw new Error('Ineligible retained receipt');
  }
  return trade;
}

function project(db, cutoff) {
  const rows = db.prepare(`SELECT id,kind,body,lineage,event_at,received_at,first_known_at,processed_at,producer_version FROM evidence
    WHERE source_id=? AND instrument=? AND kind IN ('BAR_REVISION','EPISODE_REVISION','NOTIFICATION_INTENT')
      AND processed_at<=? ORDER BY id`).iterate(coinbaseSourceId, instrument, cutoff);
  const hash = createHash('sha256');
  const counts = { BAR_REVISION: 0, EPISODE_REVISION: 0, NOTIFICATION_INTENT: 0 };
  let verifiedBarWindows = 0;
  for (const row of rows) {
    const { kind, body, lineage, producer_version, ...clocks } = row;
    if (kind === 'BAR_REVISION' && verifySentinelBarWindow(db, { ...row, instrument, producer_version }) !== null) {
      verifiedBarWindows++;
    }
    const observation = JSON.parse(body);
    // This replay verifies detector state. Technical context is retained by a
    // separate scheduled worker and its availability is not replayed by this run.
    if (kind === 'EPISODE_REVISION') delete observation.technicalContext;
    hash.update(JSON.stringify([kind, clocks, observation, kind === 'EPISODE_REVISION' ? null : lineage]) + '\n');
    counts[kind]++;
  }
  return { digest: hash.digest('hex'), counts, verifiedBarWindows };
}

function replay(batches, cutoff, compactSince, receiptChainSince) {
  const db = openDatabase(':memory:');
  try {
    for (const [time, trades] of batches) {
      const legacyReplay = !compactSince || time < compactSince;
      const beforeReceiptChain = !receiptChainSince || time < receiptChainSince;
      if (persistSentinelTrades(db, instrument, trades, Date.parse(time), undefined, { legacyReplay, beforeReceiptChain }) !== trades.length) {
        throw new Error('Retained batch failed canonical ingestion');
      }
    }
    return project(db, cutoff);
  } finally { db.close(); }
}

assertReplayInput();
const db = new DatabaseSync(resolve(path), { readOnly: true });
try {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN;');
  if (db.prepare('PRAGMA application_id').get().application_id !== 0x47454e4c) {
    throw new Error('Expected the Genesis live evidence database');
  }
  const rows = db.prepare(`SELECT id,received_at,processed_at,rights_profile,body FROM evidence
    WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'
    ORDER BY processed_at,rowid LIMIT ?`).all(coinbaseSourceId, instrument, limit + 1);
  const incompleteBatch = rows.length > limit ? rows.at(-1).processed_at : null;
  const batches = new Map();
  let receipts = 0;
  for (const row of rows) {
    if (row.processed_at === incompleteBatch) break;
    if (!batches.has(row.processed_at)) batches.set(row.processed_at, []);
    batches.get(row.processed_at).push(tradeFromReceipt(row));
    receipts++;
  }
  if (receipts < 100) throw new Error('Insufficient retained receipts');
  const cutoff = [...batches.keys()].at(-1);
  const policyId = evidenceId('BAR_POLICY', coinbaseSourceId, [instrument, compactBarPolicy]);
  const compactSince = db.prepare('SELECT processed_at FROM evidence WHERE id=?').get(policyId)?.processed_at ?? null;
  const receiptChainSince = db.prepare(`SELECT processed_at FROM evidence WHERE source_id=? AND instrument=?
    AND kind='MARKET_RECEIPT_BATCH' ORDER BY rowid LIMIT 1`).get(coinbaseSourceId, instrument)?.processed_at ?? null;
  const recorded = project(db, cutoff);
  const recordedReceiptChain = verifyMarketReceiptChain(db, coinbaseSourceId, instrument, cutoff);
  // Release the live WAL read snapshot before running the isolated in-memory passes.
  db.exec('COMMIT');
  const first = replay(batches, cutoff, compactSince, receiptChainSince);
  const second = replay(batches, cutoff, compactSince, receiptChainSince);
  const repeated = first.digest === second.digest;
  const matchesLive = first.digest === recorded.digest;
  console.log(JSON.stringify({
    instrument, receipts, completeBatches: batches.size, cutoff, repeated, matchesLive, first, second, recorded,
    recordedReceiptChain,
  }));
  if (!repeated || !matchesLive) process.exitCode = 1;
} finally { db.close(); }
