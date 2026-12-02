CREATE TABLE IF NOT EXISTS eth_platform_settings (
  setting_key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);
