CREATE TABLE candles (
  source_id TEXT NOT NULL,
  instrument TEXT NOT NULL,
  start_ts INTEGER NOT NULL CHECK (start_ts % 60 = 0),
  recorded_at TEXT NOT NULL,
  open REAL NOT NULL CHECK (open > 0),
  high REAL NOT NULL CHECK (high > 0),
  low REAL NOT NULL CHECK (low > 0),
  close REAL NOT NULL CHECK (close > 0),
  volume REAL NOT NULL CHECK (volume >= 0),
  rights_tag TEXT NOT NULL CHECK (json_valid(rights_tag)),
  PRIMARY KEY (source_id, instrument, start_ts),
  CHECK (low <= open AND low <= close AND high >= open AND high >= close AND high >= low)
) STRICT;

CREATE TABLE source_polls (
  id INTEGER PRIMARY KEY,
  source_id TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'error')),
  data_at TEXT,
  inserted_count INTEGER NOT NULL CHECK (inserted_count >= 0),
  error TEXT
) STRICT;
CREATE INDEX polls_source_time ON source_polls(source_id, recorded_at);

CREATE TRIGGER candles_no_update BEFORE UPDATE ON candles BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER candles_no_delete BEFORE DELETE ON candles BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER polls_no_update BEFORE UPDATE ON source_polls BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER polls_no_delete BEFORE DELETE ON source_polls BEGIN SELECT RAISE(ABORT, 'append-only'); END;
