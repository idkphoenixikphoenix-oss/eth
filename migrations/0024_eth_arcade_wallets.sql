CREATE TABLE IF NOT EXISTS eth_arcade_wallets (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 10000 CHECK (balance >= 0),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

-- Preserve existing demo credits. The grants table is named eth_arcade_grants.
INSERT INTO eth_arcade_wallets (account_id, balance, updated_at)
SELECT a.id,
       10000
       + COALESCE(g.total, 0)
       + COALESCE(r.total, 0),
       unixepoch() * 1000
FROM accounts a
LEFT JOIN (
  SELECT account_id, SUM(amount) AS total
  FROM eth_arcade_grants
  GROUP BY account_id
) g ON g.account_id = a.id
LEFT JOIN (
  SELECT account_id, SUM(amount) AS total
  FROM eth_arcade_daily_claims
  GROUP BY account_id
) r ON r.account_id = a.id
ON CONFLICT(account_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS eth_arcade_rounds (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('mines', 'crash')),
  stake INTEGER NOT NULL CHECK (stake >= 10),
  state TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'won', 'lost', 'cancelled')),
  payout INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_arcade_rounds_account_idx
  ON eth_arcade_rounds(account_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS eth_arcade_inventory (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (account_id, item_key)
);
