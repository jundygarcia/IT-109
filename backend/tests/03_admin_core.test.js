// Jundy Tautjo - user management, barangay management, analytics
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, closePool } = require('./helpers');
const pool = require('../config/db'); // loaded AFTER helpers so it uses the test database

let t; let admin;
before(async () => { t = await startApp(); admin = await t.login('admin@ecosync.demo'); });
after(async () => { await t.stop(); await closePool(); });

describe('User management CRUD', () => {
  let id;
  test('create collector', async () => {
    const r = await t.api('POST', '/api/users', { token: admin, body: {
      full_name: 'New Collector', email: 'new.collector@example.com', password: 'Collect123', role: 'collector', barangay_id: 2, phone: '0917 555 1234'
    } });
    assert.equal(r.status, 201);
    assert.equal(r.data.role, 'collector');
    id = r.data.id;
  });
  test('invalid role -> 400', async () => {
    const r = await t.api('POST', '/api/users', { token: admin, body: { full_name: 'X Y', email: 'x@example.com', password: 'Abcdef12', role: 'superuser' } });
    assert.equal(r.status, 400);
  });
  test('list with search, role filter and pagination', async () => {
    const r = await t.api('GET', '/api/users?role=collector&search=collector&page=1&limit=2', { token: admin });
    assert.equal(r.status, 200);
    assert.ok(r.data.items.length <= 2);
    assert.ok(r.data.total >= 3);
    assert.ok(r.data.items.every((u) => u.role === 'collector'));
    assert.ok(r.data.items.every((u) => u.password_hash === undefined));
  });
  test('read one', async () => {
    const r = await t.api('GET', `/api/users/${id}`, { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.data.barangay_name, 'Malinis (Demo)');
  });
  test('update name, role and reset password', async () => {
    const r = await t.api('PUT', `/api/users/${id}`, { token: admin, body: { full_name: 'Renamed Collector', role: 'resident', password: 'Changed123' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.full_name, 'Renamed Collector');
    assert.equal(r.data.role, 'resident');
    await t.login('new.collector@example.com', 'Changed123');
  });
  test('deactivate then activate', async () => {
    let r = await t.api('PATCH', `/api/users/${id}/status`, { token: admin, body: { is_active: false } });
    assert.equal(r.data.user.is_active, false);
    r = await t.api('PATCH', `/api/users/${id}/status`, { token: admin, body: { is_active: true } });
    assert.equal(r.data.user.is_active, true);
  });
  test('delete user without records', async () => {
    assert.equal((await t.api('DELETE', `/api/users/${id}`, { token: admin })).status, 200);
    assert.equal((await t.api('GET', `/api/users/${id}`, { token: admin })).status, 404);
  });
  test('delete user with records -> 409 (deactivate instead)', async () => {
    const u = await pool.query(`SELECT id FROM users WHERE email = 'resident@ecosync.demo'`);
    const r = await t.api('DELETE', `/api/users/${u.rows[0].id}`, { token: admin });
    assert.equal(r.status, 409);
  });
});

describe('Barangay management CRUD', () => {
  let id;
  test('public list works without login (registration dropdown)', async () => {
    const r = await t.api('GET', '/api/barangays');
    assert.equal(r.status, 200);
    assert.ok(r.data.length >= 4);
  });
  test('create with map centre', async () => {
    const r = await t.api('POST', '/api/barangays', { token: admin, body: { name: 'Test Barangay', center_lat: 14.6, center_lng: 120.98 } });
    assert.equal(r.status, 201);
    assert.equal(r.data.center_lat, 14.6);
    id = r.data.id;
  });
  test('duplicate name -> 409', async () => {
    assert.equal((await t.api('POST', '/api/barangays', { token: admin, body: { name: 'Test Barangay' } })).status, 409);
  });
  test('invalid latitude -> 400', async () => {
    assert.equal((await t.api('POST', '/api/barangays', { token: admin, body: { name: 'Bad', center_lat: 123 } })).status, 400);
  });
  test('update', async () => {
    const r = await t.api('PUT', `/api/barangays/${id}`, { token: admin, body: { name: 'Test Barangay Renamed' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.name, 'Test Barangay Renamed');
    assert.equal(r.data.center_lat, 14.6, 'coordinates kept when not sent');
  });
  test('delete unused', async () => {
    assert.equal((await t.api('DELETE', `/api/barangays/${id}`, { token: admin })).status, 200);
  });
  test('delete barangay in use -> 409', async () => {
    assert.equal((await t.api('DELETE', '/api/barangays/1', { token: admin })).status, 409);
  });
});

describe('Analytics are calculated from the database', () => {
  test('summary numbers match direct SQL counts', async () => {
    const r = await t.api('GET', '/api/analytics/summary', { token: admin });
    assert.equal(r.status, 200);
    const q = async (sql) => (await pool.query(sql)).rows[0].n;
    assert.equal(r.data.totals.total_users, await q('SELECT COUNT(*)::int n FROM users'));
    assert.equal(r.data.totals.total_barangays, await q('SELECT COUNT(*)::int n FROM barangays'));
    assert.equal(r.data.reports.total, await q('SELECT COUNT(*)::int n FROM dumping_reports'));
    assert.equal(r.data.reports.pending, await q(`SELECT COUNT(*)::int n FROM dumping_reports WHERE status='pending'`));
    assert.equal(r.data.reports.resolved, await q(`SELECT COUNT(*)::int n FROM dumping_reports WHERE status='resolved'`));
    assert.equal(r.data.collection.collected, await q(`SELECT COUNT(*)::int n FROM collection_tracking WHERE status='collected'`));
    assert.equal(r.data.segregation.total, await q('SELECT COUNT(*)::int n FROM segregation_logs'));
    assert.equal(r.data.cleanup.attended, await q(`SELECT COUNT(*)::int n FROM cleanup_signups WHERE status='attended'`));
    assert.equal(r.data.trends.length, 6);
    assert.ok(r.data.hotspots.length > 0);
    const c = r.data.collection;
    assert.equal(c.completion_rate, Math.round((c.collected / c.total) * 1000) / 10);
  });

  test('barangay filter narrows the numbers', async () => {
    const all = await t.api('GET', '/api/analytics/summary', { token: admin });
    const one = await t.api('GET', '/api/analytics/summary?barangay_id=1', { token: admin });
    assert.equal(one.status, 200);
    assert.ok(one.data.reports.total < all.data.reports.total);
    assert.equal(one.data.reports_by_barangay.length, 1);
  });

  test('date range filter works and invalid date -> 400', async () => {
    const r = await t.api('GET', '/api/analytics/summary?from=2000-01-01&to=2000-01-31', { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.data.reports.total, 0);
    assert.equal((await t.api('GET', '/api/analytics/summary?from=yesterday', { token: admin })).status, 400);
  });
});
