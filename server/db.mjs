import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), data TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS backgrounds (
      board TEXT PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
      image BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS members (
      board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      user TEXT NOT NULL REFERENCES users(id), PRIMARY KEY (board, user)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS members_by_user ON members(user);
    CREATE TABLE IF NOT EXISTS invites (
      token TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS guests (
      token TEXT NOT NULL, id TEXT NOT NULL, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL, PRIMARY KEY (token, board)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS guest_avatars (
      token TEXT NOT NULL, board TEXT NOT NULL, guest TEXT NOT NULL, animal TEXT NOT NULL,
      PRIMARY KEY (board, token),
      FOREIGN KEY (token, board) REFERENCES guests(token, board) ON DELETE CASCADE
    ) STRICT;
    CREATE INDEX IF NOT EXISTS guests_by_board ON guests(board);
  `);
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
