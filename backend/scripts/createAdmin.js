require('dotenv').config({path:require('node:path').resolve(__dirname,'../.env'),quiet:true});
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
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ('System Admin', $1, $2, 'admin', TRUE)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [ADMIN_EMAIL.toLowerCase(), hash]
    );
    if (!result.rowCount) {
      const {rows:[existing]} = await pool.query('SELECT role,is_active,password_hash FROM users WHERE email=$1',[ADMIN_EMAIL.toLowerCase()]);
      if (existing?.role !== 'admin' || !existing.is_active || !await bcrypt.compare(ADMIN_PASSWORD,existing.password_hash)) {
        throw Object.assign(new Error(),{code:'ACCOUNT_CONFLICT'});
      }
    }
    console.log('Admin ready');
  } catch (err) {
    console.error('Failed:', err.code);
    process.exitCode = 1;
  }
  await pool.end();
})();