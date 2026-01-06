INSERT INTO highscores (playerName, score, levelReached)
SELECT 'Sir Aki', 1200, 2
WHERE NOT EXISTS (SELECT 1 FROM highscores);

INSERT INTO highscores (playerName, score, levelReached)
SELECT 'Knight', 800, 1
WHERE (SELECT COUNT(*) FROM highscores) < 2;
