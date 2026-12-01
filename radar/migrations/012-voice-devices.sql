-- Sweep 5: Siri Shortcuts (and other HTTP clients) controlling the TV view. Only a SHA-256 hash of each token is stored; the
-- token is shown once when created. Rollback: radar/migrations/rollback/012-voice-devices.sql
CREATE TABLE voice_devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT
);
