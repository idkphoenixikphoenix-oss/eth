ALTER TABLE eth_social_conversations ADD COLUMN title TEXT;
ALTER TABLE eth_social_conversations ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE eth_social_conversations ADD COLUMN avatar_asset_id TEXT;
ALTER TABLE eth_social_participants ADD COLUMN role TEXT NOT NULL DEFAULT 'member';
ALTER TABLE eth_social_participants ADD COLUMN joined_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE eth_social_participants ADD COLUMN muted_until INTEGER;
ALTER TABLE eth_social_participants ADD COLUMN pinned_at INTEGER;
ALTER TABLE eth_social_participants ADD COLUMN typing_until INTEGER;
CREATE TABLE IF NOT EXISTS eth_social_message_reactions (
  message_id TEXT NOT NULL REFERENCES eth_social_messages(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (message_id, account_id)
);
CREATE INDEX IF NOT EXISTS eth_social_message_reactions_message_idx ON eth_social_message_reactions(message_id, created_at);
CREATE INDEX IF NOT EXISTS eth_social_participants_typing_idx ON eth_social_participants(conversation_id, typing_until);
UPDATE eth_social_participants SET joined_at = COALESCE((SELECT created_at FROM eth_social_conversations c WHERE c.id = eth_social_participants.conversation_id), 0) WHERE joined_at = 0;
UPDATE eth_social_participants SET role = 'admin' WHERE account_id IN (SELECT created_by FROM eth_social_conversations WHERE id = eth_social_participants.conversation_id);
