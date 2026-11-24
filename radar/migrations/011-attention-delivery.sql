-- S07.12/S08.06: urgent attention deliveries; the delivery key now carries destination and policy.
-- Rebuild (SQLite cannot alter a CHECK constraint). Rollback: radar/migrations/rollback/011-attention-delivery.sql
CREATE TABLE notification_deliveries_v2 (
  id TEXT PRIMARY KEY,
  destination TEXT NOT NULL,
  policy TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('episode','event','attention')),
  row_id TEXT NOT NULL,
  token TEXT NOT NULL,
  lease_until INTEGER NOT NULL,
  dispatched_at TEXT,
  UNIQUE (destination, kind, row_id)
) STRICT;
INSERT INTO notification_deliveries_v2 (id, destination, policy, kind, row_id, token, lease_until, dispatched_at)
  SELECT id, 'local-browser/1', 'delivery/1', kind, row_id, token, lease_until, dispatched_at FROM notification_deliveries;
DROP TABLE notification_deliveries;
ALTER TABLE notification_deliveries_v2 RENAME TO notification_deliveries;
