-- Keep staging aligned with production: Access-authenticated owners may issue
-- invitations without a password-auth account, so created_by is nullable.
CREATE TABLE invitations_new (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  recipient_email TEXT,
  revoked_at TEXT
);
INSERT INTO invitations_new (id, token_hash, created_by, expires_at, max_uses, uses, revoked, created_at, recipient_email, revoked_at)
SELECT id, token_hash, created_by, expires_at, max_uses, uses, revoked, created_at, recipient_email, revoked_at FROM invitations;
DROP TABLE invitations;
ALTER TABLE invitations_new RENAME TO invitations;
