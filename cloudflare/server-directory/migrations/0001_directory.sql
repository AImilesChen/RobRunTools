CREATE TABLE IF NOT EXISTS directory_pages (
  slot INTEGER NOT NULL, cohort TEXT NOT NULL, page INTEGER NOT NULL,
  pages INTEGER NOT NULL, total INTEGER NOT NULL, observed INTEGER NOT NULL, records TEXT NOT NULL,
  PRIMARY KEY (slot, cohort, page)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS directory_snapshots (
  slot INTEGER PRIMARY KEY, observed INTEGER NOT NULL, payload TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS directory_control (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1), next_attempt INTEGER NOT NULL
);
