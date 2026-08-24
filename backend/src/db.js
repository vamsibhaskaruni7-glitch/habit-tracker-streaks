const Database = require('better-sqlite3');
const path = require('path');

const dbFile = process.env.DB_FILE || './habit-tracker.db';
const db = new Database(path.resolve(__dirname, '..', dbFile));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// --- Schema -----------------------------------------------------------
// Note the UNIQUE(habit_id, local_date) constraint on check_ins.
// This is the database-level enforcement of "only one check-in per
// habit per local day" — it protects us even if two requests race
// each other, which application-level checks alone can't guarantee.

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    timezone TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS check_ins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    local_date TEXT NOT NULL,        -- 'YYYY-MM-DD' in the user's timezone
    checked_at_utc TEXT NOT NULL,    -- ISO instant in UTC, when the row was written
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(habit_id, local_date)
  );
`);

module.exports = db;
