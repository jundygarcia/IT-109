# EcoSync V2 Environmental Management System

Integrated waste management for IT 109. Jundy maintains core administration, Hector maintains collection, cleanup and notifications, and Ivan maintains resident reporting, segregation and maps.

## Local setup

Use Node.js 22 or newer with npm and PostgreSQL. The December 2026 run used Node 26 and PostgreSQL 16. Install application dependencies from the backend lockfile.

~~~powershell
npm.cmd --prefix backend ci
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
~~~

1. Create a local database named `ecosync_test` for testing. For an empty database, run `database/schema.sql` once in that database. If the core and collection tables already exist, back up first and apply only `database/migrations/ivan_resident_module.sql` if needed. The full schema assumes a fresh database.
2. Configure `backend/.env` with the local DB host, port, user, password and database name, a strong private JWT secret, admin email and password, port and allowed origin. Use an identifying geocoding user agent with contact information. Leave email credentials unset to keep notifications in the app without sending mail.
3. Run the following from the project root. The admin script creates a new account or checks an existing active admin with matching credentials. An account conflict exits with an error and preserves the account.

~~~powershell
node backend/scripts/createAdmin.js
npm.cmd start
~~~

The usual address is http://localhost:3000. For an occupied port, set `$env:PORT='3109'` and `$env:BIND_HOST='127.0.0.1'` before startup and open http://127.0.0.1:3109. Check `/api/health`. For auto-reload use `npm.cmd --prefix backend run dev`.

## Workflows

- Admin creates barangays and collector users, assigns collection routes and selects **Start tracking**. Reassigning a route transfers its tracking record. Admin can manage cleanup events, see active signups and review dumping reports and environmental analytics.
- Residents register with their barangay, open the resident dashboard, report dumping, log waste, view schedules and join cleanups. Owners can edit and delete Pending reports. Official status changes produce history and in-app notifications.
- Collectors open the collector dashboard and save status and remarks for assigned tracking records.
- GPS needs browser permission and a secure context such as localhost. Map tiles and geocoding require internet access. Manual entry is available. Keep private uploads outside the public directory and back them up alongside the database.

## Repeatable checks

~~~powershell
npm.cmd test
npm.cmd run test:api
~~~

The API suite requires a local `ecosync_test` database and permission to create schemas. It builds a unique schema, starts isolated servers, uses temporary photos and credentials, disables outgoing email, restarts the server and removes its test schema and files on completion. A forcibly interrupted run can leave temporary data. Check ownership before any manual cleanup.

For the optional full run use installed Chrome and temporary test tools. Run these in a fresh PowerShell session. Live map requests send public Butuan coordinates and a city search to the configured provider.

~~~powershell
npm.cmd install --prefix "$env:TEMP/eco-browser" playwright-core@1.66.0 newman@6.2.3 --ignore-scripts --no-audit --no-fund
$env:NODE_PATH="$env:TEMP/eco-browser/node_modules"
$env:BROWSER_TEST='1'
$env:LIVE_MAPS='1'
$env:POSTMAN_TEST='1'
npm.cmd run test:api
~~~

Newman receives the disposable tokens in memory. For manual Postman use import `postman/EcoSync_Resident.postman_collection.json`, set base_url, barangay_id, admin_token, collector_token, resident_token and other_token (a second resident). Leave empty_token blank. Run in order against disposable data only. The collection creates, updates and deletes records and contacts the map provider. Avoid sharing populated variables.

See [TESTING_REPORT.md](TESTING_REPORT.md) for evidence and limitations and [resident API notes](docs/RESIDENT_MODULE.md) for request fields. Earlier implementation notes describe previous builds. Keep .env, uploads, local backups and tokens out of version control.

## V3 reliability update (existing database)

Back up the database and private uploads. Stop the old server. Run only `database/migrations/notification_retry.sql` in pgAdmin against `ecosync_test` (fresh installations already include it in schema.sql). Do not rerun the full schema against an existing database. Keep your existing backend/.env and port 3109 if that is your chosen port. Email delivery now requires explicit `EMAIL_DELIVERY_ENABLED=true` plus valid credentials; leave false for tests. This switch also affects the existing manual notification endpoint. Before enabling, inspect pending report notifications: the worker will attempt delivery to their stored recipients. Use only authorized recipients. The worker polls every 15 seconds, retries transient report email failures up to four attempts, and resumes pending work after restart. SMTP acceptance followed by process failure can cause duplicate delivery; no exactly-once guarantee. Old failed notices are not automatically replayed. Manual notifications retain their original synchronous behavior.

Run `npm test` and the full local regression commands above after applying the migration. See `docs/V3_RELEASE_NOTES.md` for verification status.
