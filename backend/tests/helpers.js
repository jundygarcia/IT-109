/*
 * Test helpers - the automated tests run against a SEPARATE, disposable
 * PostgreSQL database (default name: ecosync_test). That database is wiped
 * and rebuilt from database/schema.sql + database/seed.sql before each test
 * file. The tests refuse to run if the database name does not end in "_test",
 * so your real "ecosync" database can never be touched by them.
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

process.env.DB_NAME = process.env.TEST_DB_NAME || 'ecosync_test';
process.env.JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
  ? process.env.JWT_SECRET : 'test-only-secret-0123456789-abcdefghijklmnopqrstuvwxyz';
process.env.EMAIL_TRANSPORT = 'json';   // local adapter: builds e-mails, never sends them
process.env.GEOCODER = 'mock';          // no calls to OpenStreetMap during tests
process.env.API_RATE_LIMIT_MAX = '100000';

if (!/_test$/.test(process.env.DB_NAME)) {
  throw new Error('Refusing to run tests: DB_NAME must end with _test');
}
if (require.cache[require.resolve('../config/db')]) {
  throw new Error('tests/helpers.js must be required before config/db.js');
}

const { Client } = require('pg');
const DB = path.join(__dirname, '..', '..', 'database');
const PASSWORD = 'EcoSync@2026';

async function resetDatabase() {
  const cfg = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  };
  const admin = new Client({ ...cfg, database: 'postgres' });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [process.env.DB_NAME]);
  if (!exists.rows.length) await admin.query(`CREATE DATABASE "${process.env.DB_NAME}"`);
  await admin.end();

  const c = new Client({ ...cfg, database: process.env.DB_NAME });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await c.query(fs.readFileSync(path.join(DB, 'schema.sql'), 'utf8'));
  await c.query(fs.readFileSync(path.join(DB, 'seed.sql'), 'utf8'));
  await c.end();
}

async function startApp(options) {
  await resetDatabase();
  // Safety check: the application's own connection pool must point at the test database
  const check = await require('../config/db').query('SELECT current_database() AS db');
  if (!/_test$/.test(check.rows[0].db)) throw new Error('Test pool is connected to ' + check.rows[0].db);
  const createApp = require('../app');
  const app = createApp(options || { authLimit: 1000 });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function api(method, url, { token, body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (form) payload = form;
    else if (body !== undefined && method !== 'GET') { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers, body: payload });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  async function login(email, password = PASSWORD) {
    const r = await api('POST', '/api/auth/login', { body: { email, password } });
    if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data.token;
  }

  async function stop() {
    await require('../services/notificationService').flush();
    await new Promise((r) => server.close(r));
  }

  return { api, login, stop, base };
}

async function closePool() {
  await require('../services/notificationService').flush();
  await require('../config/db').end();
}

// Smallest valid PNG (1x1 pixel)
const PNG_1PX = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
  '1f15c4890000000d49444154789c6360f8cfc0f01f0005000201e5273de80000000049454e44ae426082', 'hex'
);

module.exports = { startApp, closePool, resetDatabase, PNG_1PX, PASSWORD };
