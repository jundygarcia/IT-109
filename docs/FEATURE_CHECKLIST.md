# EcoSync Feature Checklist

Legend: ✅ done and tested · 🟡 done, only mock-tested or reviewed · ❌ not implemented

## Core and security – Jundy Tautjo

| Feature | Status | Notes |
|---|---|---|
| Landing page | ✅ | `index.html` |
| Resident registration with barangay | ✅ | Always creates a resident |
| Login for all roles, demo buttons | ✅ | Same error for wrong e-mail or password |
| Logout, session expiry redirect | ✅ | Token in sessionStorage; 401 → login page |
| Role-based navigation and page guards | ✅ | Menu built per role; pages redirect if the role is wrong |
| Profile edit and password change | ✅ | Current password required |
| Password hashing (bcrypt), JWT (HS256, expiry) | ✅ | |
| Live account check on every request | ✅ | Deactivation applies immediately |
| Rate limiting (API, login, registration, geocoding) | ✅ | |
| Helmet headers, CSP, CORS allow-list | ✅ | |
| Input validation everywhere | ✅ | express-validator + DB constraints |
| User management: list, search, filter, paging, create, edit, role, activate/deactivate, delete | ✅ | Protection for own account and users with history |
| Barangay management with map centre | ✅ | Delete blocked while in use |
| Analytics: totals, reports by status and barangay, resolution rate | ✅ | |
| Analytics: hotspots map and top hotspots table | ✅ | Map tiles need internet |
| Analytics: collection completion, segregation compliance, waste by type | ✅ | |
| Analytics: cleanup participation, 6-month trends, e-mail delivery status | ✅ | |
| Analytics filters by barangay and date range | ✅ | |
| Table alternative to the charts | ✅ | "Barangay summary table" and "Top hotspots" table on the dashboard |

## Resident module – Ivan Revilla

| Feature | Status | Notes |
|---|---|---|
| Resident dashboard (next collection, today's status, my reports, upcoming cleanups) | ✅ | |
| Report illegal dumping with title, description, photo | ✅ | JPG / PNG / WEBP, size limit, signature check |
| Location: use GPS | 🟡 | Standard browser API; not tested on a real phone |
| Location: search address | 🟡 | Through backend proxy; tested with mock geocoder only |
| Location: click or drag pin, reverse geocoding of address | 🟡 | Pin works; live reverse geocoding not verified |
| Latitude / longitude validation (browser and server) | ✅ | |
| My reports: search, filter by status, paging | ✅ | |
| Report detail with photo, map and status timeline | ✅ | |
| Edit or delete while pending | ✅ | Blocked after review starts |
| Community map of reports without reporter identity | ✅ | |
| Admin review: status workflow with remarks | ✅ | Invalid jumps refused |
| Resident notified on status change | ✅ | |
| Segregation log: household, weights by type, compliance, notes | ✅ | One per household per day |
| Segregation history with summary and filters | ✅ | |
| Collector area segregation checks | ✅ | |

## Collection, cleanup and notifications – Hector

| Feature | Status | Notes |
|---|---|---|
| Schedule CRUD with active collector validation | ✅ | |
| Schedules visible by role (resident: own barangay; collector: own routes) | ✅ | |
| Generate today's tracking records | ✅ | |
| Collector status updates pending → ongoing → collected | ✅ | Forward only; admin can correct |
| Start and completion timestamps, status history | ✅ | |
| Residents notified when collection starts and finishes | ✅ | |
| Tracking page for admin with date and status filters | ✅ | |
| Cleanup events CRUD with location and capacity | ✅ | |
| Resident sign-up and cancel, "full" handling | ✅ | Row lock prevents overbooking |
| Reminders to participants | ✅ | |
| Attendance marking | ✅ | |
| Notification centre, unread badge, mark read, delete | ✅ | |
| Admin announcements to all, a role, or a barangay | ✅ | |
| E-mail notifications (Gmail / SMTP) | 🟡 | Built and logged; only mock-tested, no real e-mail sent |
| E-mail delivery log (sent / failed / skipped) | ✅ | |
| SMS notifications | ❌ | No provider; phone numbers stored for future use |
| Collector dashboard | ✅ | |

## Database and tooling

| Feature | Status | Notes |
|---|---|---|
| Full schema with constraints, indexes, triggers | ✅ | 13 tables |
| Ordered migrations with tracking table | ✅ | 001–006 |
| Separate fictional seed data | ✅ | Skips if already loaded |
| Optional destructive demo reset | ✅ | Needs `--yes` |
| ERD | ✅ | `docs/ERD.pdf` |
| One-command setup (`npm run db:setup -- --seed`) | ✅ | Creates the database if missing |
| `npm run check` diagnosis | ✅ | |
| `START_ECOSYNC.bat` | 🟡 | Written for Windows, reviewed only |

## UI and UX

| Feature | Status | Notes |
|---|---|---|
| Green, white and gray design system | ✅ | |
| Responsive layout with phone menu | ✅ | Checked at 390 px wide |
| Loading, empty and error states | ✅ | |
| Confirmation dialogs for deletes and important changes | ✅ | |
| Toast messages | ✅ | |
| Search, filters and paging on lists | ✅ | |
| Keyboard focus styles, labels, ARIA on dialogs and menus | ✅ | Reviewed; no formal screen-reader audit |
| Custom 404 page | ✅ | |

## Testing and documentation

| Item | Status |
|---|---|
| 122 automated tests | ✅ all passing |
| Postman collection (93 requests, 229 assertions) | ✅ all passing |
| Browser check of 28 pages | ✅ no errors |
| README, API, security, tests, implementation report, changelog | ✅ |
| ERD and architecture PDFs | ✅ |
| Presentation, script, demo guide, Q&A reviewer | ✅ |
