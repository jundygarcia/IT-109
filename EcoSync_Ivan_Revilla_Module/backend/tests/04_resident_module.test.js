// Ivan Revilla - illegal dumping reports, photo uploads, maps/geocoding, segregation logs
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startApp, closePool, PNG_1PX } = require('./helpers');

let t; let admin; let resident; let other; let collector;
before(async () => {
  t = await startApp();
  admin = await t.login('admin@ecosync.demo');
  resident = await t.login('resident@ecosync.demo');     // barangay 1
  other = await t.login('resident2@ecosync.demo');       // barangay 2
  collector = await t.login('collector@ecosync.demo');   // serves barangays 1 and 2
});
after(async () => { await t.stop(); await closePool(); });

function reportForm(fields, file) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, String(v));
  if (file) f.append('photo', new Blob([file.data], { type: file.type }), file.name);
  return f;
}
const valid = {
  title: 'Garbage near the chapel', description: 'Several sacks of mixed garbage left near the chapel wall.',
  latitude: 14.6012, longitude: 120.9841, address: 'Chapel road', barangay_id: 1
};

describe('Illegal dumping report CRUD with photo', () => {
  let id; let photoUrl;
  test('resident submits report with GPS coordinates and a photo', async () => {
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid, { data: PNG_1PX, type: 'image/png', name: 'pic.png' }) });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.report.status, 'pending');
    assert.equal(r.data.report.latitude, 14.6012);
    assert.match(r.data.report.photo_url, /^\/uploads\/reports\/[a-f0-9]{32}\.png$/);
    id = r.data.report.id; photoUrl = r.data.report.photo_url;
    const img = await fetch(t.base + photoUrl);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
  });

  test('history starts with "pending"', async () => {
    const r = await t.api('GET', `/api/reports/${id}`, { token: resident });
    assert.equal(r.status, 200);
    assert.equal(r.data.history.length, 1);
    assert.equal(r.data.history[0].new_status, 'pending');
  });

  test('admins are notified in-app about the new report', async () => {
    const r = await t.api('GET', '/api/notifications/mine', { token: admin });
    assert.ok(r.data.items.some((n) => n.type === 'report_submitted' && n.message.includes('Garbage near the chapel')));
  });

  test('report without photo is allowed; barangay defaults to resident barangay', async () => {
    const { barangay_id, ...rest } = valid;
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm(rest) });
    assert.equal(r.status, 201);
    assert.equal(r.data.report.barangay_id, 1);
    assert.equal(r.data.report.photo_url, null);
  });

  test('invalid coordinates -> 400', async () => {
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm({ ...valid, latitude: 95, longitude: 200 }) });
    assert.equal(r.status, 400);
    const paths = r.data.errors.map((e) => e.path);
    assert.ok(paths.includes('latitude') && paths.includes('longitude'));
  });

  test('missing description -> 400', async () => {
    const { description, ...rest } = valid;
    assert.equal((await t.api('POST', '/api/reports', { token: resident, form: reportForm(rest) })).status, 400);
  });

  test('unsafe upload: text file pretending to be PNG -> 400 and not saved', async () => {
    const before = fs.readdirSync(path.join(__dirname, '..', 'uploads', 'reports')).length;
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid, { data: Buffer.from('<script>alert(1)</script>'), type: 'image/png', name: 'evil.png' }) });
    assert.equal(r.status, 400);
    await new Promise((res) => setTimeout(res, 100));
    assert.equal(fs.readdirSync(path.join(__dirname, '..', 'uploads', 'reports')).length, before);
  });

  test('unsafe upload: HTML / executable type -> 400', async () => {
    const r1 = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid, { data: Buffer.from('<html>'), type: 'text/html', name: 'x.html' }) });
    assert.equal(r1.status, 400);
    const r2 = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid, { data: Buffer.from('MZ'), type: 'application/x-msdownload', name: 'x.exe' }) });
    assert.equal(r2.status, 400);
  });

  test('file larger than the limit -> 413', async () => {
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(6 * 1024 * 1024)]);
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid, { data: big, type: 'image/png', name: 'big.png' }) });
    assert.equal(r.status, 413);
  });

  test('owner edits while pending (replacing the photo)', async () => {
    const r = await t.api('PUT', `/api/reports/${id}`, { token: resident, form: reportForm({ title: 'Garbage near the chapel (updated)' }, { data: PNG_1PX, type: 'image/png', name: 'p2.png' }) });
    assert.equal(r.status, 200);
    assert.equal(r.data.report.title, 'Garbage near the chapel (updated)');
    assert.notEqual(r.data.report.photo_url, photoUrl);
    assert.equal((await fetch(t.base + photoUrl)).status, 404, 'old photo removed');
  });

  test('another resident cannot view, edit or delete it', async () => {
    assert.equal((await t.api('GET', `/api/reports/${id}`, { token: other })).status, 403);
    assert.equal((await t.api('PUT', `/api/reports/${id}`, { token: other, form: reportForm({ title: 'hacked title' }) })).status, 403);
    assert.equal((await t.api('DELETE', `/api/reports/${id}`, { token: other })).status, 403);
  });

  test('resident list only shows own reports, with search and pagination', async () => {
    const r = await t.api('GET', '/api/reports?search=chapel&limit=1', { token: resident });
    assert.equal(r.status, 200);
    assert.equal(r.data.items.length, 1);
    assert.ok(r.data.total >= 2);
    const all = await t.api('GET', '/api/reports?limit=100', { token: resident });
    assert.ok(all.data.items.every((x) => x.resident_name === 'Maria Dela Cruz'));
  });

  test('collector sees reports in served barangays only', async () => {
    const r = await t.api('GET', '/api/reports?limit=100', { token: collector });
    assert.equal(r.status, 200);
    assert.ok(r.data.items.length > 0);
    assert.ok(r.data.items.every((x) => [1, 2].includes(x.barangay_id)));
  });

  test('community map markers do not reveal who reported', async () => {
    const r = await t.api('GET', '/api/reports/map', { token: other });
    assert.equal(r.status, 200);
    assert.ok(r.data.length > 5);
    assert.ok(r.data.every((m) => m.resident_name === undefined && m.resident_id === undefined));
  });

  test('admin moves the report through the workflow; invalid jumps are refused', async () => {
    let r = await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'under_review', remarks: 'Checking' } });
    assert.equal(r.status, 200);
    r = await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'under_review' } });
    assert.equal(r.status, 409, 'same status twice');
    r = await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'flying' } });
    assert.equal(r.status, 400);
    r = await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'resolved', remarks: 'Cleared' } });
    assert.equal(r.status, 200);
    assert.ok(r.data.report.resolved_at);
    r = await t.api('PATCH', `/api/reports/${id}/status`, { token: admin, body: { status: 'pending' } });
    assert.equal(r.status, 409, 'resolved cannot go back to pending');
    const h = await t.api('GET', `/api/reports/${id}`, { token: resident });
    assert.deepEqual(h.data.history.map((x) => x.new_status), ['pending', 'under_review', 'resolved']);
  });

  test('owner cannot edit or delete after review started', async () => {
    assert.equal((await t.api('PUT', `/api/reports/${id}`, { token: resident, form: reportForm({ title: 'Too late' }) })).status, 409);
    assert.equal((await t.api('DELETE', `/api/reports/${id}`, { token: resident })).status, 409);
  });

  test('admin can delete; owner can delete pending report', async () => {
    assert.equal((await t.api('DELETE', `/api/reports/${id}`, { token: admin })).status, 200);
    const mine = await t.api('POST', '/api/reports', { token: resident, form: reportForm(valid) });
    assert.equal((await t.api('DELETE', `/api/reports/${mine.data.report.id}`, { token: resident })).status, 200);
    assert.equal((await t.api('GET', `/api/reports/${mine.data.report.id}`, { token: resident })).status, 404);
  });

  test('HTML in text is stored as text (rendered safely by the frontend)', async () => {
    const r = await t.api('POST', '/api/reports', { token: resident, form: reportForm({ ...valid, title: '<img src=x onerror=alert(1)>' }) });
    assert.equal(r.status, 201);
    assert.equal(r.data.report.title, '<img src=x onerror=alert(1)>');
  });
});

describe('Geocoding proxy (mock adapter in tests)', () => {
  test('search and reverse geocode', async () => {
    const s = await t.api('GET', '/api/geo/search?q=' + encodeURIComponent('Rizal Park'), { token: resident });
    assert.equal(s.status, 200);
    assert.ok(Array.isArray(s.data) && s.data[0].lat);
    const r = await t.api('GET', '/api/geo/reverse?lat=14.6&lng=120.98', { token: resident });
    assert.equal(r.status, 200);
    assert.match(r.data.display_name, /14\.60000/);
  });
  test('validation and login required', async () => {
    assert.equal((await t.api('GET', '/api/geo/reverse?lat=91&lng=0', { token: resident })).status, 400);
    assert.equal((await t.api('GET', '/api/geo/search?q=ab', { token: resident })).status, 400);
    assert.equal((await t.api('GET', '/api/geo/search?q=abcd')).status, 401);
  });
});

describe('Waste segregation monitoring CRUD', () => {
  let id;
  const log = { household_or_area: 'Test household', compliance_status: 'compliant', biodegradable_kg: 2.5, recyclable_kg: 1, residual_kg: 0.5, log_date: '2026-01-15' };
  test('resident creates household log (barangay forced to own)', async () => {
    const r = await t.api('POST', '/api/segregation', { token: resident, body: { ...log, barangay_id: 3, log_type: 'area' } });
    assert.equal(r.status, 201);
    assert.equal(r.data.log.barangay_id, 1);
    assert.equal(r.data.log.log_type, 'household');
    assert.equal(r.data.log.total_kg, 4);
    id = r.data.log.id;
  });
  test('duplicate same household + date -> 409', async () => {
    assert.equal((await t.api('POST', '/api/segregation', { token: resident, body: log })).status, 409);
  });
  test('negative weight, bad status, future date -> 400', async () => {
    const r = await t.api('POST', '/api/segregation', { token: resident, body: { household_or_area: 'X house', compliance_status: 'maybe', residual_kg: -1, log_date: '2999-01-01' } });
    assert.equal(r.status, 400);
    const p = r.data.errors.map((e) => e.path);
    assert.ok(p.includes('compliance_status') && p.includes('residual_kg') && p.includes('log_date'));
  });
  test('list with compliance summary', async () => {
    const r = await t.api('GET', '/api/segregation?limit=5', { token: resident });
    assert.equal(r.status, 200);
    assert.ok(r.data.summary.total >= 1);
    assert.ok(r.data.items.every((x) => x.logged_by_name === 'Maria Dela Cruz'));
  });
  test('update own log', async () => {
    const r = await t.api('PUT', `/api/segregation/${id}`, { token: resident, body: { compliance_status: 'partially_compliant', notes: 'Some plastic mixed in' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.log.compliance_status, 'partially_compliant');
  });
  test('other resident cannot read, edit or delete it', async () => {
    assert.equal((await t.api('GET', `/api/segregation/${id}`, { token: other })).status, 403);
    assert.equal((await t.api('PUT', `/api/segregation/${id}`, { token: other, body: { notes: 'x' } })).status, 403);
    assert.equal((await t.api('DELETE', `/api/segregation/${id}`, { token: other })).status, 403);
  });
  test('collector can read but not edit a resident log in served barangay', async () => {
    assert.equal((await t.api('GET', `/api/segregation/${id}`, { token: collector })).status, 200);
    assert.equal((await t.api('PUT', `/api/segregation/${id}`, { token: collector, body: { notes: 'x' } })).status, 403);
  });
  test('collector creates an area log', async () => {
    const r = await t.api('POST', '/api/segregation', { token: collector, body: { household_or_area: 'Purok 9', log_type: 'area', barangay_id: 2, compliance_status: 'non_compliant', residual_kg: 12 } });
    assert.equal(r.status, 201);
    assert.equal(r.data.log.log_type, 'area');
  });
  test('admin filters by barangay and compliance, then deletes', async () => {
    const r = await t.api('GET', '/api/segregation?barangay_id=1&compliance_status=partially_compliant', { token: admin });
    assert.ok(r.data.items.every((x) => x.barangay_id === 1 && x.compliance_status === 'partially_compliant'));
    assert.equal((await t.api('DELETE', `/api/segregation/${id}`, { token: admin })).status, 200);
  });
});
