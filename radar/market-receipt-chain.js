import { appendEvidence, evidenceId } from './evidence.js';
import { hash } from './store.js';

const kind = 'MARKET_RECEIPT_BATCH';
const version = 'MarketReceiptChain/1';

function digest(source, instrument, rightsProfile, processedAt, predecessor, receipts) {
  return hash(JSON.stringify([version, source, instrument, rightsProfile, processedAt, predecessor,
    receipts.map(({ id, trade }) => [id, hash(JSON.stringify(trade))])]));
}

// The caller commits the raw receipts, chain link, bars and outbox together.
export function appendMarketReceiptBatch(db, source, instrument, rightsProfile, processedAt, receipts) {
  const previous = db.prepare(`SELECT id,body FROM evidence WHERE source_id=? AND instrument=? AND kind=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(source, instrument, kind);
  const previousDigest = previous ? JSON.parse(previous.body).digest : null;
  const previousId = previous?.id ?? null;
  const checksum = digest(source, instrument, rightsProfile, processedAt, previousDigest, receipts);
  return appendEvidence(db, {
    kind, source, key: [previousId, checksum], instrument, receivedAt: processedAt, processedAt,
    producerVersion: version, rightsProfile,
    lineage: [...(previousId ? [previousId] : []), ...receipts.map(receipt => receipt.id)],
    body: { digest: checksum, previousId, previousDigest, count: receipts.length },
  });
}

export function verifyMarketReceiptChain(db, source, instrument, cutoff) {
  const links = db.prepare(`SELECT rowid,id,lineage,body,processed_at,rights_profile FROM evidence
    WHERE source_id=? AND instrument=? AND kind=? AND processed_at<=? ORDER BY rowid`)
    .iterate(source, instrument, kind, cutoff);
  const inputs = db.prepare(`SELECT rowid,body,event_at,received_at,first_known_at,processed_at,rights_profile FROM evidence
    WHERE id=? AND source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'`);
  const coverage = db.prepare(`SELECT count(*) AS n FROM evidence NOT INDEXED
    WHERE rowid>? AND rowid<? AND source_id=? AND instrument=? AND kind='MARKET_OBSERVATION'`);
  let previousId = null;
  let previousDigest = null;
  let lastInputRowid = null;
  let previousBatchRowid = null;
  let receiptCount = 0;
  let batchCount = 0;
  for (const link of links) {
    const body = JSON.parse(link.body);
    const ids = JSON.parse(link.lineage);
    if (body.previousId !== previousId || body.previousDigest !== previousDigest ||
        (previousId && ids.shift() !== previousId) || ids.length !== body.count || !ids.length) {
      throw new Error('MARKET_RECEIPT_CHAIN_PREDECESSOR_MISMATCH');
    }
    const receipts = ids.map(id => {
      const row = inputs.get(id, source, instrument);
      if (!row || row.processed_at !== link.processed_at || row.rights_profile !== link.rights_profile ||
          row.rowid >= link.rowid || (lastInputRowid !== null && row.rowid <= lastInputRowid)) {
        throw new Error('MARKET_RECEIPT_CHAIN_INPUT_MISMATCH');
      }
      const trade = JSON.parse(row.body);
      if (Date.parse(row.event_at) !== trade.eventMs || Date.parse(row.received_at) !== trade.receivedMs ||
          row.first_known_at !== row.received_at) throw new Error('MARKET_RECEIPT_CHAIN_CLOCK_MISMATCH');
      lastInputRowid = row.rowid;
      return { id, trade };
    });
    const checksum = digest(source, instrument, link.rights_profile, link.processed_at, previousDigest, receipts);
    if (checksum !== body.digest || link.id !== evidenceId(kind, source, [previousId, checksum])) {
      throw new Error('MARKET_RECEIPT_CHAIN_DIGEST_MISMATCH');
    }
    if (previousBatchRowid !== null &&
        coverage.get(previousBatchRowid, link.rowid, source, instrument).n !== ids.length) {
      throw new Error('MARKET_RECEIPT_CHAIN_COVERAGE_MISMATCH');
    }
    previousBatchRowid = lastInputRowid = link.rowid;
    previousId = link.id;
    previousDigest = checksum;
    receiptCount += ids.length;
    batchCount++;
  }
  if (previousBatchRowid !== null && db.prepare(`SELECT 1 FROM evidence
      WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION' AND rowid>? AND processed_at<=? LIMIT 1`)
    .get(source, instrument, previousBatchRowid, cutoff)) {
    throw new Error('MARKET_RECEIPT_CHAIN_TRAILING_INPUTS');
  }
  return { batchCount, receiptCount, digest: previousDigest };
}
