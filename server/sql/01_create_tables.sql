PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS highscores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  playerName TEXT NOT NULL,
  score INTEGER NOT NULL,
  levelReached INTEGER NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Index for fast ordering
CREATE INDEX IF NOT EXISTS idx_highscores_score ON highscores(score DESC);
