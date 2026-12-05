-- Dedicated Telegram-inspired gifts. Gifts are collectible objects, never wardrobe slots.
CREATE TABLE IF NOT EXISTS eth_profile_gifts (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  sender_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  recipient_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  message TEXT NOT NULL DEFAULT '',
  serial_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'inventory' CHECK(status IN ('inventory','sent','received')),
  opened_at INTEGER,
  is_showcased INTEGER NOT NULL DEFAULT 0 CHECK(is_showcased IN (0,1)),
  showcase_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  sent_at INTEGER,
  received_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_eth_profile_gifts_owner ON eth_profile_gifts(owner_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_eth_profile_gifts_showcase ON eth_profile_gifts(owner_id,is_showcased,showcase_order);
CREATE INDEX IF NOT EXISTS idx_eth_profile_gifts_recipient ON eth_profile_gifts(recipient_id,status,created_at DESC);
