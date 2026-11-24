CREATE TABLE sentinel_trade_heads (
  instrument TEXT PRIMARY KEY,
  first_id INTEGER NOT NULL,
  highest_id INTEGER NOT NULL,
  CHECK (highest_id >= first_id)
) STRICT;

CREATE TABLE sentinel_trade_gaps (
  instrument TEXT NOT NULL REFERENCES sentinel_trade_heads(instrument),
  first_id INTEGER NOT NULL,
  last_id INTEGER NOT NULL CHECK (last_id >= first_id),
  PRIMARY KEY (instrument,first_id)
) STRICT;

-- Rebuild the projection from accepted receipts for upgrades from the first live checkpoint.
INSERT INTO sentinel_trade_heads
SELECT instrument, MIN(json_extract(body,'$.id')), MAX(json_extract(body,'$.id'))
FROM evidence
WHERE source_id='coinbase-exchange-private' AND kind='MARKET_OBSERVATION'
GROUP BY instrument;

WITH ids AS (
  SELECT instrument, json_extract(body,'$.id') AS trade_id
  FROM evidence WHERE source_id='coinbase-exchange-private' AND kind='MARKET_OBSERVATION'
), ranges AS (
  SELECT instrument, trade_id,
    lead(trade_id) OVER (PARTITION BY instrument ORDER BY trade_id) AS next_id
  FROM ids
)
INSERT INTO sentinel_trade_gaps
SELECT instrument, trade_id+1, next_id-1 FROM ranges WHERE next_id>trade_id+1;
