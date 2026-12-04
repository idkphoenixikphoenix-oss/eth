CREATE TABLE IF NOT EXISTS eth_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  tone TEXT NOT NULL DEFAULT 'info' CHECK (tone IN ('info','success','warning')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  starts_at INTEGER,
  ends_at INTEGER,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS eth_announcements_public_idx
  ON eth_announcements(status, starts_at, ends_at, updated_at DESC);
