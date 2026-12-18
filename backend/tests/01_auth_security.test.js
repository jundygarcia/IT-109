// Jundy Tautjo - authentication, JWT, role-based access control and security tests
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startApp, closePool } = require('./helpers');

let t;
let admin; let resident; let collector;

before(async () => {
  t = await startApp({ authLimit: 1000 });
  admin = await t.login('admin@ecosync.demo');
  resident = await t.login('resident@ecosync.demo');
  collector = await t.login('collector@ecosync.demo');
});
after(async () => { await t.stop(); await closePool(); });

describe('Registration', () => {
  test('registers a new resident with a hashed password', async () => {
    const r = await t.api('POST', '/api/auth/register', {
      body: { full_name: 'Test Resident', email: 'New.Resident@Example.com', password: 'Secret123', barangay_id: 1 }
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.role, 'resident');
    assert.equal(r.data.email, 'new.resident@example.com');
    assert.equal(r.data.password_hash, undefined, 'hash must never be returned');
    const login = await t.api('POST', '/api/auth/login', { body: { email: 'new.resident@example.com', password: 'Secret123' } });
    assert.equal(login.status, 200);
  });

  test('cannot register as admin (role field is ignored)', async () => {
    const r = await t.api('POST', '/api/auth/register', {
      body: { full_name: 'Sneaky', email: 'sneaky@example.com', password: 'Secret123', barangay_id: 1, role: 'admin' }
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.role, 'resident');
  });

  test('rejects duplicate e-mail with 409', async () => {
    const r = await t.api('POST', '/api/auth/register', {
      body: { full_name: 'Dup', email: 'resident@ecosync.demo', password: 'Secret123', barangay_id: 1 }
    });
    assert.equal(r.status, 409);
  });

  test('rejects weak password, bad e-mail and missing barangay', async () => {
    const r = await t.api('POST', '/api/auth/register', {
      body: { full_name: 'X', email: 'not-an-email', password: 'short' }
    });
    assert.equal(r.status, 400);
    const fields = r.data.errors.map((e) => e.path);
    for (const f of ['full_name', 'email', 'password', 'barangay_id']) assert.ok(fields.includes(f), f);
  });

  test('rejects a barangay that does not exist', async () => {
    const r = await t.api('POST', '/api/auth/register', {
      body: { full_name: 'Ghost', email: 'ghost@example.com', password: 'Secret123', barangay_id: 9999 }
    });
    assert.equal(r.status, 400);
  });
});

describe('Login and JWT', () => {
  test('wrong password and unknown e-mail give the same 401 message', async () => {
    const a = await t.api('POST', '/api/auth/login', { body: { email: 'admin@ecosync.demo', password: 'Wrong1234' } });
    const b = await t.api('POST', '/api/auth/login', { body: { email: 'nobody@ecosync.demo', password: 'Wrong1234' } });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.data.message, b.data.message);
  });

  test('token is HS256 with an expiry and contains no password data', async () => {
    const decoded = jwt.decode(admin, { complete: true });
    assert.equal(decoded.header.alg, 'HS256');
    assert.ok(decoded.payload.exp > decoded.payload.iat);
    assert.deepEqual(Object.keys(decoded.payload).sort(), ['exp', 'iat', 'id', 'role']);
  });

  test('missing token -> 401', async () => {
    const r = await t.api('GET', '/api/auth/me');
    assert.equal(r.status, 401);
  });

  test('garbage token -> 401', async () => {
    const r = await t.api('GET', '/api/auth/me', { token: 'abc.def.ghi' });
    assert.equal(r.status, 401);
  });

  test('expired token -> 401', async () => {
    const expired = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const r = await t.api('GET', '/api/auth/me', { token: expired });
    assert.equal(r.status, 401);
  });

  test('token signed with another secret -> 401', async () => {
    const forged = jwt.sign({ id: 1, role: 'admin' }, 'some-other-secret-that-the-server-does-not-know');
    const r = await t.api('GET', '/api/users', { token: forged });
    assert.equal(r.status, 401);
  });

  test('unsigned "alg: none" token -> 401', async () => {
    const none = jwt.sign({ id: 1, role: 'admin' }, null, { algorithm: 'none' });
    const r = await t.api('GET', '/api/users', { token: none });
    assert.equal(r.status, 401);
  });

  test('role inside the token is not trusted (database role is used)', async () => {
    const me = jwt.decode(resident);
    const fake = jwt.sign({ id: me.id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const r = await t.api('GET', '/api/users', { token: fake });
    assert.equal(r.status, 403);
  });

  test('GET /me returns the profile', async () => {
    const r = await t.api('GET', '/api/auth/me', { token: resident });
    assert.equal(r.status, 200);
    assert.equal(r.data.email, 'resident@ecosync.demo');
    assert.equal(r.data.password_hash, undefined);
  });
});

describe('Role-based access control', () => {
  const adminOnly = [
    ['GET', '/api/users'], ['POST', '/api/barangays'], ['GET', '/api/analytics/summary'],
    ['POST', '/api/schedules'], ['POST', '/api/cleanup-events'], ['GET', '/api/notifications'],
    ['POST', '/api/notifications/broadcast'], ['PATCH', '/api/reports/1/status'], ['DELETE', '/api/tracking/1']
  ];
  for (const [method, url] of adminOnly) {
    test(`resident and collector get 403 on ${method} ${url}`, async () => {
      for (const token of [resident, collector]) {
        const r = await t.api(method, url, { token, body: {} });
        assert.equal(r.status, 403, `${method} ${url}`);
      }
    });
  }

  test('collector cannot submit dumping reports (resident feature)', async () => {
    const r = await t.api('POST', '/api/reports', { token: collector, body: {} });
    assert.equal(r.status, 403);
  });

  test('resident cannot update collection status', async () => {
    const r = await t.api('PATCH', '/api/tracking/1/status', { token: resident, body: { status: 'collected' } });
    assert.equal(r.status, 403);
  });
});

describe('Account activation and deactivation', () => {
  test('deactivated user cannot log in and an existing token stops working', async () => {
    const tok = await t.login('resident2@ecosync.demo');
    const me = jwt.decode(tok);
    const off = await t.api('PATCH', `/api/users/${me.id}/status`, { token: admin, body: { is_active: false } });
    assert.equal(off.status, 200);
    assert.equal((await t.api('GET', '/api/auth/me', { token: tok })).status, 401);
    const login = await t.api('POST', '/api/auth/login', { body: { email: 'resident2@ecosync.demo', password: 'EcoSync@2026' } });
    assert.equal(login.status, 403);
    const on = await t.api('PATCH', `/api/users/${me.id}/status`, { token: admin, body: { is_active: true } });
    assert.equal(on.status, 200);
    assert.equal((await t.api('GET', '/api/auth/me', { token: tok })).status, 200);
  });

  test('admin cannot deactivate or demote themselves', async () => {
    const me = jwt.decode(admin);
    assert.equal((await t.api('PATCH', `/api/users/${me.id}/status`, { token: admin, body: { is_active: false } })).status, 400);
    assert.equal((await t.api('PUT', `/api/users/${me.id}`, { token: admin, body: { role: 'resident' } })).status, 400);
    assert.equal((await t.api('DELETE', `/api/users/${me.id}`, { token: admin })).status, 400);
  });
});

describe('Profile and password', () => {
  test('user changes own password (old password required)', async () => {
    const tok = await t.login('resident4@ecosync.demo');
    const bad = await t.api('PUT', '/api/auth/me/password', { token: tok, body: { current_password: 'nope', new_password: 'NewPass123' } });
    assert.equal(bad.status, 400);
    const ok = await t.api('PUT', '/api/auth/me/password', { token: tok, body: { current_password: 'EcoSync@2026', new_password: 'NewPass123' } });
    assert.equal(ok.status, 200);
    await t.login('resident4@ecosync.demo', 'NewPass123');
    await t.api('PUT', '/api/auth/me/password', { token: tok, body: { current_password: 'NewPass123', new_password: 'EcoSync@2026' } });
  });

  test('user updates own name and phone', async () => {
    const r = await t.api('PUT', '/api/auth/me', { token: resident, body: { full_name: 'Maria Dela Cruz', phone: '0917 111 2222' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.phone, '0917 111 2222');
  });
});

describe('Injection and malformed input', () => {
  test('SQL injection in login e-mail is rejected by validation', async () => {
    const r = await t.api('POST', '/api/auth/login', { body: { email: "' OR '1'='1", password: "' OR '1'='1" } });
    assert.equal(r.status, 400);
  });

  test('SQL injection in search is treated as plain text', async () => {
    const r = await t.api('GET', "/api/users?search=" + encodeURIComponent("x' OR 1=1; DROP TABLE users; --"), { token: admin });
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 0);
    const still = await t.api('GET', '/api/users', { token: admin });
    assert.ok(still.data.total >= 8, 'users table still exists');
  });

  test('SQL injection in an id parameter -> 400', async () => {
    const r = await t.api('GET', '/api/barangays/1%20OR%201=1', {});
    assert.equal(r.status, 400);
  });

  test('broken JSON -> 400, huge body -> 413', async () => {
    const res = await fetch(t.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
    assert.equal(res.status, 400);
    const big = await t.api('POST', '/api/auth/login', { body: { email: 'a@b.co', password: 'x'.repeat(30000) } });
    assert.equal(big.status, 413);
  });

  test('unknown API route -> JSON 404', async () => {
    const r = await t.api('GET', '/api/does-not-exist');
    assert.equal(r.status, 404);
    assert.equal(r.data.message, 'Not found');
  });
});

describe('HTTP security headers', () => {
  test('helmet headers and CSP are present, x-powered-by is hidden', async () => {
    const r = await t.api('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.database, 'connected');
    assert.ok(r.headers.get('content-security-policy').includes("script-src 'self'"));
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(r.headers.get('x-frame-options'));
    assert.equal(r.headers.get('x-powered-by'), null);
  });

  test('CORS only allows the configured origin', async () => {
    const ok = await fetch(t.base + '/api/health', { headers: { Origin: 'http://localhost:3000' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:3000');
    const evil = await fetch(t.base + '/api/health', { headers: { Origin: 'http://evil.example' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
  });
});
