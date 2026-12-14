# Resident module
The existing Express server mounts `routes/residentRoutes.js`. It uses the existing pg pool and JWT middleware. The resident page uses fetch with the existing sessionStorage token. Admin uses the same report view with editing restricted to official status. All data is stored in PostgreSQL; photos are stored outside public in backend/uploads. Back up both together.

## ERD
- users (1) → (many) dumping_reports, waste_segregation_logs, dumping_report_status_history (changed_by)
- barangays (1) → (many) dumping_reports, waste_segregation_logs
- dumping_reports (1) → (many) dumping_report_status_history

## API
All routes require Bearer token. Resident CRUD: POST/GET `/api/dumping-reports`, GET/PUT/DELETE `/:id`; GET `/:id/photo`, `/:id/history`. Admin can read all reports and PATCH `/:id/status` with status and remarks. Only Pending reports are editable/deletable by owner. POST/PUT accept JSON: barangay_id, title, description, waste_type, latitude, longitude, address, optional photo data URL (JPEG/PNG/WebP). Status is server controlled.

Waste segregation: POST/GET `/api/waste-segregation`, GET/PUT/DELETE `/:id`, GET `/summary`. JSON fields: barangay_id, household_reference, biodegradable_kg, recyclable_kg, residual_kg, special_waste_kg, compliance_status, notes, log_date (YYYY-MM-DD). Compliance is self-reported. List endpoints support search, status, from, to, sort=oldest, page, limit; reports additionally waste_type. Lists return rows,total,page,limit.

GET `/api/resident/dashboard`, `/api/resident/monthly`, `/api/resident/schedules` (own barangay only). Existing cleanup event and signup APIs are reused. Maps: GET `/api/maps/geocode?q=...`, `/api/maps/reverse-geocode?lat=...&lon=...`. Explicit search only; one upstream request per second per process, bounded in-memory cache, timeout, configurable base URL. Leaflet and OSM tiles need internet; GPS needs localhost or HTTPS. Manual coordinates/address remain usable when provider fails. Do not search private household references.

## Security and limitations
JWT and current DB role checked by original middleware. SQL values parameterized; dynamic SQL identifiers come only from fixed server constants. Ownership checked in SQL; row locks and transactions protect status and updates. Photos use JSON data URLs to avoid new npm dependencies, signature/type checks and generated names; not full image decoding or malware scanning. No original filename is accepted. Private photo route requires authorization. File cleanup is best effort; crash recovery/orphan reconciliation is not implemented. CSP allows Leaflet CDN and OSM tiles. For production pin/self-host assets, configure provider/contact, use HTTPS, and add full image decoding/scanning and distributed rate limiting if multiple processes.

## Setup/testing
See root README. Import Postman collection, set variables and run in a disposable DB. Verify health, create/update/delete records, use second resident token to check ownership, admin status and history, restart server to check persistence. Test browser GPS permissions and manual map fallback. If dependencies cannot install, check registry connectivity and Node version. If migration fails, confirm base schema and table types. Existing email notifications are unchanged; report status email integration is not implemented. Government analytics can query new tables or admin report API; existing analytics dashboard unchanged. Map displays filtered current page, not all records simultaneously.

Follow-up endpoints: GET /api/dumping-reports/map (resident/admin, same filters as list), GET /api/resident/government-analytics (admin), GET /api/resident/notifications (resident). Status changes create notification logs in the same transaction; existing email service attempts delivery after commit. Resident notifications remain visible even if email fails. Run `node --test backend/tests/*.test.js` from root. No additional migration is needed for this follow-up.
