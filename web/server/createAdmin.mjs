import { openDatabase } from './db.mjs';
import { normalizeEmail, seedAdmin } from './store.mjs';

const email = normalizeEmail(process.env.ADMIN_EMAIL);
const password = process.env.ADMIN_PASSWORD;

if (!email || !password) {
  console.error('Setel ADMIN_EMAIL dan ADMIN_PASSWORD sebelum menjalankan perintah ini.');
  process.exitCode = 1;
} else if (password.length < 8) {
  console.error('ADMIN_PASSWORD minimal 8 karakter.');
  process.exitCode = 1;
} else {
  const db = openDatabase();
  try {
    const result = seedAdmin(db, {
      email,
      password,
      displayName: process.env.ADMIN_NAME || 'Administrator',
    });
    console.log(result.created ? `Akun admin dibuat: ${email}` : `Akun admin sudah ada: ${email}`);
  } finally {
    db.close();
  }
}
