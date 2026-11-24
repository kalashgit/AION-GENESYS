-- Reverses 011: restores the 008 table. Episode/event receipts are kept; attention receipts are dropped
-- (their ATTENTION_STATE evidence is untouched; a later re-upgrade can re-offer at most the last 30 minutes).
CREATE TABLE notification_deliveries_v1 (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('episode','event')),
  row_id TEXT NOT NULL,
  token TEXT NOT NULL,
  lease_until INTEGER NOT NULL,
  dispatched_at TEXT,
  UNIQUE (kind,row_id)
) STRICT;
INSERT INTO notification_deliveries_v1 SELECT id, kind, row_id, token, lease_until, dispatched_at FROM notification_deliveries
  WHERE kind IN ('episode','event') AND destination = 'local-browser/1';
DROP TABLE notification_deliveries;
ALTER TABLE notification_deliveries_v1 RENAME TO notification_deliveries;
