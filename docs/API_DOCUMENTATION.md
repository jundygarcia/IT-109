# EcoSync API Documentation

Base URL (local): `http://localhost:3000`

All request and response bodies are JSON, except dumping report create and edit, which use `multipart/form-data` so a photo can be attached.

## Conventions

| Topic | Rule |
|---|---|
| Authentication | Send `Authorization: Bearer <token>`. Get the token from `POST /api/auth/login`. Tokens expire after `JWT_EXPIRES_IN` (default 2 hours). |
| Account check | On every request the server reloads the user from the database. A deleted or deactivated account is refused even if its token has not expired, and a role change applies immediately. |
| Roles | `resident`, `collector`, `admin`. "All" below means any logged-in user. |
| Validation errors | `400 { "message": "...", "errors": [ { "field": "email", "message": "Enter a valid email" } ] }` |
| Other errors | `401` not logged in or bad token, `403` wrong role or not your record, `404` not found, `409` conflict (duplicate, invalid status change, event full), `413` file too large, `429` too many requests, `500` server error (details are never sent to the browser). |
| Paging | List endpoints that page accept `page` (default 1) and `limit` (default 10–20, max 100) and return `{ items, total, page, limit }`. |
| Dates | Dates are `YYYY-MM-DD`; times `HH:MM`; timestamps are ISO 8601 with time zone. |
| Rate limits | Whole API: `API_RATE_LIMIT_MAX` requests per IP per 15 min (default 600). Failed logins: `AUTH_RATE_LIMIT_MAX` per 15 min (default 10). Registration: same number per hour. Address search: 30 per minute per IP. |

---

## Health and configuration (public)

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | `{ status, database, db_name, server_time }`. Returns 500 `{ status: "error", database: "disconnected" }` if the database is down. |
| GET | `/api/config` | Public settings the web pages need: `{ map: { lat, lng, zoom }, geocoder, email_enabled, max_upload_mb }`. No secrets. |

## 1. Authentication – Jundy Tautjo

| Method | Path | Role | Body / query | Success |
|---|---|---|---|---|
| POST | `/api/auth/register` | Public | `full_name` (2–100), `email`, `password` (8–72, letters and numbers), `barangay_id`, `phone` (optional) | `201` new user (always role `resident`; a `role` field is ignored) |
| POST | `/api/auth/login` | Public | `email`, `password` | `200 { token, user: { id, full_name, email, role, barangay_id } }`. Wrong e-mail or password both give `401 Invalid email or password`. Deactivated account gives `403`. |
| GET | `/api/auth/me` | All | – | Own profile with barangay name |
| PUT | `/api/auth/me` | All | `full_name`, `phone`, `barangay_id` (all optional) | Updated profile |
| PUT | `/api/auth/me/password` | All | `current_password`, `new_password` | `200`; wrong current password gives `400` |

## 2. Users – Jundy Tautjo (admin only)

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/api/users` | `page`, `limit`, `role`, `status` (`active`/`inactive`), `barangay_id`, `search` (name or e-mail) | Paged list. Never returns password hashes. |
| GET | `/api/users/:id` | – | One user |
| POST | `/api/users` | `full_name`, `email`, `password`, `role`, `barangay_id`, `phone` | `201`; duplicate e-mail `409` |
| PUT | `/api/users/:id` | any of `full_name`, `role`, `barangay_id`, `is_active`, `password`, `phone` | Admin cannot remove their own admin role or deactivate themselves |
| PATCH | `/api/users/:id/status` | `is_active` (true/false) | Activate or deactivate |
| DELETE | `/api/users/:id` | – | Cannot delete yourself. Users with history (reports, schedules) return `409`; deactivate them instead. |

## 3. Barangays – Jundy Tautjo

| Method | Path | Role | Body | Notes |
|---|---|---|---|---|
| GET | `/api/barangays` | Public | – | List with counts of residents and reports (used by the registration form) |
| GET | `/api/barangays/:id` | Public | – | One barangay |
| POST | `/api/barangays` | Admin | `name` (unique), `center_lat`, `center_lng` (optional map centre) | `201`; duplicate name `409` |
| PUT | `/api/barangays/:id` | Admin | same | |
| DELETE | `/api/barangays/:id` | Admin | – | `409` if users, reports or schedules still use it |

## 4. Analytics – Jundy Tautjo (admin only)

`GET /api/analytics/summary?barangay_id=&from=YYYY-MM-DD&to=YYYY-MM-DD` – all values computed live from the database:

- `totals` (total users, active users, barangays), `users_by_role` (active users per role), `residents_by_barangay`
- `reports`: counts per status, `open`, `resolution_rate`; `reports_by_barangay`
- `hotspots`: report counts grouped by location (about 100 m grid) for the heat map
- `collection`: total, pending, ongoing, collected, `completion_rate`; `collection_by_barangay`
- `segregation`: totals, kg per type, `compliance_rate`; `segregation_by_barangay`
- `cleanup`: events, registrations, attended, `attendance_rate`
- `trends`: last 6 months of reports submitted and resolved, collections and completion rate, segregation logs and compliance rate
- `notification_delivery`: e-mail deliveries by status (sent / failed / skipped)

## 5. Illegal dumping reports – Ivan Revilla

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/reports` | All | `page`, `limit`, `status`, `barangay_id`, `from`, `to`, `search` | Residents see only their own; collectors see reports in barangays they are assigned to; admin sees all |
| GET | `/api/reports/map` | All | same filters | Map markers (id, title, status, lat/lng, barangay, date). No reporter names or e-mails. |
| GET | `/api/reports/:id` | All (scoped) | – | Report with photo URL and full `history` of status changes |
| POST | `/api/reports` | Resident | form-data: `title` (3–150), `description` (10–2000), `latitude`, `longitude`, `address`, `barangay_id` (defaults to the resident's), `photo` (JPG/PNG/WEBP, ≤ `MAX_UPLOAD_MB`) | `201`. Creates the first history entry and notifies admins. |
| PUT | `/api/reports/:id` | Owner | same fields, all optional | Only while `pending`; otherwise `409` |
| DELETE | `/api/reports/:id` | Owner (pending only) or admin | – | Also deletes the photo file |
| PATCH | `/api/reports/:id/status` | Admin | `status`, `remarks` | Allowed changes: pending → under_review / in_progress / resolved / rejected; under_review → in_progress / resolved / rejected; in_progress → resolved / under_review; resolved → in_progress; rejected → under_review. Others give `409`. Records history and notifies the resident. |

Uploaded photos are served from `/uploads/reports/<random-name>`. File type is checked by both extension and file signature (magic bytes).

## 6. Waste segregation logs – Ivan Revilla

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/segregation` | All | `page`, `limit`, `barangay_id`, `compliance_status`, `log_type`, `from`, `to`, `search` | Residents and collectors see their own logs; admin sees all. Returns `summary` (totals, kg, compliance). |
| GET | `/api/segregation/:id` | Owner / admin | – | |
| POST | `/api/segregation` | All | `household_or_area`, `compliance_status` (`compliant`, `partially_compliant`, `non_compliant`), `log_type` (`household`/`area`), `log_date` (not in the future), `barangay_id`, `biodegradable_kg`, `recyclable_kg`, `residual_kg`, `special_kg` (0–10000), `notes` | One log per person, household and date; duplicate gives `409` |
| PUT | `/api/segregation/:id` | Owner / admin | same, optional | |
| DELETE | `/api/segregation/:id` | Owner / admin | – | |

## 7. Maps and geocoding – Ivan Revilla

| Method | Path | Role | Query | Notes |
|---|---|---|---|---|
| GET | `/api/geo/search` | All | `q` (≥ 3 characters) | Address → list of `{ display_name, lat, lng }` |
| GET | `/api/geo/reverse` | All | `lat`, `lng` | Coordinates → `{ display_name }` |

The backend calls OpenStreetMap Nominatim (1 request per second, cached, identifying User-Agent) when `GEOCODER=nominatim`. `GEOCODER=mock` returns fixed sample results with no network call; `disabled` returns `503`.

## 8. Collection schedules – Hector

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/schedules` | All | `barangay_id`, `collector_id`, `day` | Admin: all. Collector: own routes. Resident: own barangay. |
| GET | `/api/schedules/:id` | All (scoped) | – | |
| POST | `/api/schedules` | Admin | `route_name`, `collection_day` (Monday–Sunday), `collection_time` (`HH:MM`), `barangay_id`, `assigned_collector_id` (must be an active collector), `notes`, `is_active` | `201`; notifies the collector and the barangay's residents |
| PUT | `/api/schedules/:id` | Admin | same | Notifies the collector and residents of the update |
| DELETE | `/api/schedules/:id` | Admin | – | Also removes its tracking records |

## 9. Collection tracking – Hector

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/tracking` | All | `date`, `from`, `to`, `status`, `schedule_id`, `barangay_id` | Scoped like schedules |
| GET | `/api/tracking/:id` | All (scoped) | – | Includes status `history` |
| POST | `/api/tracking` | Admin, collector (own schedule) | `schedule_id`, `collection_date` (default today) | One record per schedule per date, duplicate `409` |
| POST | `/api/tracking/generate` | Admin, collector | `date` (default today) | Creates records for every active schedule on that weekday that has none yet |
| PATCH | `/api/tracking/:id/status` | Admin, collector (own) | `status` (`pending`, `ongoing`, `collected`), `remarks` | Collectors move forward only: pending → ongoing → collected. Admins may correct any status. Sets `started_at` / `completed_at`, records history, notifies the barangay's residents. |
| DELETE | `/api/tracking/:id` | Admin | – | |

## 10. Community cleanup events – Hector

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/cleanup-events` | All | `status`, `barangay_id`, `upcoming=true` | Includes counts of registered participants and, for residents, whether they joined |
| GET | `/api/cleanup-events/:id` | All | – | |
| POST | `/api/cleanup-events` | Admin | `title`, `description`, `barangay_id`, `event_date` (not in the past), `start_time`, `end_time`, `location`, `latitude`, `longitude`, `max_participants` | `201`; notifies residents of that barangay |
| PUT | `/api/cleanup-events/:id` | Admin | same + `status` (`scheduled`, `completed`, `cancelled`) | Notifies registered participants of changes or cancellation |
| DELETE | `/api/cleanup-events/:id` | Admin | – | |
| POST | `/api/cleanup-events/:id/remind` | Admin | – | Sends a reminder to everyone registered |
| GET | `/api/cleanup-signups/mine` | Resident | – | Own registrations |
| POST | `/api/cleanup-signups/:eventId/signup` | Resident | – | `201`; `409` if already registered or the event is full; `400` if the event is past or not scheduled. Capacity is checked inside a locked transaction so two people cannot take the last place. |
| PATCH | `/api/cleanup-signups/:eventId/signup/cancel` | Resident | – | Cancel own registration |
| GET | `/api/cleanup-signups/:eventId/signups` | Admin | – | Participant list |
| PATCH | `/api/cleanup-signups/:eventId/signups/:signupId/attendance` | Admin | `status` (`attended` / `registered`) | Mark attendance |

## 11. Notifications – Hector

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/notifications/mine` | All | `unread=true`, `page`, `limit` | Own in-app notifications |
| GET | `/api/notifications/mine/unread-count` | All | – | `{ unread }` for the bell badge |
| PATCH | `/api/notifications/:id/read` | Owner | – | |
| PATCH | `/api/notifications/read-all` | All | – | |
| DELETE | `/api/notifications/:id` | Owner | – | |
| GET | `/api/notifications` | Admin | `status` (`pending`, `sent`, `failed`, `skipped`), `page`, `limit` | E-mail delivery log with `by_status` counts |
| POST | `/api/notifications/broadcast` | Admin | `title`, `message`, `role` (optional), `barangay_id` (optional) | `201`; in-app to every matching active user, plus e-mail when configured |
| POST | `/api/notifications/email` | Admin | `recipient_email`, `subject`, `message`, `user_id`, `notification_type` | Direct e-mail (original endpoint kept). `200` sent, `502` failed, `503` e-mail disabled (logged as skipped). |

Automatic notifications are created when: a report is submitted (admins) or its status changes (the resident); a schedule is created or changed (collector and residents); a collection starts or finishes (residents); a cleanup event is created, changed, cancelled or reminded (residents / participants); an admin sends an announcement. E-mail delivery runs in the background, so a slow or failing mail server never blocks the request.

## Postman

`postman/EcoSync.postman_collection.json` covers every module with 93 requests and 229 assertions, including role checks and negative cases. Use it with `postman/EcoSync.postman_environment.json`. See `docs/TEST_RESULTS.md` for the recorded run.
