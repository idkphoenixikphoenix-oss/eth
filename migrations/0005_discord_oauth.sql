ALTER TABLE accounts ADD COLUMN discord_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_discord_id ON accounts(discord_id) WHERE discord_id IS NOT NULL;
