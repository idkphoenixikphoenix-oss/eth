ALTER TABLE eth_profiles ADD COLUMN username_slot_limit INTEGER NOT NULL DEFAULT 3;

CREATE TABLE IF NOT EXISTS eth_username_slots (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES eth_profiles(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS eth_username_slots_profile_idx
  ON eth_username_slots(profile_id, created_at);
