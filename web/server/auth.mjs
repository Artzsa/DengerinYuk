import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

export const LOGIN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const PIN_UNLOCK_TTL_MS = 10 * 60 * 1000;

export function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const digest = crypto.scryptSync(secret, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return ['scrypt', SCRYPT_N, SCRYPT_R, SCRYPT_P, salt.toString('base64url'), digest.toString('base64url')].join('$');
}

export async function verifySecret(secret, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  try {
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = Buffer.from(parts[4], 'base64url');
    const expected = Buffer.from(parts[5], 'base64url');
    if (expected.length === 0) return false;
    const actual = await scryptAsync(secret, salt, expected.length, {
      N,
      r,
      p,
      maxmem: 64 * 1024 * 1024,
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(db, { userId, kind, ttlMs }) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  db.prepare(
    `INSERT INTO auth_sessions (id, user_id, kind, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(crypto.randomUUID(), userId, kind, hashToken(token), expiresAt.toISOString(), now.toISOString());
  return { token, expiresAt };
}

export function getSessionUser(db, token, kind) {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.password_hash, u.parent_pin_hash, u.role,
              s.expires_at AS session_expires_at
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.kind = ?`,
    )
    .get(tokenHash, kind);

  if (!row) return null;
  if (new Date(row.session_expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row;
}

export function deleteUserSessions(db, userId, kind) {
  db.prepare('DELETE FROM auth_sessions WHERE user_id = ? AND kind = ?').run(userId, kind);
}

export function deleteSession(db, token, kind) {
  if (!token) return;
  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ? AND kind = ?').run(hashToken(token), kind);
}
