// Jundy Tautjo - brute-force protection on login
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, closePool } = require('./helpers');

let t;
before(async () => { t = await startApp({ authLimit: 3 }); });
after(async () => { await t.stop(); await closePool(); });

test('login is blocked with 429 after too many failed attempts', async () => {
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    const r = await t.api('POST', '/api/auth/login', { body: { email: 'admin@ecosync.demo', password: 'Wrong' + i + 'xx' } });
    statuses.push(r.status);
  }
  assert.deepEqual(statuses.slice(0, 3), [401, 401, 401]);
  assert.equal(statuses[3], 429);
  assert.equal(statuses[4], 429);
  // even the right password is blocked while the limit is active
  const ok = await t.api('POST', '/api/auth/login', { body: { email: 'admin@ecosync.demo', password: 'EcoSync@2026' } });
  assert.equal(ok.status, 429);
  assert.ok(ok.headers.get('ratelimit-policy') || ok.headers.get('ratelimit'), 'standard rate limit headers sent');
});
