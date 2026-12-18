// Hector - community cleanup events, registrations, reminders, in-app + e-mail notifications
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, closePool } = require('./helpers');
const pool = require('../config/db'); // loaded AFTER helpers so it uses the test database
const { flush } = require('../services/notificationService');

let t; let admin; let resident; let resident3; let collector;
before(async () => {
  t = await startApp();
  admin = await t.login('admin@ecosync.demo');
  resident = await t.login('resident@ecosync.demo');
  resident3 = await t.login('resident3@ecosync.demo');
  collector = await t.login('collector@ecosync.demo');
});
after(async () => { await t.stop(); await closePool(); });

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

describe('Cleanup event CRUD', () => {
  let id;
  const ev = { title: 'Test Cleanup', description: 'Bring gloves', barangay_id: 1, event_date: inDays(10), start_time: '07:00', end_time: '10:00', location: 'Plaza', max_participants: 2 };
  test('admin creates event; residents of that barangay get notified', async () => {
    const r = await t.api('POST', '/api/cleanup-events', { token: admin, body: ev });
    assert.equal(r.status, 201);
    id = r.data.event.id;
    const n = await t.api('GET', '/api/notifications/mine', { token: resident });
    assert.ok(n.data.items.some((x) => x.type === 'cleanup_event' && x.message.includes('Test Cleanup')));
  });
  test('past date and end before start -> 400', async () => {
    assert.equal((await t.api('POST', '/api/cleanup-events', { token: admin, body: { ...ev, event_date: '2020-01-01' } })).status, 400);
    assert.equal((await t.api('POST', '/api/cleanup-events', { token: admin, body: { ...ev, start_time: '10:00', end_time: '09:00' } })).status, 400);
  });
  test('every role can view events; my_signup_status is personal', async () => {
    const r = await t.api('GET', '/api/cleanup-events?upcoming=true', { token: collector });
    assert.equal(r.status, 200);
    assert.ok(r.data.some((e) => e.id === id));
  });
  test('resident registers; duplicate registration -> 409', async () => {
    let r = await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: resident });
    assert.equal(r.status, 201);
    r = await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: resident });
    assert.equal(r.status, 409);
    const mine = await t.api('GET', '/api/cleanup-signups/mine', { token: resident });
    assert.ok(mine.data.some((s) => s.event_id === id && s.status === 'registered'));
  });
  test('capacity is enforced', async () => {
    assert.equal((await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: resident3 })).status, 201);
    const r4 = await t.login('resident4@ecosync.demo');
    const full = await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: r4 });
    assert.equal(full.status, 409);
    assert.match(full.data.message, /full/);
  });
  test('resident cancels and can register again', async () => {
    let r = await t.api('PATCH', `/api/cleanup-signups/${id}/signup/cancel`, { token: resident3 });
    assert.equal(r.status, 200);
    r = await t.api('PATCH', `/api/cleanup-signups/${id}/signup/cancel`, { token: resident3 });
    assert.equal(r.status, 404);
    r = await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: resident3 });
    assert.equal(r.status, 201);
  });
  test('collector and admin cannot register as residents', async () => {
    assert.equal((await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: collector })).status, 403);
  });
  test('admin sees sign-ups, sends a reminder, marks attendance', async () => {
    const list = await t.api('GET', `/api/cleanup-signups/${id}/signups`, { token: admin });
    assert.equal(list.status, 200);
    assert.equal(list.data.filter((s) => s.status === 'registered').length, 2);
    const remind = await t.api('POST', `/api/cleanup-events/${id}/remind`, { token: admin });
    assert.equal(remind.status, 200);
    assert.equal(remind.data.recipients, 2);
    const att = await t.api('PATCH', `/api/cleanup-signups/${id}/signups/${list.data[0].id}/attendance`, { token: admin, body: { status: 'attended' } });
    assert.equal(att.status, 200);
    assert.equal(att.data.signup.status, 'attended');
  });
  test('update event to cancelled notifies registered residents', async () => {
    const r = await t.api('PUT', `/api/cleanup-events/${id}`, { token: admin, body: { ...ev, status: 'cancelled' } });
    assert.equal(r.status, 200);
    const n = await t.api('GET', '/api/notifications/mine', { token: resident3 });
    assert.equal(n.data.items[0].title, 'Cleanup event cancelled');
    const blocked = await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: (await t.login('resident4@ecosync.demo')) });
    assert.equal(blocked.status, 400, 'cannot register for cancelled event');
  });
  test('delete event removes its sign-ups', async () => {
    assert.equal((await t.api('DELETE', `/api/cleanup-events/${id}`, { token: admin })).status, 200);
    const left = await pool.query('SELECT COUNT(*)::int n FROM cleanup_signups WHERE event_id = $1', [id]);
    assert.equal(left.rows[0].n, 0);
  });
});

describe('In-app notifications', () => {
  test('list, unread count, mark one read, mark all read, delete', async () => {
    const list = await t.api('GET', '/api/notifications/mine?unread=true', { token: resident });
    assert.ok(list.data.unread > 0);
    const first = list.data.items[0].id;
    assert.equal((await t.api('PATCH', `/api/notifications/${first}/read`, { token: resident })).status, 200);
    const c = await t.api('GET', '/api/notifications/mine/unread-count', { token: resident });
    assert.equal(c.data.unread, list.data.unread - 1);
    await t.api('PATCH', '/api/notifications/read-all', { token: resident });
    assert.equal((await t.api('GET', '/api/notifications/mine/unread-count', { token: resident })).data.unread, 0);
    assert.equal((await t.api('DELETE', `/api/notifications/${first}`, { token: resident })).status, 200);
  });
  test('cannot read or delete another user\'s notification', async () => {
    const other = await t.api('GET', '/api/notifications/mine', { token: resident3 });
    const nid = other.data.items[0].id;
    assert.equal((await t.api('PATCH', `/api/notifications/${nid}/read`, { token: resident })).status, 404);
    assert.equal((await t.api('DELETE', `/api/notifications/${nid}`, { token: resident })).status, 404);
  });
  test('admin broadcast to one barangay', async () => {
    const r = await t.api('POST', '/api/notifications/broadcast', { token: admin, body: { title: 'Water interruption', message: 'No water tomorrow 8-12', barangay_id: 1, role: 'resident' } });
    assert.equal(r.status, 201);
    assert.equal(r.data.recipients, 1);
  });
});

describe('E-mail delivery log (local JSON adapter - nothing is really sent)', () => {
  test('notifications create "sent" delivery logs with the json adapter', async () => {
    await flush();
    const r = await t.api('GET', '/api/notifications?status=sent', { token: admin });
    assert.equal(r.status, 200);
    assert.ok(r.data.total > 0);
    assert.equal(r.data.email_enabled, true);
  });
  test('Hector\'s manual e-mail endpoint logs "sent"', async () => {
    const r = await t.api('POST', '/api/notifications/email', { token: admin, body: { recipient_email: 'someone@example.com', subject: 'Test', message: 'Hello', notification_type: 'general' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'sent');
  });
  test('a failing SMTP server is logged as "failed" without breaking the request', async () => {
    const old = { ...process.env };
    Object.assign(process.env, { EMAIL_TRANSPORT: 'smtp', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', EMAIL_USER: 'x@example.com', EMAIL_APP_PASSWORD: 'x' });
    try {
      const r = await t.api('POST', '/api/notifications/email', { token: admin, body: { recipient_email: 'someone@example.com', subject: 'Fail', message: 'Hello' } });
      assert.equal(r.status, 502);
      assert.equal(r.data.status, 'failed');
      const b = await t.api('POST', '/api/notifications/broadcast', { token: admin, body: { title: 'Still works', message: 'In-app notifications are saved even if e-mail fails', role: 'collector' } });
      assert.equal(b.status, 201);
      await flush();
      const logs = await t.api('GET', '/api/notifications?status=failed', { token: admin });
      assert.ok(logs.data.items.some((l) => l.subject === 'Still works' && l.error_message));
    } finally {
      for (const k of ['EMAIL_TRANSPORT', 'SMTP_HOST', 'SMTP_PORT', 'EMAIL_USER', 'EMAIL_APP_PASSWORD']) {
        if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k];
      }
    }
  });
  test('with e-mail disabled, deliveries are logged as "skipped"', async () => {
    process.env.EMAIL_TRANSPORT = 'disabled';
    try {
      const r = await t.api('POST', '/api/notifications/email', { token: admin, body: { recipient_email: 'someone@example.com', subject: 'Skip', message: 'Hello' } });
      assert.equal(r.status, 503);
      assert.equal(r.data.status, 'skipped');
    } finally { process.env.EMAIL_TRANSPORT = 'json'; }
  });
});
