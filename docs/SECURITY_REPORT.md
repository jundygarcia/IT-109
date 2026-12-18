# EcoSync Security Report

Scope: the uploaded project archive (`IT-109-main`), reviewed and rebuilt in an isolated sandbox. Nothing was deployed, no real database was contacted, and no real e-mail or SMS was sent.

---

## 1. CRITICAL: hidden malicious code in the original project

**Status: removed from EcoSync_Final_Complete. Action is still needed on every computer that ran the original project.**

### What was found

Two files in the original upload contained obfuscated JavaScript hidden on the same line as normal code, pushed far to the right with thousands of spaces and tabs so it is invisible in a normal editor window:

| File | Visible code | Hidden part |
|---|---|---|
| `backend/init` (about 17 KB, line 30) | `init();` | about 16,000 characters of obfuscated code |
| `backend/routes/analyticsRoutes.js` (about 16 KB, line 10) | `module.exports = router;` | about 16,000 characters of obfuscated code |

The hidden code references `child_process`, `eval`, `Function`, and the Ethereum JSON-RPC methods `eth_blockNumber`, `eth_getBlockByNumber` and `eth_getTransactionCount`. This pattern matches a known malware family that reads a blockchain transaction to find its command server, downloads a second-stage script and runs it with `eval`, giving an attacker the ability to run commands on the computer (for example, stealing browser passwords, crypto wallets, SSH keys and `.env` files).

### When it ran

- `backend/init` ran every time someone used **`npm run dev`**, because the original script was `"dev": "node init && nodemon server.js"`.
- `analyticsRoutes.js` is loaded when the server starts, so the hidden code ran on **any** start of the original server, including `node server.js`.

### What we did

- The code was analysed only as text. It was **never executed** in this review.
- `backend/init` was not copied into the final project. `npm run dev` is now `nodemon server.js`.
- `analyticsRoutes.js` was rewritten from scratch (16 short lines, no hidden content).
- Every file in the final project was scanned for very long lines, long runs of whitespace, `eval`, `new Function`, `child_process` and blockchain RPC strings. None remain (see section 6).
- `package-lock.json` was checked: every package resolves to `registry.npmjs.org`. The dependency list itself did not include unusual packages.

### What the team should do now

1. **Assume any computer that ran the original server is compromised.** Run a full antivirus scan (Windows Security → Virus & threat protection → Full scan, or Microsoft Defender Offline scan).
2. From a clean device, **change passwords** that were saved in browsers on those computers, starting with e-mail, GitHub, school portal and banking. Turn on two-factor authentication.
3. **Rotate every secret** that was in `backend/.env`: the PostgreSQL password, `JWT_SECRET`, and the Gmail App Password (revoke it at myaccount.google.com → Security → App passwords). Revoke GitHub tokens and SSH keys that were on those computers.
4. In the GitHub repository, find who added the hidden code and when (`git log -p -- backend/init backend/routes/analyticsRoutes.js`). Check for unknown collaborators, deploy keys and GitHub Actions. Remove the code from the repository history if the repository is public.
5. Move any cryptocurrency wallets used on those computers to new wallets.

We did not access the GitHub repository, as instructed, so we cannot tell who introduced the code.

---

## 2. Authentication and sessions

| Control | Implementation |
|---|---|
| Password storage | bcrypt with cost 10. Hashes are never returned by any endpoint (tested). |
| Password policy | 8–72 characters with at least one letter and one number (72 is bcrypt's input limit). |
| Login tokens | JWT signed with HS256 only (`algorithms: ['HS256']` on verify blocks `alg: none` and algorithm switching). Expiry from `JWT_EXPIRES_IN`, default 2 hours. |
| Secret strength | The server refuses to start if `JWT_SECRET` is missing or shorter than 32 characters. |
| Live account check | Every request reloads the user. Deactivated or deleted users are refused at once; role changes take effect at once. |
| Login errors | Same message for unknown e-mail and wrong password (no account enumeration). Deactivated accounts get a clear 403. |
| Brute force | Failed logins limited per IP (default 10 per 15 minutes; successful logins are not counted). Registration limited per hour. Whole API limited to 600 requests per 15 minutes per IP. |
| Registration | Always creates a `resident`. A `role` field sent by the client is ignored (tested). Only admins create collectors and admins. |
| Admin self-protection | An admin cannot delete, deactivate or demote their own account. |
| Browser storage | Token kept in `sessionStorage` (cleared when the tab closes); the frontend redirects to login on any 401. |

## 3. Authorization (who can see what)

Role checks happen on the server for every route (`requireRole`), and ownership checks happen inside controllers:

- Residents see and edit only their own reports and segregation logs, and only while a report is `pending`.
- Collectors see only their assigned schedules and tracking records, and reports in barangays they serve. They can only move a collection forward (pending → ongoing → collected).
- Report map markers never include reporter names or e-mails.
- Admin-only: users, barangay changes, analytics, report review, schedules, cleanup event management, broadcast, delivery log.

The automated tests and the Postman collection include access-control cases for every module (wrong role, another user's record, no token, tampered token, expired token).

## 4. Input handling and injection

| Risk | Control |
|---|---|
| SQL injection | Every query uses parameter placeholders (`$1`, `$2`). Search terms are escaped for `LIKE` (`%`, `_`, `\`). Sort orders are fixed in code. Injection payloads in login and search were tested. |
| Invalid data | `express-validator` on every body, query and path parameter: lengths, e-mail format, enums, dates, times, coordinates (lat −90..90, lng −180..180), weights, ids. Database `CHECK` constraints back these up. |
| Cross-site scripting | The frontend builds the page with `textContent` / DOM elements, never by inserting user text as HTML. Map popups are built as DOM nodes. A Content Security Policy only allows scripts from the site itself. E-mails are sent as plain text only, so user text cannot inject HTML into an e-mail. Stored `<script>` payloads were tested and are returned as plain text. |
| Large requests | JSON and form bodies limited to 20 KB; photo uploads limited by `MAX_UPLOAD_MB` (default 5 MB) and 1 file. |
| File uploads | Only JPG, PNG and WEBP. Checked by extension, MIME type **and** the file's first bytes (magic number), so a renamed script is rejected. Files get random 32-character names, are stored outside the code folders, are served with `X-Content-Type-Options: nosniff`, and are deleted if validation fails or the report is deleted. |
| Race conditions | Cleanup sign-up locks the event row (`SELECT … FOR UPDATE`) inside a transaction before counting places, so the last place cannot be taken twice. Unique constraints stop duplicate sign-ups, tracking records and segregation logs. |
| Error leaks | The error handler logs details on the server and sends only a short message to the browser. Database errors are mapped to clear 400/409 messages. |

## 5. HTTP and configuration

- **Helmet** headers with a strict Content Security Policy (`script-src 'self'`; images from the site, `data:` and `tile.openstreetmap.org`; no inline scripts), `X-Frame-Options`, `Referrer-Policy`, and no `X-Powered-By`.
- **CORS** only for origins listed in `CORS_ORIGIN`.
- **Secrets** only in `backend/.env`, which is git-ignored and **not included** in the ZIP. `.env.example` has empty values and explanations.
- **Geocoding** goes through the backend with a 1 request per second limit, caching and a per-IP limit, so the browser never calls third-party services directly with user data, and Nominatim's usage policy is respected.
- **E-mail** is disabled by default. When enabled, failures never break the main action and every attempt is logged (sent, failed, skipped).
- **Tests** can only run against a database whose name ends in `_test`, so they can never wipe real data.
- **Demo data** is separate (`seed.sql`) and uses fictional `@ecosync.demo` accounts. The destructive demo reset needs an explicit `--yes`.

## 6. Verification

| Check | Result |
|---|---|
| Automated security tests (`01_auth_security`, `02_rate_limit`, role checks in 03–07) | Passed (see TEST_RESULTS.md) |
| Postman negative tests (wrong role, tampered token, SQL injection login, duplicates, invalid transitions) | Passed |
| Scan of final project for hidden code (lines over 400 characters, runs of 50+ spaces or tabs, `eval(`, `new Function`, `child_process`, `eth_`) | No hidden code. The only match is `child_process` in `tests/07_integration_workflows.test.js`, used on purpose to restart the server in a persistence test. No long lines or whitespace runs. |
| `npm audit` | Not run: the sandbox cannot reach the npm advisory service. Run `npm audit` after `npm install` on your own computer. |

## 7. Remaining risks and recommendations

1. Demo accounts share a known password. Run `npm run db:reset-demo -- --yes` (after backing up) and create a real admin with `npm run create-admin` before any real use.
2. The site runs over plain HTTP on localhost. A real deployment needs HTTPS (a reverse proxy such as Nginx or a hosting platform's TLS).
3. JWTs cannot be revoked individually before they expire (deactivation still blocks them, because every request checks the database). Keep the expiry short.
4. There is no password-reset-by-e-mail flow. Admins reset passwords from the Users page.
5. Rate limits are kept in memory and reset when the server restarts. A multi-server deployment would need a shared store.
6. Uploaded photos are public to anyone who knows the random file name. Location photos could show people's homes; residents should be told this.
7. Run `npm audit` regularly and keep packages updated.
