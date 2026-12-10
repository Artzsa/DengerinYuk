import crypto from 'node:crypto';
import { hashSecret } from './auth.mjs';
import { CATEGORY_SEED, withTransaction } from './db.mjs';

const CATEGORY_IDS = new Set(CATEGORY_SEED.map((category) => category.id));
const ANSWER_TYPES = new Set(['PILIH_GAMBAR', 'YA_TIDAK', 'LISAN']);
const OBJECT_KINDS = new Set([
  'apel', 'semangka', 'jeruk', 'bola', 'buku', 'ikan', 'permen',
  'hati', 'tangan', 'rumah', 'air', 'mobil', 'bunga', 'kucing', 'payung', 'lampu',
  'baju', 'kue', 'puzzle', 'api',
]);

export function httpError(status, message, code) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

export function nowIso() {
  return new Date().toISOString();
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    hasPin: Boolean(row.parent_pin_hash),
  };
}

export function getUserByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(normalizeEmail(email));
}

export function getUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function createUser(db, { email, displayName, password, role = 'parent' }) {
  const normalizedEmail = normalizeEmail(email);
  if (getUserByEmail(db, normalizedEmail)) {
    throw httpError(409, 'Email sudah terdaftar. Silakan masuk.');
  }
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO users (id, email, display_name, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, normalizedEmail, displayName, hashSecret(password), role, nowIso());
  return getUserById(db, id);
}

export function setParentPinHash(db, userId, pinHash) {
  db.prepare('UPDATE users SET parent_pin_hash = ? WHERE id = ?').run(pinHash, userId);
}

export function mapChild(row) {
  if (!row) return null;
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    ageMonths: row.age_months,
    avatarKey: row.avatar_key,
    level: row.level,
    silentMode: Boolean(row.silent_mode),
    languageMode: row.language_mode === 'en' ? 'en' : 'id',
    createdAt: row.created_at,
  };
}

export function getChildren(db, parentId) {
  return db
    .prepare('SELECT * FROM children WHERE parent_id = ? ORDER BY created_at, name')
    .all(parentId)
    .map(mapChild);
}

export function getOwnedChild(db, parentId, childId) {
  const child = db.prepare('SELECT * FROM children WHERE id = ?').get(childId);
  if (!child) throw httpError(404, 'Profil anak tidak ditemukan.');
  if (child.parent_id !== parentId) throw httpError(403, 'Profil anak bukan milik akun ini.');
  return child;
}

function validateAgeMonths(value) {
  const ageMonths = Number(value);
  if (!Number.isInteger(ageMonths) || ageMonths < 12 || ageMonths > 216) {
    throw httpError(400, 'Umur anak tidak valid.');
  }
  return ageMonths;
}

function validateSilentMode(value) {
  if (value === undefined) return false;
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  throw httpError(400, 'Mode senyap harus bernilai benar atau salah.');
}

function validateLanguageMode(value, fallback = 'id') {
  if (value === undefined) return fallback;
  if (value === 'id' || value === 'en') return value;
  throw httpError(400, 'Bahasa soal harus "id" atau "en".');
}

export function createChild(db, parentId, { name, ageMonths, avatarKey = 'cat', level = 1, silentMode = false, languageMode = 'id' }) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanName || cleanName.length > 40) throw httpError(400, 'Nama anak wajib diisi (maksimal 40 karakter).');
  const cleanLevel = Number(level);
  if (![1, 2].includes(cleanLevel)) throw httpError(400, 'Level anak harus 1 atau 2.');

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO children (id, parent_id, name, age_months, avatar_key, level, silent_mode, language_mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, parentId, cleanName, validateAgeMonths(ageMonths), String(avatarKey || 'cat'), cleanLevel, validateSilentMode(silentMode) ? 1 : 0, validateLanguageMode(languageMode), nowIso());
  return mapChild(db.prepare('SELECT * FROM children WHERE id = ?').get(id));
}

export function updateChild(db, parentId, childId, changes) {
  const child = getOwnedChild(db, parentId, childId);
  const name = changes.name === undefined ? child.name : String(changes.name).trim();
  if (!name || name.length > 40) throw httpError(400, 'Nama anak wajib diisi (maksimal 40 karakter).');
  const ageMonths = changes.ageMonths === undefined ? child.age_months : validateAgeMonths(changes.ageMonths);
  const level = changes.level === undefined ? child.level : Number(changes.level);
  if (![1, 2].includes(level)) throw httpError(400, 'Level anak harus 1 atau 2.');
  const avatarKey = changes.avatarKey === undefined ? child.avatar_key : String(changes.avatarKey || 'cat');
  const silentMode = changes.silentMode === undefined ? Boolean(child.silent_mode) : validateSilentMode(changes.silentMode);
  const languageMode =
    changes.languageMode === undefined
      ? child.language_mode === 'en'
        ? 'en'
        : 'id'
      : validateLanguageMode(changes.languageMode);

  db.prepare('UPDATE children SET name = ?, age_months = ?, avatar_key = ?, level = ?, silent_mode = ?, language_mode = ? WHERE id = ?')
    .run(name, ageMonths, avatarKey, level, silentMode ? 1 : 0, languageMode, childId);
  return mapChild(db.prepare('SELECT * FROM children WHERE id = ?').get(childId));
}

export function getCategorySummaries(db, childId = null, entitlementUnlocked = false) {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.sort_order, c.target_card_count,
              COUNT(DISTINCT card.id) AS total,
              COUNT(DISTINCT CASE WHEN card.is_free = 1 THEN card.id END) AS free_total,
              COUNT(DISTINCT CASE WHEN cp.mastered = 1 THEN cp.card_id END) AS played
       FROM categories c
       LEFT JOIN cards card ON card.category_id = c.id AND card.is_published = 1 AND card.story_id IS NULL
       LEFT JOIN card_progress cp ON cp.card_id = card.id AND cp.child_id = ?
       GROUP BY c.id, c.name, c.sort_order, c.target_card_count
       ORDER BY c.sort_order`,
    )
    .all(childId);

  return rows.map((row) => {
    const total = Number(row.total);
    const freeTotal = Number(row.free_total);
    const accessibleTotal = entitlementUnlocked ? total : freeTotal;
    return {
      id: row.id,
      name: row.name,
      sortOrder: row.sort_order,
      targetCardCount: row.target_card_count,
      total,
      freeTotal,
      accessibleTotal,
      locked: !entitlementUnlocked && freeTotal === 0,
      played: Number(row.played),
      available: accessibleTotal > 0,
    };
  });
}

function parseOptions(row) {
  if (!row.options_json) return undefined;
  try {
    const parsed = JSON.parse(row.options_json);
    return Array.isArray(parsed) ? parsed.filter((option) => typeof option === 'string') : undefined;
  } catch {
    return undefined;
  }
}

function mapCardBase(row, language = 'id') {
  const useEnglish = language === 'en';
  return {
    id: row.id,
    category: row.category_id,
    title: row.title,
    question: useEnglish && row.question_en ? row.question_en : row.question_text,
    audioText: useEnglish && row.audio_text_en ? row.audio_text_en : row.audio_text,
    audioUrl: (useEnglish && row.audio_url_en ? row.audio_url_en : row.audio_url) || undefined,
    narration: row.narration_text || undefined,
    imageUrl: row.image_url || undefined,
    level: row.level,
    type: row.answer_type,
    options: parseOptions(row),
    illustration: {
      kind: row.illustration_kind,
      total: row.illustration_total,
      present: row.illustration_present,
    },
  };
}

export function mapPublicCard(row, language = 'id') {
  return mapCardBase(row, language);
}

export function mapAdminCard(row) {
  return {
    ...mapCardBase(row),
    explanation: row.explanation,
    questionEn: row.question_en || undefined,
    audioTextEn: row.audio_text_en || undefined,
    explanationEn: row.explanation_en || undefined,
    audioUrlEn: row.audio_url_en || undefined,
    storyId: row.story_id || undefined,
    sceneOrder: row.scene_order ?? undefined,
    correctAnswer: row.correct_answer_key,
    isPublished: Boolean(row.is_published),
    isFree: Boolean(row.is_free),
    sortOrder: row.sort_order,
  };
}

export function getCards(db, { categoryId = null, publishedOnly = true, freeOnly = false, includeStories = false } = {}) {
  const where = [];
  const params = [];
  if (publishedOnly) where.push('card.is_published = 1');
  if (freeOnly) where.push('card.is_free = 1');
  if (!includeStories) where.push('card.story_id IS NULL');
  if (categoryId) {
    if (!CATEGORY_IDS.has(categoryId)) throw httpError(400, 'Materi tidak dikenal.');
    where.push('card.category_id = ?');
    params.push(categoryId);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT card.* FROM cards card
       JOIN categories c ON c.id = card.category_id
       ${clause}
       ORDER BY c.sort_order, card.sort_order, card.id`,
    )
    .all(...params);
}

export function getCardById(db, cardId, publishedOnly = false) {
  const row = db.prepare('SELECT * FROM cards WHERE id = ?').get(cardId);
  if (!row || (publishedOnly && row.is_published !== 1)) return null;
  return row;
}

function cleanString(value, field, maxLength = 2000) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) throw httpError(400, `${field} wajib diisi.`);
  if (clean.length > maxLength) throw httpError(400, `${field} terlalu panjang.`);
  return clean;
}

function cleanOptionalString(value, field, maxLength, fallback = null) {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  const clean = String(value).trim();
  if (!clean) return null;
  if (clean.length > maxLength) throw httpError(400, `${field} terlalu panjang.`);
  return clean;
}

export function validateCardPayload(db, payload, existingRow = null) {
  if (!payload || typeof payload !== 'object') throw httpError(400, 'Data kartu tidak valid.');

  const id = cleanString(payload.id, 'ID kartu', 64);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw httpError(400, 'ID kartu hanya boleh berisi huruf, angka, strip, dan underscore.');

  const category = cleanString(payload.category, 'Materi', 50);
  if (!CATEGORY_IDS.has(category)) throw httpError(400, 'Materi tidak dikenal.');
  if (!db.prepare('SELECT id FROM categories WHERE id = ?').get(category)) {
    throw httpError(400, 'Materi tidak ditemukan di database.');
  }

  const type = cleanString(payload.type, 'Tipe jawaban', 30);
  if (!ANSWER_TYPES.has(type)) throw httpError(400, 'Tipe jawaban tidak dikenal.');

  let options = null;
  if (type !== 'LISAN') {
    if (!Array.isArray(payload.options)) throw httpError(400, 'Pilihan jawaban wajib berupa daftar.');
    options = payload.options.map((option) => String(option).trim()).filter(Boolean);
    if (options.length < 2) throw httpError(400, 'Kartu pilihan memerlukan minimal dua pilihan.');
    if (new Set(options).size !== options.length) throw httpError(400, 'Pilihan jawaban tidak boleh duplikat.');
  }

  const correctAnswer = cleanString(payload.correctAnswer, 'Jawaban benar', 500);
  if (options && !options.includes(correctAnswer)) {
    throw httpError(400, 'Jawaban benar harus salah satu dari pilihan.');
  }

  const illustration = payload.illustration ?? {};
  const kind = cleanString(illustration.kind, 'Jenis ilustrasi', 30);
  if (!OBJECT_KINDS.has(kind)) throw httpError(400, 'Jenis ilustrasi tidak dikenal.');
  const total = Number(illustration.total);
  const present = Number(illustration.present);
  if (!Number.isInteger(total) || total < 1 || total > 12) throw httpError(400, 'Jumlah benda harus 1 sampai 12.');
  if (!Number.isInteger(present) || present < 0 || present > total) {
    throw httpError(400, 'Jumlah yang terlihat jelas harus antara 0 dan jumlah benda.');
  }

  const level = Number(payload.level ?? 1);
  if (![1, 2].includes(level)) throw httpError(400, 'Level kartu harus 1 atau 2.');

  let sortOrder = payload.sortOrder === undefined ? existingRow?.sort_order : Number(payload.sortOrder);
  if (!Number.isInteger(sortOrder) || sortOrder < 1) {
    const max = db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM cards WHERE category_id = ?')
      .get(category).max_order;
    sortOrder = Number(max) + 1;
  }

  const isPublished =
    payload.isPublished === undefined ? (existingRow ? Boolean(existingRow.is_published) : true) : Boolean(payload.isPublished);
  const isFree =
    payload.isFree === undefined
      ? existingRow
        ? Boolean(existingRow.is_free)
        : false
      : typeof payload.isFree === 'string'
        ? ['true', 'ya', '1'].includes(payload.isFree.trim().toLowerCase())
        : Boolean(payload.isFree);

  return {
    id,
    category,
    title: cleanString(payload.title, 'Judul', 200),
    question: cleanString(payload.question, 'Soal', 1000),
    audioText: cleanString(payload.audioText, 'Teks audio', 1000),
    audioUrl: payload.audioUrl ? cleanString(payload.audioUrl, 'URL audio', 1000) : null,
    imageUrl: payload.imageUrl ? cleanString(payload.imageUrl, 'URL gambar', 1000) : null,
    type,
    options,
    correctAnswer,
    explanation: cleanString(payload.explanation, 'Pembahasan', 1000),
    questionEn: cleanOptionalString(payload.questionEn, 'Soal bahasa Inggris', 1000, existingRow?.question_en ?? null),
    audioTextEn: cleanOptionalString(payload.audioTextEn, 'Teks audio bahasa Inggris', 1000, existingRow?.audio_text_en ?? null),
    explanationEn: cleanOptionalString(payload.explanationEn, 'Pembahasan bahasa Inggris', 1000, existingRow?.explanation_en ?? null),
    audioUrlEn: cleanOptionalString(payload.audioUrlEn, 'URL audio bahasa Inggris', 1000, existingRow?.audio_url_en ?? null),
    level,
    illustration: { kind, total, present },
    isPublished,
    isFree,
    sortOrder,
  };
}

const CARD_COLUMNS = `
  id, category_id, title, question_text, audio_text, audio_url, image_url,
  answer_type, options_json, correct_answer_key, explanation,
  question_en, audio_text_en, explanation_en, audio_url_en, level,
  illustration_kind, illustration_total, illustration_present,
  is_published, sort_order
`;

export function insertCard(db, card) {
  const now = nowIso();
  db.prepare(
    `INSERT INTO cards (${CARD_COLUMNS}, is_free, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    card.id,
    card.category,
    card.title,
    card.question,
    card.audioText,
    card.audioUrl,
    card.imageUrl,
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
    card.isPublished ? 1 : 0,
    card.sortOrder,
    card.isFree ? 1 : 0,
    now,
    now,
  );
  return mapAdminCard(getCardById(db, card.id));
}

export function updateCard(db, cardId, card) {
  const result = db
    .prepare(
      `UPDATE cards SET
         category_id = ?, title = ?, question_text = ?, audio_text = ?, audio_url = ?, image_url = ?,
         answer_type = ?, options_json = ?, correct_answer_key = ?, explanation = ?,
         question_en = ?, audio_text_en = ?, explanation_en = ?, audio_url_en = ?, level = ?,
         illustration_kind = ?, illustration_total = ?, illustration_present = ?,
         is_published = ?, is_free = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      card.category,
      card.title,
      card.question,
      card.audioText,
      card.audioUrl,
      card.imageUrl,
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
      card.isPublished ? 1 : 0,
      card.isFree ? 1 : 0,
      card.sortOrder,
      nowIso(),
      cardId,
    );
  if (result.changes === 0) throw httpError(404, 'Kartu tidak ditemukan.');
  return mapAdminCard(getCardById(db, cardId));
}

export function deleteCard(db, cardId) {
  const result = db.prepare('DELETE FROM cards WHERE id = ?').run(cardId);
  if (result.changes === 0) throw httpError(404, 'Kartu tidak ditemukan.');
}

export function importCards(db, cards, mode = 'upsert') {
  return withTransaction(db, () => {
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    for (const card of cards) {
      const existing = getCardById(db, card.id);
      if (existing && mode === 'only_new') {
        skipped++;
        continue;
      }
      if (existing) {
        updateCard(db, card.id, card);
        updated++;
      } else {
        insertCard(db, card);
        inserted++;
      }
    }
    return { inserted, updated, skipped };
  });
}

export function getProgressSummary(db, childId) {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(star_awarded), 0) AS stars,
              COALESCE(SUM(correct_count), 0) AS correct_total,
              COALESCE(SUM(attempts), 0) AS attempts,
              COALESCE(SUM(wrong_count), 0) AS wrong_total
       FROM card_progress WHERE child_id = ?`,
    )
    .get(childId);
  const completedIds = db
    .prepare('SELECT card_id FROM card_progress WHERE child_id = ? AND mastered = 1 ORDER BY last_seen_at, card_id')
    .all(childId)
    .map((item) => item.card_id);
  const sessions = db
    .prepare('SELECT COUNT(*) AS count FROM sessions WHERE child_id = ? AND ended_at IS NOT NULL')
    .get(childId).count;

  return {
    stars: Number(row.stars),
    completedIds,
    correctTotal: Number(row.correct_total),
    sessions: Number(sessions),
    attempts: Number(row.attempts),
    wrongTotal: Number(row.wrong_total),
  };
}

export function mapSession(row) {
  return {
    id: row.id,
    childId: row.child_id,
    categoryId: row.category_id,
    storyId: row.story_id ?? null,
    kind: row.kind ?? 'regular',
    quizDate: row.quiz_date ?? null,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    cardsPlayed: row.cards_played,
    correctCount: row.correct_count,
    starsEarned: row.stars_earned,
  };
}

export function todayKeyInJakarta(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

function hashSeed(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(items, random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function shiftDateKey(dateKey, deltaDays) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dailyStatusForChild(db, childId, dateKey) {
  const rows = db
    .prepare(
      `SELECT quiz_date, ended_at IS NOT NULL AS completed FROM sessions
       WHERE child_id = ? AND kind = 'daily' AND quiz_date IS NOT NULL`,
    )
    .all(childId);
  const completedDates = new Set(rows.filter((row) => row.completed).map((row) => row.quiz_date));
  const todayRow = rows.find((row) => row.quiz_date === dateKey);

  let streak = 0;
  let cursor = completedDates.has(dateKey) ? dateKey : shiftDateKey(dateKey, -1);
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  const scoreRows = db
    .prepare(
      `SELECT quiz_date, correct_count, cards_played FROM sessions
       WHERE child_id = ? AND kind = 'daily' AND ended_at IS NOT NULL
       ORDER BY quiz_date DESC`,
    )
    .all(childId);
  const toScore = (row) =>
    row
      ? {
          date: row.quiz_date,
          correct: Number(row.correct_count),
          total: Number(row.cards_played),
          percent: Number(row.cards_played) > 0 ? Math.round((Number(row.correct_count) / Number(row.cards_played)) * 100) : 0,
        }
      : null;

  return {
    date: dateKey,
    completedToday: completedDates.has(dateKey),
    startedToday: Boolean(todayRow),
    streak,
    lastCompletedDate: completedDates.size > 0 ? [...completedDates].sort().at(-1) : null,
    scoreToday: toScore(scoreRows.find((row) => row.quiz_date === dateKey)),
    lastScore: toScore(scoreRows[0]),
  };
}

export function getDailyStatus(db, parentId, childId, dateKey = todayKeyInJakarta()) {
  const child = getOwnedChild(db, parentId, childId);
  return dailyStatusForChild(db, child.id, dateKey);
}

export function createDailyQuiz(db, parentId, childId, dateKey = todayKeyInJakarta()) {
  const child = getOwnedChild(db, parentId, childId);
  const entitlementUnlocked = hasEntitlement(db, parentId);

  const existing = db
    .prepare(
      `SELECT * FROM sessions WHERE child_id = ? AND kind = 'daily' AND quiz_date = ?
       ORDER BY started_at DESC LIMIT 1`,
    )
    .get(child.id, dateKey);

  if (existing) {
    const completed = Boolean(existing.ended_at);
    let storedIds = [];
    try {
      storedIds = JSON.parse(existing.card_ids_json ?? '[]');
    } catch {
      storedIds = [];
    }
    const cards = completed
      ? []
      : storedIds
          .map((id) => getCardById(db, id, true))
          .filter(Boolean)
          .map((card) => mapPublicCard(card, child.language_mode ?? 'id'));
    return {
      session: mapSession(existing),
      cards,
      locked: false,
      reason: completed ? 'daily_completed' : null,
      completed,
      date: dateKey,
      streak: dailyStatusForChild(db, child.id, dateKey).streak,
      entitlementUnlocked,
    };
  }

  const pool = db
    .prepare(
      `SELECT card.id, COALESCE(cp.mastered, 0) AS mastered FROM cards card
       LEFT JOIN card_progress cp ON cp.card_id = card.id AND cp.child_id = ?
       WHERE card.is_published = 1 AND card.story_id IS NULL AND (? = 1 OR card.is_free = 1)
       ORDER BY card.category_id, card.sort_order, card.id`,
    )
    .all(child.id, entitlementUnlocked ? 1 : 0);

  const random = mulberry32(hashSeed(`${child.id}|${dateKey}`));
  const unmastered = seededShuffle(pool.filter((row) => !row.mastered).map((row) => row.id), random);
  const mastered = seededShuffle(pool.filter((row) => row.mastered).map((row) => row.id), random);
  const selectedIds = [...unmastered, ...mastered].slice(0, 10);

  if (selectedIds.length === 0) {
    return {
      session: null,
      cards: [],
      locked: false,
      reason: 'completed',
      completed: false,
      date: dateKey,
      streak: dailyStatusForChild(db, child.id, dateKey).streak,
      entitlementUnlocked,
    };
  }

  const sessionId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO sessions (id, child_id, category_id, kind, quiz_date, card_ids_json, started_at)
     VALUES (?, ?, NULL, 'daily', ?, ?, ?)`,
  ).run(sessionId, child.id, dateKey, JSON.stringify(selectedIds), nowIso());

  return {
    session: mapSession(db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)),
    cards: selectedIds.map((id) => mapPublicCard(getCardById(db, id, true), child.language_mode ?? 'id')),
    locked: false,
    reason: null,
    completed: false,
    date: dateKey,
    streak: dailyStatusForChild(db, child.id, dateKey).streak,
    entitlementUnlocked,
  };
}

export function createSession(db, parentId, childId, categoryId = null) {
  const child = getOwnedChild(db, parentId, childId);
  if (categoryId !== null && categoryId !== undefined && categoryId !== '') {
    if (!CATEGORY_IDS.has(categoryId)) throw httpError(400, 'Materi tidak dikenal.');
  } else {
    categoryId = null;
  }

  const entitlementUnlocked = hasEntitlement(db, parentId);
  const cards = db
    .prepare(
      `SELECT card.* FROM cards card
       JOIN categories c ON c.id = card.category_id
       LEFT JOIN card_progress cp ON cp.card_id = card.id AND cp.child_id = ?
       WHERE card.is_published = 1 AND card.story_id IS NULL AND COALESCE(cp.mastered, 0) = 0
         AND (? = 1 OR card.is_free = 1)
         AND (? IS NULL OR card.category_id = ?)
       ORDER BY c.sort_order, card.sort_order, card.id
       LIMIT 10`,
    )
    .all(child.id, entitlementUnlocked ? 1 : 0, categoryId, categoryId);

  if (cards.length === 0) {
    return {
      session: null,
      cards: [],
      locked: !entitlementUnlocked,
      reason: entitlementUnlocked ? 'completed' : 'entitlement_required',
      entitlementUnlocked,
    };
  }

  const sessionId = crypto.randomUUID();
  db.prepare('INSERT INTO sessions (id, child_id, category_id, card_ids_json, started_at) VALUES (?, ?, ?, ?, ?)')
    .run(sessionId, child.id, categoryId, JSON.stringify(cards.map((card) => card.id)), nowIso());

  return {
    session: mapSession(db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)),
    cards: cards.map((card) => mapPublicCard(card, child.language_mode ?? 'id')),
    locked: false,
    reason: null,
    entitlementUnlocked,
  };
}

export function getStories(db, parentId, childId) {
  const child = getOwnedChild(db, parentId, childId);
  const rows = db
    .prepare(
      `SELECT s.id, s.title, s.description, s.cover_kind,
              (SELECT COUNT(*) FROM cards c WHERE c.story_id = s.id AND c.is_published = 1) AS scene_count,
              EXISTS (
                SELECT 1 FROM sessions sess
                WHERE sess.child_id = ? AND sess.story_id = s.id AND sess.ended_at IS NOT NULL
              ) AS completed
       FROM stories s
       WHERE s.is_published = 1
       ORDER BY s.sort_order, s.id`,
    )
    .all(child.id);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    coverKind: row.cover_kind,
    sceneCount: Number(row.scene_count),
    completed: Boolean(row.completed),
  }));
}

export function createStorySession(db, parentId, childId, storyId) {
  const child = getOwnedChild(db, parentId, childId);
  const entitlementUnlocked = hasEntitlement(db, parentId);
  const story = db
    .prepare('SELECT * FROM stories WHERE id = ? AND is_published = 1')
    .get(String(storyId ?? ''));
  if (!story) throw httpError(404, 'Cerita tidak ditemukan.');

  const storySummary = { id: story.id, title: story.title, description: story.description, coverKind: story.cover_kind };

  if (!entitlementUnlocked) {
    return {
      session: null,
      cards: [],
      story: storySummary,
      locked: true,
      reason: 'entitlement_required',
      entitlementUnlocked,
    };
  }

  const loadCards = (ids) =>
    ids
      .map((id) => getCardById(db, id, true))
      .filter(Boolean)
      .map((card) => mapPublicCard(card, child.language_mode ?? 'id'));

  const active = db
    .prepare(
      `SELECT * FROM sessions WHERE child_id = ? AND story_id = ? AND ended_at IS NULL
       ORDER BY started_at DESC LIMIT 1`,
    )
    .get(child.id, story.id);
  if (active) {
    let storedIds = [];
    try {
      storedIds = JSON.parse(active.card_ids_json ?? '[]');
    } catch {
      storedIds = [];
    }
    return {
      session: mapSession(active),
      cards: loadCards(storedIds),
      story: storySummary,
      locked: false,
      reason: null,
      entitlementUnlocked,
    };
  }

  const scenes = db
    .prepare(
      `SELECT * FROM cards WHERE story_id = ? AND is_published = 1 ORDER BY scene_order, sort_order, id`,
    )
    .all(story.id);
  if (scenes.length === 0) {
    return {
      session: null,
      cards: [],
      story: storySummary,
      locked: false,
      reason: 'completed',
      entitlementUnlocked,
    };
  }

  const sessionId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO sessions (id, child_id, category_id, story_id, kind, card_ids_json, started_at)
     VALUES (?, ?, NULL, ?, 'regular', ?, ?)`,
  ).run(sessionId, child.id, story.id, JSON.stringify(scenes.map((scene) => scene.id)), nowIso());

  return {
    session: mapSession(db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)),
    cards: scenes.map((scene) => mapPublicCard(scene, child.language_mode ?? 'id')),
    story: storySummary,
    locked: false,
    reason: null,
    entitlementUnlocked,
  };
}

function getOwnedSession(db, parentId, sessionId) {
  const row = db
    .prepare(
      `SELECT s.*, ch.parent_id AS owner_parent_id
       FROM sessions s JOIN children ch ON ch.id = s.child_id
       WHERE s.id = ?`,
    )
    .get(sessionId);
  if (!row) throw httpError(404, 'Sesi tidak ditemukan.');
  if (row.owner_parent_id !== parentId) throw httpError(403, 'Sesi bukan milik akun ini.');
  return row;
}

export function answerSession(db, parentId, sessionId, { cardId, answerKey }) {
  return withTransaction(db, () => {
    const session = getOwnedSession(db, parentId, sessionId);
    if (session.ended_at) throw httpError(409, 'Sesi sudah selesai.');
    if (session.kind === 'daily') {
      const alreadyAnswered = db
        .prepare('SELECT id FROM session_answers WHERE session_id = ? AND card_id = ? LIMIT 1')
        .get(sessionId, cardId);
      if (alreadyAnswered) throw httpError(409, 'Soal kuis harian hanya bisa dijawab satu kali.');
    }

    const card = getCardById(db, cardId, true);
    if (!card) throw httpError(404, 'Kartu tidak ditemukan atau belum diterbitkan.');
    if (!hasEntitlement(db, parentId) && card.is_free !== 1) {
      throw httpError(403, 'Konten terkunci. Paket lengkap diperlukan.', 'ENTITLEMENT_REQUIRED');
    }
    if (session.card_ids_json) {
      let sessionCardIds = [];
      try {
        sessionCardIds = JSON.parse(session.card_ids_json);
      } catch {
        sessionCardIds = [];
      }
      if (Array.isArray(sessionCardIds) && sessionCardIds.length > 0 && !sessionCardIds.includes(cardId)) {
        throw httpError(400, 'Kartu tidak termasuk dalam sesi ini.');
      }
    }

    const cleanAnswer = typeof answerKey === 'string' ? answerKey.trim() : '';
    if (!cleanAnswer) throw httpError(400, 'Jawaban wajib diisi.');

    const options = parseOptions(card);
    let correct;
    if (card.answer_type === 'LISAN') {
      if (!['benar', 'salah'].includes(cleanAnswer)) throw httpError(400, 'Penilaian lisan harus "benar" atau "salah".');
      correct = cleanAnswer === 'benar';
    } else {
      if (!options || !options.includes(cleanAnswer)) throw httpError(400, 'Pilihan jawaban tidak valid untuk kartu ini.');
      correct = cleanAnswer === card.correct_answer_key;
    }

    const priorSessionCorrect = db
      .prepare('SELECT id FROM session_answers WHERE session_id = ? AND card_id = ? AND is_correct = 1 LIMIT 1')
      .get(sessionId, cardId);
    const priorProgress = db
      .prepare('SELECT * FROM card_progress WHERE child_id = ? AND card_id = ?')
      .get(session.child_id, cardId);

    const countedCorrect = correct && !priorSessionCorrect;
    const starsAwarded = correct && !(priorProgress?.star_awarded === 1) ? 1 : 0;
    const answeredAt = nowIso();

    db.prepare(
      `INSERT INTO session_answers (id, session_id, card_id, answer_key, is_correct, answered_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(crypto.randomUUID(), sessionId, cardId, cleanAnswer, correct ? 1 : 0, answeredAt);

    db.prepare(
      `INSERT INTO card_progress (
         child_id, card_id, attempts, correct_count, wrong_count, mastered, star_awarded, last_seen_at
       ) VALUES (?, ?, 1, ?, ?, ?, ?, ?)
       ON CONFLICT(child_id, card_id) DO UPDATE SET
         attempts = card_progress.attempts + 1,
         correct_count = card_progress.correct_count + excluded.correct_count,
         wrong_count = card_progress.wrong_count + excluded.wrong_count,
         mastered = MAX(card_progress.mastered, excluded.mastered),
         star_awarded = MAX(card_progress.star_awarded, excluded.star_awarded),
         last_seen_at = excluded.last_seen_at`,
    ).run(
      session.child_id,
      cardId,
      correct ? 1 : 0,
      correct ? 0 : 1,
      correct ? 1 : 0,
      starsAwarded,
      answeredAt,
    );

    if (countedCorrect || starsAwarded) {
      db.prepare(
        `UPDATE sessions
         SET correct_count = correct_count + ?, stars_earned = stars_earned + ?
         WHERE id = ?`,
      ).run(countedCorrect ? 1 : 0, starsAwarded, sessionId);
    }

    const childLanguage =
      db.prepare('SELECT language_mode FROM children WHERE id = ?').get(session.child_id)?.language_mode ?? 'id';
    return {
      correct,
      countedCorrect,
      starsAwarded,
      explanation: childLanguage === 'en' && card.explanation_en ? card.explanation_en : card.explanation,
      progress: getProgressSummary(db, session.child_id),
      session: mapSession(db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)),
    };
  });
}

export function completeSession(db, parentId, sessionId) {
  const session = getOwnedSession(db, parentId, sessionId);
  if (session.ended_at) {
    return {
      session: mapSession(session),
      progress: getProgressSummary(db, session.child_id),
    };
  }

  const cardsPlayed = db
    .prepare('SELECT COUNT(DISTINCT card_id) AS count FROM session_answers WHERE session_id = ?')
    .get(sessionId).count;
  if (Number(cardsPlayed) === 0) throw httpError(400, 'Sesi belum memiliki jawaban.');
  db.prepare('UPDATE sessions SET ended_at = ?, cards_played = ? WHERE id = ?')
    .run(nowIso(), Number(cardsPlayed), sessionId);

  return {
    session: mapSession(db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)),
    progress: getProgressSummary(db, session.child_id),
  };
}

export function getParentDashboard(db, parentId, childId) {
  const child = getOwnedChild(db, parentId, childId);
  const progress = getProgressSummary(db, child.id);
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.sort_order,
              COUNT(DISTINCT card.id) AS total,
              COUNT(DISTINCT CASE WHEN cp.mastered = 1 THEN cp.card_id END) AS mastered,
              COALESCE(SUM(cp.attempts), 0) AS attempts,
              COALESCE(SUM(cp.correct_count), 0) AS correct
       FROM categories c
       LEFT JOIN cards card ON card.category_id = c.id AND card.is_published = 1 AND card.story_id IS NULL
       LEFT JOIN card_progress cp ON cp.card_id = card.id AND cp.child_id = ?
       GROUP BY c.id, c.name, c.sort_order
       ORDER BY c.sort_order`,
    )
    .all(child.id);

  const categories = rows.map((row) => {
    const attempts = Number(row.attempts);
    const correct = Number(row.correct);
    return {
      id: row.id,
      name: row.name,
      total: Number(row.total),
      mastered: Number(row.mastered),
      attempts,
      correct,
      accuracy: attempts > 0 ? correct / attempts : null,
    };
  });

  const weakCategory =
    categories
      .filter((category) => category.attempts > 0)
      .sort((a, b) => a.accuracy - b.accuracy || a.attempts - b.attempts)[0] ?? null;

  return {
    child: mapChild(child),
    progress,
    totalCards: categories.reduce((sum, category) => sum + category.total, 0),
    categories,
    weakCategory,
    dailyQuiz: dailyStatusForChild(db, child.id, todayKeyInJakarta()),
  };
}

export function hasEntitlement(db, userId) {
  return Boolean(db.prepare('SELECT user_id FROM entitlements WHERE user_id = ?').get(userId));
}

export function mapPurchase(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerTransactionId: row.provider_transaction_id,
    amountIdr: row.amount_idr,
    status: row.status,
    paidAt: row.paid_at,
    createdAt: row.created_at,
  };
}

export function createPurchase(db, { userId, provider, providerTransactionId, amountIdr, receipt = null }) {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO purchases (id, user_id, provider, provider_transaction_id, amount_idr, status, receipt_payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
  ).run(id, userId, provider, providerTransactionId, amountIdr, receipt ? JSON.stringify(receipt) : null, nowIso());
  return mapPurchase(db.prepare('SELECT * FROM purchases WHERE id = ?').get(id));
}

export function getPurchaseByOrderId(db, provider, providerTransactionId) {
  const row = db
    .prepare('SELECT * FROM purchases WHERE provider = ? AND provider_transaction_id = ?')
    .get(provider, providerTransactionId);
  return mapPurchase(row);
}

export function updatePurchaseReceipt(db, purchaseId, receipt) {
  db.prepare('UPDATE purchases SET receipt_payload_json = ? WHERE id = ?').run(JSON.stringify(receipt), purchaseId);
  return mapPurchase(db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchaseId));
}

export function applyPurchaseWebhook(db, purchase, payload, status) {
  return withTransaction(db, () => {
    const fresh = () => mapPurchase(db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchase.id));
    if (purchase.status === 'paid' && status !== 'paid' && status !== 'refunded') return fresh();
    if (purchase.status === 'refunded' && status === 'paid') return fresh();

    const paidAt =
      status === 'paid'
        ? purchase.paidAt ?? nowIso()
        : purchase.paidAt;
    db.prepare('UPDATE purchases SET status = ?, paid_at = ?, receipt_payload_json = ? WHERE id = ?')
      .run(status, paidAt, JSON.stringify(payload), purchase.id);

    if (status === 'paid') {
      db.prepare(
        `INSERT OR IGNORE INTO entitlements (user_id, unlocked_at, source_purchase_id)
         VALUES (?, ?, ?)`,
      ).run(purchase.userId, paidAt ?? nowIso(), purchase.id);
    } else {
      db.prepare('DELETE FROM entitlements WHERE user_id = ? AND source_purchase_id = ?').run(purchase.userId, purchase.id);
    }

    return mapPurchase(db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchase.id));
  });
}

export function seedAdmin(db, { email, password, displayName = 'Admin' }) {
  const existing = getUserByEmail(db, email);
  if (existing) return { created: false, user: existing };
  const user = createUser(db, { email, displayName, password, role: 'admin' });
  return { created: true, user };
}

export function seedAdminFromEnv(db, env = process.env) {
  const email = normalizeEmail(env.ADMIN_EMAIL);
  const password = env.ADMIN_PASSWORD;
  if (!email || !password) return false;
  if (password.length < 8) {
    console.warn('[dengaryuk] ADMIN_PASSWORD minimal 8 karakter; seed admin dilewati.');
    return false;
  }
  if (!getUserByEmail(db, email)) {
    createUser(db, { email, displayName: 'Administrator', password, role: 'admin' });
    console.log(`[dengaryuk] Akun admin dibuat: ${email}`);
    return true;
  }
  return false;
}
