import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'secret-santa.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    budget TEXT NOT NULL DEFAULT '',
    exchange_date TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL DEFAULT 'pine',
    drawn_at TEXT DEFAULT NULL,
    big_reveal_at TEXT DEFAULT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL COLLATE NOCASE,
    user_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    assigned_recipient_id INTEGER DEFAULT NULL REFERENCES participants(id) ON DELETE SET NULL,
    has_revealed INTEGER NOT NULL DEFAULT 0,
    gift_status TEXT NOT NULL DEFAULT 'planning',
    gift_notes TEXT NOT NULL DEFAULT '',
    gift_spent TEXT NOT NULL DEFAULT '',
    nudge_count INTEGER NOT NULL DEFAULT 0,
    last_nudged_at TEXT DEFAULT NULL,
    likes TEXT NOT NULL DEFAULT '',
    dislikes TEXT NOT NULL DEFAULT '',
    sizing_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS exclusions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    giver_participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    blocked_recipient_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    UNIQUE(group_id, giver_participant_id, blocked_recipient_id)
  );

  CREATE TABLE IF NOT EXISTS wishlist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    price TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'medium',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS santa_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    recipient_participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    sender_role TEXT NOT NULL CHECK(sender_role IN ('santa', 'recipient')),
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS group_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_participants_group ON participants(group_id);
  CREATE INDEX IF NOT EXISTS idx_participants_user ON participants(user_id);
  CREATE INDEX IF NOT EXISTS idx_wishlist_participant ON wishlist_items(participant_id);
  CREATE INDEX IF NOT EXISTS idx_messages_recipient ON santa_messages(recipient_participant_id);
  CREATE INDEX IF NOT EXISTS idx_posts_group ON group_posts(group_id);
`);

// Safe additive migrations for existing Portainer volumes upgrading from v1 -> v2
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn('groups', 'theme', "TEXT NOT NULL DEFAULT 'pine'");
ensureColumn('groups', 'big_reveal_at', 'TEXT DEFAULT NULL');
ensureColumn('participants', 'gift_spent', "TEXT NOT NULL DEFAULT ''");
ensureColumn('participants', 'nudge_count', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('participants', 'last_nudged_at', 'TEXT DEFAULT NULL');
ensureColumn('wishlist_items', 'image_url', "TEXT NOT NULL DEFAULT ''");

export function getDbPath() {
  return DB_PATH;
}

export function getDataDir() {
  return DATA_DIR;
}

export function getUploadsDir() {
  return UPLOADS_DIR;
}
