import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { openDb, initDb, queryAll, queryGet, queryRun } from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// ---- DB connection info (easy to change) ----
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "db.sqlite");
const SQL_DIR = path.join(__dirname, "sql");

const db = openDb(DB_PATH);

// Initialize tables + sample data (idempotent)
await initDb(db, SQL_DIR);

app.use(express.json({ limit: "64kb" }));

// Serve frontend
app.use(express.static(path.join(__dirname, "..", "public")));

// ---- Helpers: validation ----
function isNonEmptyString(x) {
    return typeof x === "string" && x.trim().length > 0;
}
function isSafeName(name) {
    // allow letters/numbers/spaces/_- , length 2..20
    return typeof name === "string" && /^[\p{L}\p{N} _-]{2,20}$/u.test(name.trim());
}
function isInt(n) {
    return Number.isInteger(n);
}
function clampInt(n, min, max) {
    return Math.max(min, Math.min(max, n));
}

// ---- API ----

// Get highscores with pagination
// GET /api/highscores?page=1&pageSize=10
app.get("/api/highscores", async (req, res) => {
    const page = clampInt(parseInt(req.query.page ?? "1", 10), 1, 10_000);
    const pageSize = clampInt(parseInt(req.query.pageSize ?? "10", 10), 1, 50);
    const offset = (page - 1) * pageSize;

    try {
        const totalRow = await queryGet(db, `SELECT COUNT(*) AS total FROM highscores`);
        const rows = await queryAll(
            db,
            `
      SELECT id, playerName, score, levelReached, createdAt
      FROM highscores
      ORDER BY score DESC, createdAt ASC
      LIMIT ? OFFSET ?
      `,
            [pageSize, offset]
        );
        res.json({ page, pageSize, total: totalRow.total, rows });
    } catch (e) {
        res.status(500).json({ error: "Server error" });
    }
});

// Submit score (backend validation!)
app.post("/api/highscores", async (req, res) => {
    const { playerName, score, levelReached } = req.body ?? {};

    // Validate types
    if (!isNonEmptyString(playerName) || !isSafeName(playerName)) {
        return res.status(400).json({ error: "Invalid playerName (2-20 chars, letters/numbers/spaces/_-)" });
    }
    if (!isInt(score) || score < 0 || score > 1_000_000) {
        return res.status(400).json({ error: "Invalid score (0..1000000 integer)" });
    }
    if (!isInt(levelReached) || levelReached < 1 || levelReached > 99) {
        return res.status(400).json({ error: "Invalid levelReached (1..99 integer)" });
    }

    try {
        const result = await queryRun(
            db,
            `INSERT INTO highscores (playerName, score, levelReached) VALUES (?, ?, ?)`,
            [playerName.trim(), score, levelReached]
        );
        res.status(201).json({ id: result.lastID });
    } catch (e) {
        res.status(500).json({ error: "Server error" });
    }
});

// Health
app.get("/api/health", (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✅ Server running at http://localhost:${PORT}`);
    console.log(`DB: ${DB_PATH}`);
});
