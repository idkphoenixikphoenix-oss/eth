CREATE TABLE IF NOT EXISTS badges (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#94A6F4',
  variant TEXT NOT NULL DEFAULT 'checkmark',
  icon_key TEXT,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS profile_badges (
  profile_id TEXT NOT NULL REFERENCES eth_profiles(id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(profile_id, badge_id)
);
CREATE INDEX IF NOT EXISTS eth_profile_badges_profile_idx ON profile_badges(profile_id, sort_order);
INSERT OR IGNORE INTO badges (id, name, description, color, variant, visible) VALUES
  ('owner', 'Owner', 'Runs ETH', '#F5F5F6', 'checkmark', 1),
  ('og', 'OG', 'One of the first members', '#758DEB', 'checkmark', 1),
  ('dev', 'Developer', 'Builds software', '#7FD1B9', 'checkmark', 1),
  ('creator', 'Creator', 'Makes things people watch', '#E8B86B', 'checkmark', 1),
  ('designer', 'Designer', 'Works in pixels and type', '#D79BE8', 'checkmark', 1),
  ('early', 'Early Supporter', 'Joined during the first wave', '#A0A2A9', 'checkmark', 1),
  ('verified', 'Verified', 'Identity confirmed by the owners', '#94A6F4', 'checkmark', 1);
