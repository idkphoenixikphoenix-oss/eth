CREATE TABLE IF NOT EXISTS eth_auth_email_tokens (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','password_reset')),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS eth_auth_email_tokens_account_idx
  ON eth_auth_email_tokens(account_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS eth_auth_email_tokens_expiry_idx
  ON eth_auth_email_tokens(expires_at);
