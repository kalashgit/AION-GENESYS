CREATE TABLE sentinel_developing_bars (
  instrument TEXT NOT NULL,
  timeframe INTEGER NOT NULL CHECK (timeframe > 0),
  start_ms INTEGER NOT NULL,
  body TEXT NOT NULL CHECK (json_valid(body)),
  PRIMARY KEY (instrument, timeframe, start_ms)
) STRICT;
