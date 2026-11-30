PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  title TEXT,
  bio TEXT NOT NULL DEFAULT '',
  status TEXT,
  location TEXT,
  accent TEXT NOT NULL DEFAULT '#758DEB',
  layout TEXT NOT NULL DEFAULT 'default',
  background_url TEXT,
  category TEXT,
  skills TEXT NOT NULL DEFAULT '[]',
  badges TEXT NOT NULL DEFAULT '[]',
  featured INTEGER NOT NULL DEFAULT 0,
  music_enabled INTEGER NOT NULL DEFAULT 0,
  music_url TEXT,
  music_volume INTEGER NOT NULL DEFAULT 25 CHECK (music_volume BETWEEN 0 AND 100),
  visibility TEXT NOT NULL DEFAULT 'draft',
  account_state TEXT NOT NULL DEFAULT 'active',
  joined_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_idx ON profiles(lower(username));
CREATE INDEX IF NOT EXISTS profiles_listing_idx ON profiles(visibility, account_state, joined_at);

CREATE TABLE IF NOT EXISTS social_links (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS social_links_profile_idx ON social_links(profile_id, sort_order);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  status TEXT NOT NULL DEFAULT 'Active',
  technologies TEXT NOT NULL DEFAULT '[]',
  image_url TEXT,
  url TEXT,
  repo TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(profile_id, slug)
);
CREATE INDEX IF NOT EXISTS projects_featured_idx ON projects(featured);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000)
);
CREATE TABLE IF NOT EXISTS collection_members (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(collection_id, profile_id)
);
CREATE TABLE IF NOT EXISTS profile_views (
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  PRIMARY KEY(profile_id, visitor_hash, visit_date)
);
CREATE TABLE IF NOT EXISTS profile_reactions (
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  PRIMARY KEY(profile_id, member_id)
);
CREATE TABLE IF NOT EXISTS discord_identities (
  profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  discord_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  global_name TEXT,
  discriminator TEXT,
  avatar_hash TEXT,
  avatar_url TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  verification_method TEXT NOT NULL DEFAULT 'owner_manual',
  linked_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  last_synced_at INTEGER,
  presence_status TEXT NOT NULL DEFAULT 'unknown' CHECK (presence_status IN ('online','idle','dnd','offline','unknown')),
  activities TEXT NOT NULL DEFAULT '[]',
  presence_updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS discord_identities_status_idx ON discord_identities(presence_status);

CREATE TABLE IF NOT EXISTS global_music_settings (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  asset_key TEXT,
  asset_url TEXT,
  volume INTEGER NOT NULL DEFAULT 25 CHECK (volume BETWEEN 0 AND 100),
  autoplay INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  updated_by TEXT
);
CREATE TABLE IF NOT EXISTS global_music_assets (
  id TEXT PRIMARY KEY NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  object_key TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000)
);
CREATE TABLE IF NOT EXISTS owner_audit_log (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000)
);
CREATE INDEX IF NOT EXISTS owner_audit_log_created_idx ON owner_audit_log(created_at);
CREATE TABLE IF NOT EXISTS delegated_admins (
  email TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  permissions TEXT NOT NULL DEFAULT '["dashboard","members","profiles","discord","music"]',
  granted_by TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000)
);
