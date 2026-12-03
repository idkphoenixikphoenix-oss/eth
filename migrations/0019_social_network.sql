CREATE TABLE IF NOT EXISTS eth_social_conversations (
  id TEXT PRIMARY KEY,
  created_by TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE TABLE IF NOT EXISTS eth_social_participants (
  conversation_id TEXT NOT NULL REFERENCES eth_social_conversations(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  last_read_at INTEGER,
  archived_at INTEGER,
  PRIMARY KEY (conversation_id, account_id)
);
CREATE INDEX IF NOT EXISTS eth_social_participants_account_idx ON eth_social_participants(account_id, archived_at);
CREATE TABLE IF NOT EXISTS eth_social_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES eth_social_conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  media_asset_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  edited_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS eth_social_messages_conversation_idx ON eth_social_messages(conversation_id, created_at);
CREATE TABLE IF NOT EXISTS eth_social_stories (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  media_asset_id TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS eth_social_stories_expiry_idx ON eth_social_stories(expires_at, account_id);
CREATE TABLE IF NOT EXISTS eth_social_story_views (
  story_id TEXT NOT NULL REFERENCES eth_social_stories(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  viewed_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (story_id, viewer_id)
);
CREATE TABLE IF NOT EXISTS eth_social_posts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  media_asset_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS eth_social_posts_created_idx ON eth_social_posts(created_at DESC);
CREATE TABLE IF NOT EXISTS eth_social_post_reactions (
  post_id TEXT NOT NULL REFERENCES eth_social_posts(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL DEFAULT 'like',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (post_id, account_id)
);
CREATE TABLE IF NOT EXISTS eth_social_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES eth_social_posts(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_social_comments_post_idx ON eth_social_comments(post_id, created_at);
CREATE TABLE IF NOT EXISTS eth_social_blocks (
  blocker_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
