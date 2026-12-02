CREATE TABLE IF NOT EXISTS eth_profile_comments (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES eth_profiles(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES eth_profile_comments(id) ON DELETE SET NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','hidden','removed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS eth_profile_comments_profile_status_idx ON eth_profile_comments(profile_id, status, created_at);
CREATE INDEX IF NOT EXISTS eth_profile_comments_author_idx ON eth_profile_comments(author_id, created_at);

CREATE TABLE IF NOT EXISTS eth_comment_reports (
  id TEXT PRIMARY KEY NOT NULL,
  comment_id TEXT NOT NULL REFERENCES eth_profile_comments(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  created_at INTEGER NOT NULL,
  UNIQUE(comment_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS eth_comment_reports_created_idx ON eth_comment_reports(created_at);

CREATE TABLE IF NOT EXISTS eth_auth_rate_limits (
  key TEXT PRIMARY KEY NOT NULL,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS eth_auth_rate_limits_window_idx ON eth_auth_rate_limits(window_started_at);
