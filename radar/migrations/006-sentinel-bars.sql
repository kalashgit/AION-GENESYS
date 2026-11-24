CREATE INDEX evidence_market_series ON evidence(source_id, instrument, kind, event_at, first_known_at);
CREATE INDEX evidence_market_latest ON evidence(source_id, instrument, kind, first_known_at DESC);
CREATE TABLE sentinel_bar_heads (
  instrument TEXT NOT NULL,
  timeframe INTEGER NOT NULL CHECK (timeframe > 0),
  start_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  evidence_id TEXT NOT NULL REFERENCES evidence(id),
  PRIMARY KEY (instrument, timeframe, start_ms)
) STRICT;
