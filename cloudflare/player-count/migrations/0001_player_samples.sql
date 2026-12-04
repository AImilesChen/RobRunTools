CREATE TABLE IF NOT EXISTS player_samples (
  slot INTEGER PRIMARY KEY,
  observed_at INTEGER NOT NULL,
  players INTEGER NOT NULL CHECK (players >= 0)
);
CREATE INDEX IF NOT EXISTS player_samples_peak ON player_samples (players DESC, slot ASC);
