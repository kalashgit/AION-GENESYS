CREATE TABLE notification_deliveries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('episode','event')),
  row_id TEXT NOT NULL,
  token TEXT NOT NULL,
  lease_until INTEGER NOT NULL,
  dispatched_at TEXT,
  UNIQUE (kind,row_id)
) STRICT;
