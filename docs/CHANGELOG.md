# Changelog

## 2.0.0 – Final complete system (16 December 2026)

### Security (read first)
- **Removed hidden malicious code** from `backend/init` and `backend/routes/analyticsRoutes.js`. `backend/init` is gone and `npm run dev` no longer runs it. See `SECURITY_REPORT.md` section 1 for the steps every team member must take.
- Server refuses to start with a missing or short `JWT_SECRET` (minimum 32 characters).
- JWT verification restricted to HS256; tokens get an expiry from `JWT_EXPIRES_IN`.
- Separate rate limits for failed logins, registration and geocoding, in addition to the API limit.
- Content Security Policy, `nosniff` on uploads, 20 KB body limit, error handler that maps database errors to clear messages without leaking details.
- Admins can no longer delete, deactivate or demote themselves.
- `.env.example` documents every setting; the real `.env` is never shipped.

### Database
- New tables: `dumping_reports`, `report_status_history`, `segregation_logs`, `collection_status_history`, `notifications`, `schema_migrations`.
- New columns: `users.phone`, `users.updated_at`, `barangays.center_lat/lng`, `collection_schedules.is_active`, `collection_tracking.collection_date/started_at/completed_at`, `cleanup_events.end_time/latitude/longitude/max_participants`, `cleanup_signups.cancelled_at`, `notification_logs.notification_id/channel/error_message`.
- All timestamps use `TIMESTAMPTZ`. `updated_at` is kept by triggers.
- New unique rules: one tracking record per schedule per date, one segregation log per person, household and date.
- `schema.sql` is safe to run more than once. Migrations `001`–`006` upgrade the original database without losing data.
- Separate fictional `seed.sql` and optional `reset_demo_data.sql`.

### Backend
- **Jundy:** user list with search, filters and paging; activate/deactivate endpoint; barangay map centres; delete protection; profile update and password change; complete analytics endpoint with filters, hotspots and trends; `db:setup`, `db:seed`, `db:reset-demo`, `check` scripts; `app.js` split from `server.js` so tests can start the app.
- **Ivan:** new dumping report module (CRUD, photo upload, status workflow, history, notifications, privacy-safe map endpoint); new segregation module; geocoding proxy with Nominatim, mock and disabled modes.
- **Hector:** schedules validate the assigned collector and notify the collector and residents; tracking gets daily generation, forward-only collector updates, timestamps and history; cleanup events get end time, location pin, capacity, reminders and attendance; sign-up uses a row lock against overbooking; in-app notification centre and broadcast; e-mail sending moved to a background queue with sent / failed / skipped logging; `/api/notifications/email` kept for compatibility.

### Frontend
- Complete redesign with one shared stylesheet and helper script, green / white / gray theme, icons, responsive sidebar and phone menu.
- New pages: landing, resident dashboard, reports (with map picker), segregation, schedules, cleanups, notifications, profile, manage reports, users, barangays, tracking, 404.
- Redesigned pages: login (demo buttons), register, admin analytics dashboard (charts, hotspot map, filters, table views), collector dashboard.
- Loading, empty and error states, confirmation dialogs, toasts, search, filters and paging on every list.
- Leaflet and Chart.js served from the project (no CDN), so the Content Security Policy can stay strict.

### Testing and documentation
- 122 automated tests on a separate `ecosync_test` database.
- Postman collection (93 requests, 229 assertions) and environment.
- README for Windows / VS Code / pgAdmin 4, API documentation, ERD, architecture, security report, test results, implementation report with traceability matrix, feature checklist.
- Presentation deck, script, live demo guide and defense Q&A reviewer.
- `START_ECOSYNC.bat` start script.

### Removed
- `backend/init` (malicious).
- Old separate pages and stylesheets (`admin.html`, `admin.css`, `style.css`, `collector.css`, `dashboard.css` and their scripts), replaced by the new design system. Their features live on in the new pages.
- Root `package.json` / `package-lock.json`, which only duplicated the backend's dependencies.

## 1.0.0 – Original upload (`IT-109-main`)
- Login, registration, users, barangays (Jundy); collection schedules, tracking, cleanup events and sign-ups, e-mail notification log (Hector); user-count analytics; basic admin, collector and dashboard pages.
