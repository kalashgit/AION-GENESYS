CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
) STRICT;

CREATE TABLE episodes (
  row_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  recorded_at TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'resolved')),
  source_id TEXT NOT NULL,
  source_item_id TEXT NOT NULL,
  rights_tag TEXT NOT NULL CHECK (json_valid(rights_tag)),
  instrument TEXT NOT NULL,
  price_change_pct REAL NOT NULL,
  start_price REAL NOT NULL CHECK (start_price > 0),
  end_price REAL NOT NULL CHECK (end_price > 0),
  threshold_pct REAL NOT NULL CHECK (threshold_pct > 0),
  resolve_pct REAL NOT NULL CHECK (resolve_pct >= 0 AND resolve_pct < threshold_pct),
  outbox INTEGER NOT NULL DEFAULT 1 CHECK (outbox IN (0, 1)),
  UNIQUE (id, revision),
  UNIQUE (source_id, source_item_id, revision),
  CHECK ((status = 'active' AND end_at IS NULL) OR (status = 'resolved' AND end_at IS NOT NULL))
) STRICT;

CREATE TABLE events (
  row_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  recorded_at TEXT NOT NULL,
  published_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('unverified', 'verified', 'retracted')),
  source_id TEXT NOT NULL,
  source_item_id TEXT NOT NULL,
  rights_tag TEXT NOT NULL CHECK (json_valid(rights_tag)),
  summary TEXT NOT NULL,
  url TEXT NOT NULL,
  instrument_tags TEXT NOT NULL CHECK (json_valid(instrument_tags)),
  content_hash TEXT NOT NULL,
  outbox INTEGER NOT NULL DEFAULT 1 CHECK (outbox IN (0, 1)),
  UNIQUE (id, revision),
  UNIQUE (source_id, source_item_id, revision)
) STRICT;

-- Clearing an alert appends a receipt. Historical outbox markers never change.
CREATE TABLE alert_receipts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('episode', 'event')),
  row_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('acknowledge', 'dismiss')),
  recorded_at TEXT NOT NULL,
  UNIQUE (kind, row_id)
) STRICT;

CREATE INDEX episodes_source_time ON episodes(source_id, observed_at);
CREATE INDEX events_source_time ON events(source_id, published_at);

CREATE VIEW current_episodes AS
SELECT e.*, CASE WHEN r.id IS NULL THEN e.outbox ELSE 0 END AS pending_outbox
FROM episodes e LEFT JOIN alert_receipts r ON r.kind = 'episode' AND r.row_id = e.row_id
WHERE NOT EXISTS (SELECT 1 FROM episodes newer WHERE newer.id = e.id AND newer.revision > e.revision);

CREATE VIEW current_events AS
SELECT e.*, CASE WHEN r.id IS NULL THEN e.outbox ELSE 0 END AS pending_outbox
FROM events e LEFT JOIN alert_receipts r ON r.kind = 'event' AND r.row_id = e.row_id
WHERE NOT EXISTS (SELECT 1 FROM events newer WHERE newer.id = e.id AND newer.revision > e.revision);

CREATE TRIGGER episodes_no_update BEFORE UPDATE ON episodes BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER episodes_no_delete BEFORE DELETE ON episodes BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER receipts_no_update BEFORE UPDATE ON alert_receipts BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER receipts_no_delete BEFORE DELETE ON alert_receipts BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER migrations_no_update BEFORE UPDATE ON schema_migrations BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER migrations_no_delete BEFORE DELETE ON schema_migrations BEGIN SELECT RAISE(ABORT, 'append-only'); END;
