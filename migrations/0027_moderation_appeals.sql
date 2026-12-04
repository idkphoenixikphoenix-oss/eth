CREATE TABLE IF NOT EXISTS eth_moderation_appeals (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('account','content','community','other')),
  reference_id TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','accepted','denied')),
  staff_response TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_moderation_appeals_status_idx
  ON eth_moderation_appeals(status, created_at DESC);
CREATE INDEX IF NOT EXISTS eth_moderation_appeals_account_idx
  ON eth_moderation_appeals(account_id, created_at DESC);
