CREATE TABLE evidence (
  id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  instrument TEXT,
  event_at TEXT,
  published_at TEXT,
  received_at TEXT NOT NULL,
  first_known_at TEXT NOT NULL,
  processed_at TEXT NOT NULL,
  rights_profile TEXT NOT NULL,
  producer_version TEXT NOT NULL,
  lineage TEXT NOT NULL CHECK (json_valid(lineage) AND json_type(lineage) = 'array'),
  body TEXT NOT NULL CHECK (json_valid(body))
) STRICT;

CREATE INDEX evidence_kind_time ON evidence(kind, first_known_at, id);
CREATE TRIGGER evidence_no_update BEFORE UPDATE ON evidence
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER evidence_no_delete BEFORE DELETE ON evidence
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER evidence_no_replace BEFORE INSERT ON evidence
WHEN EXISTS (SELECT 1 FROM evidence WHERE id = NEW.id)
BEGIN SELECT RAISE(IGNORE); END;
