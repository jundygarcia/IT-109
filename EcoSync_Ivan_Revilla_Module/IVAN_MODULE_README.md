# EcoSync – Ivan Revilla's module (resident side, maps, integration)

This folder contains only the files Ivan Revilla owns in the final EcoSync system. The folders match the repository layout, so each file goes to the **same path** in the repo (for example `backend/routes/reportRoutes.js` → `backend/routes/reportRoutes.js`).

It is not a standalone app. It plugs into the full system from `EcoSync_Final_Complete.zip`, which has the shared files from Jundy (core, auth, database) and Hector (notifications). If you push the full system, these files are already inside it.

## Files

| Path | What it does |
|---|---|
| `backend/controllers/reportController.js` | Illegal dumping reports: list, map markers, detail with history, create with photo, edit/delete while pending, admin status workflow, notifications |
| `backend/routes/reportRoutes.js` | `/api/reports` routes with validation and role checks |
| `backend/controllers/segregationController.js` | Waste segregation logs: CRUD, ownership, summary, duplicate check |
| `backend/routes/segregationRoutes.js` | `/api/segregation` routes with validation |
| `backend/routes/geoRoutes.js` | `/api/geo/search` and `/api/geo/reverse` (rate-limited) |
| `backend/services/geocodingService.js` | Nominatim client with 1 request/second limit, cache, and mock/disabled modes |
| `backend/middleware/upload.js` | Photo upload: type, size and file-signature checks, random names |
| `backend/middleware/validate.js` | Shared validation error handler (used by every module; also deletes a rejected upload) |
| `backend/uploads/reports/.gitkeep` | Keeps the empty photo folder in git |
| `backend/tests/04_resident_module.test.js` | 29 automated tests for reports, uploads, geocoding and segregation |
| `database/migrations/003_resident_module.sql` | Creates `dumping_reports`, `report_status_history`, `segregation_logs` |
| `backend/public/resident.html`, `js/resident.js` | Resident dashboard |
| `backend/public/reports.html`, `js/reports.js` | Resident report pages with map location picker |
| `backend/public/segregation.html`, `js/segregation.js` | Segregation logs (residents, collectors, admin) |
| `backend/public/manage-reports.html`, `js/manage-reports.js` | Admin review / collector view of reports |
| `backend/public/js/map.js` | Leaflet helpers: maps, markers, legend, GPS / search / drag location picker |
| `backend/public/js/app.js`, `js/icons.js`, `css/app.css` | Shared frontend integration used by every page: API client with token, role menus, notifications bell, toasts, dialogs, loading/empty/error states, design system |

## What it needs from the rest of the system

- **Shared backend files (Jundy / Hector):** `config/db.js`, `config/constants.js`, `middleware/auth.js`, `utils/pagination.js`, `services/notificationService.js`, and `tests/helpers.js`.
- **Wiring in `backend/app.js`** (already in the final system):
  ```js
  app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules', 'leaflet', 'dist')));
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
  app.use('/api/reports', require('./routes/reportRoutes'));
  app.use('/api/segregation', require('./routes/segregationRoutes'));
  app.use('/api/geo', require('./routes/geoRoutes'));
  ```
- **npm packages:** `multer` and `leaflet` (plus `express`, `express-validator`, `express-rate-limit`, `pg` used by everyone). They are already in the final `package.json`.
- **`.env` settings:** `MAX_UPLOAD_MB`, `MAP_DEFAULT_LAT`, `MAP_DEFAULT_LNG`, `MAP_DEFAULT_ZOOM`, `GEOCODER` (`nominatim`, `mock` or `disabled`), `GEOCODER_COUNTRY`. See `backend/.env.example` in the full system.
- **Database:** run `npm run db:setup` (applies migration 003 with the others) or `database/schema.sql`.

## Pushing to GitHub

1. **First remove the malicious code** from the repository if it is still there: delete `backend/init`, and replace `backend/routes/analyticsRoutes.js` and `backend/package.json` with the versions from `EcoSync_Final_Complete.zip`. See `docs/SECURITY_REPORT.md` in that ZIP.
2. Copy these files into the repo at the same paths, together with the shared files above (or simply use the full system).
3. Check that `.env` and `node_modules` are not staged: `git status`.
4. Suggested commit message: `Add resident module: dumping reports, segregation logs, maps and geocoding (Ivan Revilla)`.

## Tested

In the full system: 29 of 29 tests in `04_resident_module.test.js` pass (part of 122 of 122 overall). Live Nominatim and OpenStreetMap tiles were not verified (tested with the mock geocoder only).
