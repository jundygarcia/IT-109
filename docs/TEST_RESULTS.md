# EcoSync Test Results

These are the results we actually recorded. Nothing here is estimated.

## Test environment

| Item | Value |
|---|---|
| Date | 16 December 2026 |
| Machine | Isolated Linux sandbox (not Windows), no access to the team's real databases or services |
| Node.js | 22.23.5 |
| PostgreSQL | 16.15, local throw-away cluster |
| Databases | `ecosync_test` for automated tests (wiped before each test file); `ecosync_dev` rebuilt with `npm run db:setup -- --seed` for Postman and browser checks |
| Browser | Google Chrome for Testing 158 (headless, driven by Playwright) |
| Postman runner | Newman 6.2.3 |
| E-mail | `json` adapter in tests (e-mails are built but never sent); `disabled` for Postman and browser checks |
| Geocoding | `mock` adapter (no calls to OpenStreetMap) |

## 1. Automated tests (`npm test`)

**Result: 122 tests, 122 passed, 0 failed, 0 skipped** (about 6.7 seconds).

| File | Area | Owner | Tests | Passed |
|---|---|---|---|---|
| `01_auth_security.test.js` | Registration, login, JWT attacks, role checks, deactivation, profile, injection, headers, CORS | Jundy | 36 | 36 |
| `02_rate_limit.test.js` | Login brute-force limit (429) | Jundy | 1 | 1 |
| `03_admin_core.test.js` | User CRUD, barangay CRUD, analytics checked against direct SQL counts | Jundy | 18 | 18 |
| `04_resident_module.test.js` | Dumping reports with photos, unsafe uploads, ownership, workflow, map privacy, geocoding proxy, segregation CRUD | Ivan | 29 | 29 |
| `05_collection_operations.test.js` | Schedule CRUD, tracking generation, forward-only status changes, notifications, visibility | Hector | 17 | 17 |
| `06_cleanup_notifications.test.js` | Cleanup CRUD, sign-up capacity, cancel, attendance, reminders, in-app notifications, e-mail delivery log (sent / failed / skipped) | Hector | 17 | 17 |
| `07_integration_workflows.test.js` | Three end-to-end workflows and data surviving a real server restart | All | 4 | 4 |
| **Total** | | | **122** | **122** |

Integration workflows tested end to end:

1. Resident reports dumping → admin reviews → resolves → resident is notified → analytics numbers change.
2. Admin creates a schedule → collector starts and finishes the collection → residents are notified → completion rate changes.
3. Admin creates a cleanup → resident registers → reminder → attendance marked → participation analytics change.
4. A record created before stopping the server is still there after starting it again.

Bugs found by these tests and fixed during development: a PostgreSQL parameter type error in two status updates, cleanup cancellation not notifying participants already marked as attended, and test files that could load the development database before the test database (now blocked by a guard).

## 2. Database scripts

| Check | Result |
|---|---|
| `database/schema.sql` on an empty database | Passed |
| `schema.sql` run a second time on the same database | Passed, no errors, no data lost |
| Migrations `001`–`006` applied in order on an empty database | Passed |
| Migrations run a second time | Passed (already-applied versions are skipped) |
| Schema from `schema.sql` compared with schema from migrations (columns, types, constraints, indexes, triggers) | Identical |
| `seed.sql` run twice | Second run is skipped automatically |
| `npm run db:setup -- --seed` on a missing database | Database created, 6 migrations applied, demo data loaded |

## 3. Postman collection (Newman)

Command: `newman run postman/EcoSync.postman_collection.json -e postman/EcoSync.postman_environment.json`

**Result: 93 requests, 229 assertions, 0 failures.** Average response time 11 ms. The collection was run twice in a row against the same database and passed both times, because it removes the records it creates.

| Folder | Requests | Assertions | Failed |
|---|---|---|---|
| 00 Health and config | 3 | 9 | 0 |
| 01 Authentication and security (Jundy) | 15 | 50 | 0 |
| 02 Users and barangays (Jundy) | 15 | 35 | 0 |
| 03 Illegal dumping reports (Ivan) | 14 | 34 | 0 |
| 04 Waste segregation logs (Ivan) | 7 | 15 | 0 |
| 05 Maps and geocoding (Ivan) | 3 | 6 | 0 |
| 06 Collection schedules and tracking (Hector) | 15 | 33 | 0 |
| 07 Community cleanup events (Hector) | 11 | 24 | 0 |
| 08 Notifications (Hector) | 7 | 16 | 0 |
| 09 Analytics (Jundy) | 3 | 7 | 0 |
| **Total** | **93** | **229** | **0** |

## 4. Browser check of every page

A Playwright script logged in as each role and opened every page at 1440 × 900, plus the resident dashboard and menu on a 390 px phone screen. For each page it recorded browser console errors, JavaScript errors, API responses with status 400 or higher, and visible text such as `null`, `undefined`, `NaN` or `Invalid Date`.

**Result: 28 pages checked, no problems recorded.** The screenshots in `presentation/screenshots/` come from this run. They show the fictional seed data. For the collector screenshot we first created two schedules for the current weekday through the real API and started one collection, so the "Today's collections" cards are visible; the admin screenshots were taken before that, so their totals are slightly different.

Two problems were found by earlier runs and fixed: the phone menu button showed on desktop, and the word "null" appeared in the resident's "next collection" box.

## 5. What was NOT verified

Please read this before the defense. We only claim what we actually ran.

| Item | Status | Why |
|---|---|---|
| Real e-mail sending through Gmail or SMTP | **Not verified live.** Tested with a local adapter that builds e-mails without sending, and with an unreachable SMTP server to prove failures are logged and do not break the action. | The project had to stay isolated; no messages could be sent. |
| SMS | **Not implemented.** | No SMS provider was available or approved. Phone numbers are stored for future use. |
| OpenStreetMap map tiles | **Not verified.** Maps, markers, pins and popups work, but the map background is grey in our screenshots. | The sandbox cannot reach `tile.openstreetmap.org`. On a normal internet connection the tiles load. |
| Nominatim address search and reverse geocoding | **Not verified live.** Tested with the mock adapter. | The sandbox cannot reach Nominatim. |
| Phone GPS ("Use my location") | **Not verified on a real phone.** | A headless browser has no GPS. The code uses the standard browser Geolocation API and shows an error when permission is denied. |
| Windows, pgAdmin 4 and `START_ECOSYNC.bat` | **Not run.** The batch file was written for Windows and checked by reading only. | The sandbox is Linux. Please test it once on a team laptop before the defense. |
| `npm audit` | **Not run.** | The npm advisory service is not reachable from the sandbox. |
| Load and performance testing | **Not done.** | Outside the scope of this project. |

## How to repeat these tests on your computer

```
cd backend
npm test                     # automated tests (uses ecosync_test)
npm start                    # in another terminal, for Postman
npx newman run ../postman/EcoSync.postman_collection.json -e ../postman/EcoSync.postman_environment.json
```
