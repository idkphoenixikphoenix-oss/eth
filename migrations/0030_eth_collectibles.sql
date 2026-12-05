CREATE TABLE IF NOT EXISTS eth_collectible_inventory (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  acquired_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, item_id)
);
CREATE INDEX IF NOT EXISTS eth_collectible_inventory_account_idx ON eth_collectible_inventory(account_id, acquired_at DESC);
CREATE TABLE IF NOT EXISTS eth_collectible_equipped (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('frame','nameplate','profile_theme','decoration')),
  item_id TEXT NOT NULL,
  equipped_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, slot)
);
CREATE TABLE IF NOT EXISTS eth_collectible_gifts (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_collectible_gifts_recipient_idx ON eth_collectible_gifts(recipient_id, created_at DESC);
