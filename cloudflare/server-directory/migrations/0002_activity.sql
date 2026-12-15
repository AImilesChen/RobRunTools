CREATE TABLE IF NOT EXISTS state_runs (
  region TEXT NOT NULL, id INTEGER NOT NULL, start INTEGER NOT NULL,
  name TEXT NOT NULL, veteran INTEGER NOT NULL, observed INTEGER NOT NULL,
  level INTEGER, lastSeen INTEGER,
  PRIMARY KEY(region,id,start)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS state_levels (
  region TEXT NOT NULL, id INTEGER NOT NULL, start INTEGER NOT NULL,
  observed INTEGER NOT NULL, level INTEGER NOT NULL,
  PRIMARY KEY(region,id,start,observed)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS directory_events (
  id INTEGER PRIMARY KEY, stamp INTEGER NOT NULL, kind TEXT NOT NULL, reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS directory_misses (
  code TEXT PRIMARY KEY, stamp INTEGER NOT NULL, checks INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS directory_limits (
  kind TEXT PRIMARY KEY, value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS runs_start ON state_runs(start);
CREATE INDEX IF NOT EXISTS levels_observed ON state_levels(observed);
CREATE INDEX IF NOT EXISTS events_stamp ON directory_events(stamp);
CREATE INDEX IF NOT EXISTS misses_stamp ON directory_misses(stamp);
