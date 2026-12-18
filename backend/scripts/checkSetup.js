// npm run check - quick diagnosis for common setup problems
const fs = require('fs');
const path = require('path');

const ok = (m) => console.log('  [OK]   ' + m);
const bad = (m) => { console.log('  [FAIL] ' + m); process.exitCode = 1; };

(async () => {
  console.log('EcoSync setup check\n');
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 20) ok('Node.js ' + process.versions.node); else bad('Node.js 20 or newer is required (found ' + process.versions.node + ')');

  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) { bad('backend/.env not found - copy .env.example to .env'); return; }
  ok('backend/.env found');
  require('dotenv').config({ path: envPath, quiet: true });
  if ((process.env.JWT_SECRET || '').length >= 32) ok('JWT_SECRET is set'); else bad('JWT_SECRET must be at least 32 characters');
  if (fs.existsSync(path.join(__dirname, '..', 'node_modules'))) ok('Dependencies installed'); else bad('Run "npm install" in the backend folder');

  try {
    const { connect } = require('./sqlRunner');
    const c = await connect();
    ok(`Connected to PostgreSQL database "${process.env.DB_NAME}"`);
    const t = await c.query(`SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema='public'`);
    if (t.rows[0].n >= 12) ok(`${t.rows[0].n} tables found`); else bad('Tables missing - run "npm run db:setup"');
    const u = await c.query(`SELECT COUNT(*)::int AS n FROM users WHERE role='admin'`).catch(() => ({ rows: [{ n: 0 }] }));
    if (u.rows[0].n > 0) ok('At least one admin account exists'); else bad('No admin yet - run "npm run db:seed" or "npm run create-admin"');
    await c.end();
  } catch (err) {
    bad('Cannot connect to PostgreSQL: ' + err.message);
  }
  console.log('\nEmail transport:', process.env.EMAIL_TRANSPORT || 'disabled', '| Geocoder:', process.env.GEOCODER || 'nominatim');
})();
