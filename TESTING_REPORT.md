# EcoSync V2 testing report

**14 December 2026 | Windows | Asia/Manila**

The full local regression run passed. This covers the workflows below. Hardware GPS, real email delivery and production deployment remain outside the verified scope.

## Environment and data protection

- Node.js v26.14.0, npm 11.21.3, PostgreSQL 16 service running. Backend npm dependency inspection reported all declared direct dependencies installed. Parsed 37 JavaScript files. The original backend test command was a placeholder.
- Verified the configured local database as `ecosync_test` and found all ten application tables. Verified the existing admin hash without printing credentials, ran the idempotent admin command and obtained a successful configured admin login with HTTP 200. No original credential mismatch was reproduced.
- The write suite creates a random schema in the same database, checks the search path, applies the fresh schema and resident migration, uses a private temporary upload directory, and disables SMTP. The fixture has one admin, two residents, two collectors and one barangay. No application data was copied into the fixtures. After the last run PostgreSQL showed zero matching temporary schemas and no temporary photo folders were found.
- A separate Node listener already used port 3000. A sandbox startup attempt returned EACCES. An elevated loopback smoke test on 3000 succeeded. The updated application was launched separately on http://127.0.0.1:3109 with PID 82116 at verification time. Health returned ok and database connected. The admin HTML referenced the new community script. The existing process was left alone.
- Before editing, copied source into the local temporary directory EcoSyncOriginal109. The durable workspace archive `.local-backups/EcoSync-before-20261214.zip` was built from that copy. Expanded to a separate directory and compared SHA-256 for all 61 files with zero mismatches. Archive SHA-256 is `330162D1E3D0B054911848810B3695C700BE615EF12ECE0E18A868F427826BF3`. Extract into a separate folder to recover the original tree, then restore local configuration and install backend dependencies. The archive excludes .env, installed dependencies and uploads. It is a source backup only. No public schema migration or database deletion was performed.

## Final run evidence

The commands for reproduction are in [README.md](README.md). The optional tools were Newman 6.2.3 and Playwright Core 1.66.0 with installed Chrome. No application runtime dependency was added.

| Check | Observed result |
|---|---|
| npm test | 2 passed, 0 failed. PNG structure and truncation, fake JPEG and WebP |
| npm run test:api | 97 expected HTTP statuses matched, plus data assertions |
| Postman collection through Newman | 45 requests, 0 failures |
| Server restart | First API listener on 51011 stopped, new process on 51018 read the same fixture data |
| Live geocode for Butuan | 200 with display name |
| Live reverse lookup at 8.95, 125.54 | 200 with display name |
| Chrome | Admin, Collector and Resident logged in via the login page. No uncaught page errors recorded |
| Leaflet | Simulated GPS populated latitude. Clicking the map changed the selected latitude. Ten loaded tiles observed |
| Source recovery | 61 restored files, 0 mismatches |

The HTTP count excludes browser traffic, live map probes and Newman requests. Several suites cover the same endpoints.

## Workflow coverage

| Area | Passing observations |
|---|---|
| Authentication | Missing and invalid bearer tokens returned 401. Invalid password type returned 400 without echoing its value. Wrong password returned 401. Deactivating a test resident invalidated the session. Public registration requesting admin produced a resident. Creating an admin over that resident failed with exit code 1 and preserved the resident role. |
| Reports | API and browser create, read, update and delete passed. List search, pagination validation, map markers, invalid coordinates, bad references, malformed photo and blank title checked. Another resident saw an empty list and received 404 for detail, update, delete, history and photo. Collector creation was denied. |
| Official review | Resident status change denied with 403. Invalid official status rejected. Resolved report update and delete returned 409. Admin reopened the disposable report for deletion. Browser changed Under Review and Resolved and checked refreshed government counts. |
| Evidence files | PNG replacement left one file. Admin read identical bytes after restart. Chrome displayed the private photo and generated, uploaded, fetched, decoded and removed 8-pixel-wide JPEG and WebP images. More than 5 MiB rejected. Final temporary directory was empty before removal. |
| Waste segregation | API and browser CRUD passed. Owner isolation, invalid date, negative weight and oversized JSON checked. Date 2026-12-01 survived restart. Edited quantities totaled 8 kg for the month. Summary, resident cards and government aggregates loaded. |
| History and notifications | The first transition persisted as Resolved. Resident notification list contained one entry after restart. Browser opened status history. Admin log and analytics returned 200. Resident government analytics returned 403. |
| Collection | Admin created and reassigned a route. Duplicate tracking returned 409. Former collector writes and reads returned 403. New collector saved collected and the resident schedule showed collected. Admin UI created, edited, started tracking and deleted a separate route. Collector saved ongoing in Chrome. |
| Community cleanup | Admin created, edited, viewed signup information and deleted a separate event in Chrome. Resident joined and cancelled through both API and browser. Admin saw one signup through the API. Past event signup and invalid barangay returned 400. |
| Persistence | The replacement process retrieved the edited report title, PNG bytes, waste date, monthly totals, history, and resident notice before cleanup. This tests an application restart with PostgreSQL continuing to run. |

## Changes and debugging

- Resolved backend .env paths from source locations so root commands work. Startup checks the users table, handles bind errors, supports a loopback override and reports the actual port. Admin creation previously overwrote conflicting accounts and exited successfully on caught errors. It now preserves accounts, reports conflicts and closes its pool.
- Fixed a reproduced authorization failure. A former collector's PATCH returned 200 after reassignment. Schedule updates now transfer tracking in the same SQL statement, tracking writes recheck ownership and schedule assignments require active collectors. The regression now sees 403 for the old collector and 200 for the new one.
- Added schedule, tracking and cleanup controls using the admin page's existing helpers and CSS. The first collector UI save check timed out because dashboard refresh replaced the success message. The refresh now preserves the confirmation and the browser check passes.
- Kept PostgreSQL DATE values as calendar strings, rejected past cleanup signup, handled invalid references and missing status input, and added password type, byte length and validation-response protections. Official report changes now refresh admin aggregates.
- Added backend/tests/integration.js and backend/tests/browser.js, npm scripts, additional role checks in Postman and a delay between provider requests. The automated collection receives tokens in memory.

## Remaining limitations

- Simulated geolocation verifies browser integration. Physical GPS accuracy, permission denial, touch gestures and Safari, Firefox and mobile layouts were not exercised.
- SMTP was deliberately disabled to prevent external messages. In-app persistence was verified. Delivery, retries, inbox receipt and recovery from interrupted sends remain unverified.
- Upload validation checks structure and size. It does not fully decode all input on the server or scan for malware. Cleanup after abrupt process termination remains best effort.
- The provider and CDN require connectivity. The final combined run used cached provider results in Newman after the direct live probes. Provider behavior during outages was not tested.
- No concurrent load, forced PostgreSQL restart, production deployment, or migration against a populated legacy database was tested. Prior implementation notes in docs describe earlier builds. No GitHub push was made.
