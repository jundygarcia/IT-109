// Whole-system workflows that cross all three members' modules,
// plus a persistence check that restarts the real server process.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { startApp, closePool, PNG_1PX } = require('./helpers');

let t; let admin; let resident; let collector;
before(async () => {
  t = await startApp();
  admin = await t.login('admin@ecosync.demo');
  resident = await t.login('resident@ecosync.demo');
  collector = await t.login('collector@ecosync.demo');
});
after(async () => { await t.stop(); await closePool(); });

describe('Workflow 1: dumping report from resident to analytics', () => {
  test('report -> admin review -> resolved -> resident notified -> analytics updated', async () => {
    const before = await t.api('GET', '/api/analytics/summary', { token: admin });

    // 1. Resident submits a report with photo and GPS
    const f = new FormData();
    Object.entries({ title: 'Workflow test dump', description: 'Mixed waste dumped beside the road.', latitude: 14.6015, longitude: 120.9835, barangay_id: 1 })
      .forEach(([k, v]) => f.append(k, String(v)));
    f.append('photo', new Blob([PNG_1PX], { type: 'image/png' }), 'x.png');
    const created = await t.api('POST', '/api/reports', { token: resident, form: f });
    assert.equal(created.status, 201);
    const id = created.data.report.id;

    // 2. Admin reviews it
    const list = await t.api('GET', '/api/reports?status=pending&search=Workflow', { token: admin });
    assert.ok(list.data.items.some((r) => r.id === id));

    // 3. Admin updates status twice
    assert.equal((await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'in_progress', remarks: 'Team sent' } })).status, 200);
    assert.equal((await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'resolved', remarks: 'Area cleaned' } })).status, 200);

    // 4. Resident receives in-app notifications
    const n = await t.api('GET', '/api/notifications/mine', { token: resident });
    const mine = n.data.items.filter((x) => x.type === 'report_status' && x.message.includes('Workflow test dump'));
    assert.equal(mine.length, 2);
    assert.match(mine[0].title, /resolved/);

    // 5. Analytics reflect the new data
    const afterRes = await t.api('GET', '/api/analytics/summary', { token: admin });
    assert.equal(afterRes.data.reports.total, before.data.reports.total + 1);
    assert.equal(afterRes.data.reports.resolved, before.data.reports.resolved + 1);
  });
});

describe('Workflow 2: garbage collection', () => {
  test('admin schedules -> collector starts and finishes -> residents told -> completion rate changes', async () => {
    const me = await t.api('GET', '/api/auth/me', { token: collector });
    const before = await t.api('GET', '/api/analytics/summary', { token: admin });
    const s = await t.api('POST', '/api/schedules', { token: admin, body: { route_name: 'Integration Route', collection_day: 'Monday', collection_time: '06:00', barangay_id: 1, assigned_collector_id: me.data.id } });
    assert.equal(s.status, 201);
    const tr = await t.api('POST', '/api/tracking', { token: collector, body: { schedule_id: s.data.schedule.id, collection_date: '2026-12-14' } });
    assert.equal(tr.status, 201);
    const id = tr.data.tracking.id;
    assert.equal((await t.api('PATCH', `/api/tracking/${id}/status`, { token: collector, body: { status: 'ongoing' } })).status, 200);
    assert.equal((await t.api('PATCH', `/api/tracking/${id}/status`, { token: collector, body: { status: 'collected' } })).status, 200);
    const n = await t.api('GET', '/api/notifications/mine', { token: resident });
    assert.ok(n.data.items.some((x) => x.title === 'Garbage collection completed'));
    const afterRes = await t.api('GET', '/api/analytics/summary', { token: admin });
    assert.equal(afterRes.data.collection.total, before.data.collection.total + 1);
    assert.equal(afterRes.data.collection.collected, before.data.collection.collected + 1);
  });
});

describe('Workflow 3: community cleanup', () => {
  test('admin creates event -> resident registers -> reminder -> attended -> participation analytics', async () => {
    const before = await t.api('GET', '/api/analytics/summary', { token: admin });
    const date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const e = await t.api('POST', '/api/cleanup-events', { token: admin, body: { title: 'Integration Cleanup', barangay_id: 1, event_date: date, start_time: '06:00', location: 'Creek' } });
    assert.equal(e.status, 201);
    const id = e.data.event.id;
    assert.equal((await t.api('POST', `/api/cleanup-signups/${id}/signup`, { token: resident })).status, 201);
    assert.equal((await t.api('POST', `/api/cleanup-events/${id}/remind`, { token: admin })).data.recipients, 1);
    const signups = await t.api('GET', `/api/cleanup-signups/${id}/signups`, { token: admin });
    await t.api('PATCH', `/api/cleanup-signups/${id}/signups/${signups.data[0].id}/attendance`, { token: admin, body: { status: 'attended' } });
    const n = await t.api('GET', '/api/notifications/mine', { token: resident });
    assert.ok(n.data.items.some((x) => x.type === 'cleanup_reminder'));
    const afterRes = await t.api('GET', '/api/analytics/summary', { token: admin });
    assert.equal(afterRes.data.cleanup.events, before.data.cleanup.events + 1);
    assert.equal(afterRes.data.cleanup.attended, before.data.cleanup.attended + 1);
  });
});

describe('Persistence across a real server restart', () => {
  function freePort() {
    return new Promise((resolve) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  }
  async function boot(port) {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('server did not start')), 10000);
      child.stdout.on('data', (d) => { if (String(d).includes('EcoSync running')) { clearTimeout(timer); resolve(); } });
      child.on('exit', (code) => reject(new Error('server exited ' + code)));
    });
    return child;
  }
  async function stopChild(child) {
    await new Promise((resolve) => { child.once('exit', resolve); child.kill('SIGTERM'); });
  }

  test('a barangay created before a restart is still there after it', async () => {
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    let child = await boot(port);
    const login = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@ecosync.demo', password: 'EcoSync@2026' }) })).json();
    const created = await fetch(base + '/api/barangays', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token }, body: JSON.stringify({ name: 'Persistence Check' }) });
    assert.equal(created.status, 201);
    await stopChild(child);

    child = await boot(port);
    const list = await (await fetch(base + '/api/barangays')).json();
    await stopChild(child);
    assert.ok(list.some((b) => b.name === 'Persistence Check'));
  });
});
