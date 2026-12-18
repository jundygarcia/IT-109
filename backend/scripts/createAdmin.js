// npm run create-admin
// Creates (or resets) a real administrator account from ADMIN_EMAIL / ADMIN_PASSWORD in .env
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const bcrypt = require('bcrypt');
const pool = require('../config/db');

(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');
    process.exit(1);
  }
  if (ADMIN_PASSWORD.length < 8 || !/[A-Za-z]/.test(ADMIN_PASSWORD) || !/\d/.test(ADMIN_PASSWORD)) {
    console.error('ADMIN_PASSWORD must be at least 8 characters with letters and numbers');
    process.exit(1);
  }
  try {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ('System Admin', $1, $2, 'admin', TRUE)
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash, role = 'admin', is_active = TRUE`,
      [ADMIN_EMAIL.toLowerCase(), hash]
    );
    console.log('Admin ready:', ADMIN_EMAIL.toLowerCase());
    console.log('Tip: remove ADMIN_PASSWORD from .env now that the account exists.');
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  }
  await pool.end();
})();
