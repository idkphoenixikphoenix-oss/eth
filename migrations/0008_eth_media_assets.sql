CREATE TABLE IF NOT EXISTS eth_media_assets (
  id TEXT PRIMARY KEY NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  object_key TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  kind TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS eth_media_assets_created_idx ON eth_media_assets(created_at);
