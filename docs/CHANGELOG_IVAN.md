# Change log

## Modified
- .gitignore: Ignore private uploads. Shared change; review before merging.
- backend/.env.example: Add map provider configuration. Shared change; review before merging.
- backend/public/admin.html: Link to report review. Shared change; review before merging.
- backend/public/js/home.js: Add resident navigation. Shared change; review before merging.
- backend/server.js: Mount resident routes and permit map assets and report payloads. Shared change; review before merging.
- database/schema.sql: Append additive resident tables. Shared change; review before merging.

## Added
- README.md
- backend/public/css/resident.css
- backend/public/js/resident.js
- backend/public/resident.html
- backend/routes/residentRoutes.js
- database/migrations/ivan_resident_module.sql
- docs/BASELINE_SHA256.txt
- docs/CHANGELOG_IVAN.md
- docs/IMPLEMENTATION_REPORT.md
- docs/RESIDENT_MODULE.md
- docs/RESIDENT_PRESENTATION_GUIDE.md
- postman/EcoSync_Resident.postman_collection.json

## Unchanged original files
- backend/config/db.js
- backend/controllers/analyticsController.js
- backend/controllers/authController.js
- backend/controllers/barangayController.js
- backend/controllers/cleanupController.js
- backend/controllers/cleanupSignupController.js
- backend/controllers/notificationController.js
- backend/controllers/scheduleController.js
- backend/controllers/trackingController.js
- backend/controllers/userController.js
- backend/middleware/auth.js
- backend/package-lock.json
- backend/package.json
- backend/public/collector.html
- backend/public/css/admin.css
- backend/public/css/collector.css
- backend/public/css/dashboard.css
- backend/public/css/style.css
- backend/public/dashboard.html
- backend/public/home.html
- backend/public/index.html
- backend/public/js/admin.js
- backend/public/js/collector.js
- backend/public/js/dashboard.js
- backend/public/js/login.js
- backend/public/js/register.js
- backend/public/register.html
- backend/routes/analyticsRoutes.js
- backend/routes/authRoutes.js
- backend/routes/barangayRoutes.js
- backend/routes/cleanupRoutes.js
- backend/routes/cleanupSignupRoutes.js
- backend/routes/notificationRoutes.js
- backend/routes/scheduleRoutes.js
- backend/routes/trackingRoutes.js
- backend/routes/userRoutes.js
- backend/scripts/createAdmin.js
- backend/services/emailService.js
- package-lock.json
- package.json

No original files removed.

Follow-up: residentRoutes.js adds map, notification and government endpoints; resident.js, resident.html and resident.css add charts, map details and notifications; services/reportNotification.js reuses existing email service; middleware/residentImage.js adds structural validation; tests/residentImage.test.js tests image validation. No teammate controllers changed.
