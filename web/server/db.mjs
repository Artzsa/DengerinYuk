import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const seedCards = JSON.parse(fs.readFileSync(path.join(serverDir, 'seedCards.json'), 'utf8'));

export const CATEGORY_SEED = [
  { id: 'matematika', name: 'Matematika', sortOrder: 1, targetCardCount: 250 },
  { id: 'memory', name: 'Memory', sortOrder: 2, targetCardCount: 200 },
  { id: 'logika', name: 'Logika', sortOrder: 3, targetCardCount: 200 },
  { id: 'nilai', name: 'Nilai Kehidupan', sortOrder: 4, targetCardCount: 150 },
  { id: 'kemandirian', name: 'Kemandirian', sortOrder: 5, targetCardCount: 130 },
  { id: 'keamanan', name: 'Keamanan', sortOrder: 6, targetCardCount: 130 },
];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  parent_pin_hash TEXT,
  role TEXT NOT NULL CHECK (role IN ('parent', 'admin')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('login', 'parent_unlock')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  age_months INTEGER NOT NULL CHECK (age_months BETWEEN 0 AND 216),
  avatar_key TEXT NOT NULL DEFAULT 'cat',
  level INTEGER NOT NULL DEFAULT 1 CHECK (level IN (1, 2)),
  silent_mode INTEGER NOT NULL DEFAULT 0 CHECK (silent_mode IN (0, 1)),
  language_mode TEXT NOT NULL DEFAULT 'id' CHECK (language_mode IN ('id', 'en')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL UNIQUE,
  target_card_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_kind TEXT NOT NULL,
  sort_order INTEGER NOT NULL UNIQUE,
  is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  question_text TEXT NOT NULL,
  audio_text TEXT NOT NULL,
  audio_url TEXT,
  image_url TEXT,
  answer_type TEXT NOT NULL CHECK (answer_type IN ('PILIH_GAMBAR', 'YA_TIDAK', 'LISAN')),
  options_json TEXT,
  correct_answer_key TEXT NOT NULL,
  explanation TEXT NOT NULL,
  question_en TEXT,
  audio_text_en TEXT,
  explanation_en TEXT,
  audio_url_en TEXT,
  story_id TEXT REFERENCES stories(id) ON DELETE SET NULL,
  scene_order INTEGER,
  narration_text TEXT,
  level INTEGER NOT NULL CHECK (level IN (1, 2)),
  illustration_kind TEXT NOT NULL,
  illustration_total INTEGER NOT NULL CHECK (illustration_total BETWEEN 1 AND 12),
  illustration_present INTEGER NOT NULL CHECK (illustration_present BETWEEN 0 AND 12),
  is_free INTEGER NOT NULL DEFAULT 0 CHECK (is_free IN (0, 1)),
  is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1)),
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS card_progress (
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  mastered INTEGER NOT NULL DEFAULT 0 CHECK (mastered IN (0, 1)),
  star_awarded INTEGER NOT NULL DEFAULT 0 CHECK (star_awarded IN (0, 1)),
  last_seen_at TEXT,
  PRIMARY KEY (child_id, card_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  story_id TEXT,
  kind TEXT NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'daily')),
  quiz_date TEXT,
  card_ids_json TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  cards_played INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  stars_earned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS session_answers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  answer_key TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
  answered_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_transaction_id TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  status TEXT NOT NULL,
  paid_at TEXT,
  receipt_payload_json TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (provider, provider_transaction_id)
);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL,
  source_purchase_id TEXT REFERENCES purchases(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS rate_attempts (
  subject_key TEXT NOT NULL,
  attempted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_attempts_key_time ON rate_attempts(subject_key, attempted_at);
CREATE INDEX IF NOT EXISTS idx_children_parent ON children(parent_id);
CREATE INDEX IF NOT EXISTS idx_cards_category ON cards(category_id, is_published, sort_order);
CREATE INDEX IF NOT EXISTS idx_card_progress_child ON card_progress(child_id);
CREATE INDEX IF NOT EXISTS idx_sessions_child_started ON sessions(child_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_session_answers_session ON session_answers(session_id, answered_at);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id, kind);
`;

export function resolveDatabasePath(value = process.env.DATABASE_PATH) {
  if (!value) return path.join(serverDir, '..', 'data', 'dengaryuk.db');
  return value === ':memory:' ? value : path.resolve(value);
}

export function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Abaikan kegagalan rollback; error asli lebih penting.
    }
    throw error;
  }
}

function insertSeedCards(db) {
  const now = new Date().toISOString();
  const insertCategory = db.prepare(
    `INSERT OR IGNORE INTO categories (id, name, sort_order, target_card_count, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const category of CATEGORY_SEED) {
    insertCategory.run(category.id, category.name, category.sortOrder, category.targetCardCount, now);
  }

  const insertStory = db.prepare(
    `INSERT OR IGNORE INTO stories (id, title, description, cover_kind, sort_order, is_published, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  );
  const seenStories = new Map();
  for (const card of seedCards) {
    if (!card.storyId || seenStories.has(card.storyId)) continue;
    seenStories.set(card.storyId, true);
    insertStory.run(
      card.storyId,
      card.storyTitle ?? card.storyId,
      card.storyDescription ?? '',
      card.storyCoverKind ?? 'buku',
      seenStories.size,
      now,
    );
  }

  const insertCard = db.prepare(
    `INSERT INTO cards (
       id, category_id, title, question_text, audio_text, audio_url, image_url,
       answer_type, options_json, correct_answer_key, explanation,
       question_en, audio_text_en, explanation_en, audio_url_en, level,
       illustration_kind, illustration_total, illustration_present,
       is_free, is_published, sort_order, created_at, updated_at,
       story_id, scene_order, narration_text
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
  );

  const counters = new Map();
  seedCards.forEach((card, index) => {
    const sortOrder = (counters.get(card.category) ?? 0) + 1;
    counters.set(card.category, sortOrder);
    const isFree = card.category === 'matematika' && index < 20 ? 1 : 0;
    insertCard.run(
      card.id,
      card.category,
      card.title,
      card.question,
      card.audioText,
      card.audioUrl ?? null,
      card.imageUrl ?? null,
      card.type,
      card.options ? JSON.stringify(card.options) : null,
      card.correctAnswer,
      card.explanation,
      card.questionEn ?? null,
      card.audioTextEn ?? null,
      card.explanationEn ?? null,
      card.audioUrlEn ?? null,
      card.level,
      card.illustration.kind,
      card.illustration.total,
      card.illustration.present,
      isFree,
      sortOrder,
      now,
      now,
      card.storyId ?? null,
      card.sceneOrder ?? null,
      card.narration ?? null,
    );
  });
}

export function seedDatabase(db) {
  withTransaction(db, () => {
    const now = new Date().toISOString();
    const insertCategory = db.prepare(
      `INSERT OR IGNORE INTO categories (id, name, sort_order, target_card_count, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const category of CATEGORY_SEED) {
      insertCategory.run(category.id, category.name, category.sortOrder, category.targetCardCount, now);
    }

    const count = db.prepare('SELECT COUNT(*) AS count FROM cards').get().count;
    if (count === 0) insertSeedCards(db);
  });
}

export function resetCardsToSeed(db) {
  withTransaction(db, () => {
    db.exec('DELETE FROM cards');
    insertSeedCards(db);
  });
}

export function openDatabase(databasePath) {
  const resolvedPath = resolveDatabasePath(databasePath);
  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);
  db.exec(SCHEMA);

  const childColumns = db.prepare('PRAGMA table_info(children)').all();
  if (!childColumns.some((column) => column.name === 'silent_mode')) {
    db.exec('ALTER TABLE children ADD COLUMN silent_mode INTEGER NOT NULL DEFAULT 0 CHECK (silent_mode IN (0, 1))');
  }
  if (!childColumns.some((column) => column.name === 'language_mode')) {
    db.exec(`ALTER TABLE children ADD COLUMN language_mode TEXT NOT NULL DEFAULT 'id' CHECK (language_mode IN ('id', 'en'))`);
  }

  const cardColumns = db.prepare('PRAGMA table_info(cards)').all();
  if (!cardColumns.some((column) => column.name === 'story_id')) {
    db.exec('ALTER TABLE cards ADD COLUMN story_id TEXT');
  }
  if (!cardColumns.some((column) => column.name === 'scene_order')) {
    db.exec('ALTER TABLE cards ADD COLUMN scene_order INTEGER');
  }
  if (!cardColumns.some((column) => column.name === 'narration_text')) {
    db.exec('ALTER TABLE cards ADD COLUMN narration_text TEXT');
  }
  for (const column of ['question_en', 'audio_text_en', 'explanation_en', 'audio_url_en']) {
    if (!cardColumns.some((item) => item.name === column)) {
      db.exec(`ALTER TABLE cards ADD COLUMN ${column} TEXT`);
    }
  }

  const sessionColumns = db.prepare('PRAGMA table_info(sessions)').all();
  if (!sessionColumns.some((column) => column.name === 'kind')) {
    db.exec(`ALTER TABLE sessions ADD COLUMN kind TEXT NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'daily'))`);
  }
  if (!sessionColumns.some((column) => column.name === 'quiz_date')) {
    db.exec('ALTER TABLE sessions ADD COLUMN quiz_date TEXT');
  }
  if (!sessionColumns.some((column) => column.name === 'story_id')) {
    db.exec('ALTER TABLE sessions ADD COLUMN story_id TEXT');
  }
  if (!sessionColumns.some((column) => column.name === 'card_ids_json')) {
    db.exec('ALTER TABLE sessions ADD COLUMN card_ids_json TEXT');
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_daily_child_date
    ON sessions(child_id, quiz_date) WHERE kind = 'daily' AND quiz_date IS NOT NULL`);

  seedDatabase(db);
  return db;
}
