CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  path TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'done'))
);
CREATE INDEX IF NOT EXISTS feedback_by_status ON feedback(status, id);
CREATE TABLE IF NOT EXISTS feedback_limits (
  bucket TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL
);
