import sqlite3 from "sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

sqlite3.verbose();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function openDb(dbFilePath) {
    return new sqlite3.Database(dbFilePath);
}

export function runSqlFile(db, sqlFilePath) {
    const sql = fs.readFileSync(sqlFilePath, "utf-8");
    return new Promise((resolve, reject) => {
        db.exec(sql, (err) => (err ? reject(err) : resolve()));
    });
}

export function initDb(db, sqlDirPath) {
    const createPath = path.join(sqlDirPath, "01_create_tables.sql");
    const samplePath = path.join(sqlDirPath, "02_sample_data.sql");
    return runSqlFile(db, createPath).then(() => runSqlFile(db, samplePath));
}

export function queryAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
    });
}

export function queryGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
    });
}

export function queryRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) return reject(err);
            resolve({ changes: this.changes, lastID: this.lastID });
        });
    });
}
