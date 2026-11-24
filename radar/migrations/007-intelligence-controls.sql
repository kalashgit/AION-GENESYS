CREATE TABLE intelligence_controls (
  id INTEGER PRIMARY KEY,
  event_id TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('MUTE','UNMUTE'))
) STRICT;
CREATE INDEX intelligence_controls_event_time ON intelligence_controls(event_id, recorded_at DESC, id DESC);
CREATE TRIGGER intelligence_controls_no_update BEFORE UPDATE ON intelligence_controls
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER intelligence_controls_no_delete BEFORE DELETE ON intelligence_controls
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER intelligence_controls_no_replace BEFORE INSERT ON intelligence_controls
WHEN EXISTS (SELECT 1 FROM intelligence_controls WHERE id=NEW.id)
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
