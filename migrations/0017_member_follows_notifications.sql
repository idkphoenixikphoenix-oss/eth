CREATE TABLE IF NOT EXISTS eth_profile_follows (
  follower_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES eth_profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (follower_id, profile_id)
);

CREATE INDEX IF NOT EXISTS eth_profile_follows_profile_idx
  ON eth_profile_follows(profile_id, created_at);

CREATE INDEX IF NOT EXISTS eth_profile_follows_follower_idx
  ON eth_profile_follows(follower_id, created_at);

CREATE TABLE IF NOT EXISTS eth_notifications (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  profile_id TEXT REFERENCES eth_profiles(id) ON DELETE CASCADE,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS eth_notifications_recipient_idx
  ON eth_notifications(recipient_id, read_at, created_at);
