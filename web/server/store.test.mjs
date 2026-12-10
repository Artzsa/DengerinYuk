import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openDatabase } from './db.mjs';
import { buildCardsWorkbook, parseCardsWorkbook } from './excel.mjs';
import { createApp } from './index.mjs';
import {
  answerSession,
  applyPurchaseWebhook,
  completeSession,
  createChild,
  createDailyQuiz,
  createPurchase,
  createSession,
  createStorySession,
  createUser,
  getCardById,
  getCards,
  hasEntitlement,
  seedAdmin,
} from './store.mjs';

function cookieHeader(response) {
  const values = response.headers.getSetCookie?.() ?? [];
  if (values.length > 0) return values.map((value) => value.split(';')[0]).join('; ');
  const single = response.headers.get('set-cookie');
  return single ? single.split(';')[0] : '';
}

async function listen(app) {
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  return `http://127.0.0.1:${address.port}`;
}

test('SQLite API: seed, auth, sesi, PIN, admin, dan persistensi', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dengaryuk-test-'));
  const databasePath = path.join(tempDir, 'test.db');
  const audioCalls = [];
  const fakeGenerateAudio = async (card) => {
    audioCalls.push(card.id);
    return `/audio/cards/${card.id}.mp3`;
  };
  const fakePaymentProvider = {
    createTransaction: async ({ orderId }) => ({
      token: 'snap-token',
      redirectUrl: `https://sandbox.example/${orderId}`,
      raw: { token: 'snap-token' },
    }),
  };
  let app = createApp({ databasePath, generateCardAudio: fakeGenerateAudio, paymentProvider: fakePaymentProvider, paymentServerKey: 'test-secret' });
  let base = await listen(app);

  async function request(pathname, { method = 'GET', body, cookie = '' } = {}) {
    const response = await fetch(`${base}${pathname}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-DengarYuk': '1',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = {};
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text };
      }
    }
    return { status: response.status, json, cookie: cookieHeader(response) };
  }

  try {
    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.publishedCards, 600);

    const categories = await request('/api/categories');
    assert.equal(categories.status, 200);
    assert.equal(categories.json.categories.length, 6);
    assert.equal(categories.json.categories.find((item) => item.id === 'matematika').total, 100);
    assert.equal(categories.json.categories.find((item) => item.id === 'matematika').accessibleTotal, 20);
    assert.equal(categories.json.categories.find((item) => item.id === 'matematika').locked, false);
    assert.equal(categories.json.categories.find((item) => item.id === 'keamanan').total, 100);
    assert.equal(categories.json.categories.find((item) => item.id === 'keamanan').accessibleTotal, 0);
    assert.equal(categories.json.categories.find((item) => item.id === 'keamanan').locked, true);

    const registered = await request('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'orangtua@example.com',
        password: 'password123',
        displayName: 'Bunda Uji',
        childName: 'Kirana',
        childAgeMonths: 72,
      },
    });
    assert.equal(registered.status, 201);
    const parentCookie = registered.cookie;
    const child = registered.json.children[0];
    assert.equal(child.name, 'Kirana');
    assert.equal(child.silentMode, false);

    const session = await request(`/api/children/${child.id}/sessions`, {
      method: 'POST',
      cookie: parentCookie,
      body: { categoryId: 'matematika' },
    });
    assert.equal(session.status, 201);
    assert.equal(session.json.cards[0].id, 'MAT-001');
    assert.equal(Object.hasOwn(session.json.cards[0], 'correctAnswer'), false);
    assert.equal(Object.hasOwn(session.json.cards[0], 'explanation'), false);

    const sessionId = session.json.session.id;
    const wrong = await request(`/api/sessions/${sessionId}/answers`, {
      method: 'POST',
      cookie: parentCookie,
      body: { cardId: 'MAT-001', answerKey: 'apel:2' },
    });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.json.correct, false);
    assert.equal(wrong.json.starsAwarded, 0);
    assert.match(wrong.json.explanation, /4 dikurangi 3/);

    const correct = await request(`/api/sessions/${sessionId}/answers`, {
      method: 'POST',
      cookie: parentCookie,
      body: { cardId: 'MAT-001', answerKey: 'apel:1' },
    });
    assert.equal(correct.status, 200);
    assert.equal(correct.json.correct, true);
    assert.equal(correct.json.starsAwarded, 1);

    const completed = await request(`/api/sessions/${sessionId}/complete`, {
      method: 'POST',
      cookie: parentCookie,
      body: {},
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.json.session.correctCount, 1);
    assert.equal(completed.json.progress.stars, 1);
    assert.deepEqual(completed.json.progress.completedIds, ['MAT-001']);

    const dailyQuiz = await request(`/api/children/${child.id}/daily-quiz`, {
      method: 'POST',
      cookie: parentCookie,
      body: {},
    });
    assert.equal(dailyQuiz.status, 201);
    assert.equal(dailyQuiz.json.session.kind, 'daily');
    assert.match(dailyQuiz.json.session.quizDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(dailyQuiz.json.completed, false);
    assert.equal(dailyQuiz.json.cards.length, 10);
    assert.equal(new Set(dailyQuiz.json.cards.map((card) => card.id)).size, 10);
    assert.equal(dailyQuiz.json.cards.every((card) => card.id.startsWith('MAT-')), true);
    assert.equal(Object.hasOwn(dailyQuiz.json.cards[0], 'correctAnswer'), false);

    const dailyResumed = await request(`/api/children/${child.id}/daily-quiz`, {
      method: 'POST',
      cookie: parentCookie,
      body: {},
    });
    assert.equal(dailyResumed.json.session.id, dailyQuiz.json.session.id);
    assert.deepEqual(
      dailyResumed.json.cards.map((card) => card.id),
      dailyQuiz.json.cards.map((card) => card.id),
    );

    const dailyStatusBefore = await request(`/api/children/${child.id}/daily`, { cookie: parentCookie });
    assert.equal(dailyStatusBefore.json.dailyQuiz.startedToday, true);
    assert.equal(dailyStatusBefore.json.dailyQuiz.completedToday, false);

    for (const card of dailyQuiz.json.cards) {
      const answer = await request(`/api/sessions/${dailyQuiz.json.session.id}/answers`, {
        method: 'POST',
        cookie: parentCookie,
        body: { cardId: card.id, answerKey: card.options?.[0] ?? 'benar' },
      });
      assert.equal(answer.status, 200);
    }

    const dailySecondAttempt = await request(`/api/sessions/${dailyQuiz.json.session.id}/answers`, {
      method: 'POST',
      cookie: parentCookie,
      body: { cardId: dailyQuiz.json.cards[0].id, answerKey: dailyQuiz.json.cards[0].options?.[0] ?? 'benar' },
    });
    assert.equal(dailySecondAttempt.status, 409);
    const dailyCompleted = await request(`/api/sessions/${dailyQuiz.json.session.id}/complete`, {
      method: 'POST',
      cookie: parentCookie,
      body: {},
    });
    assert.equal(dailyCompleted.status, 200);

    const dailyStatusAfter = await request(`/api/children/${child.id}/daily`, { cookie: parentCookie });
    assert.equal(dailyStatusAfter.json.dailyQuiz.completedToday, true);
    assert.equal(dailyStatusAfter.json.dailyQuiz.streak, 1);
    assert.equal(dailyStatusAfter.json.dailyQuiz.scoreToday.total, 10);
    assert.ok(dailyStatusAfter.json.dailyQuiz.scoreToday.correct >= 0 && dailyStatusAfter.json.dailyQuiz.scoreToday.correct <= 10);
    assert.equal(
      dailyStatusAfter.json.dailyQuiz.scoreToday.percent,
      Math.round((dailyStatusAfter.json.dailyQuiz.scoreToday.correct / 10) * 100),
    );
    assert.equal(dailyStatusAfter.json.dailyQuiz.lastScore.percent, dailyStatusAfter.json.dailyQuiz.scoreToday.percent);

    const dailyLocked = await request(`/api/children/${child.id}/daily-quiz`, {
      method: 'POST',
      cookie: parentCookie,
      body: {},
    });
    assert.equal(dailyLocked.json.completed, true);
    assert.equal(dailyLocked.json.reason, 'daily_completed');
    assert.equal(dailyLocked.json.cards.length, 0);

    const other = await request('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'lain@example.com',
        password: 'password123',
        displayName: 'Orang Tua Lain',
        childName: 'Bima',
        childAgeMonths: 84,
      },
    });
    assert.equal(other.status, 201);
    const forbiddenProgress = await request(`/api/children/${child.id}/progress`, {
      cookie: other.cookie,
    });
    assert.equal(forbiddenProgress.status, 403);

    const pinSet = await request('/api/parent/pin/set', {
      method: 'POST',
      cookie: parentCookie,
      body: { pin: '1234' },
    });
    assert.equal(pinSet.status, 200);
    assert.equal(pinSet.json.unlocked, true);

    const dashboard = await request(`/api/parent/dashboard?childId=${child.id}`, {
      cookie: [parentCookie, pinSet.cookie].filter(Boolean).join('; '),
    });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.json.progress.stars >= 1);
    assert.equal(dashboard.json.weakCategory.id, 'matematika');
    assert.equal(dashboard.json.dailyQuiz.completedToday, true);
    assert.equal(dashboard.json.dailyQuiz.streak, 1);

    seedAdmin(app.db, {
      email: 'admin@example.com',
      password: 'adminpass123',
      displayName: 'Admin Uji',
    });

    const parentAdminAttempt = await request('/api/admin/cards', { cookie: parentCookie });
    assert.equal(parentAdminAttempt.status, 403);

    const adminLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'adminpass123' },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json.user.role, 'admin');

    const adminCards = await request('/api/admin/cards', { cookie: adminLogin.cookie });
    assert.equal(adminCards.status, 200);
    assert.equal(adminCards.json.cards.length, 600);
    assert.equal(adminCards.json.cards[0].correctAnswer, 'apel:1');

    const created = await request('/api/admin/cards', {
      method: 'POST',
      cookie: adminLogin.cookie,
      body: {
        id: 'ADM-001',
        category: 'keamanan',
        title: 'Kartu Admin',
        question: 'Apakah boleh lari di jalan raya?',
        audioText: 'Apakah boleh lari di jalan raya?',
        explanation: 'Tidak boleh, jalan raya berbahaya.',
        level: 1,
        type: 'YA_TIDAK',
        options: ['ya', 'tidak'],
        correctAnswer: 'tidak',
        illustration: { kind: 'air', total: 1, present: 1 },
        isPublished: true,
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.card.audioUrl, '/audio/cards/ADM-001.mp3');
    assert.equal(created.json.audioWarning, null);
    assert.deepEqual(audioCalls, ['ADM-001']);

    const updated = await request('/api/admin/cards/ADM-001', {
      method: 'PATCH',
      cookie: adminLogin.cookie,
      body: { ...created.json.card, audioText: 'Apakah boleh berlari di jalan raya?' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.card.audioUrl, '/audio/cards/ADM-001.mp3');
    assert.deepEqual(audioCalls, ['ADM-001', 'ADM-001']);

    const deleted = await request('/api/admin/cards/ADM-001', {
      method: 'DELETE',
      cookie: adminLogin.cookie,
      body: {},
    });
    assert.equal(deleted.status, 200);

    const exportResponse = await fetch(`${base}/api/admin/cards/export`, { headers: { Cookie: adminLogin.cookie } });
    assert.equal(exportResponse.status, 200);
    const exportedRows = await parseCardsWorkbook(Buffer.from(await exportResponse.arrayBuffer()));
    assert.equal(exportedRows.length, 600);
    assert.equal(exportedRows[0].payload.id, 'MAT-001');

    const importCard = { ...created.json.card, id: 'IMP-001', title: 'Kartu Import', audioUrl: undefined };
    const importWorkbook = await buildCardsWorkbook([importCard]);
    const importBase64 = importWorkbook.toString('base64');
    const preview = await request('/api/admin/cards/import/preview', {
      method: 'POST',
      cookie: adminLogin.cookie,
      body: { contentBase64: importBase64 },
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.json.errors.length, 0);
    assert.equal(preview.json.newCount, 1);

    const imported = await request('/api/admin/cards/import', {
      method: 'POST',
      cookie: adminLogin.cookie,
      body: { contentBase64: importBase64, mode: 'upsert' },
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.json.inserted, 1);
    assert.equal(imported.json.updated, 0);
    assert.equal(audioCalls.includes('IMP-001'), true);

    const invalidWorkbook = await buildCardsWorkbook([{ ...importCard, id: 'IMP-002', correctAnswer: 'mungkin' }]);
    const invalidBase64 = invalidWorkbook.toString('base64');
    const invalidPreview = await request('/api/admin/cards/import/preview', {
      method: 'POST',
      cookie: adminLogin.cookie,
      body: { contentBase64: invalidBase64 },
    });
    assert.equal(invalidPreview.json.errors.length, 1);
    const invalidImport = await request('/api/admin/cards/import', {
      method: 'POST',
      cookie: adminLogin.cookie,
      body: { contentBase64: invalidBase64, mode: 'upsert' },
    });
    assert.equal(invalidImport.status, 400);
    const afterInvalid = await request('/api/admin/cards', { cookie: adminLogin.cookie });
    assert.equal(afterInvalid.json.cards.find((card) => card.id === 'IMP-002'), undefined);

    const deletedImport = await request('/api/admin/cards/IMP-001', {
      method: 'DELETE',
      cookie: adminLogin.cookie,
      body: {},
    });
    assert.equal(deletedImport.status, 200);

    const paymentParent = await request('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'bayar@example.com',
        password: 'password123',
        displayName: 'Bunda Bayar',
        childName: 'Kirana',
        childAgeMonths: 72,
      },
    });
    assert.equal(paymentParent.status, 201);
    const paymentChild = paymentParent.json.children[0];

    const checkout = await request('/api/payments/checkout', {
      method: 'POST',
      cookie: paymentParent.cookie,
      body: {},
    });
    assert.equal(checkout.status, 201);
    assert.equal(checkout.json.unlocked, false);
    assert.match(checkout.json.redirectUrl, /sandbox\.example/);
    const orderId = checkout.json.orderId;

    const pendingStatus = await request(`/api/payments/status/${orderId}`, { cookie: paymentParent.cookie });
    assert.equal(pendingStatus.status, 200);
    assert.equal(pendingStatus.json.status, 'pending');
    assert.equal(pendingStatus.json.unlocked, false);

    const webhookPayload = {
      order_id: orderId,
      status_code: '200',
      gross_amount: '29000.00',
      transaction_status: 'settlement',
      payment_type: 'qris',
    };
    const validSignature = crypto
      .createHash('sha512')
      .update(`${orderId}20029000.00test-secret`)
      .digest('hex');

    const wrongWebhook = await request('/api/payments/webhook/midtrans', {
      method: 'POST',
      body: { ...webhookPayload, signature_key: '0000' },
    });
    assert.equal(wrongWebhook.status, 401);

    const paidWebhook = await request('/api/payments/webhook/midtrans', {
      method: 'POST',
      body: { ...webhookPayload, signature_key: validSignature },
    });
    assert.equal(paidWebhook.status, 200);
    assert.equal(paidWebhook.json.status, 'paid');
    assert.equal(paidWebhook.json.unlocked, true);

    const duplicateWebhook = await request('/api/payments/webhook/midtrans', {
      method: 'POST',
      body: { ...webhookPayload, signature_key: validSignature },
    });
    assert.equal(duplicateWebhook.status, 200);
    assert.equal(duplicateWebhook.json.unlocked, true);

    const paymentEntitlement = await request('/api/entitlements/me', { cookie: paymentParent.cookie });
    assert.equal(paymentEntitlement.json.unlocked, true);
    const paymentCategories = await request(`/api/categories?childId=${paymentChild.id}`, { cookie: paymentParent.cookie });
    assert.equal(paymentCategories.json.categories.find((item) => item.id === 'memory').locked, false);

    const refundWebhook = await request('/api/payments/webhook/midtrans', {
      method: 'POST',
      body: { ...webhookPayload, transaction_status: 'refund', signature_key: validSignature },
    });
    assert.equal(refundWebhook.status, 200);
    assert.equal(refundWebhook.json.status, 'refunded');
    assert.equal(refundWebhook.json.unlocked, false);

    await app.close();
    app = createApp({ databasePath, generateCardAudio: fakeGenerateAudio, paymentProvider: fakePaymentProvider, paymentServerKey: 'test-secret' });
    base = await listen(app);

    const relogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'orangtua@example.com', password: 'password123' },
    });
    assert.equal(relogin.status, 200);
    const persisted = await request(`/api/children/${child.id}/progress`, { cookie: relogin.cookie });
    assert.equal(persisted.status, 200);
    assert.equal(persisted.json.progress.completedIds.includes('MAT-001'), true);

    const silentPatch = await request(`/api/children/${child.id}`, {
      method: 'PATCH',
      cookie: relogin.cookie,
      body: { silentMode: true },
    });
    assert.equal(silentPatch.status, 200);
    assert.equal(silentPatch.json.child.silentMode, true);
    const meAfterSilent = await request('/api/auth/me', { cookie: relogin.cookie });
    assert.equal(meAfterSilent.json.children[0].silentMode, true);

    const languagePatch = await request(`/api/children/${child.id}`, {
      method: 'PATCH',
      cookie: relogin.cookie,
      body: { languageMode: 'en' },
    });
    assert.equal(languagePatch.status, 200);
    assert.equal(languagePatch.json.child.languageMode, 'en');

    const englishSession = await request(`/api/children/${child.id}/sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { categoryId: 'matematika' },
    });
    assert.equal(englishSession.status, 201);
    assert.ok(englishSession.json.cards.length > 0);
    assert.equal(Object.hasOwn(englishSession.json.cards[0], 'questionEn'), false);
    assert.equal(englishSession.json.cards[0].audioUrl.startsWith('/audio/cards-en/'), true);
    assert.doesNotMatch(englishSession.json.cards[0].question, /\b(berapa|punya|apel|buku|jeruk|semangka)\b/i);

    const englishAnswer = await request(`/api/sessions/${englishSession.json.session.id}/answers`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: {
        cardId: englishSession.json.cards[0].id,
        answerKey: englishSession.json.cards[0].options?.[0] ?? 'benar',
      },
    });
    assert.equal(englishAnswer.status, 200);
    assert.doesNotMatch(englishAnswer.json.explanation, /\b(ditambah|dikurangi|Jawaban yang benar)\b/);

    const invalidLanguage = await request(`/api/children/${child.id}`, {
      method: 'PATCH',
      cookie: relogin.cookie,
      body: { languageMode: 'fr' },
    });
    assert.equal(invalidLanguage.status, 400);

    const atomicRegister = await request('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'atomik@example.com',
        password: 'password123',
        displayName: 'Atomik',
        childName: 'X'.repeat(50),
        childAgeMonths: 72,
      },
    });
    assert.equal(atomicRegister.status, 400);
    const atomicLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'atomik@example.com', password: 'password123' },
    });
    assert.equal(atomicLogin.status, 401);

    const lockedCategories = await request(`/api/categories?childId=${child.id}`, { cookie: relogin.cookie });
    assert.equal(lockedCategories.status, 200);
    assert.equal(lockedCategories.json.categories.find((item) => item.id === 'matematika').accessibleTotal, 20);
    assert.equal(lockedCategories.json.categories.find((item) => item.id === 'keamanan').locked, true);
    assert.equal(lockedCategories.json.categories.find((item) => item.id === 'keamanan').accessibleTotal, 0);

    const lockedSession = await request(`/api/children/${child.id}/sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { categoryId: 'keamanan' },
    });
    assert.equal(lockedSession.status, 201);
    assert.equal(lockedSession.json.session, null);
    assert.equal(lockedSession.json.cards.length, 0);
    assert.equal(lockedSession.json.locked, true);
    assert.equal(lockedSession.json.reason, 'entitlement_required');
    assert.equal(lockedSession.json.entitlementUnlocked, false);

    const freeAllSession = await request(`/api/children/${child.id}/sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { categoryId: null },
    });
    assert.equal(freeAllSession.status, 201);
    assert.equal(freeAllSession.json.cards.length, 10);
    assert.equal(freeAllSession.json.cards.every((card) => card.id.startsWith('MAT-')), true);

    const tamperedAnswer = await request(`/api/sessions/${freeAllSession.json.session.id}/answers`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { cardId: 'MEM-001', answerKey: 'jeruk:1' },
    });
    assert.equal(tamperedAnswer.status, 403);
    assert.equal(tamperedAnswer.json.code, 'ENTITLEMENT_REQUIRED');

    const publicMemory = await request('/api/cards?category=memory');
    assert.equal(publicMemory.status, 200);
    assert.equal(publicMemory.json.cards.length, 0);
    const publicMath = await request('/api/cards?category=matematika');
    assert.equal(publicMath.json.cards.length, 20);

    app.db
      .prepare('INSERT INTO entitlements (user_id, unlocked_at, source_purchase_id) VALUES (?, ?, NULL)')
      .run(registered.json.user.id, new Date().toISOString());

    const entitlement = await request('/api/entitlements/me', { cookie: relogin.cookie });
    assert.equal(entitlement.status, 200);
    assert.equal(entitlement.json.unlocked, true);

    const unlockedCategories = await request(`/api/categories?childId=${child.id}`, { cookie: relogin.cookie });
    assert.equal(unlockedCategories.json.categories.find((item) => item.id === 'keamanan').locked, false);
    assert.equal(unlockedCategories.json.categories.find((item) => item.id === 'keamanan').accessibleTotal, 100);

    const memorySession = await request(`/api/children/${child.id}/sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { categoryId: 'memory' },
    });
    assert.equal(memorySession.status, 201);
    assert.equal(memorySession.json.locked, false);
    assert.equal(memorySession.json.cards.length, 10);
    assert.equal(memorySession.json.cards[0].id, 'MEM-001');

    const memoryAnswer = await request(`/api/sessions/${memorySession.json.session.id}/answers`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { cardId: 'MEM-001', answerKey: 'jeruk:1' },
    });
    assert.equal(memoryAnswer.status, 200);
    assert.equal(memoryAnswer.json.correct, true);

    const stories = await request(`/api/children/${child.id}/stories`, { cookie: relogin.cookie });
    assert.equal(stories.status, 200);
    assert.equal(stories.json.stories.length, 10);
    assert.equal(stories.json.stories[0].sceneCount, 5);
    assert.equal(stories.json.stories[0].completed, false);

    const storySession = await request(`/api/children/${child.id}/story-sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { storyId: 'cerita-01' },
    });
    assert.equal(storySession.status, 201);
    assert.equal(storySession.json.locked, false);
    assert.equal(storySession.json.session.storyId, 'cerita-01');
    assert.equal(storySession.json.cards.length, 5);
    assert.equal(storySession.json.cards.every((card) => typeof card.narration === 'string' && card.narration.length > 0), true);
    assert.equal(Object.hasOwn(storySession.json.cards[0], 'correctAnswer'), false);

    const storyResumed = await request(`/api/children/${child.id}/story-sessions`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: { storyId: 'cerita-01' },
    });
    assert.equal(storyResumed.json.session.id, storySession.json.session.id);

    for (const card of storySession.json.cards) {
      const answer = await request(`/api/sessions/${storySession.json.session.id}/answers`, {
        method: 'POST',
        cookie: relogin.cookie,
        body: { cardId: card.id, answerKey: card.options?.[0] ?? 'benar' },
      });
      assert.equal(answer.status, 200);
    }
    const storyCompleted = await request(`/api/sessions/${storySession.json.session.id}/complete`, {
      method: 'POST',
      cookie: relogin.cookie,
      body: {},
    });
    assert.equal(storyCompleted.status, 200);

    const storiesAfter = await request(`/api/children/${child.id}/stories`, { cookie: relogin.cookie });
    assert.equal(storiesAfter.json.stories.find((story) => story.id === 'cerita-01').completed, true);
  } finally {
    await app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Kuis harian: tanggal berbeda menghasilkan soal berbeda', () => {
  const db = openDatabase(':memory:');
  try {
    const user = createUser(db, {
      email: 'harian@example.com',
      displayName: 'Uji Harian',
      password: 'password123',
    });
    const child = createChild(db, user.id, { name: 'Harian', ageMonths: 72 });
    const day1 = createDailyQuiz(db, user.id, child.id, '2026-12-10');
    const day2 = createDailyQuiz(db, user.id, child.id, '2026-12-11');
    assert.equal(child.languageMode, 'id');
    assert.equal(day1.cards.length, 10);
    assert.equal(day2.cards.length, 10);
    assert.equal(day1.cards.every((card) => card.id.startsWith('MAT-')), true);
    assert.notDeepEqual(
      day1.cards.map((card) => card.id),
      day2.cards.map((card) => card.id),
    );

    const englishChild = createChild(db, user.id, { name: 'English', ageMonths: 72, languageMode: 'en' });
    assert.equal(englishChild.languageMode, 'en');
    const englishDaily = createDailyQuiz(db, user.id, englishChild.id, '2026-12-10');
    assert.equal(englishDaily.cards.length, 10);
    assert.equal(englishDaily.cards.every((card) => card.audioUrl?.startsWith('/audio/cards-en/')), true);
    assert.equal(
      db.prepare('SELECT question_en FROM cards WHERE id = ?').get('MAT-001').question_en.includes('apple'),
      true,
    );
    assert.equal(db.prepare('SELECT question_en FROM cards WHERE id = ?').get('LOG-001').question_en, null);

    const lockedStory = createStorySession(db, user.id, child.id, 'cerita-01');
    assert.equal(lockedStory.locked, true);
    assert.equal(lockedStory.session, null);
    assert.equal(lockedStory.reason, 'entitlement_required');

    const mathCards = getCards(db, { categoryId: 'matematika' });
    assert.equal(mathCards.length, 100);
    assert.equal(mathCards.every((card) => !card.story_id), true);
    assert.equal(getCardById(db, 'CER-001').narration_text.includes('Sinta'), true);

    const regularSession = createSession(db, user.id, child.id, 'matematika');
    assert.equal(regularSession.cards.length, 10);
    assert.equal(regularSession.cards.some((card) => card.id === 'MAT-015'), false);
    assert.throws(
      () => completeSession(db, user.id, regularSession.session.id),
      (error) => error.status === 400,
    );
    assert.throws(
      () => answerSession(db, user.id, regularSession.session.id, { cardId: 'MAT-015', answerKey: 'apel:1' }),
      (error) => error.status === 400,
    );

    const purchase = createPurchase(db, {
      userId: user.id,
      provider: 'midtrans',
      providerTransactionId: 'DY-AUDIT-1',
      amountIdr: 29000,
    });
    const paid = applyPurchaseWebhook(db, purchase, { transaction_status: 'settlement' }, 'paid');
    assert.equal(paid.status, 'paid');
    assert.equal(hasEntitlement(db, user.id), true);
    const regressed = applyPurchaseWebhook(db, paid, { transaction_status: 'pending' }, 'pending');
    assert.equal(regressed.status, 'paid');
    assert.equal(hasEntitlement(db, user.id), true);
    const refunded = applyPurchaseWebhook(db, regressed, { transaction_status: 'refund' }, 'refunded');
    assert.equal(refunded.status, 'refunded');
    assert.equal(hasEntitlement(db, user.id), false);
    const resurrected = applyPurchaseWebhook(db, refunded, { transaction_status: 'settlement' }, 'paid');
    assert.equal(resurrected.status, 'refunded');
  } finally {
    db.close();
  }
});
