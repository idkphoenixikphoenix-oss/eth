-- Ensure the invite-only password-auth account table exists on D1 deployments
-- whose original production baseline did not include the legacy users table.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','suspended','disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users(lower(username));
