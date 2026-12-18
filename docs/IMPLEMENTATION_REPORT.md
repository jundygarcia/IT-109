# EcoSync Implementation Report

## 1. Summary

EcoSync is a barangay-level waste management system built with HTML/CSS/JavaScript, Node.js + Express and PostgreSQL. The uploaded project (`IT-109-main`) had Jundy's core and security work and Hector's collection, cleanup and e-mail notification backend, but Ivan's resident module was missing, analytics only counted users, and the frontend had six basic pages (login, register, home, admin, collector, dashboard). It also contained hidden malicious code (see `SECURITY_REPORT.md`, section 1).

This version keeps the same technology and the same team division, removes the malicious code, and completes every module:

| Area | Before | Now |
|---|---|---|
| Database | 7 tables in one script, no migrations, no demo data | 13 tables, idempotent `schema.sql`, 6 ordered migrations with a migration table, separate fictional seed, optional reset |
| Backend | Auth, users, barangays, schedules, tracking, cleanup, e-mail log, user-count analytics | All of that plus dumping reports with photos and history, segregation logs, geocoding proxy, in-app notifications, collection history, attendance, capacity, full analytics |
| Frontend | Six basic pages | 18 pages with a shared design system, role-based navigation, maps, charts, notifications bell, mobile layout |
| Tests | None | 122 automated tests, Postman collection with 229 assertions, browser check of 28 pages |
| Docs | Short README | README, API docs, ERD, architecture, security, tests, changelog, presentation set |

## 2. What was built, by member

### Jundy Tautjo – core system, security, government side, analytics
- Login and registration with bcrypt, JWT (HS256, expiry), live account check on every request, rate limits, Helmet with CSP, CORS allow-list, safe error handling (`middleware/auth.js`, `app.js`, `server.js`).
- Registration always creates residents; admins create collectors and admins.
- User management: search, filters, paging, create, edit, role change, activate/deactivate, delete with protection for accounts that have history and for the admin's own account.
- Barangay management with optional map centre; delete blocked while in use.
- Analytics endpoint and dashboard: totals, report status and resolution rate, reports per barangay, hotspots map, collection completion, segregation compliance, waste by type, cleanup participation, 6-month trends, e-mail delivery status, with barangay and date filters. Every number is computed from the database (tests compare them with direct SQL counts).
- Setup tooling: `npm run db:setup`, `create-admin`, `check`.

### Ivan Revilla – resident side, reports, segregation, maps, integration
- Illegal dumping reports: create with photo and map location, edit or delete while pending, status workflow with history and remarks, notifications both ways, role-scoped lists, privacy-safe map markers.
- Photo upload with type, size and file-signature checks.
- Waste segregation logs for households (residents) and areas (collectors), with weights by type, compliance status, duplicate protection and summaries.
- Maps: Leaflet location picker with GPS, address search, reverse geocoding, draggable pin and coordinate validation; community and hotspot maps; backend geocoding proxy that respects Nominatim's limits.
- Frontend integration: shared `app.js` (API client, layout, toasts, dialogs, paging, loading / empty / error states) used by every page.

### Hector – collection, cleanup events, notifications, collector UI
- Collection schedules with collector assignment validation and notifications to the collector and the barangay's residents.
- Daily tracking: generate the day's records, forward-only status changes for collectors, start and completion timestamps, status history, resident notifications.
- Cleanup events: create, edit, cancel, delete, capacity with row locking, sign-up and cancel, reminders, attendance.
- Notifications: in-app notification centre with unread badge, mark read, delete, admin broadcast; e-mail through Nodemailer in the background with a delivery log (sent, failed, skipped); original direct e-mail endpoint kept.
- Collector dashboard: today's routes with one-tap status buttons, area reports and segregation checks.

## 3. Requirement traceability matrix

Test status refers to the recorded runs in `TEST_RESULTS.md`: **A** = automated test (`backend/tests/`), **P** = Postman collection, **B** = browser check with screenshot, **R** = reviewed by reading only.

| # | Requirement | Responsible member | Implementation status | Related files | Test status | Verification evidence |
|---|---|---|---|---|---|---|
| 1 | Resident self-registration | Jundy | Done | `controllers/authController.js`, `public/register.html` | A, P, B | 01 "registers a new resident…"; Postman 01; screenshot 03 |
| 2 | Secure login with JWT and bcrypt | Jundy | Done | `authController.js`, `middleware/auth.js` | A, P | 01 "Login and JWT" suite (9 tests) |
| 3 | Role-based access (resident, collector, admin) | Jundy | Done | `middleware/auth.js`, all `routes/` | A, P | 403 checks in 01, 04, 05, 06; Postman role tests in every folder |
| 4 | Brute-force protection | Jundy | Done | `routes/authRoutes.js`, `app.js` | A | 02 "login is blocked with 429…" |
| 5 | Input validation on all endpoints | All | Done | `routes/*.js`, `middleware/validate.js` | A, P | Validation tests in every test file |
| 6 | SQL injection and XSS protection | Jundy, Ivan | Done | all controllers, `public/js/app.js` | A, P | 01 "Injection and malformed input"; 04 "HTML in text is stored as text" |
| 7 | Security headers, CORS, error hiding | Jundy | Done | `app.js` | A | 01 "HTTP security headers" |
| 8 | User management CRUD with search, filter, paging | Jundy | Done | `userController.js`, `public/users.html` | A, P, B | 03 "User management CRUD"; screenshot 33 |
| 9 | Activate / deactivate accounts | Jundy | Done | `userController.js` | A, P | 01 "deactivated user cannot log in and an existing token stops working" |
| 10 | Barangay management | Jundy | Done | `barangayController.js`, `public/barangays.html` | A, P, B | 03 "Barangay management CRUD"; screenshot 34 |
| 11 | Analytics dashboard from real data | Jundy | Done | `analyticsController.js`, `public/dashboard.html` | A, P, B | 03 "summary numbers match direct SQL counts"; screenshot 30 |
| 12 | Analytics filters (barangay, date range) | Jundy | Done | same | A, P | 03 "barangay filter…", "date range filter…" |
| 13 | Illegal dumping report with photo and location | Ivan | Done | `reportController.js`, `middleware/upload.js`, `public/reports.html` | A, P, B | 04 suite; screenshots 11–13 |
| 14 | Safe photo upload | Ivan | Done | `middleware/upload.js` | A | 04 "unsafe upload…" (2 tests), "file larger than the limit -> 413" |
| 15 | Report status workflow with history | Ivan (admin side by Jundy) | Done | `reportController.js`, `public/manage-reports.html` | A, P, B | 04 "admin moves the report through the workflow…"; screenshot 32 |
| 16 | Residents only see and edit own reports | Ivan | Done | `reportController.js` | A, P | 04 "another resident cannot view, edit or delete it" |
| 17 | Waste segregation logging and compliance | Ivan | Done | `segregationController.js`, `public/segregation.html` | A, P, B | 04 "Waste segregation monitoring CRUD" (9 tests); screenshots 14, 23, 38 |
| 18 | Map with GPS, markers, geocoding, manual pin, coordinate validation | Ivan | Done (live geocoding and tiles not verified, see §5) | `public/js/map.js`, `geoController` in `routes/geoRoutes.js`, `services/geocodingService.js` | A (mock), P (mock), B | 04 "Geocoding proxy"; screenshot 12 |
| 19 | Illegal dumping hotspots | Ivan, Jundy | Done | `analyticsController.js`, `public/js/dashboard.js` | A, B | 07 workflow 1; screenshot 30 |
| 20 | Collection schedule CRUD | Hector | Done | `scheduleController.js`, `public/schedules.html` | A, P, B | 05 "Collection schedule CRUD"; screenshots 15, 21, 35 |
| 21 | Collection tracking with status and timestamps | Hector | Done | `trackingController.js`, `public/collector.html`, `public/tracking.html` | A, P, B | 05 "Collection tracking" (11 tests); screenshots 20, 36 |
| 22 | Collection status history | Hector | Done | `trackingController.js` | A, P | 05 "pending -> ongoing -> collected, residents notified, history recorded" |
| 23 | Cleanup events CRUD | Hector | Done | `cleanupController.js`, `public/cleanups.html` | A, P, B | 06 "Cleanup event CRUD"; screenshots 16, 37 |
| 24 | Cleanup sign-up, capacity, cancel, attendance | Hector | Done | `cleanupSignupController.js` | A, P | 06 "capacity is enforced", "resident cancels…", "admin sees sign-ups…attendance" |
| 25 | In-app notifications | Hector | Done | `services/notificationService.js`, `notificationController.js`, `public/notifications.html` | A, P, B | 06 "In-app notifications"; screenshots 17, 39 |
| 26 | E-mail notifications with delivery status and graceful failure | Hector | Done, **mock-tested only** | `services/emailService.js`, `notificationService.js` | A (local adapter) | 06 "E-mail delivery log" (4 tests) |
| 27 | SMS notifications | Hector | **Not implemented** | – | – | No provider available; phone numbers stored |
| 28 | Collector interface | Hector | Done | `public/collector.html`, `public/js/collector.js` | B | Screenshots 20–23 |
| 29 | Database schema, migrations, seed, ERD | All (Jundy lead) | Done | `database/` | Run twice on fresh and existing DBs | TEST_RESULTS §2; `docs/ERD.pdf` |
| 30 | Non-destructive setup, optional destructive reset | Jundy | Done | `scripts/migrate.js`, `scripts/resetDemo.js`, `database/reset_demo_data.sql` | R, run | Reset refuses without `--yes` |
| 31 | Redesigned, responsive, accessible UI | Ivan (integration), all | Done | `public/css/app.css`, `public/js/app.js` | B | 28 screenshots incl. phone size; no console errors |
| 32 | Loading, empty and error states; confirm dialogs; toasts | Ivan | Done | `public/js/app.js` | B, R | Visible in screenshots; reviewed |
| 33 | Postman collection with assertions | All | Done | `postman/` | P | 93 requests, 229 assertions, 0 failed |
| 34 | Data persistence across restarts | All | Done | PostgreSQL | A | 07 "Persistence across a real server restart" |
| 35 | Windows start script | All | Written, **not run on Windows** | `START_ECOSYNC.bat` | R | Reviewed only (sandbox is Linux) |

## 4. Design decisions

- **One server for pages and API.** Express serves `public/` and `/api`, so there is no CORS setup for the demo and one command starts everything.
- **No frontend framework.** The course stack is plain HTML/CSS/JS. A small shared helper (`app.js`) gives every page the same layout, API client and UI states without a build step.
- **Database is the source of truth for roles.** Tokens carry only the user id and role at login; the server reloads the user on every request, so deactivation and role changes apply immediately.
- **Status changes are transactions with history rows.** Reports and collections keep a full audit trail, which also feeds analytics.
- **Notifications never block the main action.** In-app notifications are stored in the same request; e-mails are sent afterwards and logged.
- **Third-party services are optional and switchable.** Maps, geocoding and e-mail each have an off or mock mode so the system works offline for the defense.

## 5. Limitations and honest status

- Live e-mail sending, OpenStreetMap tiles and Nominatim geocoding were **not verified** because the work environment was isolated. They were tested with mock adapters only.
- SMS is not implemented.
- `START_ECOSYNC.bat` and the pgAdmin steps were written for Windows but could not be run there. Test them once on a team laptop.
- `npm audit` was not run (no access to the advisory service).
- No password reset by e-mail; admins reset passwords.
- Not deployed anywhere. Production use would need HTTPS, real secrets, and removal of demo accounts.
