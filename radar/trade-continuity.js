import { appendEvidence } from './evidence.js';

const source = 'coinbase-exchange-private';
const producerVersion = 'SentinelTradeContinuity/1';
const rightsProfile = 'coinbase-founder-private-deterministic/1';

export function trackTradeIds(db, instrument, acceptedTrades, processedAt) {
  if (!acceptedTrades.length) return;

  const read = db.prepare('SELECT first_id,highest_id FROM sentinel_trade_heads WHERE instrument=?');
  const write = db.prepare(`INSERT INTO sentinel_trade_heads VALUES (?,?,?)
    ON CONFLICT(instrument) DO UPDATE SET first_id=excluded.first_id,highest_id=excluded.highest_id`);
  const add = db.prepare('INSERT INTO sentinel_trade_gaps VALUES (?,?,?)');
  const remove = db.prepare('DELETE FROM sentinel_trade_gaps WHERE instrument=? AND first_id=?');
  const containing = db.prepare(`SELECT first_id,last_id FROM sentinel_trade_gaps
    WHERE instrument=? AND first_id<=? ORDER BY first_id DESC LIMIT 1`);
  let head = read.get(instrument);
  if (!head) {
    const id = acceptedTrades[0].trade.id;
    head = { first_id: id, highest_id: id };
    write.run(instrument, id, id);
  }
  const addRange = (first, last) => {
    if (first <= last) add.run(instrument, first, last);
  };
  const record = (entry, action, first, last) => appendEvidence(db, {
    kind: 'TRADE_CONTINUITY', source, key: [action, entry.id, first, last],
    instrument, receivedAt: processedAt, processedAt, producerVersion, rightsProfile,
    lineage: [entry.id], body: { action, gapFirstId: first, gapLastId: last, observedTradeId: entry.trade.id },
  });

  for (const entry of acceptedTrades) {
    const id = entry.trade.id;
    if (id > head.highest_id) {
      const first = head.highest_id + 1, last = id - 1;
      if (first <= last) {
        addRange(first, last);
        record(entry, 'GAP_OPENED', first, last);
      }
      head.highest_id = id;
    } else if (id < head.first_id) {
      const first = id + 1, last = head.first_id - 1;
      if (first <= last) {
        addRange(first, last);
        record(entry, 'GAP_OPENED', first, last);
      }
      head.first_id = id;
    } else {
      const gap = containing.get(instrument, id);
      if (!gap || id > gap.last_id) continue;
      remove.run(instrument, gap.first_id);
      addRange(gap.first_id, id - 1);
      addRange(id + 1, gap.last_id);
      record(entry, 'TRADE_ID_REPAIRED', id, id);
    }
  }
  write.run(instrument, head.first_id, head.highest_id);
}

export function tradeContinuity(db, instrument) {
  const observed = db.prepare('SELECT first_id,highest_id FROM sentinel_trade_heads WHERE instrument=?').get(instrument);
  const outstanding = db.prepare(`SELECT COUNT(*) AS ranges, COALESCE(SUM(last_id - first_id + 1), 0) AS missing,
    MIN(first_id) AS first_gap FROM sentinel_trade_gaps WHERE instrument=?`).get(instrument);
  if (!observed) return null;
  return {
    firstObservedId: observed.first_id, highestObservedId: observed.highest_id,
    gaps: outstanding.ranges, missingIds: outstanding.missing,
    contiguousThrough: outstanding.first_gap === null ? observed.highest_id : outstanding.first_gap - 1,
    coverage: outstanding.ranges ? 'GAP_OPEN' : 'CONTIGUOUS_OBSERVED_ID_SPAN',
  };
}
