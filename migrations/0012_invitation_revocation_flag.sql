-- The registration API uses both the explicit flag and timestamp so revoked
-- invitations fail closed across old and new invitation records.
ALTER TABLE invitations ADD COLUMN revoked INTEGER NOT NULL DEFAULT 0;
UPDATE invitations SET revoked = 1 WHERE revoked_at IS NOT NULL;
