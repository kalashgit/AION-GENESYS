-- Prevent INSERT OR REPLACE from silently deleting history, including clients
-- whose SQLite connection has recursive_triggers disabled. Duplicate identities
-- are ignored before SQLite's conflict resolution can replace the original row.
CREATE TRIGGER episodes_no_replace BEFORE INSERT ON episodes
WHEN EXISTS (SELECT 1 FROM episodes WHERE row_id = NEW.row_id OR (id = NEW.id AND revision = NEW.revision)
  OR (source_id = NEW.source_id AND source_item_id = NEW.source_item_id AND revision = NEW.revision))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER events_no_replace BEFORE INSERT ON events
WHEN EXISTS (SELECT 1 FROM events WHERE row_id = NEW.row_id OR (id = NEW.id AND revision = NEW.revision)
  OR (source_id = NEW.source_id AND source_item_id = NEW.source_item_id AND revision = NEW.revision)
  OR (id = NEW.id AND content_hash = NEW.content_hash))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER candles_no_replace BEFORE INSERT ON candles
WHEN EXISTS (SELECT 1 FROM candles WHERE source_id = NEW.source_id AND instrument = NEW.instrument AND start_ts = NEW.start_ts)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER receipts_no_replace BEFORE INSERT ON alert_receipts
WHEN EXISTS (SELECT 1 FROM alert_receipts WHERE id = NEW.id OR (kind = NEW.kind AND row_id = NEW.row_id))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER polls_no_replace BEFORE INSERT ON source_polls
WHEN EXISTS (SELECT 1 FROM source_polls WHERE id = NEW.id)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER migrations_no_replace BEFORE INSERT ON schema_migrations
WHEN EXISTS (SELECT 1 FROM schema_migrations WHERE version = NEW.version)
BEGIN SELECT RAISE(IGNORE); END;
