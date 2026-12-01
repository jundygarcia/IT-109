require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../config/db');

(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');
    process.exit(1);
  }
  try {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ('System Admin', $1, $2, 'admin', TRUE)
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             role = 'admin',
             is_active = TRUE`,
      [ADMIN_EMAIL.toLowerCase(), hash]
    );
    console.log('Admin ready:', ADMIN_EMAIL.toLowerCase());
  } catch (err) {
    console.error('Failed:', err.message);
  }
  process.exit(0);
})();