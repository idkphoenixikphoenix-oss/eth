CREATE TABLE IF NOT EXISTS eth_arcade_tournaments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  game TEXT NOT NULL CHECK (game IN ('mines','coinflip','dice','slots','crash')),
  entry_fee INTEGER NOT NULL DEFAULT 0 CHECK (entry_fee >= 0),
  prize_pool INTEGER NOT NULL DEFAULT 0 CHECK (prize_pool >= 0),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','active','completed','cancelled')),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS eth_arcade_tournaments_status_idx
  ON eth_arcade_tournaments(status, starts_at, ends_at);
CREATE TABLE IF NOT EXISTS eth_arcade_tournament_entries (
  tournament_id TEXT NOT NULL REFERENCES eth_arcade_tournaments(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  joined_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  PRIMARY KEY (tournament_id, account_id)
);
CREATE INDEX IF NOT EXISTS eth_arcade_tournament_entries_score_idx
  ON eth_arcade_tournament_entries(tournament_id, score DESC, joined_at ASC);
