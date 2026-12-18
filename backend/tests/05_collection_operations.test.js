// Hector - collection scheduling, tracking, status history and schedule notifications
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, closePool } = require('./helpers');
const pool = require('../config/db'); // loaded AFTER helpers so it uses the test database

let t; let admin; let collector; let collector2; let resident; let collectorId; let collector2Id;
before(async () => {
  t = await startApp();
  admin = await t.login('admin@ecosync.demo');
  collector = await t.login('collector@ecosync.demo');
  collector2 = await t.login('collector2@ecosync.demo');
  resident = await t.login('resident@ecosync.demo');
  collectorId = (await pool.query(`SELECT id FROM users WHERE email='collector@ecosync.demo'`)).rows[0].id;
  collector2Id = (await pool.query(`SELECT id FROM users WHERE email='collector2@ecosync.demo'`)).rows[0].id;
});
after(async () => { await t.stop(); await closePool(); });

const pad = (n) => String(n).padStart(2, '0');
function nextDate(dayName) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const d = new Date();
  while (days[d.getDay()] !== dayName) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe('Collection schedule CRUD', () => {
  let id;
  test('admin creates schedule; collector and barangay residents are notified', async () => {
    const before = (await t.api('GET', '/api/notifications/mine', { token: resident })).data.unread;
    const r = await t.api('POST', '/api/schedules', { token: admin, body: {
      route_name: 'Test Route Sunday', collection_day: 'Sunday', collection_time: '07:30', barangay_id: 1, assigned_collector_id: collectorId, notes: 'Test'
    } });
    assert.equal(r.status, 201);
    assert.equal(r.data.schedule.collector_name, 'Rico Santos');
    id = r.data.schedule.id;
    const after = await t.api('GET', '/api/notifications/mine', { token: resident });
    assert.equal(after.data.unread, before + 1);
    assert.ok(after.data.items[0].message.includes('7:30 AM'));
    const col = await t.api('GET', '/api/notifications/mine', { token: collector });
    assert.equal(col.data.items[0].type, 'schedule_assigned');
  });
  test('assigning a non-collector -> 400', async () => {
    const res = (await pool.query(`SELECT id FROM users WHERE email='resident@ecosync.demo'`)).rows[0].id;
    const r = await t.api('POST', '/api/schedules', { token: admin, body: { route_name: 'Bad', collection_day: 'Monday', collection_time: '07:00', barangay_id: 1, assigned_collector_id: res } });
    assert.equal(r.status, 400);
  });
  test('invalid day and time -> 400', async () => {
    const r = await t.api('POST', '/api/schedules', { token: admin, body: { route_name: 'Bad', collection_day: 'Funday', collection_time: '25:00', barangay_id: 1, assigned_collector_id: collectorId } });
    assert.equal(r.status, 400);
  });
  test('update and read', async () => {
    const r = await t.api('PUT', `/api/schedules/${id}`, { token: admin, body: { route_name: 'Test Route Sunday v2', collection_day: 'Sunday', collection_time: '08:00', barangay_id: 1, assigned_collector_id: collectorId } });
    assert.equal(r.status, 200);
    assert.equal(r.data.schedule.collection_time, '08:00:00');
  });
  test('role-based visibility', async () => {
    const c = await t.api('GET', '/api/schedules', { token: collector });
    assert.ok(c.data.every((s) => s.assigned_collector_id === collectorId));
    const res = await t.api('GET', '/api/schedules', { token: resident });
    assert.ok(res.data.length > 0 && res.data.every((s) => s.barangay_id === 1));
    assert.equal((await t.api('GET', `/api/schedules/${id}`, { token: collector2 })).status, 403);
  });
  test('delete', async () => {
    assert.equal((await t.api('DELETE', `/api/schedules/${id}`, { token: admin })).status, 200);
    assert.equal((await t.api('GET', `/api/schedules/${id}`, { token: admin })).status, 404);
  });
});

describe('Collection tracking', () => {
  let trackId; let scheduleId; let date;
  test('generate pending records for every schedule on a date', async () => {
    date = nextDate('Monday');
    const r = await t.api('POST', '/api/tracking/generate', { token: admin, body: { date } });
    assert.equal(r.status, 201);
    assert.equal(r.data.day, 'Monday');
    assert.ok(r.data.created >= 1);
    const again = await t.api('POST', '/api/tracking/generate', { token: admin, body: { date } });
    assert.equal(again.data.created, 0, 'no duplicates');
  });
  test('collector sees own records for that date', async () => {
    const r = await t.api('GET', `/api/tracking?date=${date}`, { token: collector });
    assert.equal(r.status, 200);
    assert.ok(r.data.length >= 1);
    assert.ok(r.data.every((x) => x.collector_id === collectorId && x.status === 'pending'));
    trackId = r.data[0].id; scheduleId = r.data[0].schedule_id;
  });
  test('duplicate tracking for same schedule and date -> 409', async () => {
    const r = await t.api('POST', '/api/tracking', { token: admin, body: { schedule_id: scheduleId, collection_date: date } });
    assert.equal(r.status, 409);
  });
  test('collector cannot skip from pending to collected', async () => {
    const r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: collector, body: { status: 'collected' } });
    assert.equal(r.status, 409);
    assert.deepEqual(r.data.allowed_next, ['ongoing']);
  });
  test('another collector cannot update it', async () => {
    const r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: collector2, body: { status: 'ongoing' } });
    assert.equal(r.status, 403);
  });
  test('pending -> ongoing -> collected, residents notified, history recorded', async () => {
    const before = (await t.api('GET', '/api/notifications/mine', { token: resident })).data.total;
    let r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: collector, body: { status: 'ongoing', remarks: 'Truck on the way' } });
    assert.equal(r.status, 200);
    assert.ok(r.data.tracking.started_at);
    r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: collector, body: { status: 'collected', remarks: 'Done' } });
    assert.equal(r.status, 200);
    assert.ok(r.data.tracking.completed_at);
    r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: collector, body: { status: 'pending' } });
    assert.equal(r.status, 409, 'collector cannot go backwards');
    const h = await t.api('GET', `/api/tracking/${trackId}`, { token: collector });
    assert.deepEqual(h.data.history.map((x) => x.new_status), ['pending', 'ongoing', 'collected']);
    const tr = await t.api('GET', `/api/tracking/${trackId}`, { token: admin });
    const residentsBarangay = tr.data.barangay_id;
    if (residentsBarangay === 1) {
      const after = (await t.api('GET', '/api/notifications/mine', { token: resident })).data.total;
      assert.equal(after, before + 2);
    }
  });
  test('admin may correct a status (e.g. back to ongoing)', async () => {
    const r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: admin, body: { status: 'ongoing', remarks: 'Correction: not finished' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.tracking.completed_at, null);
  });
  test('collector creates tracking for own schedule only', async () => {
    const own = await t.api('GET', '/api/schedules', { token: collector });
    const other = await t.api('GET', '/api/schedules', { token: collector2 });
    const r1 = await t.api('POST', '/api/tracking', { token: collector, body: { schedule_id: own.data[0].id, collection_date: '2027-01-02' } });
    assert.equal(r1.status, 201, JSON.stringify(r1.data));
    const r2 = await t.api('POST', '/api/tracking', { token: collector, body: { schedule_id: other.data[0].id, collection_date: '2027-01-02' } });
    assert.equal(r2.status, 403);
  });
  test('resident sees own barangay tracking read-only', async () => {
    const r = await t.api('GET', '/api/tracking?limit=5', { token: resident });
    assert.equal(r.status, 200);
    assert.ok(r.data.every((x) => x.barangay_id === 1));
  });
  test('invalid status value -> 400', async () => {
    const r = await t.api('PATCH', `/api/tracking/${trackId}/status`, { token: admin, body: { status: 'missing' } });
    assert.equal(r.status, 400);
  });
  test('admin deletes a tracking record', async () => {
    assert.equal((await t.api('DELETE', `/api/tracking/${trackId}`, { token: admin })).status, 200);
    assert.equal(collector2Id > 0, true);
  });
});
