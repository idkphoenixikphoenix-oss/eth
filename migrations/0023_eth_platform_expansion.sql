CREATE TABLE IF NOT EXISTS eth_user_preferences (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  preferences TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE TABLE IF NOT EXISTS eth_social_bookmarks (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES eth_social_posts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, post_id)
);
CREATE INDEX IF NOT EXISTS eth_social_bookmarks_created_idx ON eth_social_bookmarks(account_id, created_at DESC);
CREATE TABLE IF NOT EXISTS eth_social_reposts (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES eth_social_posts(id) ON DELETE CASCADE,
  comment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, post_id)
);
CREATE INDEX IF NOT EXISTS eth_social_reposts_created_idx ON eth_social_reposts(created_at DESC);
CREATE TABLE IF NOT EXISTS eth_social_close_friends (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, friend_id),
  CHECK (account_id <> friend_id)
);
CREATE TABLE IF NOT EXISTS eth_social_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment','profile','message','community','channel_message')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  reviewed_by TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_social_reports_status_idx ON eth_social_reports(status, created_at DESC);
CREATE TABLE IF NOT EXISTS eth_story_highlights (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  cover_asset_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE TABLE IF NOT EXISTS eth_story_highlight_items (
  id TEXT PRIMARY KEY,
  highlight_id TEXT NOT NULL REFERENCES eth_story_highlights(id) ON DELETE CASCADE,
  media_asset_id TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  original_created_at INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS eth_story_highlight_items_idx ON eth_story_highlight_items(highlight_id, sort_order);
CREATE TABLE IF NOT EXISTS eth_communities (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon_asset_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_communities_discovery_idx ON eth_communities(visibility, created_at DESC);
CREATE TABLE IF NOT EXISTS eth_community_members (
  community_id TEXT NOT NULL REFERENCES eth_communities(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','moderator','member')),
  joined_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (community_id, account_id)
);
CREATE INDEX IF NOT EXISTS eth_community_members_account_idx ON eth_community_members(account_id, joined_at DESC);
CREATE TABLE IF NOT EXISTS eth_community_channels (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL REFERENCES eth_communities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  channel_type TEXT NOT NULL DEFAULT 'text' CHECK (channel_type IN ('text','announcement','forum')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_community_channels_order_idx ON eth_community_channels(community_id, sort_order);
CREATE TABLE IF NOT EXISTS eth_community_messages (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES eth_community_channels(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES eth_community_messages(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  edited_at INTEGER,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_community_messages_channel_idx ON eth_community_messages(channel_id, created_at DESC);
CREATE TABLE IF NOT EXISTS eth_community_events (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL REFERENCES eth_communities(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_community_events_date_idx ON eth_community_events(community_id, starts_at);
CREATE TABLE IF NOT EXISTS eth_community_event_rsvps (
  event_id TEXT NOT NULL REFERENCES eth_community_events(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  response TEXT NOT NULL DEFAULT 'going' CHECK (response IN ('going','interested','not_going')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (event_id, account_id)
);
CREATE TABLE IF NOT EXISTS eth_community_polls (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL REFERENCES eth_communities(id) ON DELETE CASCADE,
  channel_id TEXT REFERENCES eth_community_channels(id) ON DELETE SET NULL,
  created_by TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  options TEXT NOT NULL,
  closes_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE TABLE IF NOT EXISTS eth_community_poll_votes (
  poll_id TEXT NOT NULL REFERENCES eth_community_polls(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  option_index INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (poll_id, account_id)
);
CREATE TABLE IF NOT EXISTS eth_arcade_daily_claims (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  claim_date TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, claim_date)
);
CREATE TABLE IF NOT EXISTS eth_arcade_transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_arcade_transactions_account_idx ON eth_arcade_transactions(account_id, created_at DESC);

ALTER TABLE eth_social_stories ADD COLUMN audience TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public','close_friends'));
CREATE INDEX IF NOT EXISTS eth_social_stories_audience_idx ON eth_social_stories(account_id, audience, expires_at);

CREATE TABLE IF NOT EXISTS eth_community_join_requests (
  community_id TEXT NOT NULL REFERENCES eth_communities(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  reviewed_at INTEGER,
  PRIMARY KEY (community_id, account_id)
);
CREATE INDEX IF NOT EXISTS eth_community_join_requests_status_idx ON eth_community_join_requests(community_id, status, created_at);

ALTER TABLE eth_social_messages ADD COLUMN pinned_at INTEGER;
ALTER TABLE eth_social_messages ADD COLUMN parent_id TEXT;
ALTER TABLE eth_social_messages ADD COLUMN forwarded_from_id TEXT;
CREATE INDEX IF NOT EXISTS eth_social_messages_pinned_idx ON eth_social_messages(conversation_id, pinned_at);

CREATE TABLE IF NOT EXISTS eth_arcade_achievements (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, achievement_id)
);
CREATE INDEX IF NOT EXISTS eth_arcade_achievements_account_idx ON eth_arcade_achievements(account_id, unlocked_at DESC);

CREATE TABLE IF NOT EXISTS eth_social_collections (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  UNIQUE(account_id, name)
);
CREATE INDEX IF NOT EXISTS eth_social_collections_account_idx ON eth_social_collections(account_id, created_at DESC);
CREATE TABLE IF NOT EXISTS eth_social_collection_posts (
  collection_id TEXT NOT NULL REFERENCES eth_social_collections(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES eth_social_posts(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (collection_id, post_id)
);
CREATE INDEX IF NOT EXISTS eth_social_collection_posts_account_idx ON eth_social_collection_posts(account_id, collection_id, created_at DESC);

CREATE TABLE IF NOT EXISTS eth_social_message_requests (
  conversation_id TEXT PRIMARY KEY REFERENCES eth_social_conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_social_message_requests_recipient_idx ON eth_social_message_requests(recipient_id, status, created_at DESC);
