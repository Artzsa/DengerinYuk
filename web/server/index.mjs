import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generatedCardAudioUrl, synthesizeCardAudio } from './audio.mjs';
import { createSession, deleteSession, deleteUserSessions, getSessionUser, hashSecret, LOGIN_TTL_MS, PIN_UNLOCK_TTL_MS, verifySecret } from './auth.mjs';
import { buildCardsWorkbook, parseCardsWorkbook } from './excel.mjs';
import { openDatabase, resetCardsToSeed, resolveDatabasePath, withTransaction } from './db.mjs';
import {
  PAYMENT_AMOUNT_IDR,
  PAYMENT_PROVIDER,
  createMidtransTransaction,
  mapMidtransStatus,
  verifyMidtransSignature,
} from './payments.mjs';
import {
  answerSession,
  applyPurchaseWebhook,
  completeSession,
  createPurchase,
  createChild,
  createDailyQuiz,
  createStorySession,
  createSession as createPlaySession,
  createUser,
  deleteCard,
  getPurchaseByOrderId,
  getCards,
  getCardById,
  getDailyStatus,
  getCategorySummaries,
  getChildren,
  getOwnedChild,
  getParentDashboard,
  getProgressSummary,
  getStories,
  getUserByEmail,
  hasEntitlement,
  httpError,
  importCards,
  insertCard,
  mapAdminCard,
  mapPublicCard,
  normalizeEmail,
  publicUser,
  seedAdminFromEnv,
  setParentPinHash,
  updateCard,
  updateChild,
  updatePurchaseReceipt,
  validateCardPayload,
} from './store.mjs';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(serverDir, '..', 'dist');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

function serializeCookie(name, value, maxAgeSeconds, secure) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Hash dummy agar login untuk email yang tidak terdaftar tetap menjalankan
// verifikasi scrypt (anti enumerasi lewat timing).
const DUMMY_PASSWORD_HASH = hashSecret('timing-equalization-dummy');

export function createApp(options = {}) {
  const db = openDatabase(options.databasePath);
  const secureCookies =
    options.secureCookies ?? (process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production');
  const generateCardAudio = options.generateCardAudio ?? synthesizeCardAudio;
  const paymentServerKey = options.paymentServerKey ?? process.env.MIDTRANS_SERVER_KEY;
  const paymentProvider = options.paymentProvider ?? {
    createTransaction: (args) =>
      createMidtransTransaction({
        ...args,
        serverKey: paymentServerKey,
        isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
      }),
  };
  async function withGeneratedAudio(card, existing = null) {
    const currentUrl = card.audioUrl?.trim() ? card.audioUrl.trim() : null;
    const expectedGeneratedUrl = generatedCardAudioUrl(card.id);
    const textChanged = !existing || existing.audio_text !== card.audioText;
    const isGeneratedUrl = currentUrl === expectedGeneratedUrl;
    const shouldGenerate = !currentUrl || (isGeneratedUrl && textChanged);

    if (!shouldGenerate) {
      return {
        card,
        audioWarning:
          existing && textChanged && currentUrl && !isGeneratedUrl
            ? 'URL audio manual tetap dipakai. Perbarui URL bila teks audio berubah.'
            : null,
      };
    }

    try {
      const audioUrl = await generateCardAudio(card);
      return { card: { ...card, audioUrl }, audioWarning: null };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        card: { ...card, audioUrl: currentUrl },
        audioWarning: `Audio gagal dibuat (${message}). Kartu tetap disimpan; aplikasi akan memakai suara browser.`,
      };
    }
  }

  function importErrorField(message) {
    if (message.includes('ID kartu')) return 'id';
    if (message.includes('Materi')) return 'category';
    if (message.includes('Judul')) return 'title';
    if (message.includes('Soal')) return 'question';
    if (message.includes('Teks audio')) return 'audioText';
    if (message.includes('Pembahasan')) return 'explanation';
    if (message.includes('Tipe jawaban')) return 'type';
    if (message.includes('Pilihan') || message.includes('Jawaban benar')) return 'correctAnswer';
    if (message.includes('Level')) return 'level';
    if (message.includes('ilustrasi') || message.includes('Jumlah benda') || message.includes('Jumlah yang terlihat')) return 'illustration';
    return 'umum';
  }

  async function prepareImport(buffer) {
    let rows;
    try {
      rows = await parseCardsWorkbook(buffer);
    } catch (error) {
      throw httpError(400, error instanceof Error ? error.message : 'File Excel tidak dapat dibaca.');
    }

    const errors = [];
    const prepared = [];
    const seenIds = new Map();
    const seenQuestions = new Map();

    for (const { rowNumber, payload } of rows) {
      try {
        const id = String(payload.id ?? '').trim();
        if (id && seenIds.has(id)) {
          throw httpError(400, `ID kartu duplikat dengan baris ${seenIds.get(id)}.`);
        }
        if (id) seenIds.set(id, rowNumber);

        const questionKey = String(payload.question ?? '').trim().toLowerCase();
        if (questionKey && seenQuestions.has(questionKey)) {
          throw httpError(400, `Soal duplikat dengan baris ${seenQuestions.get(questionKey)}.`);
        }
        if (questionKey) seenQuestions.set(questionKey, rowNumber);

        const existing = id ? getCardById(db, id) : null;
        const card = validateCardPayload(db, payload, existing);
        prepared.push({ rowNumber, card, existing });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push({ row: rowNumber, id: payload.id || null, field: importErrorField(message), message });
      }
    }

    const newCount = prepared.filter((item) => !item.existing).length;
    return {
      totalRows: rows.length,
      validRows: prepared.length,
      newCount,
      existingCount: prepared.length - newCount,
      errors,
      prepared,
    };
  }

  const RATE_WINDOW_MS = 15 * 60 * 1000;
  const rateKey = (req, subject) => {
    const forwarded =
      process.env.TRUST_PROXY === 'true' ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() : undefined;
    const ip = forwarded || req.socket.remoteAddress || 'unknown';
    return `${ip}:${subject}`;
  };
  const pruneAttempts = (key) => {
    const cutoff = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
    db.prepare('DELETE FROM rate_attempts WHERE subject_key = ? AND attempted_at <= ?').run(key, cutoff);
  };
  const tooManyAttempts = (key) => {
    pruneAttempts(key);
    const row = db.prepare('SELECT COUNT(*) AS count FROM rate_attempts WHERE subject_key = ?').get(key);
    return Number(row.count) >= 10;
  };
  const recordFailedAttempt = (key) => {
    pruneAttempts(key);
    db.prepare('INSERT INTO rate_attempts (subject_key, attempted_at) VALUES (?, ?)').run(
      key,
      new Date().toISOString(),
    );
  };
  const clearFailedAttempts = (key) => {
    db.prepare('DELETE FROM rate_attempts WHERE subject_key = ?').run(key);
  };

  function readJsonBody(req, maxBytes = 10_000_000) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          reject(httpError(413, 'Payload terlalu besar.'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (chunks.length === 0) {
          resolve({});
          return;
        }
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            reject(httpError(400, 'Body harus berupa objek JSON.'));
            return;
          }
          resolve(parsed);
        } catch {
          reject(httpError(400, 'Body harus berupa JSON valid.'));
        }
      });
      req.on('error', reject);
    });
  }

  function authUser(req) {
    return getSessionUser(db, parseCookies(req.headers.cookie).dy_session, 'login');
  }

  function requireUser(req) {
    const user = authUser(req);
    if (!user) throw httpError(401, 'Silakan masuk terlebih dulu.');
    return user;
  }

  function requireParent(req) {
    const user = requireUser(req);
    if (user.role !== 'parent') throw httpError(403, 'Endpoint ini khusus akun orang tua.');
    return user;
  }

  function requireAdmin(req) {
    const user = requireUser(req);
    if (user.role !== 'admin') throw httpError(403, 'Endpoint ini khusus admin.');
    return user;
  }

  function isPinUnlocked(req, userId) {
    const unlocked = getSessionUser(db, parseCookies(req.headers.cookie).dy_parent_unlock, 'parent_unlock');
    return Boolean(unlocked && unlocked.id === userId);
  }

  function requireParentUnlock(req) {
    const user = requireParent(req);
    if (!isPinUnlocked(req, user.id)) throw httpError(403, 'PIN orang tua belum dibuka.');
    return user;
  }

  function authPayload(userRow) {
    return {
      user: publicUser(userRow),
      children: userRow.role === 'parent' ? getChildren(db, userRow.id) : [],
    };
  }

  function sendLoginCookie(res, userId) {
    deleteUserSessions(db, userId, 'login');
    const session = createSession(db, { userId, kind: 'login', ttlMs: LOGIN_TTL_MS });
    res.setHeader('Set-Cookie', serializeCookie('dy_session', session.token, Math.floor(LOGIN_TTL_MS / 1000), secureCookies));
  }

  function sendUnlockCookie(res, userId) {
    deleteUserSessions(db, userId, 'parent_unlock');
    const session = createSession(db, { userId, kind: 'parent_unlock', ttlMs: PIN_UNLOCK_TTL_MS });
    const loginCookie = res.getHeader('Set-Cookie');
    const cookies = [serializeCookie('dy_parent_unlock', session.token, Math.floor(PIN_UNLOCK_TTL_MS / 1000), secureCookies)];
    if (loginCookie) cookies.unshift(loginCookie);
    res.setHeader('Set-Cookie', cookies);
  }

  function clearAuthCookies(req, res) {
    const cookies = parseCookies(req.headers.cookie);
    deleteSession(db, cookies.dy_session, 'login');
    deleteSession(db, cookies.dy_parent_unlock, 'parent_unlock');
    res.setHeader('Set-Cookie', [
      serializeCookie('dy_session', '', 0, secureCookies),
      serializeCookie('dy_parent_unlock', '', 0, secureCookies),
    ]);
  }

  async function handleApi(req, res, url) {
    const pathname = url.pathname;
    const method = req.method ?? 'GET';

    const isPaymentWebhook = pathname === '/api/payments/webhook/midtrans';
    if (method !== 'GET' && !isPaymentWebhook && req.headers['x-dengaryuk'] !== '1') {
      throw httpError(403, 'Request tidak diizinkan.');
    }

    if (pathname === '/api/health' && method === 'GET') {
      const count = db.prepare('SELECT COUNT(*) AS count FROM cards WHERE is_published = 1 AND story_id IS NULL').get().count;
      return sendJson(res, 200, { ok: true, publishedCards: Number(count) });
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!validateEmail(email)) throw httpError(400, 'Format email tidak valid.');
      if (password.length < 8) throw httpError(400, 'Password minimal 8 karakter.');
      if (!displayName || displayName.length > 80) throw httpError(400, 'Nama wajib diisi (maksimal 80 karakter).');

      const key = rateKey(req, email);
      if (tooManyAttempts(key)) throw httpError(429, 'Terlalu banyak percobaan. Coba lagi nanti.');

      let created;
      try {
        created = withTransaction(db, () => {
          const user = createUser(db, { email, displayName, password, role: 'parent' });
          const child = createChild(db, user.id, {
            name: body.childName || 'Kirana',
            ageMonths: body.childAgeMonths ?? 72,
            avatarKey: body.childAvatarKey || 'cat',
            level: body.childLevel ?? 1,
          });
          return { user, child };
        });
      } catch (error) {
        if (error?.status === 409) recordFailedAttempt(key);
        throw error;
      }
      clearFailedAttempts(key);
      sendLoginCookie(res, created.user.id);
      return sendJson(res, 201, { user: publicUser(created.user), children: [created.child] });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email ?? body.username);
      const password = typeof body.password === 'string' ? body.password : '';
      const key = rateKey(req, email || 'unknown');
      if (tooManyAttempts(key)) throw httpError(429, 'Terlalu banyak percobaan. Coba lagi nanti.');

      const user = email ? getUserByEmail(db, email) : null;
      let passwordOk = false;
      if (user) {
        passwordOk = await verifySecret(password, user.password_hash);
      } else {
        await verifySecret(password, DUMMY_PASSWORD_HASH);
      }
      if (!passwordOk) {
        recordFailedAttempt(key);
        throw httpError(401, 'Email atau password salah.');
      }
      clearFailedAttempts(key);
      sendLoginCookie(res, user.id);
      return sendJson(res, 200, authPayload(user));
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      await readJsonBody(req).catch(() => ({}));
      clearAuthCookies(req, res);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = authUser(req);
      if (!user) return sendJson(res, 200, { user: null, children: [] });
      return sendJson(res, 200, authPayload(user));
    }

    if (pathname === '/api/parent/pin/status' && method === 'GET') {
      const user = requireParent(req);
      return sendJson(res, 200, { hasPin: Boolean(user.parent_pin_hash), unlocked: isPinUnlocked(req, user.id) });
    }

    if (pathname === '/api/parent/pin/set' && method === 'POST') {
      const user = requireParent(req);
      const body = await readJsonBody(req);
      const pin = typeof body.pin === 'string' ? body.pin : '';
      if (!/^\d{4}$/.test(pin)) throw httpError(400, 'PIN harus tepat 4 angka.');
      if (user.parent_pin_hash && !isPinUnlocked(req, user.id)) {
        throw httpError(403, 'PIN sudah dibuat. Buka kunci dengan PIN yang benar terlebih dulu.');
      }
      setParentPinHash(db, user.id, hashSecret(pin));
      sendUnlockCookie(res, user.id);
      return sendJson(res, 200, { hasPin: true, unlocked: true });
    }

    if (pathname === '/api/parent/pin/verify' && method === 'POST') {
      const user = requireParent(req);
      const body = await readJsonBody(req);
      const pin = typeof body.pin === 'string' ? body.pin : '';
      if (!/^\d{4}$/.test(pin)) throw httpError(400, 'PIN harus tepat 4 angka.');
      if (!user.parent_pin_hash) throw httpError(409, 'PIN belum dibuat.');
      const key = rateKey(req, `pin:${user.id}`);
      if (tooManyAttempts(key)) throw httpError(429, 'Terlalu banyak percobaan PIN. Coba lagi nanti.');
      if (!(await verifySecret(pin, user.parent_pin_hash))) {
        recordFailedAttempt(key);
        throw httpError(401, 'PIN salah. Coba lagi.');
      }
      clearFailedAttempts(key);
      sendUnlockCookie(res, user.id);
      return sendJson(res, 200, { hasPin: true, unlocked: true });
    }

    if (pathname === '/api/parent/pin/lock' && method === 'POST') {
      requireParent(req);
      await readJsonBody(req).catch(() => ({}));
      const cookies = parseCookies(req.headers.cookie);
      deleteSession(db, cookies.dy_parent_unlock, 'parent_unlock');
      res.setHeader('Set-Cookie', serializeCookie('dy_parent_unlock', '', 0, secureCookies));
      return sendJson(res, 200, { unlocked: false });
    }

    if (pathname === '/api/children' && method === 'GET') {
      const user = requireParent(req);
      return sendJson(res, 200, { children: getChildren(db, user.id) });
    }

    if (pathname === '/api/children' && method === 'POST') {
      const user = requireParent(req);
      const body = await readJsonBody(req);
      const child = createChild(db, user.id, body);
      return sendJson(res, 201, { child });
    }

    const childMatch = pathname.match(/^\/api\/children\/([^/]+)(?:\/(sessions|progress|daily-quiz|daily|stories|story-sessions))?$/);
    if (childMatch) {
      const user = requireParent(req);
      const childId = decodeURIComponent(childMatch[1]);
      const action = childMatch[2];

      if (method === 'PATCH' && !action) {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { child: updateChild(db, user.id, childId, body) });
      }
      if (method === 'GET' && action === 'progress') {
        getOwnedChild(db, user.id, childId);
        return sendJson(res, 200, { progress: getProgressSummary(db, childId) });
      }
      if (method === 'POST' && action === 'sessions') {
        const body = await readJsonBody(req);
        const result = createPlaySession(db, user.id, childId, body.categoryId ?? null);
        return sendJson(res, 201, result);
      }
      if (method === 'POST' && action === 'daily-quiz') {
        await readJsonBody(req).catch(() => ({}));
        const result = createDailyQuiz(db, user.id, childId);
        return sendJson(res, 201, result);
      }
      if (method === 'GET' && action === 'daily') {
        return sendJson(res, 200, { dailyQuiz: getDailyStatus(db, user.id, childId) });
      }
      if (method === 'GET' && action === 'stories') {
        return sendJson(res, 200, { stories: getStories(db, user.id, childId) });
      }
      if (method === 'POST' && action === 'story-sessions') {
        const body = await readJsonBody(req);
        const result = createStorySession(db, user.id, childId, body.storyId ?? null);
        return sendJson(res, 201, result);
      }
      throw httpError(404, 'Endpoint anak tidak ditemukan.');
    }

    const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)\/(answers|complete)$/);
    if (sessionMatch && method === 'POST') {
      const user = requireParent(req);
      const sessionId = decodeURIComponent(sessionMatch[1]);
      const body = await readJsonBody(req).catch(() => ({}));
      if (sessionMatch[2] === 'answers') {
        return sendJson(res, 200, answerSession(db, user.id, sessionId, body));
      }
      return sendJson(res, 200, completeSession(db, user.id, sessionId));
    }

    if (pathname === '/api/parent/dashboard' && method === 'GET') {
      const user = requireParentUnlock(req);
      const childId = url.searchParams.get('childId');
      if (!childId) throw httpError(400, 'childId wajib diisi.');
      return sendJson(res, 200, getParentDashboard(db, user.id, childId));
    }

    if (pathname === '/api/categories' && method === 'GET') {
      const childId = url.searchParams.get('childId');
      let entitlementUnlocked = false;
      if (childId) {
        const user = requireParent(req);
        getOwnedChild(db, user.id, childId);
        entitlementUnlocked = hasEntitlement(db, user.id);
      } else {
        const user = authUser(req);
        entitlementUnlocked = Boolean(user && (user.role === 'admin' || hasEntitlement(db, user.id)));
      }
      return sendJson(res, 200, { categories: getCategorySummaries(db, childId, entitlementUnlocked) });
    }

    if (pathname === '/api/cards' && method === 'GET') {
      const categoryId = url.searchParams.get('category');
      const user = authUser(req);
      const entitlementUnlocked = Boolean(user && (user.role === 'admin' || hasEntitlement(db, user.id)));
      const cards = getCards(db, { categoryId, publishedOnly: true, freeOnly: !entitlementUnlocked }).map(mapPublicCard);
      return sendJson(res, 200, { cards });
    }

    if (pathname === '/api/admin/cards' && method === 'GET') {
      requireAdmin(req);
      const cards = getCards(db, { publishedOnly: false }).map(mapAdminCard);
      return sendJson(res, 200, { cards });
    }

    if (pathname === '/api/admin/cards' && method === 'POST') {
      requireAdmin(req);
      const body = await readJsonBody(req);
      const validated = validateCardPayload(db, body);
      if (getCardById(db, validated.id)) throw httpError(409, 'ID kartu sudah dipakai.');
      const { card, audioWarning } = await withGeneratedAudio(validated);
      return sendJson(res, 201, { card: insertCard(db, card), audioWarning });
    }

    if (pathname === '/api/admin/cards/export' && method === 'GET') {
      requireAdmin(req);
      const category = url.searchParams.get('category');
      const type = url.searchParams.get('type');
      const status = url.searchParams.get('status');
      const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      let cards = getCards(db, { publishedOnly: false }).map(mapAdminCard);
      if (category && category !== 'all') cards = cards.filter((card) => card.category === category);
      if (type && type !== 'all') cards = cards.filter((card) => card.type === type);
      if (status === 'published') cards = cards.filter((card) => card.isPublished !== false);
      if (status === 'draft') cards = cards.filter((card) => card.isPublished === false);
      if (query) {
        cards = cards.filter((card) =>
          `${card.id} ${card.title} ${card.question} ${card.audioText}`.toLowerCase().includes(query),
        );
      }
      const buffer = await buildCardsWorkbook(cards);
      const stamp = new Date().toISOString().slice(0, 10);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="dengaryuk-kartu-${stamp}.xlsx"`,
        'Content-Length': buffer.length,
      });
      return res.end(buffer);
    }

    if (pathname === '/api/admin/cards/import/preview' && method === 'POST') {
      requireAdmin(req);
      const body = await readJsonBody(req, 12_000_000);
      const buffer = Buffer.from(String(body.contentBase64 ?? ''), 'base64');
      if (buffer.length === 0) throw httpError(400, 'File Excel tidak ditemukan.');
      if (buffer.length > 8_000_000) throw httpError(413, 'File Excel terlalu besar (maksimal 8 MB).');
      const result = await prepareImport(buffer);
      return sendJson(res, 200, {
        totalRows: result.totalRows,
        validRows: result.validRows,
        newCount: result.newCount,
        existingCount: result.existingCount,
        errors: result.errors,
      });
    }

    if (pathname === '/api/admin/cards/import' && method === 'POST') {
      requireAdmin(req);
      const body = await readJsonBody(req, 12_000_000);
      const mode = body.mode === 'only_new' ? 'only_new' : 'upsert';
      const buffer = Buffer.from(String(body.contentBase64 ?? ''), 'base64');
      if (buffer.length === 0) throw httpError(400, 'File Excel tidak ditemukan.');
      if (buffer.length > 8_000_000) throw httpError(413, 'File Excel terlalu besar (maksimal 8 MB).');

      const preparedImport = await prepareImport(buffer);
      if (preparedImport.errors.length > 0) {
        throw httpError(400, `Import gagal: ${preparedImport.errors.length} baris bermasalah. Perbaiki file lalu coba lagi.`);
      }

      const audioWarnings = [];
      const cardsToImport = [];
      for (const item of preparedImport.prepared) {
        if (mode === 'only_new' && item.existing) continue;
        const { card, audioWarning } = await withGeneratedAudio(item.card, item.existing);
        if (audioWarning) audioWarnings.push({ id: card.id, row: item.rowNumber, message: audioWarning });
        cardsToImport.push(card);
      }

      const counts = importCards(db, cardsToImport, mode);
      return sendJson(res, 200, { ...counts, totalRows: preparedImport.totalRows, audioWarnings });
    }

    if (pathname === '/api/admin/reset-seed' && method === 'POST') {
      requireAdmin(req);
      await readJsonBody(req).catch(() => ({}));
      resetCardsToSeed(db);
      const cards = getCards(db, { publishedOnly: false }).map(mapAdminCard);
      return sendJson(res, 200, { cards });
    }

    const adminCardMatch = pathname.match(/^\/api\/admin\/cards\/([^/]+)$/);
    if (adminCardMatch) {
      requireAdmin(req);
      const cardId = decodeURIComponent(adminCardMatch[1]);
      const existing = getCardById(db, cardId);
      if (!existing) throw httpError(404, 'Kartu tidak ditemukan.');

      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        if (body.id && body.id !== cardId) throw httpError(400, 'ID kartu tidak bisa diubah.');
        const validated = validateCardPayload(db, { ...body, id: cardId }, existing);
        const { card, audioWarning } = await withGeneratedAudio(validated, existing);
        return sendJson(res, 200, { card: updateCard(db, cardId, card), audioWarning });
      }
      if (method === 'DELETE') {
        await readJsonBody(req).catch(() => ({}));
        deleteCard(db, cardId);
        return sendJson(res, 200, { ok: true });
      }
      throw httpError(405, 'Metode tidak diizinkan.');
    }

    if (pathname === '/api/payments/checkout' && method === 'POST') {
      const user = requireParent(req);
      await readJsonBody(req).catch(() => ({}));
      if (hasEntitlement(db, user.id)) {
        return sendJson(res, 200, { unlocked: true });
      }
      if (!paymentServerKey && !options.paymentProvider) {
        throw httpError(501, 'Gateway pembayaran belum dikonfigurasi. Setel MIDTRANS_SERVER_KEY di server.');
      }

      const amountIdr = PAYMENT_AMOUNT_IDR;
      const orderId = `DY-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const trustProxy = process.env.TRUST_PROXY === 'true';
      const forwardedProto = trustProxy ? req.headers['x-forwarded-proto']?.split(',')[0]?.trim() : undefined;
      const forwardedHost = trustProxy ? req.headers['x-forwarded-host']?.split(',')[0]?.trim() : undefined;
      const hostCandidate = forwardedHost || req.headers.host || '127.0.0.1:5173';
      const host = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(hostCandidate) ? hostCandidate : '127.0.0.1:5173';
      const proto = forwardedProto === 'https' ? 'https' : 'http';
      const finishUrl = `${proto}://${host}/?payment=return&order_id=${encodeURIComponent(orderId)}`;

      const purchase = createPurchase(db, {
        userId: user.id,
        provider: PAYMENT_PROVIDER,
        providerTransactionId: orderId,
        amountIdr,
      });

      let providerResult;
      try {
        providerResult = await paymentProvider.createTransaction({
          user,
          orderId,
          amountIdr,
          finishUrl,
        });
      } catch (error) {
        db.prepare("UPDATE purchases SET status = 'failed', receipt_payload_json = ? WHERE id = ?")
          .run(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), purchase.id);
        throw httpError(502, 'Gateway pembayaran gagal membuat transaksi. Coba lagi beberapa saat.', 'PAYMENT_PROVIDER_ERROR');
      }

      if (!providerResult?.redirectUrl && !providerResult?.token) {
        db.prepare("UPDATE purchases SET status = 'failed' WHERE id = ?").run(purchase.id);
        throw httpError(502, 'Gateway pembayaran tidak mengembalikan halaman pembayaran.', 'PAYMENT_PROVIDER_ERROR');
      }

      updatePurchaseReceipt(db, purchase.id, providerResult.raw ?? providerResult);
      return sendJson(res, 201, {
        orderId,
        redirectUrl: providerResult.redirectUrl ?? null,
        token: providerResult.token ?? null,
        unlocked: false,
      });
    }

    if (pathname === '/api/payments/webhook/midtrans' && method === 'POST') {
      if (!paymentServerKey) {
        throw httpError(501, 'Gateway pembayaran belum dikonfigurasi.');
      }
      const payload = await readJsonBody(req);
      if (!payload.order_id || !payload.status_code || !payload.gross_amount || !payload.signature_key || !payload.transaction_status) {
        throw httpError(400, 'Payload webhook pembayaran tidak lengkap.');
      }
      if (!verifyMidtransSignature(payload, paymentServerKey)) {
        throw httpError(401, 'Signature webhook pembayaran tidak valid.', 'INVALID_SIGNATURE');
      }

      const purchase = getPurchaseByOrderId(db, PAYMENT_PROVIDER, String(payload.order_id));
      if (!purchase) throw httpError(404, 'Transaksi pembayaran tidak ditemukan.');
      if (Number(payload.gross_amount) !== purchase.amountIdr) {
        throw httpError(400, 'Jumlah pembayaran tidak cocok dengan pesanan.', 'AMOUNT_MISMATCH');
      }

      const status = mapMidtransStatus(payload);
      const updated = applyPurchaseWebhook(db, purchase, payload, status);
      return sendJson(res, 200, {
        received: true,
        status: updated.status,
        unlocked: hasEntitlement(db, updated.userId),
      });
    }

    const paymentStatusMatch = pathname.match(/^\/api\/payments\/status\/([^/]+)$/);
    if (paymentStatusMatch && method === 'GET') {
      const user = requireParent(req);
      const purchase = getPurchaseByOrderId(db, PAYMENT_PROVIDER, decodeURIComponent(paymentStatusMatch[1]));
      if (!purchase || purchase.userId !== user.id) throw httpError(404, 'Transaksi pembayaran tidak ditemukan.');
      return sendJson(res, 200, {
        orderId: purchase.providerTransactionId,
        status: purchase.status,
        unlocked: hasEntitlement(db, user.id),
      });
    }

    if (pathname === '/api/entitlements/me' && method === 'GET') {
      const user = requireParent(req);
      return sendJson(res, 200, { unlocked: hasEntitlement(db, user.id) });
    }

    throw httpError(404, 'Endpoint API tidak ditemukan.');
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw httpError(405, 'Metode tidak diizinkan.');

    const indexPath = path.join(distDir, 'index.html');
    let filePath = path.resolve(distDir, `.${decodeURIComponent(url.pathname)}`);
    if (filePath !== distDir && !filePath.startsWith(distDir + path.sep)) throw httpError(403, 'Path tidak valid.');

    if (!fs.existsSync(filePath) && url.pathname.startsWith('/audio/')) {
      const fallbackRoots = [
        { root: path.join(serverDir, '..', 'public'), subPath: url.pathname },
        { root: path.join(path.dirname(resolveDatabasePath()), 'audio'), subPath: url.pathname.slice('/audio'.length) },
      ];
      for (const { root, subPath } of fallbackRoots) {
        const candidate = path.resolve(root, `.${decodeURIComponent(subPath)}`);
        if ((candidate === root || candidate.startsWith(root + path.sep)) && fs.existsSync(candidate) && !fs.statSync(candidate).isDirectory()) {
          filePath = candidate;
          break;
        }
      }
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (path.extname(url.pathname)) throw httpError(404, 'File tidak ditemukan.');
      filePath = indexPath;
    }
    if (!fs.existsSync(filePath)) {
      return sendJson(res, 200, { ok: true, service: 'dengaryuk-api' });
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const body = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': body.length });
    if (req.method === 'HEAD') return res.end();
    return res.end(body);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        serveStatic(req, res, url);
      }
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const status = Number(error.status) || 500;
      if (status >= 500) console.error('[dengaryuk] Request error:', error);
      sendJson(res, status, {
        error: status === 500 ? 'Terjadi kesalahan pada server.' : error.message,
        ...(error.code ? { code: error.code } : {}),
      });
    }
  });

  return {
    db,
    server,
    close() {
      return new Promise((resolveClose) => {
        const finish = () => {
          try {
            db.close();
          } catch {
            // Database mungkin sudah ditutup.
          }
          resolveClose();
        };
        if (!server.listening) return finish();
        server.close(finish);
      });
    },
  };
}

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const app = createApp();
  seedAdminFromEnv(app.db);
  const port = Number(process.env.API_PORT || process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  app.server.listen(port, host, () => {
    console.log(`[dengaryuk] API berjalan di http://${host}:${port}`);
  });

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
